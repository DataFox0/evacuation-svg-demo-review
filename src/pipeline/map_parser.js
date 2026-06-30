import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SVG_STANDARD, matchesGroupRole } from "./svg_standard.js";

function parseAttributes(raw) {
  const attributes = {};
  const pattern = /([:\w-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  for (const match of raw.matchAll(pattern)) {
    attributes[match[1]] = match[3] ?? match[4] ?? "";
  }
  return attributes;
}

function parseNumber(value, fallback = 0) {
  const numeric = Number.parseFloat(String(value ?? "").replace(/[^\d.+\-eE]/g, ""));
  return Number.isFinite(numeric) ? numeric : fallback;
}

function normalizeText(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[_\-\s:，。,.!?！？]/g, "");
}

function titleCase(text) {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function humanizeId(id) {
  return titleCase(String(id).replace(/[_-]+/g, " "));
}

function rectBoundary(x, y, width, height) {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ];
}

function parsePoints(rawPoints) {
  const values = String(rawPoints)
    .trim()
    .split(/[\s,]+/)
    .map((token) => Number.parseFloat(token))
    .filter((value) => Number.isFinite(value));

  const points = [];
  for (let index = 0; index < values.length; index += 2) {
    points.push([values[index], values[index + 1]]);
  }
  return points;
}

function parsePathBoundary(rawPath) {
  const tokens = String(rawPath).match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const points = [];
  let index = 0;
  let command = null;
  let current = [0, 0];
  let start = null;

  const readNumber = () => {
    const token = tokens[index];
    index += 1;
    return Number.parseFloat(token);
  };

  while (index < tokens.length) {
    const token = tokens[index];
    if (/^[a-zA-Z]$/.test(token)) {
      command = token;
      index += 1;
    }

    if (!command) {
      throw new Error("Unsupported path: missing command.");
    }

    if (command === "M" || command === "L") {
      current = [readNumber(), readNumber()];
      points.push(current);
      if (!start) {
        start = current;
      }
      if (command === "M") {
        command = "L";
      }
      continue;
    }

    if (command === "m" || command === "l") {
      current = [current[0] + readNumber(), current[1] + readNumber()];
      points.push(current);
      if (!start) {
        start = current;
      }
      if (command === "m") {
        command = "l";
      }
      continue;
    }

    if (command === "H") {
      current = [readNumber(), current[1]];
      points.push(current);
      continue;
    }

    if (command === "h") {
      current = [current[0] + readNumber(), current[1]];
      points.push(current);
      continue;
    }

    if (command === "V") {
      current = [current[0], readNumber()];
      points.push(current);
      continue;
    }

    if (command === "v") {
      current = [current[0], current[1] + readNumber()];
      points.push(current);
      continue;
    }

    if (command === "Z" || command === "z") {
      break;
    }

    throw new Error(`Unsupported path command: ${command}`);
  }

  if (points.length < 3) {
    throw new Error("Path must contain at least three points.");
  }
  return points;
}

function polygonArea(boundary) {
  let total = 0;
  for (let index = 0; index < boundary.length; index += 1) {
    const [x1, y1] = boundary[index];
    const [x2, y2] = boundary[(index + 1) % boundary.length];
    total += x1 * y2 - x2 * y1;
  }
  return Math.abs(total) / 2;
}

function polygonCentroid(boundary) {
  let signedArea = 0;
  let cx = 0;
  let cy = 0;

  for (let index = 0; index < boundary.length; index += 1) {
    const [x1, y1] = boundary[index];
    const [x2, y2] = boundary[(index + 1) % boundary.length];
    const cross = x1 * y2 - x2 * y1;
    signedArea += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }

  if (Math.abs(signedArea) < 1e-6) {
    const avg = boundary.reduce(
      (acc, [x, y]) => {
        acc.x += x;
        acc.y += y;
        return acc;
      },
      { x: 0, y: 0 },
    );
    return [avg.x / boundary.length, avg.y / boundary.length];
  }

  const areaFactor = signedArea * 3;
  return [cx / areaFactor, cy / areaFactor];
}

function distance(a, b) {
  return Number(Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(2));
}

function midpoint(segment) {
  return [(segment[0][0] + segment[1][0]) / 2, (segment[0][1] + segment[1][1]) / 2];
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
  const lengthSquared = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  return dot <= lengthSquared + epsilon;
}

function orientation(a, b, c, epsilon = 1e-6) {
  const value = (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]);
  if (Math.abs(value) <= epsilon) {
    return 0;
  }
  return value > 0 ? 1 : 2;
}

