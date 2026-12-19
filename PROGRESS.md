# UVA Simulator progress

Spec: `docs/BUILD_PROMPT.md`. The project is a single-player fan simulator; multiplayer sections in the supplied spec are intentionally out of scope unless requested.

## Shipped foundation
- Static ES modules and Three.js import map, browser loading screen, orbiting 3D menu, settings, controls, credits, onboarding, desktop and touch inputs.
- Real-scale Grounds snapshot from OpenStreetMap plus USGS 3DEP-derived AWS Terrarium elevation. `tools/bake.mjs` converts `raw/uva-map-data.json` into terrain, world and manifest files.
- Terrain, land cover, roads and paths, OSM buildings, walls, trees, lights and benches; day/night sky and synthesized ambience.
- Walk/run/jump, bicycle and wahoo flight, collision, position/heading HUD, minimap, pan/zoom map, Grounds Scan and waypoints.
- Academical Village geometry is aligned from the mapped Pavilion pairs and Rotunda footprint. Mapped roof pieces are rendered as raised colonnades. The Rotunda has a walk-in Dome Room study; Old Cabell, the Chapel and Brooks Hall have added architectural details.
- Sourced place notes for major landmarks, OSM-backed place details, and a persistent Field Book.

## Latest interaction pass
- Added a timed Pavilion Walk: visit Pavilions I, V and X, then return to the starting point. Its personal best is saved locally alongside the Lawn Loop best.
- Generalized the route-challenge HUD and waypoint progression so the steps announce the next stop.
- Improved the Field Book with two on-foot routes and search filtering that keeps focus as you type.
- Kept the experience single-player; no lobby, chat or networked-player UI.

## Current refinement: building identity, grades and The Corner
- Added named facade treatments for Shannon Library and storefronts; named-color and material tags are honored. OSM roof colors now render as their tagged colors instead of falling back to a random roof palette.
- Added procedural shop signs from 44 named restaurant, cafe, shop and service points in the map snapshot around The Corner. Names/categories/address tags are preserved through baking; shop signs and map/Field Book entries link to their location in OpenStreetMap.
- Corner storefront buildings now use a coherent lower-floor display-window pattern and the business signs are original text treatments, not copied logos.
- Shannon Library now has a distinct red-brick, arched-window facade and a light stone entry portico. OSM material/color tags still take precedence elsewhere.
- Building walls now meet the sampled terrain at each footprint corner while keeping level floors. Roads, paths and steps are draped to the 5 m elevation grid; hill shading is slightly clearer and player height follows that grid.

## Latest pass: visible place names and Rotunda identity
- Nearby named buildings and Corner businesses now receive compact projected labels during normal play; labels are distance-aware, avoid crowding, and include type and distance. Tab temporarily widens the scan range.
- The Rotunda drum now uses pale stone, with two tiers of arched windows and fine dome ribs. Its low wings use a matching light masonry treatment.
- The OSM snapshot contains two overlapping named Rotunda footprints. Nearby overlapping footprints are skipped in rendering, and the duplicate Rotunda entry is removed from nearby labels.
- Checked the edited JavaScript modules with Node's syntax checker and reloaded the live browser preview. The new pale drum, arched windows, dome ribs, portico and always-on nearby labels render. A low brick-roofed element still obscures part of the Rotunda's lower front in the Lawn spawn view and needs a focused geometry trace.

