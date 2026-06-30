import { AgentCore } from "./simulation/agent_core.js";
import { GraphCore } from "./simulation/graph_core.js";
import { Renderer } from "./visualization/renderer.js";

const renderer = new Renderer({
  mapHost: document.querySelector("#map-host"),
  statsHost: document.querySelector("#stats"),
  statusHost: document.querySelector("#status-bar"),
});

const state = {
  paused: false,
  submitting: false,
  loadingMap: false,
};

const input = document.querySelector("#command-input");
const form = document.querySelector("#command-form");
const submitButton = form.querySelector("button[type='submit']");
const mapSelect = document.querySelector("#map-select");
const replayButton = document.querySelector("#replay-demo");
const mapTitle = document.querySelector("#map-title");
const mapLead = document.querySelector("#map-lead");
const mapSummary = document.querySelector("#map-summary");
const chipRow = document.querySelector("#example-commands");

let graphCore = null;
let agentCore = null;
let mapEntries = [];

async function readJsonResponse(response, label) {
  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`${label} request failed: ${response.status} ${response.statusText}`);
  }

  if (!contentType.includes("application/json")) {
    const preview = text.slice(0, 120).replace(/\s+/g, " ");
    throw new Error(`${label} returned non-JSON content: ${preview}`);
  }

  try {
    return JSON.parse(text);
  } catch {
    const preview = text.slice(0, 120).replace(/\s+/g, " ");
    throw new Error(`${label} JSON parse failed: ${preview}`);
  }
}

function runtimeEntry() {
  return {
    id: "runtime_current",
    name: "Runtime Current",
    description: "Loads maps/runtime_map.svg and assets/runtime_graph.json from the runtime path.",
    svgPath: "/maps/runtime_map.svg",
    graphPath: "/assets/runtime_graph.json",
    examples: [
      { label: "Pause", command: "pause" },
      { label: "Resume", command: "resume" },
      { label: "Reset", command: "reset" },
    ],
  };
}

async function loadCatalog() {
  const response = await fetch("/assets/demo_catalog.json");
  const catalog = await readJsonResponse(response, "demo_catalog.json");
  return [runtimeEntry(), ...catalog];
}

async function loadMapAssets(entry) {
  const [svgResponse, graphResponse] = await Promise.all([fetch(entry.svgPath), fetch(entry.graphPath)]);

  if (!svgResponse.ok) {
    throw new Error(`Unable to load SVG: ${entry.svgPath}`);
  }
  if (!graphResponse.ok) {
    throw new Error(`Unable to load graph: ${entry.graphPath}`);
  }

  const [svgMarkup, graphData] = await Promise.all([
    svgResponse.text(),
    readJsonResponse(graphResponse, entry.graphPath),
  ]);
  return { svgMarkup, graphData };
}

function renderExampleCommands(entry) {
  chipRow.innerHTML = "";
  for (const example of entry.examples ?? []) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.dataset.command = example.command;
    button.textContent = example.label;
    chipRow.appendChild(button);
  }
}

function renderMapMeta(entry, graphData) {
  mapTitle.textContent = entry.name;
  mapLead.textContent = entry.description ?? "Shared SVG parser, graph router, density field, and queue overlay.";
  const roomCount = graphData.nodes.filter((node) => node.type === "ROOM").length;
  const hallCount = graphData.nodes.filter((node) => node.type === "HALLWAY").length;
  const exitCount = graphData.nodes.filter((node) => node.type === "EXIT").length;
  mapSummary.textContent = `Rooms ${roomCount} | Hallways ${hallCount} | Exits ${exitCount} | Doors ${graphData.edges.length}`;
}

function populateMapSelect(entries) {
  mapSelect.innerHTML = "";
  for (const entry of entries) {
    const option = document.createElement("option");
    option.value = entry.id;
    option.textContent = entry.name;
    mapSelect.appendChild(option);
  }
}

function syncVisualState() {
  if (!graphCore || !agentCore) {
    return;
  }
  renderer.syncDensity(graphCore);
  renderer.syncDoors(graphCore);
  renderer.syncPortalQueues(graphCore);
  renderer.drawAgents(agentCore.agents);
  renderer.updateStats(agentCore.getStats(), graphCore, state.paused);
}

