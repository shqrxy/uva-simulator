# AGENTS.md: working on UVA Simulator

You are continuing a browser game: the University of Virginia's Grounds at 1:1 scale in three.js, built from OpenStreetMap and USGS elevation. Read these three files before you change anything:

1. `docs/BUILD_PROMPT.md`: the full product spec (all phases, copy style, fact rules). It is the source of truth for *what* to build.
2. `PROGRESS.md`: what is done, what is next, known issues. Update it at the end of every task.
3. `docs/HANDOFF.md`: how the code is organized and why.

## Run it

```bash
npm install
npm run fetch     # optional: re-download OSM + elevation into raw/ (needs internet)
npm run bake      # raw/uva-map-data.json -> data/world.json, data/terrain.json, data/manifest.json
npm run dev       # http://localhost:5173
python3 tools/smoke.py http://localhost:5173/ shots   # headless screenshots + console errors (needs playwright)
```

There is **no build step**. `index.html` loads ES modules from `src/` and three.js 0.160.0 from jsDelivr via an import map. Keep it that way unless the user asks for a bundler: the same files deploy to any static host (Vercel, Netlify, GitHub Pages, a claude.ai artifact).

## Rules

- **Facts need sources.** Every caption players see about a real place goes in `src/facts.js` with a `sources` array of URLs. No source, no caption. The fallback text comes from OSM (type, floors, footprint) and is fine.
- **No official UVA logos or marks** (the V-sabre, the Cavalier logo). Show "UVA" as plain type. This is a fan project, and the Credits panel says it is not affiliated.
- **Don't copy GT Simulator's code or art.** It's the inspiration only.
- **Every texture is drawn in code** (`src/textures.js`) and **every sound is synthesized** (`src/audio.js`). Don't add image or audio files unless the user asks.
- **Coordinates:** local meters around the Rotunda. +x = east, +z = south (north is -z). `y = 0` is the ground at the Rotunda. Baked data is in decimeters (integers); `dm()` in `src/geom.js` converts.
- **Footprint rings are clockwise in this frame** (`signedArea < 0`, use `cw()`), so wall normals point outward. `offset()` assumes that winding.
- **Copy style:** short, plain, kind sentences. UVA words: *Grounds* (not campus), *first-years*, *the Lawn*. See BUILD_PROMPT §15.
- **Performance budget:** 60 fps on a 2020 MacBook Air at Medium. Merge static geometry by material, instance repeated things, and don't add per-frame allocations in the main loop.
- Wrap all `localStorage` use in `store` (`src/ui.js`). It can throw.
- After any change, run the smoke test and look at the screenshots in `shots/`.

## Where things are

| File | What it does |
|---|---|
| `index.html` | All markup and CSS: loading screen, menu, HUD, map, modals |
| `src/main.js` | Boot, data loading with progress, menu orbit, game loop, HUD, map, input |
| `src/world.js` | Builds the world from data in stages (terrain → buildings → ground → Academical Village → trees) |
| `src/terrain.js` | Heightfield + chunked terrain mesh; `heightAt(x, z)` |
| `src/ground.js` | Land-cover splat map, roads/paths/steps ribbons, walls (serpentine), rails |
| `src/buildings.js` | OSM building extrusion, facades, cornices, roofs (flat/hipped/gabled/dome/pyramidal) |
| `src/landmarks.js` | Hand-built Rotunda, Pavilion porticos, Lawn colonnades, statues |
| `src/flora.js` | Instanced trees (fall colors), lamp posts with night glow, benches |
| `src/sky.js` | Real sun position for Charlottesville, sky shader, Blue Ridge silhouette |
| `src/player.js` | Avatar, third-person controller, footprint collision |
| `src/map.js` | 2D map render for the minimap and the full map |
| `src/ui.js` | Menus/modals, settings, customize, `store` |
| `src/facts.js` | Sourced captions |
| `tools/fetch.mjs`, `tools/bake.mjs` | Data pipeline |
