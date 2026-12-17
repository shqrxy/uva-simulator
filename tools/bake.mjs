// Bakes raw/uva-map-data.json (OpenStreetMap + AWS Terrarium elevation, from `npm run fetch` or the browser snippet)
// into the files the game loads: data/world.json, data/terrain.json, data/manifest.json.
//
//   node tools/bake.mjs [path/to/uva-map-data.json]
//
// The baking logic lives in src/bake-core.js so the game can also bake a dropped file in the browser.
import fs from 'node:fs';
import path from 'node:path';
import { bake } from '../src/bake-core.js';

const SRC = process.argv[2] || 'raw/uva-map-data.json', OUT = 'data';
const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const { world, terrain, stats } = bake(raw);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(world));
fs.writeFileSync(path.join(OUT, 'terrain.json'), JSON.stringify(terrain));
const size = f => fs.statSync(path.join(OUT, f)).size;
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ world: size('world.json'), terrain: size('terrain.json'), osmTimestamp: world.osmTimestamp }));
console.log(`origin ${stats.lat0.toFixed(6)}, ${stats.lon0.toFixed(6)}  elev ${stats.originElev.toFixed(1)} m`);
console.log(`terrain ${terrain.w}x${terrain.h} @ ${terrain.step} m  ${(size('terrain.json') / 1024).toFixed(0)} KB`);
console.log(`buildings ${stats.buildings} (+${stats.parts} parts), roads ${stats.roads}, areas ${stats.areas}, walls ${stats.walls}, trees ${stats.trees}`);
console.log(`world.json ${(size('world.json') / 1024).toFixed(0)} KB`);
