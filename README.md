# Evacuation SVG Demo

Self-contained browser/Node.js prototype for standardized SVG indoor evacuation simulation.

## What It Does

- Parses layered SVG maps into graph JSON.
- Routes agents through door-level portal waypoints.
- Updates routing costs from door status, congestion, density, and queue state.
- Renders agents, door status, density fields, and portal queues in the browser.
- Converts bounded text commands into validated simulation intents.

## Commands

```bash
npm install
npm run build:assets      # regenerate generated demo SVG/graph assets
npm run verify            # parser + simulation smoke tests for all catalog maps
npm run test:intents      # deterministic command validation suite
npm run eval              # repeated runs, ablation, paper-ready tables/figures
npm run start             # local server at http://127.0.0.1:8000/
```

## Optional LLM Configuration

The app runs without an API key by falling back to deterministic local command parsing.
To enable the LLM-backed parser, copy `.env.example` to `.env` and set `DEEPSEEK_API_KEY`.
The `.env` file is ignored by git and should not be committed.

## Runtime Map Path

The default runtime map uses:

```text
maps/runtime_map.svg
assets/runtime_graph.json
```

To test a different standardized SVG:

```bash
cp your_map.svg maps/runtime_map.svg
npm run parse:runtime
npm run start
```

## Text Commands

Examples:

```text
block north hub door
slow west hub door
open main exit door
spawn 4 lab
pause
resume
reset
```

Underspecified commands such as `block door` are rejected because the target is ambiguous.
