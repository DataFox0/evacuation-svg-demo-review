import { SVG_STANDARD } from "../pipeline/svg_standard.js";

function densityStyle(node) {
  const ratio = Math.max(0, Math.min(1.6, node.density_ratio ?? 0));
  const normalized = Math.min(1, ratio / 1.2);
  const alpha = node.type === "EXIT" ? 0.04 + normalized * 0.12 : 0.03 + normalized * 0.28;
  const hue = 178 - normalized * 162;
  return {
    fill: `hsla(${hue}, 78%, 52%, ${alpha.toFixed(3)})`,
    stroke: `hsla(${hue}, 72%, 34%, ${(0.08 + normalized * 0.2).toFixed(3)})`,
  };
}

export class Renderer {
  constructor({ mapHost, statsHost, statusHost }) {
    this.mapHost = mapHost;
    this.statsHost = statsHost;
    this.statusHost = statusHost;
    this.agentElements = new Map();
    this.densityElements = new Map();
    this.queueElements = new Map();
  }

  mount(svgMarkup) {
    this.mapHost.innerHTML = svgMarkup;
    this.svg = this.mapHost.querySelector("svg");
    this.agentElements = new Map();
    this.densityElements = new Map();
    this.queueElements = new Map();
    this.densityLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    this.densityLayer.setAttribute("id", "layer_density");
    this.densityLayer.setAttribute("pointer-events", "none");
    this.svg.appendChild(this.densityLayer);
    this.queueLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    this.queueLayer.setAttribute("id", "layer_portal_queues");
    this.queueLayer.setAttribute("pointer-events", "none");
    this.svg.appendChild(this.queueLayer);
    this.overlayLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    this.overlayLayer.setAttribute("id", "layer_agents");
    this.overlayLayer.setAttribute("pointer-events", "none");
    this.svg.appendChild(this.overlayLayer);
  }

  syncDoors(graphCore) {
    for (const edge of graphCore.getAllEdges()) {
      const line = this.svg.getElementById(edge.id);
      if (!line) {
        continue;
      }
      line.setAttribute(
        "class",
        `door ${SVG_STANDARD.render.doorStatusClass[edge.status] ?? SVG_STANDARD.render.doorStatusClass.NORMAL}`,
      );
    }
  }

  syncDensity(graphCore) {
    const liveIds = new Set();
    for (const node of graphCore.getAllNodes()) {
      liveIds.add(node.id);
      let polygon = this.densityElements.get(node.id);
      if (!polygon) {
        polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
        polygon.setAttribute("class", "density-field");
        polygon.setAttribute("stroke-width", "2");
        this.densityLayer.appendChild(polygon);
        this.densityElements.set(node.id, polygon);
      }
      polygon.setAttribute("points", node.boundary.map(([x, y]) => `${x},${y}`).join(" "));
      const style = densityStyle(node);
      polygon.setAttribute("fill", style.fill);
      polygon.setAttribute("stroke", style.stroke);
      polygon.setAttribute("opacity", node.density_ratio > 0.02 ? "1" : "0.35");
    }

    for (const [nodeId, element] of this.densityElements.entries()) {
      if (liveIds.has(nodeId)) {
        continue;
      }
      element.remove();
      this.densityElements.delete(nodeId);
    }
  }

