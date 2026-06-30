function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1]];
}

function add(a, b) {
  return [a[0] + b[0], a[1] + b[1]];
}

function scale(vector, scalar) {
  return [vector[0] * scalar, vector[1] * scalar];
}

function magnitude(vector) {
  return Math.hypot(vector[0], vector[1]);
}

function normalize(vector) {
  const length = magnitude(vector);
  if (length < 1e-6) {
    return [0, 0];
  }
  return [vector[0] / length, vector[1] / length];
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function bbox(boundary) {
  const xs = boundary.map(([x]) => x);
  const ys = boundary.map(([, y]) => y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

const COLOR_PALETTE = ["#0f7e9b", "#c56e12", "#8a3ffc", "#1d4f91", "#0f6d57", "#b14d3b", "#6851d8"];

function colorForNode(nodeId) {
  let total = 0;
  for (const char of String(nodeId)) {
    total += char.charCodeAt(0);
  }
  return COLOR_PALETTE[total % COLOR_PALETTE.length];
}

export class AgentCore {
  constructor(graphCore) {
    this.graphCore = graphCore;
    this.agents = [];
    this.nextAgentId = 1;
    this.exitNodeId = graphCore.exitNodeId;
    this.simulationSeconds = 0;
    this.routingTick = 0;
    this.edgeFlowBudget = new Map();
    this.INIT_ROUTING_MODE = "static_shortest";
    this.DYNAMIC_ROUTING_DELAY = 0.8;
    this.REROUTE_INTERVAL = 0.35;
    this.ROUTE_COMMIT_SECONDS = 0.55;
    this.DOOR_FLOW_RATE = 1.75;
    this.SEED_MULTIPLIER = 1.35;
  }

  reset() {
    this.agents = [];
    this.nextAgentId = 1;
    this.simulationSeconds = 0;
    this.routingTick = 0;
    this.edgeFlowBudget.clear();
    this.graphCore.updateDynamicState({});
  }

  isDynamicRoutingActive() {
    return this.INIT_ROUTING_MODE === "anticipatory" || this.simulationSeconds >= this.DYNAMIC_ROUTING_DELAY;
  }

  scaleSeedCount(count) {
    return Math.max(1, Math.round(count * this.SEED_MULTIPLIER));
  }

  seedDefaultScenario() {
    this.reset();
    const seedPlan = this.graphCore.metadata?.demo?.seedPlan;
    if (Array.isArray(seedPlan) && seedPlan.length) {
      for (const item of seedPlan) {
        this.spawnAgents(this.scaleSeedCount(item.count), item.nodeId, { deferDemandRouting: true });
      }
      this.initializeSeedRoutes();
      return;
    }

    const roomNodes = this.graphCore
      .getAllNodes()
      .filter((node) => node.type === "ROOM")
      .sort((left, right) => left.id.localeCompare(right.id));

    const seedNodes = roomNodes.length
      ? roomNodes
      : this.graphCore.getAllNodes().filter((node) => node.type === "HALLWAY");

    for (const node of seedNodes) {
      const count = this.scaleSeedCount(Math.max(2, Math.min(8, Math.round((node.capacity ?? 12) * 0.3))));
      this.spawnAgents(count, node.id, { deferDemandRouting: true });
    }
    this.initializeSeedRoutes();
  }

  samplePointInNode(nodeId) {
    const node = this.graphCore.getNode(nodeId);
    const bounds = bbox(node.boundary);
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const candidate = [randomBetween(bounds.minX + 18, bounds.maxX - 18), randomBetween(bounds.minY + 18, bounds.maxY - 18)];
      if (this.graphCore.getNodeAtPoint(candidate) === node.id) {
        return candidate;
      }
    }
    return [...node.pos];
  }

  createAgent(nodeId) {
    return {
      id: `agent_${this.nextAgentId}`,
      originNodeId: nodeId,
      currentNodeId: nodeId,
      previousNodeId: null,
      position: this.samplePointInNode(nodeId),
      velocity: [0, 0],
      radius: 7,
      speed: randomBetween(58, 74),
      waypoints: [],
      pathNodes: [],
      state: "MOVING",
      color: colorForNode(nodeId),
      routeCommitSeconds: 0,
      localDensity: 0,
      waitingAtPortal: false,
    };
  }

  spawnAgents(count, nodeId, { deferDemandRouting = false } = {}) {
    const node = this.graphCore.getNode(nodeId);
    if (!node) {
      return [];
    }

    const createdAgents = [];
    for (let index = 0; index < count; index += 1) {
      const agent = this.createAgent(nodeId);
      this.nextAgentId += 1;
      this.agents.push(agent);
      createdAgents.push(agent);
    }
    if (!deferDemandRouting) {
      this.initializeDemandAwareRoutes({ targetAgents: createdAgents, passes: 3 });
    }
    return createdAgents;
  }

  resolveAgentNode(agent) {
    const containingNodeIds = this.graphCore.getNodeIdsAtPoint(agent.position);
    if (agent.currentNodeId && containingNodeIds.includes(agent.currentNodeId)) {
      return agent.currentNodeId;
    }
    const nextNodeId = agent.waypoints[0]?.nodeAfter;
    if (nextNodeId && containingNodeIds.includes(nextNodeId)) {
      return nextNodeId;
    }
    return containingNodeIds[0] ?? agent.currentNodeId ?? this.graphCore.getNearestNodeId(agent.position);
  }

  buildRoutePath(agent, startNodeId) {
    const directPath = this.graphCore.getPath(startNodeId, this.exitNodeId);
    if (directPath.length < 2 || !agent.previousNodeId || directPath[1] !== agent.previousNodeId) {
      return directPath;
    }

    const reverseEdge = this.graphCore.getEdgeBetween(startNodeId, agent.previousNodeId);
    if (!reverseEdge) {
      return directPath;
    }

    const forwardOnlyPath = this.graphCore.getPath(startNodeId, this.exitNodeId, {
      forbiddenEdgeIds: [reverseEdge.id],
    });
    return forwardOnlyPath.length ? forwardOnlyPath : directPath;
  }

  getActiveAgents({ excludeAgentIds = null } = {}) {
    return this.agents.filter((agent) => {
      if (agent.state === "EVACUATED") {
        return false;
      }
      if (excludeAgentIds?.has(agent.id)) {
        return false;
      }
      return true;
    });
  }

  getProjectedEdgeLoads({ excludeAgentIds = null } = {}) {
    const loads = {};
    for (const agent of this.getActiveAgents({ excludeAgentIds })) {
      if (agent.state === "STALLED" || !agent.waypoints.length) {
        continue;
      }
      const immediate = agent.waypoints[0];
      if (immediate?.edgeId) {
        loads[immediate.edgeId] = (loads[immediate.edgeId] ?? 0) + 1;
      }
      const next = agent.waypoints[1];
      if (next?.edgeId) {
        loads[next.edgeId] = (loads[next.edgeId] ?? 0) + 0.35;
      }
    }
    return loads;
  }

  getProjectedNodeLoads({ excludeAgentIds = null } = {}) {
    const loads = {};
    for (const agent of this.getActiveAgents({ excludeAgentIds })) {
      const currentNodeId = agent.currentNodeId ?? this.resolveAgentNode(agent);
      if (currentNodeId) {
        loads[currentNodeId] = (loads[currentNodeId] ?? 0) + 1;
      }
      const immediate = agent.waypoints[0];
      if (immediate?.nodeAfter) {
        loads[immediate.nodeAfter] = (loads[immediate.nodeAfter] ?? 0) + 0.7;
      }
      const next = agent.waypoints[1];
      if (next?.nodeAfter) {
        loads[next.nodeAfter] = (loads[next.nodeAfter] ?? 0) + 0.3;
      }
    }
    return loads;
  }

  getSeedOrdering(agents) {
    const ordered = [...agents];
    const baseCosts = new Map();
    for (const agent of ordered) {
      const startNodeId = agent.currentNodeId ?? this.resolveAgentNode(agent);
      const path = this.graphCore.getPath(startNodeId, this.exitNodeId);
      baseCosts.set(agent.id, this.graphCore.getPathCost(path));
    }
    ordered.sort((left, right) => {
      const leftCost = baseCosts.get(left.id) ?? Number.POSITIVE_INFINITY;
      const rightCost = baseCosts.get(right.id) ?? Number.POSITIVE_INFINITY;
      return rightCost - leftCost || left.id.localeCompare(right.id);
    });
    return ordered;
  }

  initializeSeedRoutes() {
    if (this.INIT_ROUTING_MODE === "anticipatory") {
      this.initializeDemandAwareRoutes();
      return;
    }
    this.initializeStaticRoutes();
  }

  initializeStaticRoutes({ targetAgents = null } = {}) {
    const targets = targetAgents?.length ? [...targetAgents] : this.getActiveAgents();
    this.graphCore.updateDynamicState({});
    for (const agent of targets) {
      const startNodeId = agent.currentNodeId ?? this.resolveAgentNode(agent);
      this.assignRoute(agent, { startNodeId });
      agent.routeCommitSeconds = Math.min(agent.routeCommitSeconds, this.DYNAMIC_ROUTING_DELAY);
    }
    this.refreshDynamicFlowState(this.getActiveAgents());
  }

  accumulatePathReservation(agent, edgeLoads, nodeLoads) {
    const edgeWeights = [1.2, 0.78, 0.48, 0.28];
    const nodeWeights = [1, 0.72, 0.42, 0.24];
    const currentNodeId = agent.currentNodeId ?? this.resolveAgentNode(agent);
    if (currentNodeId) {
      nodeLoads[currentNodeId] = (nodeLoads[currentNodeId] ?? 0) + 1;
    }

    for (let index = 0; index < agent.pathNodes.length - 1; index += 1) {
      const edge = this.graphCore.getEdgeBetween(agent.pathNodes[index], agent.pathNodes[index + 1]);
      const edgeWeight = edgeWeights[index] ?? 0.18;
      if (edge?.id && edgeWeight > 0) {
        edgeLoads[edge.id] = (edgeLoads[edge.id] ?? 0) + edgeWeight;
      }
    }

    for (let index = 1; index < agent.pathNodes.length; index += 1) {
      const nodeId = agent.pathNodes[index];
      const weight = nodeWeights[index - 1] ?? 0.16;
      if (nodeId && weight > 0) {
        nodeLoads[nodeId] = (nodeLoads[nodeId] ?? 0) + weight;
      }
    }
  }

  initializeDemandAwareRoutes({ targetAgents = null, passes = 4 } = {}) {
    const targets = targetAgents?.length ? [...targetAgents] : this.getActiveAgents();
    if (!targets.length) {
      this.refreshDynamicFlowState(this.getActiveAgents());
      return;
    }

    const targetIds = new Set(targets.map((agent) => agent.id));
    const orderedTargets = this.getSeedOrdering(targets);

    for (let pass = 0; pass < passes; pass += 1) {
      const edgeLoads = this.getProjectedEdgeLoads({ excludeAgentIds: targetIds });
      const nodeLoads = this.getProjectedNodeLoads({ excludeAgentIds: targetIds });

      for (const agent of orderedTargets) {
        const startNodeId = agent.currentNodeId ?? this.resolveAgentNode(agent);
        this.graphCore.updateCongestion(edgeLoads, nodeLoads);
        this.assignRoute(agent, { startNodeId });
        this.accumulatePathReservation(agent, edgeLoads, nodeLoads);
      }
    }

    this.refreshDynamicFlowState(this.getActiveAgents());
  }

  assignRoute(agent, { startNodeId = null } = {}) {
    const routeStartNodeId = startNodeId ?? agent.currentNodeId ?? this.resolveAgentNode(agent);
    agent.currentNodeId = routeStartNodeId;
    const path = this.buildRoutePath(agent, routeStartNodeId);
    if (!path.length) {
      agent.pathNodes = [];
      agent.waypoints = [];
      agent.velocity = [0, 0];
      agent.state = "STALLED";
      agent.routeCommitSeconds = 0;
      return;
    }
    agent.pathNodes = path;
    agent.waypoints = this.graphCore.getPortalWaypoints(path);
    agent.lastRouteCost = this.graphCore.getPathCost(path);
    agent.state = "MOVING";
    agent.routeCommitSeconds = Math.max(agent.routeCommitSeconds ?? 0, this.getRouteCommitDuration(agent));
  }

  rerouteAll({ force = false } = {}) {
    for (const agent of this.agents) {
      if (agent.state === "EVACUATED") {
        continue;
      }
      if (!force && (agent.routeCommitSeconds ?? 0) > 0) {
        continue;
      }
      const currentPathCost = this.graphCore.getPathCost(agent.pathNodes);
      const currentNodeId = agent.currentNodeId ?? this.resolveAgentNode(agent);
      const nextPath = this.buildRoutePath(agent, currentNodeId);
      if (!nextPath.length) {
        this.assignRoute(agent, { startNodeId: currentNodeId });
        continue;
      }
      const nextCost = this.graphCore.getPathCost(nextPath);
      const shouldSwitch =
        force ||
        agent.state === "STALLED" ||
        !agent.pathNodes.length ||
        !Number.isFinite(currentPathCost) ||
        nextCost < currentPathCost * 0.9;
      if (shouldSwitch) {
        this.assignRoute(agent, { startNodeId: currentNodeId });
      }
    }
    this.refreshDynamicFlowState(this.getActiveAgents());
  }

  getEdgeTrafficFactor(agent) {
    if (!this.isDynamicRoutingActive()) {
      return 1;
    }
    const nextWaypoint = agent.waypoints[0];
    if (!nextWaypoint?.edgeId) {
      return 1;
    }
    const edge = this.graphCore.getEdge(nextWaypoint.edgeId);
    if (!edge) {
      return 1;
    }
    const ratio = edge.congestion_ratio ?? 0;
    return Math.max(0.82, 1 / (1 + Math.max(0, ratio - 1) * 0.04));
  }

  getDistanceToWaypoint(agent) {
    const waypoint = agent.waypoints[0];
    if (!waypoint) {
      return Number.POSITIVE_INFINITY;
    }
    return magnitude(subtract(waypoint.point, agent.position));
  }

  getRouteCommitDuration(agent) {
    const distanceToWaypoint = this.getDistanceToWaypoint(agent);
    if (!Number.isFinite(distanceToWaypoint)) {
      return 0;
    }
    return Math.min(8, Math.max(this.ROUTE_COMMIT_SECONDS, distanceToWaypoint / Math.max(28, agent.speed * 0.75) + 0.2));
  }

  buildLocalDensityField(liveAgents) {
    const nodeLoads = {};
    const localPressures = new Map();
    const influenceRadius = 40;

    for (const agent of liveAgents) {
      const nodeId = agent.currentNodeId ?? this.resolveAgentNode(agent);
      agent.currentNodeId = nodeId;
      if (nodeId) {
        nodeLoads[nodeId] = (nodeLoads[nodeId] ?? 0) + 1;
      }
      localPressures.set(agent.id, 0);
    }

    for (let leftIndex = 0; leftIndex < liveAgents.length; leftIndex += 1) {
      const left = liveAgents[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < liveAgents.length; rightIndex += 1) {
        const right = liveAgents[rightIndex];
        const delta = subtract(left.position, right.position);
        const dist = magnitude(delta);
        if (dist >= influenceRadius) {
          continue;
        }
        const pressure = 1 - dist / influenceRadius;
        localPressures.set(left.id, (localPressures.get(left.id) ?? 0) + pressure);
        localPressures.set(right.id, (localPressures.get(right.id) ?? 0) + pressure);
      }
    }

    const projectedNodeLoads = { ...nodeLoads };
    for (const agent of liveAgents) {
      const immediate = agent.waypoints[0];
      if (immediate?.nodeAfter) {
        projectedNodeLoads[immediate.nodeAfter] = (projectedNodeLoads[immediate.nodeAfter] ?? 0) + 0.65;
      }
      const next = agent.waypoints[1];
      if (next?.nodeAfter) {
        projectedNodeLoads[next.nodeAfter] = (projectedNodeLoads[next.nodeAfter] ?? 0) + 0.25;
      }
    }

    return {
      nodeLoads: projectedNodeLoads,
      localPressures,
    };
  }

  buildPortalQueueState(liveAgents) {
    const queues = {};
    for (const agent of liveAgents) {
      if (!agent.waypoints.length || !agent.waypoints[0]?.edgeId) {
        continue;
      }
      const edgeId = agent.waypoints[0].edgeId;
      const distanceToPortal = this.getDistanceToWaypoint(agent);
      const isQueued = agent.waitingAtPortal || distanceToPortal <= 96;
      if (!isQueued) {
        continue;
      }
      queues[edgeId] ??= { queued: 0, waiting: 0 };
      queues[edgeId].queued += 1;
      if (agent.waitingAtPortal) {
        queues[edgeId].waiting += 1;
      }
    }
    return queues;
  }

  refreshDynamicFlowState(liveAgents = this.getActiveAgents()) {
    const edgeLoads = this.getProjectedEdgeLoads();
    const { nodeLoads, localPressures } = this.buildLocalDensityField(liveAgents);
    const edgeQueues = this.buildPortalQueueState(liveAgents);
    this.graphCore.updateDynamicState({ edgeLoads, nodeLoads, edgeQueues });
    for (const agent of liveAgents) {
      agent.localDensity = Number((localPressures.get(agent.id) ?? 0).toFixed(2));
    }
    return { edgeLoads, nodeLoads, edgeQueues, localPressures };
  }

  getNodeDensityFactor(agent) {
    if (!this.isDynamicRoutingActive()) {
      return 1;
    }
    const nodeRatio = this.graphCore.getNodeDensityRatio(agent.currentNodeId);
    return Math.max(0.55, 1 / (1 + Math.max(0, nodeRatio - 0.4) * 0.7));
  }

  getLocalDensityFactor(agent) {
    if (!this.isDynamicRoutingActive()) {
      return 1;
    }
    return Math.max(0.52, 1 / (1 + (agent.localDensity ?? 0) * 0.22));
  }

  replenishDoorBudgets(dtSeconds) {
    for (const edge of this.graphCore.getAllEdges()) {
      const capacity = Math.max(1, edge.capacity ?? 1);
      const current = this.edgeFlowBudget.get(edge.id) ?? capacity;
      const replenished = current + capacity * this.DOOR_FLOW_RATE * dtSeconds;
      this.edgeFlowBudget.set(edge.id, Math.min(capacity * 2.5, replenished));
    }
  }

  consumeDoorBudget(edgeId) {
    const edge = this.graphCore.getEdge(edgeId);
    if (!edge) {
      return true;
    }
    const capacity = Math.max(1, edge.capacity ?? 1);
    const available = this.edgeFlowBudget.get(edgeId) ?? capacity;
    if (available < 1) {
      return false;
    }
    this.edgeFlowBudget.set(edgeId, Math.min(capacity * 2.5, available - 1));
    return true;
  }

  update(dtSeconds) {
    for (const agent of this.agents) {
      agent.routeCommitSeconds = Math.max(0, (agent.routeCommitSeconds ?? 0) - dtSeconds);
    }

    this.simulationSeconds += dtSeconds;
    const liveAgents = this.getActiveAgents();
    this.refreshDynamicFlowState(liveAgents);
    this.replenishDoorBudgets(dtSeconds);
    if (this.isDynamicRoutingActive()) {
      this.routingTick += dtSeconds;
    } else {
      this.routingTick = 0;
    }
    if (this.isDynamicRoutingActive() && this.routingTick >= this.REROUTE_INTERVAL) {
      this.rerouteAll();
      this.routingTick = 0;
    }

    const orderedAgents = liveAgents
      .sort((left, right) => this.getDistanceToWaypoint(left) - this.getDistanceToWaypoint(right));

    for (const agent of orderedAgents) {
      if (agent.state === "STALLED") {
        agent.waitingAtPortal = false;
        continue;
      }

      if (!agent.waypoints.length) {
        agent.waitingAtPortal = false;
        if (agent.currentNodeId === this.exitNodeId) {
          agent.state = "EVACUATED";
        } else {
          this.assignRoute(agent);
        }
        continue;
      }

      const waypoint = agent.waypoints[0];
      const toTarget = subtract(waypoint.point, agent.position);
      const distToTarget = magnitude(toTarget);
      const arrivalThreshold = Math.max(14, agent.speed * dtSeconds * 2);
      agent.waitingAtPortal = false;

      if (distToTarget <= arrivalThreshold) {
        if (waypoint.edgeId && !this.consumeDoorBudget(waypoint.edgeId)) {
          agent.waitingAtPortal = true;
          agent.velocity = [0, 0];
          continue;
        }
        const previousNodeId = agent.currentNodeId;
        agent.position = [...waypoint.point];
        agent.currentNodeId = waypoint.nodeAfter;
        agent.previousNodeId = previousNodeId;
        agent.waypoints.shift();
        while (agent.pathNodes.length > 1 && agent.pathNodes[0] !== agent.currentNodeId) {
          agent.pathNodes.shift();
        }
        agent.velocity = [0, 0];
        agent.routeCommitSeconds = this.getRouteCommitDuration(agent);
        if (!agent.waypoints.length && agent.currentNodeId === this.exitNodeId) {
          agent.state = "EVACUATED";
        }
        continue;
      }

      const desiredDir = normalize(toTarget);
      let separation = [0, 0];

      for (const other of orderedAgents) {
        if (other.id === agent.id || other.state === "EVACUATED") {
          continue;
        }
        const delta = subtract(agent.position, other.position);
        const dist = magnitude(delta);
        const sharesPortal = waypoint.edgeId && waypoint.edgeId === other.waypoints[0]?.edgeId;
        const interactionRadius = sharesPortal ? agent.radius * 1.8 : agent.radius * 2.4;
        if (dist < 0.001 || dist > interactionRadius) {
          continue;
        }
        const strength = (interactionRadius - dist) / interactionRadius;
        const separationWeight = sharesPortal ? 0.16 : 0.45;
        separation = add(separation, scale(normalize(delta), strength * separationWeight));
      }

      let moveDir = normalize(add(desiredDir, separation));
      if (magnitude(moveDir) < 0.001) {
        moveDir = desiredDir;
      }

      const trafficFactor = this.getEdgeTrafficFactor(agent);
      const nodeDensityFactor = this.getNodeDensityFactor(agent);
      const localDensityFactor = this.getLocalDensityFactor(agent);
      const stepSpeed = agent.speed * trafficFactor * nodeDensityFactor * localDensityFactor;
      const preferredStep = scale(moveDir, stepSpeed * dtSeconds);
      const desiredStep = scale(desiredDir, stepSpeed * dtSeconds);
      let candidate = add(agent.position, preferredStep);

      if (!this.graphCore.isWalkablePoint(candidate)) {
        const directCandidate = add(agent.position, desiredStep);
        if (this.graphCore.isWalkablePoint(directCandidate)) {
          candidate = directCandidate;
        } else {
          candidate = this.graphCore.projectPointIntoNodes(
            directCandidate,
            [agent.currentNodeId, waypoint.nodeAfter],
            waypoint.point,
          );
        }
      }

      agent.velocity = subtract(candidate, agent.position);
      agent.position = candidate;
      if (!this.graphCore.nodeContainsPoint(agent.currentNodeId, agent.position)) {
        agent.currentNodeId = this.resolveAgentNode(agent);
      }
    }

    this.refreshDynamicFlowState(this.getActiveAgents());
  }

  getStats() {
    const total = this.agents.length;
    const evacuated = this.agents.filter((agent) => agent.state === "EVACUATED").length;
    const stalled = this.agents.filter((agent) => agent.state === "STALLED").length;
    const congestion = this.graphCore.getCongestionStats();
    const nodeDensity = this.graphCore.getNodeDensityStats();
    const queues = this.graphCore.getQueueStats();
    const hottestEdge = congestion[0] ?? null;
    const hottestNode = nodeDensity[0] ?? null;
    const hottestQueue = queues[0] ?? null;
    return {
      total,
      evacuated,
      active: total - evacuated,
      stalled,
      hottestEdgeId: hottestEdge?.id ?? null,
      hottestEdgeRatio: hottestEdge?.ratio ?? 0,
      hottestNodeId: hottestNode?.id ?? null,
      hottestNodeRatio: hottestNode?.ratio ?? 0,
      hottestQueueEdgeId: hottestQueue?.queued ? hottestQueue.id : null,
      hottestQueueCount: hottestQueue?.queued ?? 0,
    };
  }
}
