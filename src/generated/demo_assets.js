export const demoCatalog = [
  {
    "id": "three_room_spine",
    "name": "Three-Room Spine",
    "description": "Three rooms connect to one main corridor and a single evacuation point.",
    "svgPath": "/maps/three_room_spine.svg",
    "graphPath": "/assets/three_room_spine.json",
    "examples": [
      {
        "label": "Block Door B",
        "command": "block door b"
      },
      {
        "label": "Slow Door C",
        "command": "slow door c"
      },
      {
        "label": "Spawn 4 in Room A",
        "command": "spawn 4 room_a"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "double_corridor_merge",
    "name": "Double Corridor Merge",
    "description": "Upper and lower corridors merge into one middle zone before the exit.",
    "svgPath": "/maps/double_corridor_merge.svg",
    "graphPath": "/assets/double_corridor_merge.json",
    "examples": [
      {
        "label": "Block Upper Merge Door",
        "command": "block upper merge door"
      },
      {
        "label": "Slow Lower Merge Door",
        "command": "slow lower merge door"
      },
      {
        "label": "Spawn 5 in Alpha",
        "command": "spawn 5 room_alpha"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "cross_hub",
    "name": "Cross Hub",
    "description": "Several rooms converge into a cross-shaped central hub before egress.",
    "svgPath": "/maps/cross_hub.svg",
    "graphPath": "/assets/cross_hub.json",
    "examples": [
      {
        "label": "Block North Hub Door",
        "command": "block north hub door"
      },
      {
        "label": "Slow West Hub Door",
        "command": "slow west hub door"
      },
      {
        "label": "Spawn 3 in Archive",
        "command": "spawn 3 room_archive"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "bottleneck_bypass",
    "name": "Bottleneck Bypass",
    "description": "The shortest route is narrower; under heavy flow, agents shift to a longer but wider bypass.",
    "svgPath": "/maps/bottleneck_bypass.svg",
    "graphPath": "/assets/bottleneck_bypass.json",
    "examples": [
      {
        "label": "Increase Congestion",
        "command": "spawn 8 room_orange"
      },
      {
        "label": "Block Shortcut Lobby Door",
        "command": "block shortcut lobby door"
      },
      {
        "label": "Slow Exit Door",
        "command": "slow exit door"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "zigzag_escape",
    "name": "Zigzag Escape",
    "description": "A zigzag corridor requires repeated portal turns before agents can evacuate.",
    "svgPath": "/maps/zigzag_escape.svg",
    "graphPath": "/assets/zigzag_escape.json",
    "examples": [
      {
        "label": "Block Middle Connector",
        "command": "block middle connector door"
      },
      {
        "label": "Slow Red Room Door",
        "command": "slow red room door"
      },
      {
        "label": "Spawn 4 in Green",
        "command": "spawn 4 room_green"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "atrium_ring",
    "name": "Atrium Ring",
    "description": "Three corridor bands compete between a narrow center cut and two wider ring detours.",
    "svgPath": "/maps/atrium_ring.svg",
    "graphPath": "/assets/atrium_ring.json",
    "examples": [
      {
        "label": "Block Center Cut",
        "command": "block center cut door"
      },
      {
        "label": "Slow North Ring",
        "command": "slow north ring door"
      },
      {
        "label": "Spawn West",
        "command": "spawn 4 room_mid"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "braided_detour",
    "name": "Braided Detour",
    "description": "Upper and lower lanes can cross through a central braid before the final gate.",
    "svgPath": "/maps/braided_detour.svg",
    "graphPath": "/assets/braided_detour.json",
    "examples": [
      {
        "label": "Block Upper Lane",
        "command": "block upper lane door"
      },
      {
        "label": "Slow Center Gate",
        "command": "slow center gate door"
      },
      {
        "label": "Spawn Cyan",
        "command": "spawn 3 room_cyan"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "asymmetric_cascade",
    "name": "Asymmetric Cascade",
    "description": "An irregular network with a narrow center pinch, an upper gallery, and a longer lower service bypass.",
    "svgPath": "/maps/asymmetric_cascade.svg",
    "graphPath": "/assets/asymmetric_cascade.json",
    "examples": [
      {
        "label": "Block Center Pinch",
        "command": "block center pinch door"
      },
      {
        "label": "Slow Loading Link",
        "command": "slow loading atrium door"
      },
      {
        "label": "Spawn Ops",
        "command": "spawn 4 room_ops"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ]
  },
  {
    "id": "manual_office",
    "name": "Manual Office",
    "description": "A hand-authored office layout used to test the same standardized SVG contract outside the generator.",
    "svgPath": "/maps/manual_office.svg",
    "graphPath": "/assets/manual_office.json",
    "examples": [
      {
        "label": "Block Main Exit Door",
        "command": "block main exit door"
      },
      {
        "label": "Slow East Link Door",
        "command": "slow east link door"
      },
      {
        "label": "Spawn 4 in Lab",
        "command": "spawn 4 lab"
      },
      {
        "label": "Reset",
        "command": "reset"
      }
    ],
    "authored": "manual"
  }
];

export const graphData = {
  "metadata": {
    "width": 760,
    "height": 620,
    "name": "three_room_spine",
    "coordinate_system": "pixels",
    "parsed_from": "maps/three_room_spine.svg",
    "generated_by": "src/pipeline/map_parser.js",
    "demo": {
      "id": "three_room_spine",
      "name": "Three-Room Spine",
      "description": "Three rooms connect to one main corridor and a single evacuation point.",
      "examples": [
        {
          "label": "Block Door B",
          "command": "block door b"
        },
        {
          "label": "Slow Door C",
          "command": "slow door c"
        },
        {
          "label": "Spawn 4 in Room A",
          "command": "spawn 4 room_a"
        },
        {
          "label": "Reset",
          "command": "reset"
        }
      ],
      "seedPlan": null
    }
  },
  "nodes": [
    {
      "id": "room_a",
      "label": "Room A",
      "aliases": [
        "room_a",
        "room a",
        "Room A",
        "a room",
        "A房间"
      ],
      "type": "ROOM",
      "capacity": 14,
      "boundary": [
        [
          48,
          72
        ],
        [
          220,
          72
        ],
        [
          220,
          190
        ],
        [
          48,
          190
        ]
      ],
      "pos": [
        134,
        131
      ]
    },
    {
      "id": "room_b",
      "label": "Room B",
      "aliases": [
        "room_b",
        "room b",
        "Room B",
        "b room",
        "B房间"
      ],
      "type": "ROOM",
      "capacity": 14,
      "boundary": [
        [
          48,
          252
        ],
        [
          220,
          252
        ],
        [
          220,
          370
        ],
        [
          48,
          370
        ]
      ],
      "pos": [
        134,
        311
      ]
    },
    {
      "id": "room_c",
      "label": "Room C",
      "aliases": [
        "room_c",
        "room c",
        "Room C",
        "c room",
        "C房间"
      ],
      "type": "ROOM",
      "capacity": 14,
      "boundary": [
        [
          48,
          432
        ],
        [
          220,
          432
        ],
        [
          220,
          550
        ],
        [
          48,
          550
        ]
      ],
      "pos": [
        134,
        491
      ]
    },
    {
      "id": "hallway_main",
      "label": "Hallway",
      "aliases": [
        "hallway_main",
        "hallway main",
        "Hallway",
        "hallway",
        "corridor",
        "走廊",
        "main corridor"
      ],
      "type": "HALLWAY",
      "capacity": 68,
      "boundary": [
        [
          220,
          40
        ],
        [
          400,
          40
        ],
        [
          400,
          570
        ],
        [
          220,
          570
        ]
      ],
      "pos": [
        310,
        305
      ]
    },
    {
      "id": "exit_east",
      "label": "Evacuation Point",
      "aliases": [
        "exit_east",
        "exit east",
        "Evacuation Point",
        "evacuation point",
        "exit",
        "出口",
        "疏散点",
        "egress point"
      ],
      "type": "EXIT",
      "capacity": 15,
      "boundary": [
        [
          400,
          242
        ],
        [
          570,
          242
        ],
        [
          570,
          368
        ],
        [
          400,
          368
        ]
      ],
      "pos": [
        485,
        305
      ]
    }
  ],
  "edges": [
    {
      "id": "edge_room_a_hallway",
      "label": "Door A",
      "aliases": [
        "edge_room_a_hallway",
        "edge room a hallway",
        "Door A",
        "door a",
        "door hallway",
        "HALLWAY房门",
        "a door",
        "room a door"
      ],
      "source": "room_a",
      "target": "hallway_main",
      "base_weight": 247.49,
      "capacity": 2,
      "status": "NORMAL",
      "width": 42,
      "portal_pos": [
        220,
        131
      ],
      "door_points": [
        [
          220,
          110
        ],
        [
          220,
          152
        ]
      ]
    },
    {
      "id": "edge_room_b_hallway",
      "label": "Door B",
      "aliases": [
        "edge_room_b_hallway",
        "edge room b hallway",
        "Door B",
        "door b",
        "door hallway",
        "HALLWAY房门",
        "b door",
        "room b door"
      ],
      "source": "room_b",
      "target": "hallway_main",
      "base_weight": 176.1,
      "capacity": 2,
      "status": "NORMAL",
      "width": 42,
      "portal_pos": [
        220,
        311
      ],
      "door_points": [
        [
          220,
          290
        ],
        [
          220,
          332
        ]
      ]
    },
    {
      "id": "edge_room_c_hallway",
      "label": "Door C",
      "aliases": [
        "edge_room_c_hallway",
        "edge room c hallway",
        "Door C",
        "door c",
        "door hallway",
        "HALLWAY房门",
        "c door",
        "room c door"
      ],
      "source": "room_c",
      "target": "hallway_main",
      "base_weight": 256.07,
      "capacity": 2,
      "status": "NORMAL",
      "width": 42,
      "portal_pos": [
        220,
        491
      ],
      "door_points": [
        [
          220,
          470
        ],
        [
          220,
          512
        ]
      ]
    },
    {
      "id": "edge_hallway_exit",
      "label": "Exit Door",
      "aliases": [
        "edge_hallway_exit",
        "edge hallway exit",
        "Exit Door",
        "exit door",
        "door exit",
        "EXIT房门",
        "main exit"
      ],
      "source": "hallway_main",
      "target": "exit_east",
      "base_weight": 175,
      "capacity": 4,
      "status": "NORMAL",
      "width": 78,
      "portal_pos": [
        400,
        305
      ],
      "door_points": [
        [
          400,
          266
        ],
        [
          400,
          344
        ]
      ]
    }
  ]
};

export const svgMarkup = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg width=\"760\" height=\"620\" viewBox=\"0 0 760 620\" xmlns=\"http://www.w3.org/2000/svg\">\n  <defs>\n    <style>\n      .bg { fill: #f4efe6; }\n      .room { fill: #dfe7ee; stroke: #263746; stroke-width: 4; }\n      .hallway { fill: #efe4c8; stroke: #263746; stroke-width: 4; }\n      .exit { fill: #ccead3; stroke: #1b5e3f; stroke-width: 4; }\n      .door { stroke-width: 10; stroke-linecap: round; }\n      .door.normal { stroke: #2d7a54; }\n      .door.slow { stroke: #c58a24; }\n      .door.blocked { stroke: #b64034; }\n      .space-label {\n        fill: #18232c;\n        font-size: 18px;\n        font-family: Bahnschrift, \"Trebuchet MS\", \"Segoe UI\", sans-serif;\n        font-weight: 700;\n        text-anchor: middle;\n        dominant-baseline: middle;\n      }\n      .title {\n        fill: #18232c;\n        font-size: 22px;\n        font-family: Bahnschrift, \"Trebuchet MS\", \"Segoe UI\", sans-serif;\n        font-weight: 800;\n      }\n      .hint {\n        fill: #4d5a63;\n        font-size: 13px;\n        font-family: Consolas, \"Lucida Console\", monospace;\n      }\n    </style>\n  </defs>\n\n  <rect class=\"bg\" x=\"0\" y=\"0\" width=\"760\" height=\"620\" rx=\"24\" ry=\"24\" />\n\n  <g id=\"layer_spaces\">\n    <rect id=\"room_a\" class=\"space room\" data-label=\"Room A\" data-aliases=\"room a,a room\" x=\"48\" y=\"72\" width=\"172\" height=\"118\" rx=\"12\" ry=\"12\" />\n    <rect id=\"room_b\" class=\"space room\" data-label=\"Room B\" data-aliases=\"room b,b room\" x=\"48\" y=\"252\" width=\"172\" height=\"118\" rx=\"12\" ry=\"12\" />\n    <rect id=\"room_c\" class=\"space room\" data-label=\"Room C\" data-aliases=\"room c,c room\" x=\"48\" y=\"432\" width=\"172\" height=\"118\" rx=\"12\" ry=\"12\" />\n    <rect id=\"hallway_main\" class=\"space hallway\" data-label=\"Hallway\" data-aliases=\"hallway,corridor,main corridor\" x=\"220\" y=\"40\" width=\"180\" height=\"530\" rx=\"12\" ry=\"12\" />\n    <rect id=\"exit_east\" class=\"space exit\" data-label=\"Evacuation Point\" data-aliases=\"exit,evacuation point,egress point\" x=\"400\" y=\"242\" width=\"170\" height=\"126\" rx=\"12\" ry=\"12\" />\n  </g>\n\n  <g id=\"layer_doors\">\n    <line id=\"edge_room_a_hallway\" class=\"door normal\" data-label=\"Door A\" data-aliases=\"door a,a door,room a door\" x1=\"220\" y1=\"110\" x2=\"220\" y2=\"152\" />\n    <line id=\"edge_room_b_hallway\" class=\"door normal\" data-label=\"Door B\" data-aliases=\"door b,b door,room b door\" x1=\"220\" y1=\"290\" x2=\"220\" y2=\"332\" />\n    <line id=\"edge_room_c_hallway\" class=\"door normal\" data-label=\"Door C\" data-aliases=\"door c,c door,room c door\" x1=\"220\" y1=\"470\" x2=\"220\" y2=\"512\" />\n    <line id=\"edge_hallway_exit\" class=\"door normal\" data-label=\"Exit Door\" data-aliases=\"exit door,main exit\" x1=\"400\" y1=\"266\" x2=\"400\" y2=\"344\" />\n  </g>\n\n  <g id=\"layer_labels\">\n    <text class=\"title\" x=\"40\" y=\"28\">Three Rooms + One Evacuation Point</text>\n    <text class=\"hint\" x=\"40\" y=\"50\">Linear spine: room -> hallway -> exit</text>\n    <text class=\"space-label\" x=\"134\" y=\"131\">Room A</text>\n    <text class=\"space-label\" x=\"134\" y=\"311\">Room B</text>\n    <text class=\"space-label\" x=\"134\" y=\"491\">Room C</text>\n    <text class=\"space-label\" x=\"310\" y=\"305\">Hallway</text>\n    <text class=\"space-label\" x=\"485\" y=\"305\">Evacuation Point</text>\n  </g>\n</svg>\n";