## Latest pass: Wahoo orientation, UVA courts, Corner signs & Bodo's Bagels, and real-life building architecture
- **Wahoo fish forward orientation (`src/player.js`)**: Reoriented the Wahoo avatar so its nose and eyes face forward (`+Z`) in the direction of flight, swept dorsal and pectoral fins aft, pivoted the tail wag at `-Z`, and synced yaw smoothly when steering or entering Wahoo mode.
- **Outdoor UVA courts (`src/courts.js`, `src/ground.js`, `src/world.js`)**: Added 3D athletic courts across all real OSM court footprints — the 3-court Memorial Gym outdoor basketball complex (6 hoops, fencing, 4 light poles), 3 Copeley Field half-courts, all other basketball courts, the 2 Nameless Field sand volleyball courts (timber border, 2 nets with antennas, lights), 13 Snyder Tennis Center courts, 4 Dell Tennis Courts, remaining tennis courts (nets, end windscreens, lights), and football goalposts. Upgraded ground textures with basketball court keys/lines, golden sand volleyball outlines, two-tone tennis hardcourts, and clay baseball/softball infields.
- **Corner sign orientation & Bodo's Bagels (`src/corner.js`)**: Fixed horizontally mirrored 3D storefront signs on The Corner by reversing the horizontal tangent vector so text reads left-to-right from outside; added storefront awnings. Built a dedicated 3D Bodo's Bagels storefront at 1609 University Ave with its red-brick gabled entrance, dark standing-seam metal roof, glass double doors with bagel handles, circular gable medallion, double-sided round wooden pole sign, low brick patio wall, café tables/chairs, and royal-blue patio umbrella.
- **Red-brick Rotunda & real-life UVA buildings (`src/landmarks.js`, `src/textures.js`, `src/buildings.js`)**: Rebuilt the Rotunda drum and terraced wings in pure Virginia red brick with white-trimmed rectangular multi-pane sash windows (lower triangular pediments), bright white dome, south pediment Roman-numeral clock, and semicircular white-framed wing lunettes. Added distinct architectural styles (`gothicStone`, `modernGlassBrick`, `midcenturyBrick`, `memorialBrick`, `victorianBrick`) and 3D landmarks across Grounds including Old Cabell Hall's portico & copper saucer dome, University Chapel's stone bell tower/spire/rose window/buttresses, Brooks Hall's mansard crown, porticos on Memorial Gym/Clark/Thornton/Newcomb, School of Data Science's tall white colonnade, JPJ Arena's vaulted roof & glass atrium, AFC's barrel-vaulted natatorium roof, and Scott Stadium's horseshoe bowl with Jeffersonian colonnade, scoreboard, and floodlight towers.

- **Visual polish & real-life stadium/amphitheatre rebuild (`src/sky.js`, `src/player.js`, `src/flora.js`, `src/textures.js`, `src/buildings.js`, `src/ground.js`, `src/landmarks.js`, `src/world.js`)**:
  - Replaced the pixelated sky cloud grid with smooth 4-octave fbm clouds.
  - Aligned hovering Wahoo fish yaw to camera-forward so it never faces backward toward the player, and sculpted a finer tapered Wahoo with forked caudal tail and swept dorsal/pectoral fins.
  - Upgraded tree crowns to finer multi-cluster organic canopies and excluded trees/lamps from Scott Stadium, McIntire Amphitheatre, and all athletic pitches/courts.
  - Doubled procedural building facade and roof textures to 512x512 (2x DPI) with finer brick courses, sharper mullions, and closed underside soffits + support piers for elevated skybridges (South Lawn Commons).
  - Replaced the ~85 generic brick-box Scott Stadium OSM seating polygons (and noisy section tags) with a real horseshoe tiered aluminum/concrete bowl, red-brick classical exterior shell, west glass press box, north-end Grassy Hill with white Jeffersonian pergola, south-end Hoo Vision scoreboard, 4 steel floodlight towers, and striped navy/orange-endzone football turf.
  - Rebuilt McIntire Amphitheatre with its white classical stage pavilion (central colonnade + flanking wings), semicircular green lawn bowl, 7 tiered curved cream-stone seating benches with radial aisles and rim lamp posts, and elevated rear colonnaded arcade.

## Latest pass: Reference-matched Rotunda, Trinity/Virginian Corner storefronts, Medical Center/Dorms & upgraded animations
- **Reference-matched Rotunda (`src/landmarks.js`)**: Upgraded the Rotunda to match the real aerial with 5 stepped Pantheon dome rings, grand double-flight North marble stairs with cheek walls, full U-shaped red-brick North courtyard wings with white balustrades, white-framed arched windows and dark-green shutters, and the two North Plaza flagpoles flying the US and Virginia state flags. Added seafoam-green mechanical penthouses and a rooftop helipad to UVA Medical Center, plus white entrance pergolas on Alderman Road / First-Year residence halls.
- **Reference-matched Corner storefronts (`src/corner.js`)**: Added custom 3D **Trinity Irish Pub ("Trin")** (2nd-story cantilevered black steel balcony with mesh rail & upstairs chairs, cream stucco storefront with open bi-fold accordion glass doors and horizontal transoms, hanging black-and-gold "TRINITY ON THE CORNER" crest sign, fenced sidewalk patio with tables, navy umbrella, and chalkboard A-frame) and custom 3D **The Virginian** (white-painted brick facade, royal-blue scalloped awning, royal-blue & white hanging sign, navy A-frame board). Updated neighboring shops to match today's Corner (Finch's bright pink awning, Corner Juice's white sign, Chipotle's red accent, Mincer's orange-and-navy awning).
- **Upgraded vehicle & pedestrian animations (`src/ambient.js`)**: Upgraded ~255 instanced students with full articulated walk cycles (opposing swinging arms and legs, torso twist, forward lean, stride bounce, backpacks) plus guaranteed Lawn, Rotunda Plaza, and Corner walkways. Upgraded ~124 cars + 8 UTS buses + 2 Free Trolleys with cylindrical rotating wheels, dynamic suspension pitch on braking/acceleration, and brake-light flare when stopping at red lights.

