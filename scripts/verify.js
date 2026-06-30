import fs from "node:fs";
import { parseSvgToGraph } from "../src/pipeline/map_parser.js";
import { AgentCore } from "../src/simulation/agent_core.js";
import { GraphCore } from "../src/simulation/graph_core.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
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

const catalogPath = new URL("../assets/demo_catalog.json", import.meta.url);
const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));

assert(Array.isArray(catalog) && catalog.length >= 3, "Expected multiple demo maps in the catalog.");

for (const entry of catalog) {
  const svgText = fs.readFileSync(new URL(`..${entry.svgPath}`, import.meta.url), "utf8");
  const parsedGraph = parseSvgToGraph(svgText, { sourceName: entry.svgPath });
  const builtGraph = JSON.parse(fs.readFileSync(new URL(`..${entry.graphPath}`, import.meta.url), "utf8"));
  const graph = new GraphCore(builtGraph);

  assert(parsedGraph.nodes.length > 0, `${entry.id} parser returned no nodes.`);
  assert(parsedGraph.edges.length > 0, `${entry.id} parser returned no edges.`);
  assert(graph.getAllNodes().some((node) => node.type === "EXIT"), `${entry.id} is missing an exit node.`);
  assert(graph.getAllNodes().some((node) => node.type === "ROOM"), `${entry.id} is missing a room node.`);
  assert(graph.getAllEdges().length > 0, `${entry.id} is missing door edges.`);

  const originalRandom = Math.random;
  Math.random = createSeededRandom(entry.id);
  const agents = new AgentCore(graph);
  agents.seedDefaultScenario();
  assert(agents.agents.length > 0, `${entry.id} should seed at least one agent.`);

  if (entry.id === "bottleneck_bypass") {
    const initialUsesShortcut = agents.agents.every((agent) => agent.pathNodes.includes("shortcut_hall"));
    const initialUsesBypass = agents.agents.some((agent) => agent.pathNodes.includes("bypass_lower_a"));
    assert(
      initialUsesShortcut && !initialUsesBypass,
      `Expected initial routes in ${entry.id} to follow the static shortest path before dynamic reroute.`,
    );
    for (let step = 0; step < 40; step += 1) {
      agents.update(0.05);
    }
    const dynamicUsesBypass = agents.agents.some((agent) => agent.pathNodes.includes("bypass_lower_a"));
    assert(dynamicUsesBypass, `Expected dynamic reroute in ${entry.id} to introduce a bypass route after initialization.`);
  }

  try {
    const maxSteps = Math.max(
      1200,
      graph.getAllEdges().length * 180,
      agents.agents.length * 140,
      entry.id === "bottleneck_bypass" ? 2600 : 0,
    );
    for (let step = 0; step < maxSteps; step += 1) {
      agents.update(0.05);
      if (agents.getStats().evacuated === agents.getStats().total) {
        break;
      }
    }
  } finally {
    Math.random = originalRandom;
  }

  const stats = agents.getStats();
  assert(
    stats.evacuated === stats.total,
    `${entry.id} did not evacuate all agents. Stats: ${JSON.stringify(stats)}`,
  );

  for (const agent of agents.agents) {
    assert(graph.isWalkablePoint(agent.position), `${entry.id}: ${agent.id} ended outside walkable spaces.`);
  }

  if (entry.id === "bottleneck_bypass") {
    const baselinePath = graph.getPath("hub_left", graph.exitNodeId);
    assert(
      baselinePath.includes("shortcut_hall"),
      `Expected baseline path to use shortcut in ${entry.id}, got ${JSON.stringify(baselinePath)}`,
    );
    graph.updateCongestion({
      edge_hub_shortcut: 10,
      edge_shortcut_lobby: 10,
    });
    const reroutedPath = graph.getPath("hub_left", graph.exitNodeId);
    assert(
      reroutedPath.includes("bypass_lower_a") && reroutedPath.includes("bypass_lower_b") && reroutedPath.includes("lobby_gate"),
      `Expected congested path to use bypass in ${entry.id}, got ${JSON.stringify(reroutedPath)}`,
    );
  }
}

console.log(`Verification passed for ${catalog.length} demo maps.`);
