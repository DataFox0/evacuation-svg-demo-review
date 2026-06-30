function normalizeText(text) {
  return String(text)
    .toLowerCase()
    .replace(/[_\-\s:，。,.!?！？]/g, "");
}

function pointOnSegment(point, start, end, epsilon = 1e-6) {
  const [px, py] = point;
  const [x1, y1] = start;
  const [x2, y2] = end;
  const cross = (px - x1) * (y2 - y1) - (py - y1) * (x2 - x1);
  if (Math.abs(cross) > epsilon) {
    return false;
  }
  const dot = (px - x1) * (x2 - x1) + (py - y1) * (y2 - y1);
  if (dot < -epsilon) {
    return false;
  }
  const squaredLength = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  return dot <= squaredLength + epsilon;
}

function pointInPolygon(point, boundary) {
  let inside = false;
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i, i += 1) {
    const a = boundary[i];
    const b = boundary[j];
    if (pointOnSegment(point, a, b)) {
      return true;
    }
    const xi = a[0];
    const yi = a[1];
    const xj = b[0];
    const yj = b[1];
    const intersects =
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi || Number.EPSILON) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function boundaryBounds(boundary) {
  const xs = boundary.map(([x]) => x);
  const ys = boundary.map(([, y]) => y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

export class GraphCore {
  constructor(graphData) {
    this.metadata = graphData.metadata;
    this.nodes = new Map(graphData.nodes.map((node) => [node.id, { ...node }]));
    this.originalEdges = graphData.edges.map((edge) => ({ ...edge }));
    this.edges = new Map(graphData.edges.map((edge) => [edge.id, { ...edge }]));
    this.edgeCongestion = new Map();
    this.edgeUtilization = new Map();
    this.edgeQueues = new Map();
    this.nodeCongestion = new Map();
    this.nodeUtilization = new Map();
    this.routingConfig = {
      congestionFactor: 3.2,
      congestionExponent: 2.15,
      densityFactor: 1.1,
      densityExponent: 1.65,
      queueFactor: 1.55,
      queueExponent: 1.8,
    };
    this.exitNodeId =
      graphData.nodes.find((node) => node.type === "EXIT")?.id ?? graphData.nodes[graphData.nodes.length - 1].id;
    this.rebuildAdjacency();
  }

  setRoutingConfig(overrides = {}) {
    this.routingConfig = {
      ...this.routingConfig,
      ...overrides,
    };
    this.rebuildAdjacency();
  }

  rebuildAdjacency() {
    this.adjacency = new Map();
    for (const nodeId of this.nodes.keys()) {
      this.adjacency.set(nodeId, []);
    }
    for (const edge of this.edges.values()) {
      const weight = this.getEffectiveWeight(edge);
      if (!Number.isFinite(weight)) {
        continue;
      }
      this.adjacency.get(edge.source).push({ to: edge.target, weight, edgeId: edge.id });
      this.adjacency.get(edge.target).push({ to: edge.source, weight, edgeId: edge.id });
    }
  }

  getEffectiveWeight(edge) {
    if (edge.status === "BLOCKED") {
      return Number.POSITIVE_INFINITY;
    }
    const statusMultiplier = edge.status === "SLOW" ? 5 : 1;
    const load = this.edgeCongestion.get(edge.id) ?? 0;
    const capacity = Math.max(1, edge.capacity ?? 1);
    const utilization = load / capacity;
    const congestionMultiplier =
      1 + this.routingConfig.congestionFactor * Math.max(0, utilization) ** this.routingConfig.congestionExponent;
    const connectedDensityRatios = [edge.source, edge.target]
      .map((nodeId) => this.nodeUtilization.get(nodeId) ?? 0)
      .filter((_, index) => {
        const nodeId = index === 0 ? edge.source : edge.target;
        return this.getNode(nodeId)?.type !== "EXIT";
      });
    const densityRatio = connectedDensityRatios.length ? Math.max(...connectedDensityRatios) : 0;
    const densityMultiplier =
      1 + this.routingConfig.densityFactor * Math.max(0, densityRatio) ** this.routingConfig.densityExponent;
    const queueInfo = this.edgeQueues.get(edge.id) ?? {};
    const queueRatio = Number(queueInfo.queued ?? 0) / capacity;
    const queueMultiplier =
      1 + this.routingConfig.queueFactor * Math.max(0, queueRatio) ** this.routingConfig.queueExponent;
    this.edgeUtilization.set(edge.id, utilization);
    edge.dynamic_weight = Number(
      (edge.base_weight * statusMultiplier * congestionMultiplier * densityMultiplier * queueMultiplier).toFixed(2),
    );
    edge.congestion_load = Number(load.toFixed(2));
    edge.congestion_ratio = Number(utilization.toFixed(2));
    edge.queue_weight_ratio = Number(queueRatio.toFixed(2));
    return edge.dynamic_weight;
  }

  resetStatuses() {
    for (const sourceEdge of this.originalEdges) {
      this.edges.set(sourceEdge.id, { ...sourceEdge });
    }
    this.edgeCongestion.clear();
    this.edgeUtilization.clear();
    this.edgeQueues.clear();
    this.nodeCongestion.clear();
    this.nodeUtilization.clear();
    for (const node of this.nodes.values()) {
      node.density_load = 0;
      node.density_ratio = 0;
    }
    for (const edge of this.edges.values()) {
      edge.queue_count = 0;
      edge.waiting_count = 0;
      edge.queue_ratio = 0;
    }
    this.rebuildAdjacency();
  }

  getNode(nodeId) {
    return this.nodes.get(nodeId) ?? null;
  }

  getAllNodes() {
    return [...this.nodes.values()];
  }

  getEdge(edgeId) {
    return this.edges.get(edgeId) ?? null;
  }

  getAllEdges() {
    return [...this.edges.values()];
  }

  updateDynamicState({ edgeLoads = {}, nodeLoads = {}, edgeQueues = {} } = {}) {
    this.edgeCongestion.clear();
    for (const [edgeId, load] of Object.entries(edgeLoads)) {
      this.edgeCongestion.set(edgeId, load);
    }
    this.edgeQueues.clear();
    for (const edge of this.edges.values()) {
      const queueInfo = edgeQueues[edge.id] ?? {};
      const queueCount = Number(queueInfo.queued ?? 0);
      const waitingCount = Number(queueInfo.waiting ?? 0);
      const capacity = Math.max(1, edge.capacity ?? 1);
      const ratio = queueCount / capacity;
      this.edgeQueues.set(edge.id, {
        queued: queueCount,
        waiting: waitingCount,
      });
      edge.queue_count = Number(queueCount.toFixed(2));
      edge.waiting_count = Number(waitingCount.toFixed(2));
      edge.queue_ratio = Number(ratio.toFixed(2));
    }
    this.nodeCongestion.clear();
    this.nodeUtilization.clear();
    for (const node of this.nodes.values()) {
      const load = Number(nodeLoads[node.id] ?? 0);
      const capacity = Math.max(1, node.capacity ?? 1);
      const ratio = load / capacity;
      this.nodeCongestion.set(node.id, load);
      this.nodeUtilization.set(node.id, ratio);
      node.density_load = Number(load.toFixed(2));
      node.density_ratio = Number(ratio.toFixed(2));
    }
    this.rebuildAdjacency();
  }

  updateCongestion(edgeLoads = {}, nodeLoads = {}, edgeQueues = {}) {
    this.updateDynamicState({ edgeLoads, nodeLoads, edgeQueues });
  }

  getCongestionStats() {
    const rows = [...this.edges.values()].map((edge) => ({
      id: edge.id,
      load: edge.congestion_load ?? 0,
      ratio: edge.congestion_ratio ?? 0,
      weight: edge.dynamic_weight ?? edge.base_weight,
      capacity: edge.capacity ?? 1,
      status: edge.status,
    }));
    rows.sort((left, right) => right.ratio - left.ratio || right.load - left.load);
    return rows;
  }

  getNodeDensityRatio(nodeId) {
    return this.nodeUtilization.get(nodeId) ?? 0;
  }

  getNodeDensityStats() {
    const rows = [...this.nodes.values()].map((node) => ({
      id: node.id,
      label: node.label,
      type: node.type,
      load: node.density_load ?? 0,
      ratio: node.density_ratio ?? 0,
      capacity: node.capacity ?? 1,
    }));
    rows.sort((left, right) => right.ratio - left.ratio || right.load - left.load);
    return rows;
  }

  getQueueStats() {
    const rows = [...this.edges.values()].map((edge) => ({
      id: edge.id,
      label: edge.label,
      queued: edge.queue_count ?? 0,
      waiting: edge.waiting_count ?? 0,
      ratio: edge.queue_ratio ?? 0,
      capacity: edge.capacity ?? 1,
    }));
    rows.sort((left, right) => right.queued - left.queued || right.waiting - left.waiting);
    return rows;
  }

  getIntentContext() {
    return {
      metadata: this.metadata,
      nodes: [...this.nodes.values()].map((node) => ({
        id: node.id,
        label: node.label,
        type: node.type,
        aliases: node.aliases ?? [],
      })),
      edges: [...this.edges.values()].map((edge) => ({
        id: edge.id,
        label: edge.label,
        source: edge.source,
        target: edge.target,
        status: edge.status,
        aliases: edge.aliases ?? [],
      })),
    };
  }

  getConnectedEdges(nodeId) {
    return [...this.edges.values()].filter((edge) => edge.source === nodeId || edge.target === nodeId);
  }

  getEdgeBetween(sourceId, targetId) {
    return (
      [...this.edges.values()].find(
        (edge) =>
          (edge.source === sourceId && edge.target === targetId) ||
          (edge.source === targetId && edge.target === sourceId),
      ) ?? null
    );
  }

  updateTargetStatus(targetId, status) {
    const updatedEdgeIds = [];
    if (this.edges.has(targetId)) {
      const edge = this.edges.get(targetId);
      edge.status = status;
      updatedEdgeIds.push(edge.id);
    } else if (this.nodes.has(targetId)) {
      for (const edge of this.getConnectedEdges(targetId)) {
        edge.status = status;
        updatedEdgeIds.push(edge.id);
      }
    }
    this.rebuildAdjacency();
    return updatedEdgeIds;
  }

  getPath(startId, goalId, { forbiddenEdgeIds = [] } = {}) {
    if (!this.nodes.has(startId) || !this.nodes.has(goalId)) {
      return [];
    }
    const forbidden = new Set(forbiddenEdgeIds);
    const distances = new Map();
    const previous = new Map();
    const unvisited = new Set(this.nodes.keys());

    for (const nodeId of this.nodes.keys()) {
      distances.set(nodeId, Number.POSITIVE_INFINITY);
    }
    distances.set(startId, 0);

    while (unvisited.size) {
      let current = null;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const nodeId of unvisited) {
        const candidate = distances.get(nodeId);
        if (candidate < bestDistance) {
          bestDistance = candidate;
          current = nodeId;
        }
      }

      if (current === null || !Number.isFinite(bestDistance)) {
        break;
      }

      if (current === goalId) {
        break;
      }

      unvisited.delete(current);

      for (const neighbor of this.adjacency.get(current) ?? []) {
        if (forbidden.has(neighbor.edgeId)) {
          continue;
        }
        if (!unvisited.has(neighbor.to)) {
          continue;
        }
        const alt = distances.get(current) + neighbor.weight;
        if (alt < distances.get(neighbor.to)) {
          distances.set(neighbor.to, alt);
          previous.set(neighbor.to, current);
        }
      }
    }

    if (!previous.has(goalId) && startId !== goalId) {
      return [];
    }

    const path = [goalId];
    let cursor = goalId;
    while (cursor !== startId) {
      cursor = previous.get(cursor);
      if (!cursor) {
        return [];
      }
      path.unshift(cursor);
    }
    return path;
  }

  getPathCost(pathNodeIds) {
    if (!Array.isArray(pathNodeIds) || pathNodeIds.length < 2) {
      return 0;
    }
    let total = 0;
    for (let index = 0; index < pathNodeIds.length - 1; index += 1) {
      const edge = this.getEdgeBetween(pathNodeIds[index], pathNodeIds[index + 1]);
      if (!edge) {
        return Number.POSITIVE_INFINITY;
      }
      total += this.getEffectiveWeight(edge);
    }
    return total;
  }

  getPortalWaypoints(pathNodeIds) {
    const waypoints = [];
    for (let index = 0; index < pathNodeIds.length - 1; index += 1) {
      const currentId = pathNodeIds[index];
      const nextId = pathNodeIds[index + 1];
      const edge = this.getEdgeBetween(currentId, nextId);
      if (!edge) {
        continue;
      }
      waypoints.push({
        type: "PORTAL",
        edgeId: edge.id,
        point: [...edge.portal_pos],
        nodeAfter: nextId,
      });
    }
    const finalNode = this.getNode(pathNodeIds[pathNodeIds.length - 1]);
    if (finalNode) {
      waypoints.push({
        type: "GOAL",
        edgeId: null,
        point: [...finalNode.pos],
        nodeAfter: finalNode.id,
      });
    }
    return waypoints;
  }

  getNodeIdsAtPoint(point) {
    const matches = [];
    for (const node of this.nodes.values()) {
      if (pointInPolygon(point, node.boundary)) {
        matches.push(node.id);
      }
    }
    return matches;
  }

  nodeContainsPoint(nodeId, point) {
    const node = this.getNode(nodeId);
    if (!node) {
      return false;
    }
    return pointInPolygon(point, node.boundary);
  }

  getNodeAtPoint(point) {
    return this.getNodeIdsAtPoint(point)[0] ?? null;
  }

  isWalkablePoint(point) {
    return this.getNodeAtPoint(point) !== null;
  }

  getNearestNodeId(point, allowedNodeIds = null) {
    const candidates = allowedNodeIds
      ? allowedNodeIds.map((nodeId) => this.getNode(nodeId)).filter(Boolean)
      : [...this.nodes.values()];
    let bestNodeId = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const node of candidates) {
      const candidateDistance = distance(point, node.pos);
      if (candidateDistance < bestDistance) {
        bestDistance = candidateDistance;
        bestNodeId = node.id;
      }
    }
    return bestNodeId;
  }

  projectPointIntoNodes(point, candidateNodeIds, attractor) {
    let bestPoint = point;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const nodeId of candidateNodeIds.filter(Boolean)) {
      const node = this.getNode(nodeId);
      if (!node) {
        continue;
      }
      const bounds = boundaryBounds(node.boundary);
      const projected = [
        clamp(point[0], bounds.minX + 2, bounds.maxX - 2),
        clamp(point[1], bounds.minY + 2, bounds.maxY - 2),
      ];
      const score = distance(projected, attractor);
      if (score < bestScore) {
        bestPoint = projected;
        bestScore = score;
      }
    }
    return bestPoint;
  }

  resolveAlias(text, { prefer = "any" } = {}) {
    const normalizedInput = normalizeText(text);
    const candidates = [];
    const pushCandidate = (kind, item, token, scoreBoost = 0) => {
      const normalizedToken = normalizeText(token);
      if (!normalizedToken) {
        return;
      }
      if (normalizedInput.includes(normalizedToken) || normalizedToken.includes(normalizedInput)) {
        candidates.push({
          kind,
          id: item.id,
          token,
          score: normalizedToken.length + scoreBoost,
        });
      }
    };

    if (prefer === "any" || prefer === "node") {
      for (const node of this.nodes.values()) {
        pushCandidate("node", node, node.id, 4);
        pushCandidate("node", node, node.label, 2);
        for (const alias of node.aliases ?? []) {
          pushCandidate("node", node, alias, 6);
        }
      }
    }

    if (prefer === "any" || prefer === "edge") {
      for (const edge of this.edges.values()) {
        pushCandidate("edge", edge, edge.id, 4);
        pushCandidate("edge", edge, edge.label, 2);
        for (const alias of edge.aliases ?? []) {
          pushCandidate("edge", edge, alias, 6);
        }
      }
    }

    candidates.sort((left, right) => right.score - left.score);
    return candidates[0] ?? null;
  }
}