function segmentsIntersect(p1, q1, p2, q2) {
  const o1 = orientation(p1, q1, p2);
  const o2 = orientation(p1, q1, q2);
  const o3 = orientation(p2, q2, p1);
  const o4 = orientation(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) {
    return true;
  }

  if (o1 === 0 && pointOnSegment(p2, p1, q1)) return true;
  if (o2 === 0 && pointOnSegment(q2, p1, q1)) return true;
  if (o3 === 0 && pointOnSegment(p1, p2, q2)) return true;
  if (o4 === 0 && pointOnSegment(q1, p2, q2)) return true;
  return false;
}

function pointInPolygon(point, boundary) {
  let inside = false;
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i, i += 1) {
    const a = boundary[i];
    const b = boundary[j];
    if (pointOnSegment(point, a, b)) {
      return true;
    }
    const intersects =
      a[1] > point[1] !== b[1] > point[1] &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1] || Number.EPSILON) + a[0];
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function lineTouchesPolygon(line, boundary) {
  if (pointInPolygon(midpoint(line), boundary)) {
    return true;
  }
  for (let index = 0; index < boundary.length; index += 1) {
    const start = boundary[index];
    const end = boundary[(index + 1) % boundary.length];
    if (segmentsIntersect(line[0], line[1], start, end)) {
      return true;
    }
  }
  return false;
}

function inferNodeType({ id, className = "", dataType = "" }) {
  const text = `${id} ${className} ${dataType}`.toLowerCase();
  if (/(exit|egress|疏散|出口)/i.test(text)) {
    return "EXIT";
  }
  if (/(hallway|hall|corridor|走廊)/i.test(text)) {
    return "HALLWAY";
  }
  return "ROOM";
}

function buildAliases(id, label, extras = [], type = "ROOM") {
  const aliases = new Set();
  const suffix = String(id).split(/[_-]+/).at(-1);
  aliases.add(id);
  aliases.add(String(id).replace(/[_-]+/g, " "));
  aliases.add(label);
  aliases.add(String(label).toLowerCase());

  if (/^room[_-]/i.test(id)) {
    aliases.add(`room ${suffix}`);
    aliases.add(`${suffix} room`);
    aliases.add(`${String(suffix).toUpperCase()}房间`);
  }

  if (/door/i.test(id) || type === "EDGE") {
    aliases.add(`door ${suffix}`);
    aliases.add(`${String(suffix).toUpperCase()}房门`);
  }

  if (type === "EXIT") {
    aliases.add("exit");
    aliases.add("出口");
    aliases.add("疏散点");
  }

  if (type === "HALLWAY") {
    aliases.add("hallway");
    aliases.add("corridor");
    aliases.add("走廊");
  }

  const extraList = Array.isArray(extras) ? extras : [extras];
  for (const item of extraList.flatMap((part) => String(part).split(/[|,]/))) {
    const value = item.trim();
    if (value) {
      aliases.add(value);
    }
  }

  return [...aliases].filter(Boolean);
}

function parseSvgSize(svgText) {
  const match = svgText.match(/<svg\b([^>]*)>/i);
  if (!match) {
    throw new Error("Invalid SVG: missing <svg> root.");
  }
  const attrs = parseAttributes(match[1]);
  const viewBox = String(attrs.viewBox ?? "").split(/[\s,]+/).map(Number.parseFloat);
  const width = parseNumber(attrs.width, Number.isFinite(viewBox[2]) ? viewBox[2] : 800);
  const height = parseNumber(attrs.height, Number.isFinite(viewBox[3]) ? viewBox[3] : 600);
  return { width, height };
}