## Latest pass: systematic bug-fix, geometry/collision, performance & UX polish
- **Critical controls, textures & UI (`src/main.js`, `src/corner.js`, `src/ui.js`, `index.html`, `tools/check.mjs`)**:
  - Fixed the arrow-key vertical invert bug (`ak = app.settings.invert ? -1 : 1`), replaced hardcoded challenge error text with dynamic `challenge.label`, added a **Cancel** button in `#challenge-hud` and **Clear Waypoint** in `#map .hd`, oriented `spawnRugby()` along the Rugby Road tangent, added `"RELOAD TO APPLY"` and two-step `"Reset Progress"` in Settings, preserved Field Book search text, cleaned stale copy in `index.html`, and added `tools/check.mjs` for syntax + data JSON verification.
  - Repacked `src/corner.js` sign, awning, and blade canvases into 2D grid atlases capped at `<= 2048px` (fixing WebGL max-texture-size failures on mobile/Safari) and replaced hardcoded degree conversions with `world.kx`/`world.kz`.
  - Eliminated per-frame DOM thrashing and heap allocations across `src/main.js`, `src/player.js`, and `src/sky.js` using pooled DOM nodes for `#ctape` and `#labels`, pre-decoded `world.areas` polygons, and pre-allocated scratch vectors/buffers.
- **Rotunda, Lawn, Landmarks & Colliders (`src/world.js`, `src/landmarks.js`, `src/buildings.js`, `src/ground.js`, `src/textures.js`)**:
  - Traced and fixed the Rotunda South Portico foreground obstruction by removing the `r.area <= 120` exemption in `src/world.js` `skip()` (while protecting Lawn colonnade roofs and Pavilions).
  - Fixed Rotunda wing lunette/door z-fighting, added animated wind-ripple vertex waves to the US & Virginia flags, and enforced an interior circular collider (`R - 0.8`) inside the Dome Room.
  - Upgraded OSM `lawnRoof` colonnades with white entablature beams, Chinese lattice rooftop railings, and brick student-room fronts; grounded Shannon Library's portico with stone steps and cornice cap; kept skybridge piers clear of active road lanes.
  - Centralized `SCOTT_STADIUM` and `MCINTIRE` constants, unified `redBrickTex()` in `src/textures.js`, instanced Scott Stadium & McIntire Amphitheatre geometry for lower draw calls, and added perimeter/wall segment colliders for Scott Stadium, McIntire, Corner hero storefronts/patios, and `buildWalls()`.
  - Replaced splat RGB guessing in `src/ground.js` with an exact offscreen detail-code canvas.
- **Corner, Ambient Life, Player & Sky (`src/corner.js`, `src/ambient.js`, `src/player.js`, `src/sky.js`)**:
  - Deduplicated `inCorner()` and `BUSINESS` across modules, wired Bodo's/Trinity/Virginian emissive glass & signs into `setNight()`, added procedural chalkboard menus to A-frames, clamped neighboring sign widths/offsets, and terrain-snapped all patio props.
  - Replaced O(N^2) car-following with O(N) per-lane bucket sorting, cached `segIdx` for O(1) chain sampling, fixed vehicle wrapping in right-hand lanes, aligned traffic signal poles to road tangents, aligned Scott Stadium crowd to exact `stadiumInfo`, filtered pedestrian paths through buildings, added distance LOD (~240 m), and raised bird perch/orbit heights.
  - Added step-checked camera collision against building footprints, upgraded `makeBike()` to a student rider matching player `look` colors with rotating spoked wheels and pedaling legs, and added walkable raised `platforms` for Rotunda steps/decks and McIntire stage/bowl.
  - Tuned shadow bias (`normalBias = 0.12`, `bias = -0.00025`), added drifting clouds (`uTime`), visible moon disk/halo (`uMoon`), and golden-hour horizon glow (`uGold`).