  syncPortalQueues(graphCore) {
    const liveIds = new Set();
    for (const edge of graphCore.getAllEdges()) {
      liveIds.add(edge.id);
      let group = this.queueElements.get(edge.id);
      if (!group) {
        group = document.createElementNS("http://www.w3.org/2000/svg", "g");
        const bubble = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        bubble.setAttribute("r", "11");
        bubble.setAttribute("stroke-width", "2");
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("dominant-baseline", "middle");
        text.setAttribute("font-size", "11");
        text.setAttribute("font-family", 'Consolas, "Lucida Console", monospace');
        text.setAttribute("font-weight", "700");
        group.appendChild(bubble);
        group.appendChild(text);
        this.queueLayer.appendChild(group);
        this.queueElements.set(edge.id, group);
      }

      const bubble = group.querySelector("circle");
      const text = group.querySelector("text");
      const queueCount = edge.queue_count ?? 0;
      const queueRatio = Math.max(0, Math.min(1.5, edge.queue_ratio ?? 0));
      const waitingCount = edge.waiting_count ?? 0;
      const x = edge.portal_pos[0] + 14;
      const y = edge.portal_pos[1] - 14;
      group.setAttribute("transform", `translate(${x} ${y})`);
      group.setAttribute("opacity", queueCount > 0 ? "1" : "0");
      const hue = 194 - Math.min(1, queueRatio / 1.1) * 170;
      bubble.setAttribute("fill", `hsla(${hue}, 78%, 52%, 0.82)`);
      bubble.setAttribute("stroke", waitingCount > 0 ? "#6c1f18" : "#17323f");
      text.setAttribute("fill", "#fffaf0");
      text.textContent = String(Math.round(queueCount));
    }

    for (const [edgeId, element] of this.queueElements.entries()) {
      if (liveIds.has(edgeId)) {
        continue;
      }
      element.remove();
      this.queueElements.delete(edgeId);
    }
  }

  drawAgents(agents) {
    const liveIds = new Set();

    for (const agent of agents) {
      liveIds.add(agent.id);
      let circle = this.agentElements.get(agent.id);
      if (!circle) {
        circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        circle.setAttribute("r", String(agent.radius));
        circle.setAttribute("class", "agent-dot");
        circle.setAttribute("fill", agent.color);
        circle.setAttribute("stroke", "#f7f1e7");
        circle.setAttribute("stroke-width", "2");
        this.overlayLayer.appendChild(circle);
        this.agentElements.set(agent.id, circle);
      }
      circle.setAttribute("cx", String(agent.position[0]));
      circle.setAttribute("cy", String(agent.position[1]));
      circle.setAttribute("opacity", agent.state === "EVACUATED" ? "0.25" : "0.95");
    }

    for (const [agentId, element] of this.agentElements.entries()) {
      if (liveIds.has(agentId)) {
        continue;
      }
      element.remove();
      this.agentElements.delete(agentId);
    }
  }

  updateStats(stats, graphCore, paused) {
    const blockedEdges = graphCore.getAllEdges().filter((edge) => edge.status === "BLOCKED").length;
    const slowEdges = graphCore.getAllEdges().filter((edge) => edge.status === "SLOW").length;
    const congestionLabel = stats.hottestEdgeId
      ? `${stats.hottestEdgeId} (${stats.hottestEdgeRatio.toFixed(2)}x)`
      : "none";
    const densityLabel = stats.hottestNodeId
      ? `${stats.hottestNodeId} (${stats.hottestNodeRatio.toFixed(2)}x)`
      : "none";
    const queueLabel = stats.hottestQueueEdgeId
      ? `${stats.hottestQueueEdgeId} (${Math.round(stats.hottestQueueCount)})`
      : "none";
    this.statsHost.innerHTML = `
      <div class="stat-row"><span>Total</span><strong>${stats.total}</strong></div>
      <div class="stat-row"><span>Active</span><strong>${stats.active}</strong></div>
      <div class="stat-row"><span>Evacuated</span><strong>${stats.evacuated}</strong></div>
      <div class="stat-row"><span>Pathless</span><strong>${stats.stalled}</strong></div>
      <div class="stat-row"><span>Blocked Doors</span><strong>${blockedEdges}</strong></div>
      <div class="stat-row"><span>Slow Doors</span><strong>${slowEdges}</strong></div>
      <div class="stat-row"><span>Hot Node</span><strong>${densityLabel}</strong></div>
      <div class="stat-row"><span>Portal Queue</span><strong>${queueLabel}</strong></div>
      <div class="stat-row"><span>Hot Edge</span><strong>${congestionLabel}</strong></div>
      <div class="stat-row"><span>Loop</span><strong>${paused ? "Paused" : "Running"}</strong></div>
    `;
  }

  setStatus(message, kind = "info") {
    this.statusHost.textContent = message;
    this.statusHost.dataset.kind = kind;
  }
}
