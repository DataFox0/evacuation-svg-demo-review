import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { parseTextCommand } from "../src/pipeline/mock_intent_parser.js";
import { validateIntentBundle } from "../src/pipeline/intent_schema.js";
import { AgentCore } from "../src/simulation/agent_core.js";
import { GraphCore } from "../src/simulation/graph_core.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = path.resolve(ROOT, "..");
const PAPER_ROOT = path.join(REPO_ROOT, "conference_icxr2026");
const DT = 0.05;
const SEEDS = Array.from({ length: 10 }, (_, index) => `s${String(index + 1).padStart(2, "0")}`);
const COMPARE_TARGETS = ["bottleneck_bypass", "asymmetric_cascade"];
const STRATEGIES = ["static_only", "congestion_only", "congestion_density", "full_adaptive"];

const MAP_CHARACTERISTICS = {
  three_room_spine: "Linear room-to-corridor evacuation",
  double_corridor_merge: "Two corridors merging before exit",
  cross_hub: "Several rooms converging into a hub",
  bottleneck_bypass: "Narrow shortcut and wider bypass",
  zigzag_escape: "Repeated portal turns",
  atrium_ring: "Ring routes around center cut",
  braided_detour: "Upper and lower lanes with braid",
  asymmetric_cascade: "Irregular topology with center pinch",
  manual_office: "Hand-authored office layout",
};

function ensureDir(target) {
  fs.mkdirSync(target, { recursive: true });
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
}

function writeFile(target, content) {
  ensureDir(path.dirname(target));
  fs.writeFileSync(target, content, "utf8");
}

function round(value, digits = 2) {
  return Number(value.toFixed(digits));
}

