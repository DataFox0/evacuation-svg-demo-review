const VALID_ACTIONS = new Set(["SPAWN_AGENTS", "UPDATE_STATUS", "SYSTEM_CTRL"]);
const VALID_STATUSES = new Set(["NORMAL", "SLOW", "BLOCKED"]);
const VALID_COMMANDS = new Set(["RESET", "PAUSE", "RESUME"]);

export function buildWorldContext(graphContext) {
  return {
    nodes: graphContext.nodes.map(({ id, label, type, aliases }) => ({
      id,
      label,
      type,
      aliases,
    })),
    edges: graphContext.edges.map(({ id, label, source, target, status, aliases }) => ({
      id,
      label,
      source,
      target,
      status,
      aliases,
    })),
  };
}

export function buildIntentSystemPrompt(graphContext) {
  const world = buildWorldContext(graphContext);
  return [
    "You are the intent parser for an evacuation simulator.",
    "Return JSON only.",
    'The root object must be {"intents":[...]} with no markdown.',
    'Each intent must use the exact keys: "action", "target_id", "params".',
    "Allowed actions: SPAWN_AGENTS, UPDATE_STATUS, SYSTEM_CTRL.",
    "Allowed statuses: NORMAL, SLOW, BLOCKED.",
    "Allowed system commands: RESET, PAUSE, RESUME.",
    "Use only exact ids from the provided world context.",
    "Mapping rules:",
    "- fire/collapse/block/close => BLOCKED",
    "- smoke/crowd/slow => SLOW",
    "- clear/open/fixed/safe => NORMAL",
    "- if the user refers to a room, edge, hallway, exit, or door fuzzily, map it to the best exact id",
    "- if the user asks to add people, use SPAWN_AGENTS and put count in params.count",
    'Example: {"intents":[{"action":"UPDATE_STATUS","target_id":"room_b","params":{"status":"BLOCKED"}}]}',
    'Example: {"intents":[{"action":"SPAWN_AGENTS","target_id":"room_a","params":{"count":4}}]}',
    "",
    `WORLD_CONTEXT=${JSON.stringify(world)}`,
  ].join("\n");
}

function validTargetIds(graphContext) {
  return new Set([
    ...graphContext.nodes.map((node) => node.id),
    ...graphContext.edges.map((edge) => edge.id),
    "GLOBAL",
  ]);
}

export function validateIntentBundle(bundle, graphContext) {
  if (!bundle || typeof bundle !== "object" || !Array.isArray(bundle.intents)) {
    throw new Error("LLM returned invalid intent root.");
  }

  const targets = validTargetIds(graphContext);
  const intents = bundle.intents.map((intent) => {
    const action = String(intent.action ?? "").toUpperCase();
    const targetId = intent.target_id ?? intent.target ?? intent.targetId;

    if (!VALID_ACTIONS.has(action)) {
      throw new Error(`Invalid action: ${intent.action}`);
    }
    if (!targets.has(targetId)) {
      throw new Error(`Unknown target id: ${targetId}`);
    }

    const params = intent.params ?? {};
    if (action === "SPAWN_AGENTS") {
      const count = Number.parseInt(params.count, 10);
      if (!Number.isFinite(count) || count <= 0) {
        throw new Error("SPAWN_AGENTS requires a positive count.");
      }
      return {
        action: "SPAWN_AGENTS",
        target_id: targetId,
        params: { count },
      };
    }

    if (action === "UPDATE_STATUS") {
      const status = String(params.status ?? "BLOCKED").toUpperCase();
      if (!VALID_STATUSES.has(status)) {
        throw new Error(`Invalid status: ${status}`);
      }
      return {
        action: "UPDATE_STATUS",
        target_id: targetId,
        params: { status },
      };
    }

    const command = String(params.command ?? "").toUpperCase();
    if (!VALID_COMMANDS.has(command)) {
      throw new Error(`Invalid system command: ${command}`);
    }
    return {
      action: "SYSTEM_CTRL",
      target_id: "GLOBAL",
      params: { command },
    };
  });

  return { intents };
}
