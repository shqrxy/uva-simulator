// Bakes raw/uva-map-data.json (OpenStreetMap + AWS Terrarium elevation, from `npm run fetch` or the browser snippet)
// into the files the game loads: data/world.json, data/terrain.json, data/manifest.json.
//
//   node tools/bake.mjs [path/to/uva-map-data.json]
//
// The baking logic lives in src/bake-core.js so the game can also bake a dropped file in the browser.
import fs from 'node:fs';
import path from 'node:path';
import { bake } from '../src/bake-core.js';
import { bakeWalkGraph } from '../src/walk-bake.js';

const SRC = process.argv[2] || 'raw/uva-map-data.json', OUT = 'data';
const WALK_SRC = 'raw/uva-walk.json';
const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const { world, terrain, stats } = bake(raw);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(world));
fs.writeFileSync(path.join(OUT, 'terrain.json'), JSON.stringify(terrain));
const size = f => fs.statSync(path.join(OUT, f)).size;
const manifest = { world: size('world.json'), terrain: size('terrain.json'), osmTimestamp: world.osmTimestamp };
console.log(`origin ${stats.lat0.toFixed(6)}, ${stats.lon0.toFixed(6)}  elev ${stats.originElev.toFixed(1)} m`);
console.log(`terrain ${terrain.w}x${terrain.h} @ ${terrain.step} m  ${(size('terrain.json') / 1024).toFixed(0)} KB`);
console.log(`buildings ${stats.buildings} (+${stats.parts} parts), roads ${stats.roads}, areas ${stats.areas}, walls ${stats.walls}, trees ${stats.trees}`);
console.log(`world.json ${(size('world.json') / 1024).toFixed(0)} KB`);

if (fs.existsSync(WALK_SRC)) {
  const walkRaw = JSON.parse(fs.readFileSync(WALK_SRC, 'utf8'));
  const { walkgraph, stats: ws } = bakeWalkGraph(walkRaw, world, terrain);
  fs.writeFileSync(path.join(OUT, 'walkgraph.json'), JSON.stringify(walkgraph));
  manifest.walkgraph = size('walkgraph.json');
  console.log(`walkgraph.json ${(manifest.walkgraph / 1024).toFixed(1)} KB — ${ws.nodes} nodes, ${ws.edges} edges, ${ws.names} names, ${ws.components} components`);
  console.log(`  doors: ${ws.mainDoors}/${ws.totalDoors} (${ws.doorPct.toFixed(2)}%) in main component; ${ws.exactBuildings} exact, ${ws.approxBuildings} approx; snapped gaps: ${ws.snappedGaps}`);
  if (ws.isolatedBuildings.length) console.log(`  isolated named buildings: ${ws.isolatedBuildings.join(', ')}`);
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest));