function createSeededRandom(seedText) {
  let state = 0;
  for (const char of String(seedText)) {
    state = (state * 31 + char.charCodeAt(0)) >>> 0;
  }
  if (state === 0) {
    state = 1;
  }
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function withSeed(seedText, callback) {
  const originalRandom = Math.random;
  Math.random = createSeededRandom(seedText);
  try {
    return callback();
  } finally {
    Math.random = originalRandom;
  }
}

function loadGraph(entry) {
  return readJson(entry.graphPath.replace(/^\//, ""));
}

function shortMapLabel(name) {
  const normalized = String(name).toLowerCase();
  if (normalized.includes("three")) return "Three-Room";
  if (normalized.includes("double")) return "Double";
  if (normalized.includes("cross")) return "Cross";
  if (normalized.includes("bottleneck")) return "Bottleneck";
  if (normalized.includes("zigzag")) return "Zigzag";
  if (normalized.includes("atrium")) return "Atrium";
  if (normalized.includes("braided")) return "Braided";
  if (normalized.includes("asymmetric")) return "Cascade";
  if (normalized.includes("manual")) return "Manual";
  return String(name).replace(/\s+/g, "-");
}

function prettyStrategy(strategy) {
  return {
    static_only: "Static-only",
    congestion_only: "Cong. only",
    congestion_density: "Cong.+density",
    full_adaptive: "Full adaptive",
  }[strategy] ?? strategy;
}

function configureScenario(graph, agents, strategy) {
  if (strategy === "static_only") {
    agents.DYNAMIC_ROUTING_DELAY = Number.POSITIVE_INFINITY;
    agents.REROUTE_INTERVAL = Number.POSITIVE_INFINITY;
    return;
  }
  if (strategy === "congestion_only") {
    graph.setRoutingConfig({ densityFactor: 0, queueFactor: 0 });
    return;
  }
  if (strategy === "congestion_density") {
    graph.setRoutingConfig({ queueFactor: 0 });
  }
}

function pathFingerprint(agent) {
  return agent.pathNodes.join(">");
}

function classifyRoute(entryId, pathNodes) {
  if (entryId === "bottleneck_bypass") {
    if (pathNodes.includes("bypass_lower_a") || pathNodes.includes("bypass_lower_b")) return "Bypass";
    if (pathNodes.includes("shortcut_hall")) return "Shortcut";
  }

  if (entryId === "asymmetric_cascade") {
    if (pathNodes.includes("north_gallery") || pathNodes.includes("upper_ramp")) return "Upper Gallery";
    if (pathNodes.includes("loading_lane") || pathNodes.includes("service_drop") || pathNodes.includes("south_loop")) {
      return "Lower Service";
    }
    if (pathNodes.includes("pinch_bridge") || pathNodes.includes("side_court")) return "Center Pinch";
  }

  return "Other";
}

function countRoutes(entryId, agents) {
  const counts = {};
  for (const agent of agents) {
    const label = classifyRoute(entryId, agent.pathNodes);
    counts[label] = (counts[label] ?? 0) + 1;
  }
  return counts;
}

function maxStepsFor(graph, agentCount, entryId) {
  return Math.max(1800, graph.getAllEdges().length * 260, agentCount * 190, entryId === "bottleneck_bypass" ? 3600 : 0);
}

function runScenario(entry, { seed, strategy = "full_adaptive", intervention = null } = {}) {
  return withSeed(`${entry.id}-${strategy}-${seed}`, () => {
    const graph = new GraphCore(loadGraph(entry));
    const agents = new AgentCore(graph);
    configureScenario(graph, agents, strategy);
    agents.seedDefaultScenario();

    const initialRouteMix = countRoutes(entry.id, agents.agents);
    const lastFingerprint = new Map(agents.agents.map((agent) => [agent.id, pathFingerprint(agent)]));
    const rerouteCounts = new Map();
    let peakEdgeRatio = 0;
    let peakNodeRatio = 0;
    let peakQueueCount = 0;
    let peakBlockedDoors = 0;
    let routeMixAtTwoSeconds = null;
    let interventionApplied = false;

    const maxSteps = maxStepsFor(graph, agents.agents.length, entry.id);
    const startedAt = performance.now();
    let step = 0;
    for (; step < maxSteps; step += 1) {
      const currentSeconds = step * DT;
      if (!interventionApplied && intervention && currentSeconds >= intervention.atSeconds) {
        intervention.apply(graph, agents);
        agents.rerouteAll({ force: true });
        interventionApplied = true;
      }

      agents.update(DT);

      if (routeMixAtTwoSeconds === null && agents.simulationSeconds >= 2) {
        routeMixAtTwoSeconds = countRoutes(entry.id, agents.agents.filter((agent) => agent.state !== "EVACUATED"));
      }

      const stats = agents.getStats();
      peakEdgeRatio = Math.max(peakEdgeRatio, stats.hottestEdgeRatio ?? 0);
      peakNodeRatio = Math.max(peakNodeRatio, stats.hottestNodeRatio ?? 0);
      peakQueueCount = Math.max(peakQueueCount, stats.hottestQueueCount ?? 0);
      peakBlockedDoors = Math.max(
        peakBlockedDoors,
        graph.getAllEdges().filter((edge) => edge.status === "BLOCKED").length,
      );

      if (strategy !== "static_only" && agents.isDynamicRoutingActive()) {
        for (const agent of agents.agents) {
          const fingerprint = pathFingerprint(agent);
          const previous = lastFingerprint.get(agent.id);
          if (previous !== undefined && previous !== fingerprint) {
            rerouteCounts.set(agent.id, (rerouteCounts.get(agent.id) ?? 0) + 1);
          }
          lastFingerprint.set(agent.id, fingerprint);
        }
      }

      if (stats.evacuated === stats.total) {
        break;
      }
    }
    const wallMs = performance.now() - startedAt;
    const finalStats = agents.getStats();
    const simulatedSeconds = (step + 1) * DT;

    return {
      entryId: entry.id,
      name: entry.name,
      strategy,
      seed,
      totalAgents: finalStats.total,
      evacuated: finalStats.evacuated,
      evacuatedAll: finalStats.evacuated === finalStats.total,
      evacuationTimeSec: round(simulatedSeconds),
      peakEdgeRatio: round(peakEdgeRatio),
      peakNodeRatio: round(peakNodeRatio),
      peakQueueCount: round(peakQueueCount),
      peakBlockedDoors,
      totalReroutes: [...rerouteCounts.values()].reduce((sum, value) => sum + value, 0),
      avgReroutesPerAgent: round(
        finalStats.total ? [...rerouteCounts.values()].reduce((sum, value) => sum + value, 0) / finalStats.total : 0,
      ),
      simulationSteps: step + 1,
      wallClockMs: round(wallMs, 3),
      wallClockMsPerSimSec: round(wallMs / simulatedSeconds, 3),
      initialRouteMix,
      routeMixAtTwoSeconds,
      intervention: intervention ? intervention.name : null,
      atSeconds: intervention ? intervention.atSeconds : null,
    };
  });
}

function stats(values) {
  const total = values.length || 1;
  const mean = values.reduce((sum, value) => sum + value, 0) / total;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / total;
  return { mean: round(mean), std: round(Math.sqrt(variance)) };
}

function summarizeRuns(runs) {
  return {
    runs: runs.length,
    successRate: round(runs.filter((run) => run.evacuatedAll).length / (runs.length || 1)),
    agents: runs[0]?.totalAgents ?? 0,
    evacuationTimeSec: stats(runs.map((run) => run.evacuationTimeSec)),
    peakQueueCount: stats(runs.map((run) => run.peakQueueCount)),
    peakNodeRatio: stats(runs.map((run) => run.peakNodeRatio)),
    peakEdgeRatio: stats(runs.map((run) => run.peakEdgeRatio)),
    totalReroutes: stats(runs.map((run) => run.totalReroutes)),
    wallClockMsPerSimSec: stats(runs.map((run) => run.wallClockMsPerSimSec)),
  };
}

function averageRouteCounts(runs, key) {
  const totals = {};
  for (const run of runs) {
    for (const [route, count] of Object.entries(run[key] ?? {})) {
      totals[route] = (totals[route] ?? 0) + count;
    }
  }
  return Object.fromEntries(Object.entries(totals).map(([route, count]) => [route, round(count / runs.length, 1)]));
}

function formatMeanStd(value, digits = 2) {
  return `${value.mean.toFixed(digits)} $\\pm$ ${value.std.toFixed(digits)}`;
}

function latexEscape(text) {
  return String(text).replace(/&/g, "\\&").replace(/_/g, "\\_");
}

function runIntentValidation(catalog) {
  const crossHub = new GraphCore(readJson("assets/cross_hub.json"));
  const manualOffice = new GraphCore(readJson("assets/manual_office.json"));
  const cases = [
    ["block north hub door", crossHub, "UPDATE_STATUS", "edge_north_hub", { status: "BLOCKED" }],
    ["slow west hub door", crossHub, "UPDATE_STATUS", "edge_west_hub", { status: "SLOW" }],
    ["open north hub door", crossHub, "UPDATE_STATUS", "edge_north_hub", { status: "NORMAL" }],
    ["spawn 3 archive", crossHub, "SPAWN_AGENTS", "room_archive", { count: 3 }],
    ["spawn 4 lab", manualOffice, "SPAWN_AGENTS", "room_lab", { count: 4 }],
    ["pause", crossHub, "SYSTEM_CTRL", "GLOBAL", { command: "PAUSE" }],
    ["resume", crossHub, "SYSTEM_CTRL", "GLOBAL", { command: "RESUME" }],
    ["reset", crossHub, "SYSTEM_CTRL", "GLOBAL", { command: "RESET" }],
  ];
  const failures = [
    ["block moon gate", crossHub, /未识别目标|Unknown|target/i],
    ["block door", crossHub, /Ambiguous target/i],
  ];
  const rows = [];

  for (const [text, graph, action, targetId, params] of cases) {
    const intent = validateIntentBundle(parseTextCommand(text, graph), graph.getIntentContext()).intents[0];
    const ok =
      intent.action === action &&
      intent.target_id === targetId &&
      Object.entries(params).every(([key, value]) => intent.params[key] === value);
    rows.push({ text, expected: action, targetId, ok, mode: "accepted" });
  }

  for (const [text, graph, pattern] of failures) {
    let ok = false;
    let message = "";
    try {
      parseTextCommand(text, graph);
    } catch (error) {
      ok = pattern.test(error.message);
      message = error.message;
    }
    rows.push({ text, expected: "reject", targetId: "-", ok, mode: "rejected", message });
  }

  const summary = {
    total: rows.length,
    passed: rows.filter((row) => row.ok).length,
    accepted: rows.filter((row) => row.mode === "accepted").length,
    rejected: rows.filter((row) => row.mode === "rejected").length,
    mapsAvailable: catalog.length,
  };
  return { summary, cases: rows };
}

function buildEvaluationTables({ catalog, mapSet, baselineSummary, ablationSummary, commandValidation, interventionSummary }) {
  const mapRows = mapSet
    .map(
      (row) =>
        `${latexEscape(row.name)} & ${row.input} & ${row.agents} & ${row.doors} & ${latexEscape(row.characteristic)} \\\\`,
    )
    .join("\n");

  const baselineRows = baselineSummary
    .map(
      (row) =>
        `${latexEscape(row.name)} & ${row.input} & ${(row.successRate * 100).toFixed(0)}\\% & ${formatMeanStd(
          row.evacuationTimeSec,
        )} & ${row.peakQueueCount.mean.toFixed(1)} & ${row.peakEdgeRatio.mean.toFixed(2)} \\\\`,
    )
    .join("\n");

  const ablationRows = Object.entries(ablationSummary)
    .flatMap(([mapId, strategies]) =>
      STRATEGIES.map((strategy) => {
        const row = strategies[strategy];
        return `${latexEscape(catalog.find((entry) => entry.id === mapId)?.name ?? mapId)} & ${prettyStrategy(strategy)} & ${formatMeanStd(
          row.evacuationTimeSec,
        )} & ${row.peakQueueCount.mean.toFixed(1)} & ${row.peakEdgeRatio.mean.toFixed(2)} & ${row.totalReroutes.mean.toFixed(
          1,
        )} \\\\`;
      }),
    )
    .join("\n");

  return `% Auto-generated by evac/scripts/evaluate.js. Do not edit numbers by hand.

\\begin{table}
  \\centering
  \\caption{Map set used for repeated capability validation.}
  \\label{tab:mapset}
  \\begin{tabular}{llrrp{4.1cm}}
    \\toprule
    Map & Input & Agents & Doors & Scenario characteristic \\\\
    \\midrule
${mapRows}
    \\bottomrule
  \\end{tabular}
\\end{table}

\\begin{table}
  \\centering
  \\caption{Repeated baseline validation with full adaptive routing, 10 seeded runs per map.}
  \\label{tab:baseline}
  \\begin{tabular}{llrrrr}
    \\toprule
    Map & Input & Success & Time (s) & Peak queue & Edge ratio \\\\
    \\midrule
${baselineRows}
    \\bottomrule
  \\end{tabular}
\\end{table}

\\begin{table}
  \\centering
  \\caption{Ablation comparison on the two complex route-choice maps, 10 seeded runs per setting.}
  \\label{tab:ablation}
  \\small
  \\begin{tabular}{p{2.45cm}p{2.35cm}rrrr}
    \\toprule
    Map & Strategy & Time (s) & Peak queue & Edge ratio & Reroutes \\\\
    \\midrule
${ablationRows}
    \\bottomrule
  \\end{tabular}
\\end{table}

\\begin{table}
  \\centering
  \\caption{Deterministic validation of the local text-to-intent fallback and schema validator.}
  \\label{tab:commands}
  \\begin{tabular}{lrr}
    \\toprule
    Case group & Cases & Passed \\\\
    \\midrule
    Actionable commands & ${commandValidation.summary.accepted} & ${commandValidation.cases.filter((row) => row.mode === "accepted" && row.ok).length} \\\\
    Rejected unsafe or underspecified commands & ${commandValidation.summary.rejected} & ${commandValidation.cases.filter((row) => row.mode === "rejected" && row.ok).length} \\\\
    Total & ${commandValidation.summary.total} & ${commandValidation.summary.passed} \\\\
    \\bottomrule
  \\end{tabular}
\\end{table}

\\begin{table}
  \\centering
  \\caption{Runtime interruption validation on Cross Hub with the north hub door blocked at 2.0s, 10 seeded runs.}
  \\label{tab:intervention}
  \\begin{tabular}{lrrrr}
    \\toprule
    Metric & Success & Time (s) & Peak queue & Reroutes \\\\
    \\midrule
    Mean result & ${(interventionSummary.successRate * 100).toFixed(0)}\\% & ${formatMeanStd(interventionSummary.evacuationTimeSec)} & ${interventionSummary.peakQueueCount.mean.toFixed(1)} & ${interventionSummary.totalReroutes.mean.toFixed(1)} \\\\
    \\bottomrule
  \\end{tabular}
\\end{table}
`;
}

function buildBaselineChart(baselineSummary) {
  const coords = baselineSummary
    .map((row) => `  (${shortMapLabel(row.name)},${row.evacuationTimeSec.mean.toFixed(2)})`)
    .join("\n");
  const labels = baselineSummary.map((row) => shortMapLabel(row.name)).join(",\n    ");
  return `\\begin{tikzpicture}
\\begin{axis}[
  ybar,
  width=\\textwidth,
  height=7cm,
  ymin=0,
  ylabel={Mean evacuation time (s)},
  symbolic x coords={
    ${labels}
  },
  xtick=data,
  x tick label style={rotate=40, anchor=east, font=\\small},
  bar width=9pt,
  nodes near coords,
  nodes near coords style={font=\\scriptsize, rotate=90, anchor=west},
  enlarge x limits=0.06,
  ymajorgrids=true,
  grid style={black!10}
]
\\addplot coordinates {
${coords}
};
\\end{axis}
\\end{tikzpicture}
`;
}

function buildRouteShiftChart(routeShift) {
  const routeNames = ["Shortcut", "Bypass", "Center Pinch", "Upper Gallery", "Lower Service", "Other"];
  const xCoords = routeNames.map((name) => name.replace(/\s+/g, "-")).join(",\n    ");
  const coordSet = (key) =>
    routeNames
      .map((route) => {
        const value = Object.values(routeShift).reduce((sum, block) => sum + (block[key][route] ?? 0), 0);
        return `  (${route.replace(/\s+/g, "-")},${round(value, 1)})`;
      })
      .join("\n");
  return `\\begin{tikzpicture}
\\begin{axis}[
  ybar,
  width=\\textwidth,
  height=7cm,
  ymin=0,
  ylabel={Mean agents across two complex maps},
  symbolic x coords={
    ${xCoords}
  },
  xtick=data,
  x tick label style={rotate=35, anchor=east, font=\\small},
  bar width=9pt,
  enlarge x limits=0.10,
  legend style={at={(0.5,1.08)}, anchor=south, legend columns=2},
  ymajorgrids=true,
  grid style={black!10}
]
\\addplot coordinates {
${coordSet("initial")}
};
\\addplot coordinates {
${coordSet("afterTwoSeconds")}
};
\\legend{Initial route use, Route use after two seconds}
\\end{axis}
\\end{tikzpicture}
`;
}

function buildPressureChart(ablationSummary) {
  const staticCoords = [];
  const adaptiveCoords = [];
  for (const [mapId, label] of [
    ["bottleneck_bypass", "BB"],
    ["asymmetric_cascade", "AC"],
  ]) {
    staticCoords.push(`(${label} Queue,${ablationSummary[mapId].static_only.peakQueueCount.mean.toFixed(1)})`);
    staticCoords.push(`(${label} Edge,${ablationSummary[mapId].static_only.peakEdgeRatio.mean.toFixed(2)})`);
    adaptiveCoords.push(`(${label} Queue,${ablationSummary[mapId].full_adaptive.peakQueueCount.mean.toFixed(1)})`);
    adaptiveCoords.push(`(${label} Edge,${ablationSummary[mapId].full_adaptive.peakEdgeRatio.mean.toFixed(2)})`);
  }
  return `\\begin{tikzpicture}
\\begin{axis}[
  ybar,
  bar width=10pt,
  width=0.96\\textwidth,
  height=0.33\\textheight,
  ymin=0,
  ylabel={Peak value},
  symbolic x coords={BB Queue, BB Edge, AC Queue, AC Edge},
  xtick=data,
  x tick label style={font=\\small, rotate=20, anchor=east},
  legend style={at={(0.5,1.03)}, anchor=south, legend columns=2},
  nodes near coords,
  nodes near coords align={vertical},
  every node near coord/.append style={font=\\scriptsize},
  grid=major,
  grid style={draw=gray!18}
]
\\addplot coordinates {${staticCoords.join(" ")}};
\\addplot coordinates {${adaptiveCoords.join(" ")}};
\\legend{Static-only, Full adaptive}
\\end{axis}
\\end{tikzpicture}
`;
}

function buildMarkdown(results) {
  const baselineRows = results.baselineSummary
    .map(
      (row) =>
        `| ${row.name} | ${row.input} | ${(row.successRate * 100).toFixed(0)}% | ${row.evacuationTimeSec.mean} +/- ${row.evacuationTimeSec.std} | ${row.peakQueueCount.mean} | ${row.peakEdgeRatio.mean} |`,
    )
    .join("\n");
  const ablationRows = Object.entries(results.ablationSummary)
    .flatMap(([mapId, strategies]) =>
      STRATEGIES.map((strategy) => {
        const row = strategies[strategy];
        return `| ${mapId} | ${prettyStrategy(strategy)} | ${row.evacuationTimeSec.mean} +/- ${row.evacuationTimeSec.std} | ${row.peakQueueCount.mean} | ${row.peakEdgeRatio.mean} | ${row.totalReroutes.mean} |`;
      }),
    )
    .join("\n");

  return `# Evaluation Summary

Generated at: ${results.generatedAt}

## Baseline Validation

| Map | Input | Success | Time (s) | Peak Queue | Edge Ratio |
| --- | --- | ---: | ---: | ---: | ---: |
${baselineRows}

## Ablation

| Map | Strategy | Time (s) | Peak Queue | Edge Ratio | Reroutes |
| --- | --- | ---: | ---: | ---: | ---: |
${ablationRows}

## Command Validation

- Passed: ${results.commandValidation.summary.passed}/${results.commandValidation.summary.total}
- Accepted command cases: ${results.commandValidation.summary.accepted}
- Rejected unsafe or underspecified cases: ${results.commandValidation.summary.rejected}

## Runtime Interruption

- Success: ${(results.interventionSummary.successRate * 100).toFixed(0)}%
- Time: ${results.interventionSummary.evacuationTimeSec.mean} +/- ${results.interventionSummary.evacuationTimeSec.std}s
- Peak queue: ${results.interventionSummary.peakQueueCount.mean}
- Reroutes: ${results.interventionSummary.totalReroutes.mean}
`;
}

ensureDir(path.join(ROOT, "evaluation"));

const catalog = readJson("assets/demo_catalog.json");
const mapSet = catalog.map((entry) => {
  const graph = loadGraph(entry);
  return {
    id: entry.id,
    name: entry.name,
    input: entry.authored === "manual" ? "Manual" : "Generated",
    agents: runScenario(entry, { seed: "mapset", strategy: "full_adaptive" }).totalAgents,
    doors: graph.edges.length,
    characteristic: MAP_CHARACTERISTICS[entry.id] ?? entry.description,
  };
});

const baselineRuns = Object.fromEntries(
  catalog.map((entry) => [entry.id, SEEDS.map((seed) => runScenario(entry, { seed, strategy: "full_adaptive" }))]),
);
const baselineSummary = catalog.map((entry) => ({
  id: entry.id,
  name: entry.name,
  input: entry.authored === "manual" ? "Manual" : "Generated",
  ...summarizeRuns(baselineRuns[entry.id]),
}));

const ablationRuns = {};
for (const entryId of COMPARE_TARGETS) {
  const entry = catalog.find((item) => item.id === entryId);
  ablationRuns[entryId] = {};
  for (const strategy of STRATEGIES) {
    ablationRuns[entryId][strategy] = SEEDS.map((seed) => runScenario(entry, { seed, strategy }));
  }
}
const ablationSummary = Object.fromEntries(
  Object.entries(ablationRuns).map(([entryId, strategyRuns]) => [
    entryId,
    Object.fromEntries(Object.entries(strategyRuns).map(([strategy, runs]) => [strategy, summarizeRuns(runs)])),
  ]),
);

const routeShift = Object.fromEntries(
  Object.entries(ablationRuns).map(([entryId, strategyRuns]) => [
    entryId,
    {
      initial: averageRouteCounts(strategyRuns.full_adaptive, "initialRouteMix"),
      afterTwoSeconds: averageRouteCounts(strategyRuns.full_adaptive, "routeMixAtTwoSeconds"),
    },
  ]),
);

const interruptEntry = catalog.find((entry) => entry.id === "cross_hub");
const interventionRuns = SEEDS.map((seed) =>
  runScenario(interruptEntry, {
    seed,
    strategy: "full_adaptive",
    intervention: {
      name: "Block North Hub Door",
      atSeconds: 2,
      apply(graph) {
        graph.updateTargetStatus("edge_north_hub", "BLOCKED");
      },
    },
  }),
);
const interventionSummary = summarizeRuns(interventionRuns);

const commandValidation = runIntentValidation(catalog);

const results = {
  generatedAt: new Date().toISOString(),
  dt: DT,
  seeds: SEEDS,
  catalog,
  mapSet,
  baselineRuns,
  baselineSummary,
  ablationRuns,
  ablationSummary,
  routeShift,
  interventionRuns,
  interventionSummary,
  commandValidation,
};

writeFile(path.join(ROOT, "evaluation", "results.json"), `${JSON.stringify(results, null, 2)}\n`);
writeFile(path.join(ROOT, "evaluation", "results_summary.md"), buildMarkdown(results));
writeFile(path.join(ROOT, "evaluation", "command_validation.json"), `${JSON.stringify(commandValidation, null, 2)}\n`);

if (fs.existsSync(PAPER_ROOT)) {
  writeFile(path.join(PAPER_ROOT, "generated", "evaluation_tables.tex"), buildEvaluationTables(results));
  writeFile(path.join(PAPER_ROOT, "figures", "baseline_times_chart.tex"), buildBaselineChart(baselineSummary));
  writeFile(path.join(PAPER_ROOT, "figures", "route_shift_chart.tex"), buildRouteShiftChart(routeShift));
  writeFile(path.join(PAPER_ROOT, "figures", "pressure_comparison_chart.tex"), buildPressureChart(ablationSummary));
}

console.log("Generated evaluation artifacts:");
console.log("- evaluation/results.json");
console.log("- evaluation/results_summary.md");
console.log("- evaluation/command_validation.json");
if (fs.existsSync(PAPER_ROOT)) {
  console.log("- ../conference_icxr2026/generated/evaluation_tables.tex");
  console.log("- ../conference_icxr2026/figures/*_chart.tex");
}