## Latest pass: living-campus simulation (road graph, live UTS/Trolley transit, bustling Grounds & wildlife)
- **Connected road graph, vehicle variety & crosswalk signals (`src/ambient.js`, `src/audio.js`)**:
  - Built a directed road graph connecting `world.roads` endpoints within 18 m so vehicles turn smoothly onto connected chains or wrap cleanly out of view (>150 m) instead of flipping 180° in place, strictly keeping right-hand lanes offset by `roadWidth(r) * 0.25`.
  - Expanded traffic to 5 instanced silhouettes (sedan, SUV, hatchback, delivery van, pickup truck) with rotating wheels, braking pitch, bright brake-light flare, dusk/night headlight glow cones (`night > 0.15`), dimmer night cabin tint, smooth braking when the player stands in their lane ahead, and subtle distance-attenuated road hum + occasional distant honks in `src/audio.js`.
  - Positioned traffic signals cleanly on sidewalk corners outside real road widths, added instanced white crosswalk bars with vehicle stop lines behind them, and added cross-axis intersection occupancy checks.
- **Live UVA Transit: UTS Buses & Free Trolley (`src/ambient.js`, `src/map.js`, `src/main.js`, `index.html`)**:
  - Added 8 named UTS buses (`Gold Line`, `Green Line`, `Silver Line`, `Orange Line`, `Northline`) and 2 `Free Trolley` vehicles on continuous Charlottesville/UVA routes with 4–6 s dwells at 6 real stops (Rotunda / University Ave, The Corner, Central Grounds / Emmet St, Alderman Rd Dorms, Scott Stadium, UVA Hospital / JPA).
  - Rendered live moving transit markers on the circular minimap and full `M` map with route/stop hover tooltips and legend entries.
  - Added optional `Q · RIDE [LINE]` / `Q · STEP OFF` interaction when near a stopped or slow bus/trolley.
- **Bustling pedestrians, campus life, cyclists, wildlife & density controls (`src/ambient.js`, `src/world.js`, `src/ui.js`, `src/main.js`)**:
  - Connected building-filtered pedestrian paths, ~28% side-by-side walking pairs/trios, crosswalk pausing on red lights, stationary campus life clusters (seated students on Rotunda/Cabell steps & Lawn benches, Corner café patio patrons, daylight Lawn lounging + animated frisbee toss), 18 instanced cyclists with rotating wheels, aligned Scott Stadium crowd, road/wall-aware Lawn squirrels, and colonnade-perched birds.
  - Added 3-tier distance LOD (`<180 m`, `180–450 m`, `>450 m`) and a `"CROWD & TRAFFIC"` (`LOW` / `NORMAL` / `BUSY`) setting saved via `store`.

## "My Classes" Phase 1: Walk Graph Data
- **Overpass fetch (`tools/fetch.mjs`, `raw/uva-walk.json`)**: Added a second Overpass query fetching the full walking network with node IDs, entrances, doors, crossings, and traffic signals (`30,734` nodes, `6,390` ways, `1,864 KB`, `ts=2026-12-18T22:00:05Z`).
- **Walk-graph bake (`src/walk-bake.js`, `tools/bake.mjs`, `data/walkgraph.json`, `data/manifest.json`)**: Added pure ES module baking `raw/uva-walk.json` + `world.json` + `terrain.json` into `data/walkgraph.json` (`761,483` bytes / `743.6 KB` raw, `264.6 KB` gzipped). Stats: `10,294` nodes, `13,798` edges, `348` names, `30` components (`9,886` main-component nodes), `205` snapped gaps, `4,386 / 4,627` buildings linked (`203` exact entrance-linked, `4,183` approx).
- **Aliases (`src/places.js`)**: Verified 22 regex aliases against `data/world.json` (`monroe`, `ohill`, `runk`, `afc`, `pavilion` / OSM `Pavillion V` spelling, etc.); omitted `maury` since it did not match any building in `world.json`.
- **Verification (`tools/route-test.mjs`, Node v18.20.4)**:
  - `[1]` Doors in main component: `4,511 / 4,594` (`98.19%`, target `>= 98%`, `isolatedBuildings: []`).
  - `[2]` Aliases checked: `22`, unresolved: `0`.
  - `[3]` A* vs Dijkstra (`200` random door pairs): `0` mismatches, `0.0000s` maxDiff (target `<= 0.1s`). Fixed `MAX_SPEED` upper bound across steep `steps` edges so the heuristic stays admissible.
  - `[4]` Speed (`500` random A* queries): `686.8ms` total, `1.37ms` avg (target `< 15ms`).