function extractGroupContent(svgText, expectedIdPart) {
  const groupPattern = /<g\b([^>]*)>([\s\S]*?)<\/g>/gi;
  for (const match of svgText.matchAll(groupPattern)) {
    const attrs = parseAttributes(match[1]);
    if (matchesGroupRole(attrs.id, expectedIdPart)) {
      return match[2];
    }
  }
  return null;
}

function extractElements(groupContent, allowedTags) {
  const pattern = /<(rect|polygon|line|path)\b([^>]*?)(?:\/>|>(?:[\s\S]*?)<\/\1>)/gi;
  const items = [];
  for (const match of groupContent.matchAll(pattern)) {
    if (!allowedTags.includes(match[1].toLowerCase())) {
      continue;
    }
    items.push({
      tagName: match[1].toLowerCase(),
      attrs: parseAttributes(match[2]),
    });
  }
  return items;
}

function toSpaceNode(element, fallbackIndex) {
  const attrs = element.attrs;
  const id = attrs.id || `space_${fallbackIndex + 1}`;
  let boundary = null;

  if (element.tagName === "rect") {
    boundary = rectBoundary(
      parseNumber(attrs.x),
      parseNumber(attrs.y),
      parseNumber(attrs.width),
      parseNumber(attrs.height),
    );
  } else if (element.tagName === "polygon") {
    boundary = parsePoints(attrs.points);
  } else if (element.tagName === "path") {
    boundary = parsePathBoundary(attrs.d);
  }

  if (!boundary || boundary.length < 3) {
    throw new Error(`Unsupported space geometry for ${id}.`);
  }

  const label = attrs["data-label"] || humanizeId(id);
  const type = inferNodeType({
    id,
    className: attrs.class,
    dataType: attrs["data-type"],
  });
  const area = polygonArea(boundary);
  return {
    id,
    label,
    aliases: buildAliases(id, label, attrs["data-aliases"], type),
    type,
    capacity: Math.max(1, Math.round(area / 1400)),
    boundary,
    pos: polygonCentroid(boundary),
  };
}

function doorSegmentFromRect(attrs) {
  const x = parseNumber(attrs.x);
  const y = parseNumber(attrs.y);
  const width = parseNumber(attrs.width);
  const height = parseNumber(attrs.height);
  if (width >= height) {
    return [
      [x, y + height / 2],
      [x + width, y + height / 2],
    ];
  }
  return [
    [x + width / 2, y],
    [x + width / 2, y + height],
  ];
}

function toDoorDescriptor(element, fallbackIndex) {
  const attrs = element.attrs;
  const id = attrs.id || `door_${fallbackIndex + 1}`;
  let segment = null;

  if (element.tagName === "line") {
    segment = [
      [parseNumber(attrs.x1), parseNumber(attrs.y1)],
      [parseNumber(attrs.x2), parseNumber(attrs.y2)],
    ];
  } else if (element.tagName === "rect") {
    segment = doorSegmentFromRect(attrs);
  }

  if (!segment) {
    throw new Error(`Unsupported door geometry for ${id}.`);
  }

  const label = attrs["data-label"] || humanizeId(id);
  return {
    id,
    label,
    aliases: buildAliases(id, label, attrs["data-aliases"], "EDGE"),
    segment,
  };
}

