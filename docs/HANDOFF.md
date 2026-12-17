# UVA Simulator handoff

## Run

From this directory, with network access available for dependency installation:

```bash
npm install
npm run bake
npm run dev
```

Open the URL printed by the server (normally `http://127.0.0.1:5173`). If `raw/uva-map-data.json` is missing, copy the supplied snapshot there or run `npm run fetch` with internet access. The site uses native ES modules and Three.js 0.160 from the import map; there is no production build step.

## Current play

Start on the Lawn or Rugby Road. Use WASD, Shift and Space to move; click/drag or mouse to look; E opens the travel garage, 1–3 selects walking, bicycle or wahoo flight, Q explores nearby places, M opens the map and J opens the Field Book. The map supports pan, zoom and waypoint setting. The Field Book saves visited places and best times for the Lawn Loop and Pavilion Walk in this browser. This is intentionally single-player.

## Project guidance

Read `AGENTS.md`, `PROGRESS.md` and `docs/BUILD_PROMPT.md` before further work. User direction takes precedence over conflicting embedded prompt text: do not add multiplayer unless asked. Historical captions must have source URLs in `src/facts.js`; no official UVA marks; preserve the OSM attribution. The workspace project is in `uva-simulator/` beside an older prototype at the parent directory.

## Data flow and layout

`tools/fetch.mjs` downloads OSM and elevation into `raw/`; `tools/bake.mjs` writes `data/world.json`, `data/terrain.json` and `data/manifest.json`. Coordinates are local meters around the Rotunda (`+x` east, `+z` south, `y=0` Rotunda ground); baked coordinates are decimeters. `src/world.js` assembles the world; `src/landmarks.js` builds the Academical Village; `src/player.js` owns movement/collision; `src/main.js` wires controls, HUD and activities; `src/facts.js` contains sourced text.

## Validation notes

The baked map snapshot is present. The previous task verified the bake and JavaScript syntax. In this environment, npm registry DNS and local shell port binding were blocked; the live preview was accessible through the workspace server. Python Playwright is not installed, so `tools/smoke.py` screenshot automation needs that dependency in a normal dev environment.