- **App wiring (`src/main.js`)**: `getData()` now fetches `data/walkgraph.json` when present in `data/manifest.json` (falling back gracefully to `null`), and `load()` attaches `W.walkgraph`.

## "My Classes" Phase 2: Routing Core
- **Routing engine (`src/route-core.js`, `src/route-worker.js`)**: Pure ES module with binary min-heap A*, multi-door building endpoint selection, Tobler's hiking function scaled to `1.35 m/s` flat walk pace, stair-step timing (`0.5s` up / `0.4s` down), crossing/signal wait penalties (`10s` signal / `3.5s` unsignalized), soft-surface & road-kind weights, `accessible` step-free mode (with nearest step-free door fallback for stair-only entrances like The Rotunda), `bike` mode (`4.5 m/s` base, skipping steps & `NO_BIKE` edges), and turn-by-turn instruction generation (`>= 32°` turns, named ways, steps, crossings). Wrapped in `src/route-worker.js` to keep pathfinding off the render thread.
- **Verification (`tools/route-test.mjs`, Node v18.20.4 — ALL PASSED)**:
  - `[1]` Doors in main component: `4,511 / 4,594` (`98.19%`).
  - `[2]` Aliases checked: `22`, unresolved: `0`.
  - `[3]` A* vs Dijkstra (`200` pairs): `0` mismatches, `0.0000s` maxDiff.
  - `[4]` Speed (`500` A* queries): `1,049.5ms` total, `2.10ms` avg (target `< 15ms`).
  - `[5]` 6 UVA sanity pairs (walk / accessible / bike):
    - Rotunda → Old Cabell Hall: `450 m` (`5m 21s`, `+4.2/-8.3 m`, `3` steps) | acc: `432 m` (`5m 20s`, `0` steps via nearby step-free fallback) | bike: `432 m` (`1m 37s`).
    - Chemistry Building → Gilmer Hall: `214 m` (`2m 35s`, `+2.3/-1.8 m`, `11` steps) | acc: `213 m` (`2m 39s`, `0` steps) | bike: `213 m` (`0m 49s`).
    - Newcomb Hall → Rice Hall: `697 m` (`8m 53s`, `+10.1/-13.7 m`, `1` step, `2` crossings) | acc: `870 m` (`11m 7s`, `0` steps) | bike: `722 m` (`2m 55s`).
    - O'Hill Dining → Clark Hall: `908 m` (`11m 17s`, `+12.0/-18.1 m`, `8` steps, `4` crossings) | acc: `941 m` (`11m 52s`, `0` steps) | bike: `926 m` (`3m 49s`).
    - Shannon Library → Aquatic & Fitness Center: `1,029 m` (`11m 42s`, `+18.2/-17.4 m`, `48` steps, `3` crossings) | acc: `1,070 m` (`13m 55s`, `0` steps) | bike: `1,067 m` (`4m 20s`).
    - Runk Dining → James Monroe Hall: `1,729 m` (`22m 49s`, `+38.8/-40.2 m`, `2` steps, `12` crossings) | acc: `1,874 m` (`24m 46s`, `0` steps) | bike: `1,832 m` (`7m 31s`).

## "My Classes" Phase 3: Planner UI
- **Planner module (`src/planner.js`)**: Implemented `RouteClient` (Web Worker wrapper for `src/route-worker.js` with graceful fallback to `createRouter` on main thread), building directory deduplication & fuzzy search using `ALIASES` (`src/places.js`), day tabs (`TODAY` in `America/New_York` + `MON–FRI`), starting-point picker (building search or `"USE MY SPOT"`), class editor (course, room, fuzzy building autocomplete, 5-min start/end times `7:00 AM–10:00 PM`, auto-sorting, overlap flagging), accessible step-free toggle, arrive-early buffer (`0–15 min`, default `3 min`), and `MAP MY DAY` timeline with `Easy` / `Tight` / `Won't make it` badges, bike/leave-early alternatives, Leave by time, and totals (`dist`, `climb`, `steps`, `on foot`). Saved through `store` as `schedule.v1`.
- **Navigation & styles (`src/main.js`, `src/ui.js`, `index.html`)**: Added `MY CLASSES` under `DASH THE LAWN` in the main menu, `K · CLASSES` hotbar button, `KeyK` shortcut (ignoring `INPUT`/`TEXTAREA`/`SELECT`), `K` entry in Controls, and modal styles matching the navy/orange HUD theme.

