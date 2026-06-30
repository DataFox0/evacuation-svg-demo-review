import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSvgToGraph } from "./map_parser.js";
import { SVG_STANDARD, canonicalGroupId } from "./svg_standard.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MAP_WIDTH = 760;
const MAP_HEIGHT = 620;

function space(id, label, className, x, y, width, height, aliases) {
  return { id, label, className, x, y, width, height, aliases };
}

function door(id, label, points, aliases) {
  return { id, label, points, aliases };
}

const DEMO_MAPS = [
  {
    id: "three_room_spine",
    name: "Three-Room Spine",
    description: "Three rooms connect to one main corridor and a single evacuation point.",
    title: "Three Rooms + One Evacuation Point",
    hint: "Linear spine: room -> hallway -> exit",
    examples: [
      { label: "Block Door B", command: "block door b" },
      { label: "Slow Door C", command: "slow door c" },
      { label: "Spawn 4 in Room A", command: "spawn 4 room_a" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_a", "Room A", "room", 48, 72, 172, 118, "room a,a room"),
      space("room_b", "Room B", "room", 48, 252, 172, 118, "room b,b room"),
      space("room_c", "Room C", "room", 48, 432, 172, 118, "room c,c room"),
      space("hallway_main", "Hallway", "hallway", 220, 40, 180, 530, "hallway,corridor,main corridor"),
      space("exit_east", "Evacuation Point", "exit", 400, 242, 170, 126, "exit,evacuation point,egress point"),
    ],
    doors: [
      door("edge_room_a_hallway", "Door A", [[220, 110], [220, 152]], "door a,a door,room a door"),
      door("edge_room_b_hallway", "Door B", [[220, 290], [220, 332]], "door b,b door,room b door"),
      door("edge_room_c_hallway", "Door C", [[220, 470], [220, 512]], "door c,c door,room c door"),
      door("edge_hallway_exit", "Exit Door", [[400, 266], [400, 344]], "exit door,main exit"),
    ],
  },
  {
    id: "double_corridor_merge",
    name: "Double Corridor Merge",
    description: "Upper and lower corridors merge into one middle zone before the exit.",
    title: "Double Corridor Merge",
    hint: "Upper and lower corridors merge before the exit",
    examples: [
      { label: "Block Upper Merge Door", command: "block upper merge door" },
      { label: "Slow Lower Merge Door", command: "slow lower merge door" },
      { label: "Spawn 5 in Alpha", command: "spawn 5 room_alpha" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_alpha", "Room Alpha", "room", 40, 70, 150, 110, "alpha room,room alpha"),
      space("room_beta", "Room Beta", "room", 40, 260, 150, 110, "beta room,room beta"),
      space("room_gamma", "Room Gamma", "room", 40, 440, 150, 110, "gamma room,room gamma"),
      space("hallway_upper", "Upper Hallway", "hallway", 190, 40, 150, 180, "upper hallway"),
      space("hallway_lower", "Lower Hallway", "hallway", 190, 240, 150, 330, "lower hallway"),
      space("merge_hallway", "Merge Hall", "hallway", 340, 160, 130, 250, "merge hall,merge hallway"),
      space("exit_east", "Evacuation Point", "exit", 470, 220, 170, 120, "exit,evacuation point"),
    ],
    doors: [
      door("edge_alpha_upper", "Alpha Door", [[190, 100], [190, 150]], "alpha door"),
      door("edge_beta_lower", "Beta Door", [[190, 290], [190, 340]], "beta door"),
      door("edge_gamma_lower", "Gamma Door", [[190, 465], [190, 515]], "gamma door"),
      door("edge_upper_merge", "Upper Merge Door", [[340, 180], [340, 210]], "upper merge door"),
      door("edge_lower_merge", "Lower Merge Door", [[340, 305], [340, 360]], "lower merge door"),
      door("edge_merge_exit", "Exit Door", [[470, 255], [470, 325]], "exit door"),
    ],
  },
  {
    id: "cross_hub",
    name: "Cross Hub",
    description: "Several rooms converge into a cross-shaped central hub before egress.",
    title: "Cross Hub Plan",
    hint: "Rooms converge into a central hub before egress",
    examples: [
      { label: "Block North Hub Door", command: "block north hub door" },
      { label: "Slow West Hub Door", command: "slow west hub door" },
      { label: "Spawn 3 in Archive", command: "spawn 3 room_archive" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_north", "North Room", "room", 230, 50, 170, 120, "north room"),
      space("room_west", "West Room", "room", 40, 220, 150, 120, "west room"),
      space("room_archive", "Archive", "room", 40, 360, 150, 120, "archive room,archive"),
      space("room_south", "South Room", "room", 230, 430, 170, 120, "south room"),
      space("hub_center", "Central Hub", "hallway", 190, 170, 210, 260, "hub,central hub"),
      space("exit_east", "Evacuation Point", "exit", 400, 250, 180, 120, "exit,evacuation point"),
    ],
    doors: [
      door("edge_north_hub", "North Hub Door", [[280, 170], [340, 170]], "north hub door"),
      door("edge_west_hub", "West Hub Door", [[190, 250], [190, 320]], "west hub door"),
      door("edge_archive_hub", "Archive Hub Door", [[190, 385], [190, 420]], "archive hub door"),
      door("edge_south_hub", "South Hub Door", [[280, 430], [340, 430]], "south hub door"),
      door("edge_hub_exit", "Exit Door", [[400, 275], [400, 345]], "exit door"),
    ],
  },
  {
    id: "bottleneck_bypass",
    name: "Bottleneck Bypass",
    description: "The shortest route is narrower; under heavy flow, agents shift to a longer but wider bypass.",
    title: "Bottleneck Bypass",
    hint: "Shortest path competes with a wider detour under congestion",
    seedPlan: [
      { nodeId: "room_orange", count: 8 },
      { nodeId: "room_teal", count: 8 },
      { nodeId: "room_violet", count: 6 },
    ],
    examples: [
      { label: "Increase Congestion", command: "spawn 8 room_orange" },
      { label: "Block Shortcut Lobby Door", command: "block shortcut lobby door" },
      { label: "Slow Exit Door", command: "slow exit door" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_orange", "Orange Room", "room", 40, 70, 140, 100, "orange room"),
      space("room_teal", "Teal Room", "room", 40, 240, 140, 100, "teal room"),
      space("room_violet", "Violet Room", "room", 40, 420, 140, 100, "violet room"),
      space("hub_left", "Left Hub", "hallway", 180, 150, 120, 280, "left hub"),
      space("shortcut_hall", "Shortcut Hall", "hallway", 300, 140, 110, 110, "shortcut hall"),
      space("bypass_lower_a", "Bypass A", "hallway", 300, 300, 110, 120, "bypass a"),
      space("bypass_lower_b", "Bypass B", "hallway", 410, 300, 110, 120, "bypass b"),
      space("lobby_gate", "Exit Lobby", "hallway", 410, 180, 110, 120, "exit lobby"),
      space("exit_east", "Evacuation Point", "exit", 520, 210, 170, 120, "exit,evacuation point"),
    ],
    doors: [
      door("edge_orange_hub", "Orange Door", [[155, 160], [205, 160]], "orange door"),
      door("edge_teal_hub", "Teal Door", [[180, 265], [180, 315]], "teal door"),
      door("edge_violet_hub", "Violet Door", [[155, 425], [205, 425]], "violet door"),
      door("edge_hub_shortcut", "Hub Shortcut Door", [[300, 182], [300, 205]], "hub shortcut door"),
      door("edge_shortcut_lobby", "Shortcut Lobby Door", [[410, 200], [410, 222]], "shortcut lobby door"),
      door("edge_hub_bypass", "Hub Bypass Door", [[300, 340], [300, 392]], "hub bypass door"),
      door("edge_bypass_chain", "Bypass Chain Door", [[410, 340], [410, 392]], "bypass chain door"),
      door("edge_bypass_lobby", "Bypass Lobby Door", [[442, 300], [486, 300]], "bypass lobby door"),
      door("edge_lobby_exit", "Exit Door", [[520, 230], [520, 290]], "exit door"),
    ],
  },
  {
    id: "zigzag_escape",
    name: "Zigzag Escape",
    description: "A zigzag corridor requires repeated portal turns before agents can evacuate.",
    title: "Zigzag Escape",
    hint: "Several portal turns are required before reaching the exit",
    examples: [
      { label: "Block Middle Connector", command: "block middle connector door" },
      { label: "Slow Red Room Door", command: "slow red room door" },
      { label: "Spawn 4 in Green", command: "spawn 4 room_green" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_red", "Red Room", "room", 40, 80, 150, 120, "red room"),
      space("room_blue", "Blue Room", "room", 40, 240, 150, 120, "blue room"),
      space("room_green", "Green Room", "room", 40, 420, 150, 120, "green room"),
      space("hallway_north", "North Hall", "hallway", 190, 40, 150, 230, "north hall"),
      space("hallway_connector", "Middle Connector", "hallway", 340, 220, 120, 180, "middle connector"),
      space("hallway_south", "South Hall", "hallway", 190, 380, 150, 180, "south hall"),
      space("exit_east", "Evacuation Point", "exit", 460, 250, 170, 120, "exit,evacuation point"),
    ],
    doors: [
      door("edge_red_north", "Red Door", [[190, 110], [190, 160]], "red room door,red door"),
      door("edge_blue_north", "Blue Door", [[190, 245], [190, 270]], "blue room door,blue door"),
      door("edge_north_connector", "North Connector Door", [[340, 230], [340, 260]], "north connector door"),
      door("edge_connector_south", "Middle Connector Door", [[340, 385], [340, 398]], "middle connector door"),
      door("edge_green_south", "Green Door", [[190, 450], [190, 505]], "green room door,green door"),
      door("edge_connector_exit", "Exit Door", [[460, 275], [460, 340]], "exit door"),
    ],
  },
  {
    id: "atrium_ring",
    name: "Atrium Ring",
    description: "Three corridor bands compete between a narrow center cut and two wider ring detours.",
    title: "Atrium Ring",
    hint: "Shortest center cut is narrow; upper and lower rings stay viable under load",
    seedPlan: [
      { nodeId: "room_nw", count: 6 },
      { nodeId: "room_mid", count: 6 },
      { nodeId: "room_sw", count: 6 },
    ],
    examples: [
      { label: "Block Center Cut", command: "block center cut door" },
      { label: "Slow North Ring", command: "slow north ring door" },
      { label: "Spawn West", command: "spawn 4 room_mid" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_nw", "Northwest Room", "room", 40, 60, 120, 100, "northwest room,nw room"),
      space("room_mid", "Midwest Room", "room", 40, 230, 120, 100, "midwest room,mid room"),
      space("room_sw", "Southwest Room", "room", 40, 400, 120, 100, "southwest room,sw room"),
      space("west_lobby", "West Lobby", "hallway", 160, 110, 110, 360, "west lobby,west hall"),
      space("north_ring", "North Ring", "hallway", 270, 60, 130, 130, "north ring,upper ring"),
      space("center_cut", "Center Cut", "hallway", 270, 230, 130, 100, "center cut,short cut"),
      space("south_ring", "South Ring", "hallway", 270, 390, 130, 130, "south ring,lower ring"),
      space("east_spine", "East Spine", "hallway", 400, 120, 120, 340, "east spine,east hall"),
      space("exit_buffer", "Exit Buffer", "hallway", 520, 220, 90, 140, "exit buffer,buffer hall"),
      space("exit_east", "Evacuation Point", "exit", 610, 220, 110, 140, "exit,evacuation point"),
    ],
    doors: [
      door("edge_nw_west", "Northwest Door", [[160, 110], [160, 135]], "northwest door,nw door"),
      door("edge_mid_west", "Midwest Door", [[160, 260], [160, 300]], "midwest door,mid door"),
      door("edge_sw_west", "Southwest Door", [[160, 430], [160, 465]], "southwest door,sw door"),
      door("edge_west_north", "North Ring Door", [[270, 135], [270, 170]], "north ring door,upper ring door"),
      door("edge_west_center", "Center Cut Door", [[270, 265], [270, 280]], "center cut door,short cut door"),
      door("edge_west_south", "South Ring Door", [[270, 425], [270, 460]], "south ring door,lower ring door"),
      door("edge_north_east", "North East Door", [[400, 135], [400, 170]], "north east door"),
      door("edge_center_east", "Center East Door", [[400, 260], [400, 280]], "center east door"),
      door("edge_south_east", "South East Door", [[400, 425], [400, 460]], "south east door"),
      door("edge_spine_buffer", "Buffer Door", [[520, 260], [520, 320]], "buffer door"),
      door("edge_buffer_exit", "Exit Door", [[610, 260], [610, 320]], "exit door"),
    ],
  },
  {
    id: "braided_detour",
    name: "Braided Detour",
    description: "Upper and lower lanes can cross through a central braid before the final gate.",
    title: "Braided Detour",
    hint: "Two main corridors plus a vertical braid create several viable reroute patterns",
    seedPlan: [
      { nodeId: "room_cyan", count: 5 },
      { nodeId: "room_amber", count: 4 },
      { nodeId: "room_olive", count: 5 },
      { nodeId: "room_slate", count: 4 },
    ],
    examples: [
      { label: "Block Upper Lane", command: "block upper lane door" },
      { label: "Slow Center Gate", command: "slow center gate door" },
      { label: "Spawn Cyan", command: "spawn 3 room_cyan" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_cyan", "Cyan Room", "room", 40, 60, 120, 90, "cyan room"),
      space("room_amber", "Amber Room", "room", 40, 180, 120, 90, "amber room"),
      space("room_olive", "Olive Room", "room", 40, 320, 120, 90, "olive room"),
      space("room_slate", "Slate Room", "room", 40, 460, 120, 90, "slate room"),
      space("west_hub", "West Hub", "hallway", 160, 50, 100, 510, "west hub"),
      space("upper_lane_a", "Upper Lane A", "hallway", 260, 60, 100, 110, "upper lane a"),
      space("upper_lane_b", "Upper Lane B", "hallway", 360, 60, 100, 110, "upper lane b"),
      space("vertical_link", "Vertical Link", "hallway", 360, 170, 100, 210, "vertical link,braid"),
      space("lower_lane_b", "Lower Lane B", "hallway", 360, 380, 100, 120, "lower lane b"),
      space("lower_lane_a", "Lower Lane A", "hallway", 260, 380, 100, 120, "lower lane a"),
      space("center_gate", "Center Gate", "hallway", 460, 140, 100, 280, "center gate,final gate"),
      space("exit_east", "Evacuation Point", "exit", 560, 220, 150, 120, "exit,evacuation point"),
    ],
    doors: [
      door("edge_cyan_hub", "Cyan Door", [[160, 90], [160, 120]], "cyan door"),
      door("edge_amber_hub", "Amber Door", [[160, 210], [160, 240]], "amber door"),
      door("edge_olive_hub", "Olive Door", [[160, 350], [160, 380]], "olive door"),
      door("edge_slate_hub", "Slate Door", [[160, 490], [160, 520]], "slate door"),
      door("edge_hub_upper_a", "Upper Lane Door", [[260, 90], [260, 120]], "upper lane door"),
      door("edge_upper_chain", "Upper Chain Door", [[360, 90], [360, 120]], "upper chain door"),
      door("edge_hub_lower_a", "Lower Lane Door", [[260, 420], [260, 455]], "lower lane door"),
      door("edge_lower_chain", "Lower Chain Door", [[360, 420], [360, 455]], "lower chain door"),
      door("edge_upper_braid", "Upper Braid Door", [[395, 170], [425, 170]], "upper braid door"),
      door("edge_braid_lower", "Lower Braid Door", [[395, 380], [425, 380]], "lower braid door"),
      door("edge_upper_gate", "Upper Gate Door", [[460, 135], [460, 165]], "upper gate door"),
      door("edge_braid_gate", "Center Gate Door", [[460, 245], [460, 305]], "center gate door"),
      door("edge_lower_gate", "Lower Gate Door", [[460, 395], [460, 420]], "lower gate door"),
      door("edge_gate_exit", "Exit Door", [[560, 250], [560, 310]], "exit door"),
    ],
  },
  {
    id: "asymmetric_cascade",
    name: "Asymmetric Cascade",
    description: "An irregular network with a narrow center pinch, an upper gallery, and a longer lower service bypass.",
    title: "Asymmetric Cascade",
    hint: "Non-symmetric topology emphasizes autonomous route choice under changing local congestion",
    seedPlan: [
      { nodeId: "room_archive", count: 6 },
      { nodeId: "room_design", count: 5 },
      { nodeId: "room_ops", count: 7 },
      { nodeId: "room_studio", count: 4 },
      { nodeId: "room_lab", count: 5 },
    ],
    examples: [
      { label: "Block Center Pinch", command: "block center pinch door" },
      { label: "Slow Loading Link", command: "slow loading atrium door" },
      { label: "Spawn Ops", command: "spawn 4 room_ops" },
      { label: "Reset", command: "reset" },
    ],
    spaces: [
      space("room_archive", "Archive", "room", 36, 52, 118, 92, "archive room,archive"),
      space("room_design", "Design", "room", 36, 195, 118, 102, "design room,design"),
      space("room_ops", "Operations", "room", 36, 430, 118, 102, "operations room,ops room"),
      space("west_spine", "West Spine", "hallway", 154, 72, 108, 470, "west spine,main west hall"),
      space("north_gallery", "North Gallery", "hallway", 262, 60, 130, 92, "north gallery,upper gallery"),
      space("upper_ramp", "Upper Ramp", "hallway", 392, 44, 100, 126, "upper ramp,ramp"),
      space("pinch_bridge", "Center Pinch", "hallway", 262, 220, 110, 70, "center pinch,pinch bridge"),
      space("side_court", "Side Court", "hallway", 372, 190, 120, 120, "side court,court"),
      space("service_drop", "Service Drop", "hallway", 340, 310, 80, 130, "service drop,drop shaft"),
      space("south_loop", "South Loop", "hallway", 180, 440, 160, 92, "south loop,lower loop"),
      space("loading_lane", "Loading Lane", "hallway", 420, 400, 150, 120, "loading lane,service lane"),
      space("room_studio", "Studio", "room", 492, 20, 150, 90, "studio room,studio"),
      space("room_lab", "Lab", "room", 570, 430, 130, 90, "lab room,lab"),
      space("east_atrium", "East Atrium", "hallway", 492, 150, 138, 260, "east atrium,atrium"),
      space("exit_east", "Evacuation Point", "exit", 630, 230, 90, 120, "exit,evacuation point"),
    ],
    doors: [
      door("edge_archive_spine", "Archive Door", [[154, 86], [154, 116]], "archive door"),
      door("edge_design_spine", "Design Door", [[154, 228], [154, 264]], "design door"),
      door("edge_ops_spine", "Operations Door", [[154, 462], [154, 500]], "operations door,ops door"),
      door("edge_studio_ramp", "Studio Door", [[492, 62], [492, 96]], "studio door"),
      door("edge_lab_loading", "Lab Door", [[570, 450], [570, 490]], "lab door"),
      door("edge_spine_north", "Spine North Door", [[262, 92], [262, 126]], "spine north door"),
      door("edge_spine_pinch", "Center Pinch Door", [[262, 238], [262, 252]], "center pinch door,pinch door"),
      door("edge_spine_south", "Spine South Door", [[262, 460], [262, 500]], "spine south door"),
      door("edge_north_ramp", "North Ramp Door", [[392, 88], [392, 120]], "north ramp door"),
      door("edge_ramp_atrium", "Ramp Atrium Door", [[492, 150], [492, 180]], "ramp atrium door"),
      door("edge_pinch_side", "Pinch Side Door", [[372, 236], [372, 254]], "pinch side door"),
      door("edge_side_atrium", "Side Atrium Door", [[492, 228], [492, 278]], "side atrium door"),
      door("edge_side_drop", "Side Drop Door", [[380, 310], [412, 310]], "side drop door"),
      door("edge_drop_loading", "Drop Loading Door", [[420, 406], [420, 434]], "drop loading door"),
      door("edge_loading_atrium", "Loading Atrium Door", [[520, 400], [548, 400]], "loading atrium door"),
      door("edge_atrium_exit", "Exit Door", [[630, 250], [630, 320]], "exit door"),
    ],
  },
];

function ensureDir(target) {
  fs.mkdirSync(target, { recursive: true });
}

function writeFile(relativePath, content) {
  const target = path.join(ROOT, relativePath);
  ensureDir(path.dirname(target));
  fs.writeFileSync(target, content, "utf8");
}

function rectElement(item) {
  return `    <rect id="${item.id}" class="space ${item.className}" ${SVG_STANDARD.dataAttributes.label}="${item.label}" ${SVG_STANDARD.dataAttributes.aliases}="${item.aliases}" x="${item.x}" y="${item.y}" width="${item.width}" height="${item.height}" rx="12" ry="12" />`;
}

function lineElement(item) {
  const [[x1, y1], [x2, y2]] = item.points;
  return `    <line id="${item.id}" class="door normal" ${SVG_STANDARD.dataAttributes.label}="${item.label}" ${SVG_STANDARD.dataAttributes.aliases}="${item.aliases}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`;
}

function labelElement(item) {
  const x = item.x + item.width / 2;
  const y = item.y + item.height / 2;
  return `    <text class="space-label" x="${x}" y="${y}">${item.label}</text>`;
}

function buildSvg(mapSpec) {
  const spaces = mapSpec.spaces.map(rectElement).join("\n");
  const labels = mapSpec.spaces.map(labelElement).join("\n");
  const doors = mapSpec.doors.map(lineElement).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${MAP_WIDTH}" height="${MAP_HEIGHT}" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>
      .bg { fill: #f4efe6; }
      .room { fill: #dfe7ee; stroke: #263746; stroke-width: 4; }
      .hallway { fill: #efe4c8; stroke: #263746; stroke-width: 4; }
      .exit { fill: #ccead3; stroke: #1b5e3f; stroke-width: 4; }
      .door { stroke-width: 10; stroke-linecap: round; }
      .door.normal { stroke: #2d7a54; }
      .door.slow { stroke: #c58a24; }
      .door.blocked { stroke: #b64034; }
      .space-label {
        fill: #18232c;
        font-size: 18px;
        font-family: Bahnschrift, "Trebuchet MS", "Segoe UI", sans-serif;
        font-weight: 700;
        text-anchor: middle;
        dominant-baseline: middle;
      }
      .title {
        fill: #18232c;
        font-size: 22px;
        font-family: Bahnschrift, "Trebuchet MS", "Segoe UI", sans-serif;
        font-weight: 800;
      }
      .hint {
        fill: #4d5a63;
        font-size: 13px;
        font-family: Consolas, "Lucida Console", monospace;
      }
    </style>
  </defs>

  <rect class="bg" x="0" y="0" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" rx="24" ry="24" />

  <g id="${canonicalGroupId("spaces")}">
${spaces}
  </g>

  <g id="${canonicalGroupId("doors")}">
${doors}
  </g>

  <g id="layer_labels">
    <text class="title" x="40" y="28">${mapSpec.title}</text>
    <text class="hint" x="40" y="50">${mapSpec.hint}</text>
${labels}
  </g>
</svg>
`;
}

function buildGeneratedModule(catalog, defaultGraph, defaultSvg) {
  return `export const demoCatalog = ${JSON.stringify(catalog, null, 2)};

export const graphData = ${JSON.stringify(defaultGraph, null, 2)};

export const svgMarkup = ${JSON.stringify(defaultSvg)};
`;
}

const catalog = [];
let defaultGraph = null;
let defaultSvg = null;

for (const [index, mapSpec] of DEMO_MAPS.entries()) {
  const svgPath = `maps/${mapSpec.id}.svg`;
  const graphPath = `assets/${mapSpec.id}.json`;
  const svgMarkup = buildSvg(mapSpec);
  const graph = parseSvgToGraph(svgMarkup, { sourceName: svgPath });
  graph.metadata.demo = {
    id: mapSpec.id,
    name: mapSpec.name,
    description: mapSpec.description,
    examples: mapSpec.examples,
    seedPlan: mapSpec.seedPlan ?? null,
  };

  writeFile(svgPath, svgMarkup);
  writeFile(graphPath, `${JSON.stringify(graph, null, 2)}\n`);

  if (index === 0) {
    defaultGraph = graph;
    defaultSvg = svgMarkup;
    writeFile("maps/basic_floor.svg", svgMarkup);
    writeFile("maps/runtime_map.svg", svgMarkup);
    writeFile("assets/graph.json", `${JSON.stringify(graph, null, 2)}\n`);
    writeFile("assets/runtime_graph.json", `${JSON.stringify(graph, null, 2)}\n`);
  }

  catalog.push({
    id: mapSpec.id,
    name: mapSpec.name,
    description: mapSpec.description,
    svgPath: `/${svgPath}`,
    graphPath: `/${graphPath}`,
    examples: mapSpec.examples,
  });
}

const manualOfficePath = "maps/manual_office.svg";
const manualOfficeSvg = fs.readFileSync(path.join(ROOT, manualOfficePath), "utf8");
const manualOfficeGraph = parseSvgToGraph(manualOfficeSvg, { sourceName: manualOfficePath });
manualOfficeGraph.metadata.demo = {
  id: "manual_office",
  name: "Manual Office",
  description: "A hand-authored office layout used to test the same standardized SVG contract outside the generator.",
  examples: [
    { label: "Block Main Exit Door", command: "block main exit door" },
    { label: "Slow East Link Door", command: "slow east link door" },
    { label: "Spawn 4 in Lab", command: "spawn 4 lab" },
    { label: "Reset", command: "reset" },
  ],
  seedPlan: null,
};
writeFile("assets/manual_office.json", `${JSON.stringify(manualOfficeGraph, null, 2)}\n`);
catalog.push({
  id: "manual_office",
  name: "Manual Office",
  description: "A hand-authored office layout used to test the same standardized SVG contract outside the generator.",
  svgPath: `/${manualOfficePath}`,
  graphPath: "/assets/manual_office.json",
  examples: manualOfficeGraph.metadata.demo.examples,
  authored: "manual",
});

writeFile("assets/demo_catalog.json", `${JSON.stringify(catalog, null, 2)}\n`);
writeFile("src/generated/demo_assets.js", buildGeneratedModule(catalog, defaultGraph, defaultSvg));

console.log("Generated demo asset catalog:");
for (const item of catalog) {
  console.log(`- ${item.id}`);
}
console.log("- maps/runtime_map.svg");
console.log("- assets/runtime_graph.json");
console.log("- assets/demo_catalog.json");