function replayCurrentDemo() {
  if (!graphCore || !agentCore) {
    return;
  }
  graphCore.resetStatuses();
  agentCore.seedDefaultScenario();
  state.paused = false;
  syncVisualState();
  renderer.setStatus("Demo replayed with a fresh agent population.", "success");
}

async function switchMap(mapId) {
  const entry = mapEntries.find((item) => item.id === mapId);
  if (!entry) {
    throw new Error(`Unknown map id: ${mapId}`);
  }

  state.loadingMap = true;
  submitButton.disabled = true;
  mapSelect.disabled = true;
  replayButton.disabled = true;
  renderer.setStatus(`Loading map: ${entry.name}`);

  try {
    const { svgMarkup, graphData } = await loadMapAssets(entry);
    graphCore = new GraphCore(graphData);
    agentCore = new AgentCore(graphCore);
    renderer.mount(svgMarkup);
    graphCore.resetStatuses();
    agentCore.seedDefaultScenario();
    state.paused = false;
    renderExampleCommands(entry);
    renderMapMeta(entry, graphData);
    syncVisualState();
    renderer.setStatus(`Loaded ${entry.name}.`, "success");
    mapSelect.value = entry.id;
  } finally {
    state.loadingMap = false;
    submitButton.disabled = false;
    mapSelect.disabled = false;
    replayButton.disabled = false;
  }
}

async function requestIntents(text) {
  const response = await fetch("/api/intent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      graph: graphCore.getIntentContext(),
    }),
  });

  return readJsonResponse(response, "/api/intent");
}

function applyIntentBundle(bundle) {
  for (const intent of bundle.intents) {
    if (intent.action === "SPAWN_AGENTS") {
      agentCore.spawnAgents(intent.params.count, intent.target_id);
      agentCore.rerouteAll({ force: true });
      renderer.setStatus(`Spawned ${intent.params.count} agents in ${intent.target_id}.`, "success");
      continue;
    }

    if (intent.action === "UPDATE_STATUS") {
      const updated = graphCore.updateTargetStatus(intent.target_id, intent.params.status);
      agentCore.rerouteAll({ force: true });
      renderer.setStatus(
        `Updated ${intent.target_id} -> ${intent.params.status}; affected ${updated.length} edges.`,
        "success",
      );
      continue;
    }

    if (intent.action === "SYSTEM_CTRL") {
      const { command } = intent.params;
      if (command === "RESET") {
        replayCurrentDemo();
      } else if (command === "PAUSE") {
        state.paused = true;
        renderer.setStatus("Simulation paused.");
      } else if (command === "RESUME") {
        state.paused = false;
        renderer.setStatus("Simulation resumed.", "success");
      }
    }
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || state.submitting || state.loadingMap || !graphCore) {
    return;
  }

  state.submitting = true;
  submitButton.disabled = true;
  renderer.setStatus("Requesting intent parsing...");
  try {
    const bundle = await requestIntents(text);
    applyIntentBundle(bundle);
  } catch (error) {
    renderer.setStatus(error.message, "error");
  } finally {
    state.submitting = false;
    submitButton.disabled = false;
  }
  input.value = "";
});

chipRow.addEventListener("click", (event) => {
  const button = event.target.closest("[data-command]");
  if (!button) {
    return;
  }
  input.value = button.dataset.command;
  form.requestSubmit();
});

mapSelect.addEventListener("change", async () => {
  try {
    await switchMap(mapSelect.value);
  } catch (error) {
    renderer.setStatus(error.message, "error");
  }
});

replayButton.addEventListener("click", () => {
  replayCurrentDemo();
});

let previousTimestamp = performance.now();

function loop(timestamp) {
  const dt = Math.min(0.04, (timestamp - previousTimestamp) / 1000);
  previousTimestamp = timestamp;

  if (!agentCore || !graphCore) {
    window.requestAnimationFrame(loop);
    return;
  }

  if (!state.paused) {
    agentCore.update(dt);
  }

  syncVisualState();
  window.requestAnimationFrame(loop);
}

window.requestAnimationFrame(loop);

loadCatalog()
  .then(async (entries) => {
    mapEntries = entries;
    populateMapSelect(entries);
    await switchMap(entries[0].id);
  })
  .catch((error) => {
    renderer.setStatus(error.message, "error");
  });