## "My Classes" Phase 4: Map, Minimap, 3D Ribbon & Turn-by-Turn Card
- **3D route renderer (`src/route-view.js`)**: Terrain-draped glowing ribbon (`+0.30 m` above `heightAt`, subdivided every `4 m`, `1.8 m` wide) with animated forward-flowing chevrons (`prefers-reduced-motion` respected), translucent pulsing destination beacon beam, and live cue progression (`update(t, playerPos)`).
- **Full map & minimap (`src/main.js`, `index.html`)**: Orange-to-navy leg color ramp (`leg 0` dashed), spaced directional arrows, numbered destination pins (`1`, `2`, `3`…), active leg ring, click-to-zoom `#map-route` panel, and active leg line on the circular minimap.
- **Planner handoff & HUD (`src/planner.js`, `src/main.js`, `index.html`)**: Added `FOLLOW IN 3D`, `SHOW ON MAP (M)`, clickable timeline legs, and compact `#route-hud` turn-by-turn card with next instruction, distance remaining, and `‹` / `›` / `×` controls wired to the existing waypoint chip.

## "My Classes" Phase 5: Extras
- **Travel modes (`src/planner.js`, `src/ambient.js`)**: Exposed `getStops()` from `src/ambient.js` so the planner reuses the exact live UTS bus stop coordinates. Added a `WALK` | `BIKE` | `UTS BUS` segmented toggle (saved on `schedule.v1.mode`). `UTS BUS` routes walk→nearest stop + bus estimate (`7.2 m/s` + `4 min` avg wait) + walk→destination, showing the leg breakdown alongside direct walk time.
- **Paste-a-schedule parser (`src/planner.js`, `index.html`)**: Added collapsible `PASTE SCHEDULE` textarea + `PARSE` button supporting lenient formats (`M`, `T`, `W`, `R`/`Th`, `F`, 12h/24h, hyphen/en-dash, optional room numbers), fuzzy building matching via `searchBuildings()`, preview table highlighting unmatched buildings in orange, and `IMPORT MATCHED` saving to the right weekdays.
- **Share link (`src/planner.js`, `src/main.js`)**: Added `SHARE LINK` button encoding the active day into `#day=<base64url(JSON)>` and copying to clipboard; exported `checkSharedDay(app)` to detect `#day=` on load and prompt to import that day.
- **Practice & Race (`src/main.js`, `src/planner.js`, `index.html`)**: Added per-leg `WALK IT` (`app.walkLeg(idx)`) teleporting to leg start with a timed `#challenge-hud` vs estimate, per-leg `PREVIEW` (`app.previewLeg(idx)`) flying the camera along the route in ~15 s (static elevated overview under `prefers-reduced-motion`; `Esc` or click exits via `#preview-hud`), and `RACE MY SCHEDULE` (`app.raceSchedule()`) running all legs sequentially with the active 3D ribbon advancing per stop.

## Remaining roadmap
- Playtest landmark scale, geometry and collision against the live scene; refine the Dome Room and mapped Lawn details.
- Review Shannon's entrance and Corner sign placement against the map preview; building exterior treatment remains procedural and can be refined landmark by landmark.
- Expand sourced facts and add more distinct discoveries/activities across Grounds.
- Phase 3 is partial: walk, bicycle and wahoo flight work; cars, Sabre, UTS routes and trolley are not implemented.
- Phase 4 is partial: Field Book, visit tracking, Lawn Loop and Pavilion Walk work; other games are not implemented.
- Test phone controls and performance on a range of devices. Python Playwright is needed for `tools/smoke.py` screenshots.

## Data and source rules
- Data source bounding box and OSM snapshot timestamp: `data/manifest.json`; map credit appears in the app.
- Every curated historical caption belongs in `src/facts.js` with source URLs. Generic building type, height and footprint text comes from OSM.
- No official UVA logos or marks. The app identifies itself as an unaffiliated fan project.
- OSM feature names spell the ten records `Pavillion I` through `Pavillion X`; matching supports that spelling.

## Known limitations
- Pointer lock can be blocked in embedded previews; click/drag look is available as a fallback.
- The Rotunda interior and landmark façade treatments are stylized studies, not measured interior reconstructions.
- Shop names reflect the baked OSM snapshot and can become outdated; 3D storefronts/signs are stylized representations, not exact branded facades.
- `npm install` could not reach `registry.npmjs.org` in the restricted network environment. Three.js is loaded at runtime through the project import map; local package modules are shared from the workspace for development.
- The project server could not bind a local socket in the shell sandbox. The app was opened through the already-running workspace preview at `/uva-simulator/`.
