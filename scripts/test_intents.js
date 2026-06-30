import fs from "node:fs";
import { parseTextCommand } from "../src/pipeline/mock_intent_parser.js";
import { validateIntentBundle } from "../src/pipeline/intent_schema.js";
import { GraphCore } from "../src/simulation/graph_core.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function loadGraph(assetName) {
  return new GraphCore(JSON.parse(fs.readFileSync(new URL(`../assets/${assetName}`, import.meta.url), "utf8")));
}

function normalize(bundle, graph) {
  return validateIntentBundle(bundle, graph.getIntentContext()).intents[0];
}

function expectIntent({ graph, text, action, targetId, params }) {
  const intent = normalize(parseTextCommand(text, graph), graph);
  assert(intent.action === action, `${text}: expected action ${action}, got ${intent.action}`);
  assert(intent.target_id === targetId, `${text}: expected target ${targetId}, got ${intent.target_id}`);
  for (const [key, value] of Object.entries(params ?? {})) {
    assert(intent.params[key] === value, `${text}: expected params.${key}=${value}, got ${intent.params[key]}`);
  }
  return { text, ok: true, action, targetId, params: intent.params };
}

function expectError({ graph, text, pattern }) {
  try {
    parseTextCommand(text, graph);
  } catch (error) {
    assert(pattern.test(error.message), `${text}: error '${error.message}' did not match ${pattern}`);
    return { text, ok: true, error: error.message };
  }
  throw new Error(`${text}: expected parsing to fail.`);
}

const crossHub = loadGraph("cross_hub.json");
const manualOffice = loadGraph("manual_office.json");

const results = [
  expectIntent({
    graph: crossHub,
    text: "block north hub door",
    action: "UPDATE_STATUS",
    targetId: "edge_north_hub",
    params: { status: "BLOCKED" },
  }),
  expectIntent({
    graph: crossHub,
    text: "slow west hub door",
    action: "UPDATE_STATUS",
    targetId: "edge_west_hub",
    params: { status: "SLOW" },
  }),
  expectIntent({
    graph: crossHub,
    text: "open north hub door",
    action: "UPDATE_STATUS",
    targetId: "edge_north_hub",
    params: { status: "NORMAL" },
  }),
  expectIntent({
    graph: crossHub,
    text: "spawn 3 archive",
    action: "SPAWN_AGENTS",
    targetId: "room_archive",
    params: { count: 3 },
  }),
  expectIntent({
    graph: manualOffice,
    text: "spawn 4 lab",
    action: "SPAWN_AGENTS",
    targetId: "room_lab",
    params: { count: 4 },
  }),
  expectIntent({
    graph: crossHub,
    text: "pause",
    action: "SYSTEM_CTRL",
    targetId: "GLOBAL",
    params: { command: "PAUSE" },
  }),
  expectIntent({
    graph: crossHub,
    text: "resume",
    action: "SYSTEM_CTRL",
    targetId: "GLOBAL",
    params: { command: "RESUME" },
  }),
  expectIntent({
    graph: crossHub,
    text: "reset",
    action: "SYSTEM_CTRL",
    targetId: "GLOBAL",
    params: { command: "RESET" },
  }),
  expectError({
    graph: crossHub,
    text: "block moon gate",
    pattern: /未识别目标|Unknown|target/i,
  }),
  expectError({
    graph: crossHub,
    text: "block door",
    pattern: /Ambiguous target/i,
  }),
];

fs.mkdirSync(new URL("../evaluation/", import.meta.url), { recursive: true });
fs.writeFileSync(
  new URL("../evaluation/command_validation.json", import.meta.url),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), cases: results }, null, 2)}\n`,
  "utf8",
);

console.log(`Intent validation passed for ${results.length} deterministic cases.`);