function buildSyntheticExit(spaceNode, door, knownNodeIds) {
  const center = midpoint(door.segment);
  const direction = [center[0] - spaceNode.pos[0], center[1] - spaceNode.pos[1]];
  const length = Math.hypot(direction[0], direction[1]) || 1;
  const unit = [direction[0] / length, direction[1] / length];
  const exitCenter = [center[0] + unit[0] * 60, center[1] + unit[1] * 60];
  let exitId = `exit_${door.id}`;
  let suffix = 1;
  while (knownNodeIds.has(exitId)) {
    suffix += 1;
    exitId = `exit_${door.id}_${suffix}`;
  }
  return {
    id: exitId,
    label: `Exit ${humanizeId(door.id)}`,
    aliases: buildAliases(exitId, `Exit ${humanizeId(door.id)}`, door.aliases, "EXIT"),
    type: "EXIT",
    capacity: 999,
    boundary: rectBoundary(exitCenter[0] - 26, exitCenter[1] - 26, 52, 52),
    pos: exitCenter,
  };
}

export function parseSvgToGraph(svgText, { sourceName = "inline.svg" } = {}) {
  const metadata = parseSvgSize(svgText);
  const spacesContent = extractGroupContent(svgText, "spaces");
  const doorsContent = extractGroupContent(svgText, "doors");

  if (!spacesContent) {
    throw new Error("SVG parser: missing group with id containing 'spaces'.");
  }
  if (!doorsContent) {
    throw new Error("SVG parser: missing group with id containing 'doors'.");
  }

  const spaceElements = extractElements(spacesContent, SVG_STANDARD.allowedTags.spaces);
  const doorElements = extractElements(doorsContent, SVG_STANDARD.allowedTags.doors);

  const nodes = spaceElements.map((element, index) => toSpaceNode(element, index));
  const nodeIds = new Set(nodes.map((node) => node.id));
  const doors = doorElements.map((element, index) => toDoorDescriptor(element, index));
  const edges = [];

  for (const door of doors) {
    let connectedNodes = nodes.filter((node) => lineTouchesPolygon(door.segment, node.boundary));

    if (connectedNodes.length === 1) {
      const syntheticExit = buildSyntheticExit(connectedNodes[0], door, nodeIds);
      nodes.push(syntheticExit);
      nodeIds.add(syntheticExit.id);
      connectedNodes = [connectedNodes[0], syntheticExit];
    }

    if (connectedNodes.length === 0) {
      throw new Error(`Door ${door.id} does not touch any space.`);
    }
    if (connectedNodes.length > 2) {
      throw new Error(`Door ${door.id} touches more than two spaces.`);
    }

    edges.push({
      id: door.id,
      label: door.label,
      aliases: door.aliases,
      source: connectedNodes[0].id,
      target: connectedNodes[1].id,
      base_weight: distance(connectedNodes[0].pos, connectedNodes[1].pos),
      capacity: Math.max(1, Math.round(distance(...door.segment) / 18)),
      status: "NORMAL",
      width: distance(...door.segment),
      portal_pos: midpoint(door.segment),
      door_points: door.segment,
    });
  }

  return {
    metadata: {
      ...metadata,
      name: path.basename(sourceName, path.extname(sourceName)),
      coordinate_system: "pixels",
      parsed_from: sourceName,
      generated_by: "src/pipeline/map_parser.js",
    },
    nodes,
    edges,
  };
}

export function parseSvgFile(inputPath, outputPath = null) {
  const svgText = fs.readFileSync(inputPath, "utf8");
  const graph = parseSvgToGraph(svgText, { sourceName: inputPath });
  if (outputPath) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, `${JSON.stringify(graph, null, 2)}\n`, "utf8");
  }
  return graph;
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--input") {
      args.input = argv[index + 1];
      index += 1;
    } else if (argv[index] === "--output") {
      args.output = argv[index + 1];
      index += 1;
    }
  }
  return args;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input) {
    console.error("Usage: node src/pipeline/map_parser.js --input maps/map.svg --output assets/graph.json");
    process.exit(1);
  }
  const graph = parseSvgFile(path.resolve(args.input), args.output ? path.resolve(args.output) : null);
  if (!args.output) {
    console.log(JSON.stringify(graph, null, 2));
  } else {
    console.log(`Parsed ${args.input} -> ${args.output}`);
  }
}
