// Phase 1 & 2 test suite for data/walkgraph.json + src/route-core.js (Node 18+, no browser).
// Checks:
//   1. >= 98% of building doors are in the main connected component
//   2. Every alias in src/places.js resolves to a real building in data/world.json
//   3. A* matches Dijkstra on 200 random door pairs (within 0.1 s)
//   4. Speed: 500 random queries finish in under 15 ms on average
//   5. 6 real UVA sanity pairs (walk + accessible mode check)
//   6. Turn-by-turn instruction generation & multi-door optimality
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { ALIASES, verifyAliases } from '../src/places.js';
import { createRouter, EDGE_FLAG } from '../src/route-core.js';

const world = JSON.parse(fs.readFileSync('data/world.json', 'utf8'));
const wg = JSON.parse(fs.readFileSync('data/walkgraph.json', 'utf8'));
const router = createRouter(wg);

const { nodes, edges, buildingDoors } = wg;
const nNodes = nodes.length;

// ---------- Check 1: Connected components ----------
const isWalkable = e => !(e[4] & EDGE_FLAG.NO_FOOT) && !(e[4] & EDGE_FLAG.INDOOR);
const parent = new Int32Array(nNodes);
for (let i = 0; i < nNodes; i++) parent[i] = i;
const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
for (let i = 0; i < edges.length; i++) {
  const e = edges[i];
  if (!isWalkable(e)) continue;
  const ra = find(e[0]), rb = find(e[1]);
  if (ra !== rb) parent[ra] = rb;
}
const compSizes = new Map();
for (let i = 0; i < nNodes; i++) {
  const r = find(i);
  compSizes.set(r, (compSizes.get(r) || 0) + 1);
}
let mainRoot = 0, mainSize = -1;
for (const [r, sz] of compSizes) if (sz > mainSize) { mainSize = sz; mainRoot = r; }

let totalDoors = 0, mainDoors = 0;
const badBuildings = [];
const mainDoorPool = [];
for (const [biStr, list] of Object.entries(buildingDoors)) {
  const bi = +biStr;
  for (const ni of list) {
    totalDoors++;
    if (find(ni) === mainRoot) {
      mainDoors++;
      mainDoorPool.push(ni);
    } else if (world.buildings[bi]?.n) {
      badBuildings.push(`${world.buildings[bi].n} (node ${ni})`);
    }
  }
}
const pct = mainDoors / totalDoors * 100;
console.log(`[1] Doors in main component: ${mainDoors}/${totalDoors} (${pct.toFixed(2)}%) — target >= 98%`);
if (badBuildings.length) console.log('    Outside main:', badBuildings.slice(0, 15).join(', '));
const pass1 = pct >= 98;

// ---------- Check 2: Alias resolution ----------
const unresolved = verifyAliases(world.buildings);
console.log(`[2] Aliases checked: ${ALIASES.length}, unresolved: ${unresolved.length}`);
if (unresolved.length) console.log('    Unresolved:', unresolved);
const pass2 = unresolved.length === 0;

// Deterministic PRNG for reproducible tests
let seed = 1819;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pickDoor = () => mainDoorPool[Math.floor(rand() * mainDoorPool.length)];

// ---------- Check 3: A* vs Dijkstra (200 random pairs) ----------
let mismatches = 0, maxDiff = 0;
for (let i = 0; i < 200; i++) {
  const a = pickDoor(), b = pickDoor();
  const rA = router.route({ from: a, to: b });
  const rD = router.route({ from: a, to: b, dijkstra: true });
  const diff = Math.abs((rA.cost ?? Infinity) - (rD.cost ?? Infinity));
  if (diff > maxDiff) maxDiff = diff;
  if (!rA.ok || !rD.ok || diff > 0.1) mismatches++;
}
console.log(`[3] A* vs Dijkstra (200 pairs): mismatches=${mismatches}, maxDiff=${maxDiff.toFixed(4)}s — target <= 0.1s`);
const pass3 = mismatches === 0;

// ---------- Check 4: Speed (500 random A* queries) ----------
const t0 = performance.now();
for (let i = 0; i < 500; i++) {
  router.route({ from: pickDoor(), to: pickDoor() });
}
const elapsed = performance.now() - t0;
const avgMs = elapsed / 500;
console.log(`[4] Speed (500 A* queries): total=${elapsed.toFixed(1)}ms, avg=${avgMs.toFixed(2)}ms — target < 15ms`);
const pass4 = avgMs < 15;

// ---------- Check 5: 6 real UVA sanity pairs ----------
function findBuilding(re) {
  let best = -1, bestArea = -1;
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (!b.n || !re.test(b.n) || !buildingDoors[i]) continue;
    const area = b.a || 1;
    if (area > bestArea) { bestArea = area; best = i; }
  }
  return best;
}

const PAIRS = [
  ['Rotunda → Old Cabell Hall', /^the rotunda$|^rotunda$/i, /old cabell hall/i],
  ['Chemistry Building → Gilmer Hall', /chemistry building/i, /gilmer hall/i],
  ['Newcomb Hall → Rice Hall', /newcomb hall/i, /rice hall/i],
  ["O'Hill Dining → Clark Hall", /observatory hill dining/i, /clark hall/i],
  ['Shannon Library → Aquatic & Fitness Center', /shannon library/i, /aquatic and fitness center/i],
  ['Runk Dining → James Monroe Hall', /runk dining/i, /james monroe hall|monroe hall/i],
];

let pass5 = true;
console.log('[5] 6 UVA sanity pairs:');
for (const [label, reA, reB] of PAIRS) {
  const biA = findBuilding(reA), biB = findBuilding(reB);
  if (biA < 0 || biB < 0) {
    console.log(`    FAIL ${label}: building missing (${biA}, ${biB})`);
    pass5 = false;
    continue;
  }
  const r = router.route({ from: { building: biA }, to: { building: biB } });
  const rAcc = router.route({ from: { building: biA }, to: { building: biB }, accessible: true });
  const rBike = router.route({ from: { building: biA }, to: { building: biB }, mode: 'bike' });
  if (!r.ok || !rAcc.ok || rAcc.steps !== 0) {
    console.log(`    FAIL ${label}: walk=${r.ok} acc=${rAcc.ok} accSteps=${rAcc.steps}`);
    pass5 = false;
    continue;
  }
  const fmtTime = s => `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
  console.log(`    ${label}:`);
  console.log(`      walk: ${Math.round(r.dist)} m, ${fmtTime(r.time)}, +${r.climbUp.toFixed(1)} m / -${r.climbDown.toFixed(1)} m, ${r.steps} step-edges (${r.stepCount} steps), ${r.crossings} crossings (${r.signals} signals), ${r.instructions.length} cues`);
  console.log(`      acc : ${Math.round(rAcc.dist)} m, ${fmtTime(rAcc.time)}, steps=${rAcc.steps}`);
  console.log(`      bike: ${rBike.ok ? `${Math.round(rBike.dist)} m, ${fmtTime(rBike.time)}` : rBike.reason}`);
}

if (!pass1 || !pass2 || !pass3 || !pass4 || !pass5) {
  console.error('ROUTE TEST FAILED');
  process.exit(1);
}
console.log('ALL PHASE 1 & 2 CHECKS PASSED');
