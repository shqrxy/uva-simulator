// Assembles Grounds from the baked data, one stage at a time so the loading screen can show real progress.
import * as THREE from 'three';
import { Terrain } from './terrain.js';
import { buildBuildings } from './buildings.js';
import { paintSplat, splatMaterial, buildRoads, buildWalls, buildRails, roadWidth } from './ground.js';
import { buildFlora } from './flora.js';
import { findAcademicalVillage, buildAcademicalVillage, serpentineTester, statue, SCOTT_STADIUM, MCINTIRE } from './landmarks.js';
import { Footprints } from './player.js';
import { dm, cw, inside, distToSeg } from './geom.js';
import { buildCorner } from './corner.js';
import { buildCourts } from './courts.js';
import { buildAmbient } from './ambient.js';
import { buildVerve, VERVE_SITE } from './verve.js';

const IMPORTANT = /rotunda|pavilion|library|chapel|hall\b|stadium|arena|center|centre|school|observatory|museum|hospital|guesthouse|data science|karsh|gym|commons|theater|theatre|cabell|newcomb|clemons|brooks|range|amphitheat|college|institute|dining|house\b|monroe|garrett|madison|rice|thornton|clark|scott|davenport|disharoon|bryan|peabody|nau|gibson|gilmer|carr's hill|lambeth|chemistry|physics|olsson|minor|cocke|rouss|wilson|campbell|fralin|bayly|ruffner|bavaro|darden|law/i;

export async function buildWorld(scene, data, quality, step) {
  const world = data.world;
  await step(4, 'terrain');
  const terrain = new Terrain(data.terrain);
  // occupancy raster (2 m): bit 1 = keep trees/lamps clear; bit 2 = active vehicle road lane (for skybridge piers)
  const OC = 2, ow = Math.ceil((terrain.x1 - terrain.x0) / OC), oh = Math.ceil((terrain.z1 - terrain.z0) / OC), occ = new Uint8Array(ow * oh);
  const mark = (x, z, bit = 1) => {
    const i = Math.floor((x - terrain.x0) / OC), j = Math.floor((z - terrain.z0) / OC);
    if (i >= 0 && j >= 0 && i < ow && j < oh) occ[j * ow + i] |= bit;
  };
  for (const r of world.roads) {
    const p = dm(r.p), w = roadWidth(r) / 2 + 0.6;
    const isVehRoad = r.k === 'major' || r.k === 'minor' || r.k === 'service';
    const bit = isVehRoad ? 3 : 1;
    for (let i = 0; i < p.length - 2; i += 2) {
      const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.ceil(L / 1.5);
      for (let k = 0; k <= n; k++) {
        const x = p[i] + (p[i + 2] - p[i]) * k / n, z = p[i + 1] + (p[i + 3] - p[i + 1]) * k / n;
        for (let a = -w; a <= w; a += 1.5) for (let b = -w; b <= w; b += 1.5) mark(x + a, z + b, bit);
      }
    }
  }
  const isRoad = (x, z) => {
    const i = Math.floor((x - terrain.x0) / OC), j = Math.floor((z - terrain.z0) / OC);
    return i >= 0 && j >= 0 && i < ow && j < oh && (occ[j * ow + i] & 2) !== 0;
  };
  // Keep trees and lamps off Scott Stadium bowl, McIntire Amphitheatre, and all athletic courts/fields
  const markCircle = (cx, cz, rad) => { for (let a = -rad; a <= rad; a += 2) for (let b = -rad; b <= rad; b += 2) if (a * a + b * b <= rad * rad) mark(cx + a, cz + b, 1); };
  markCircle(SCOTT_STADIUM.cx, SCOTT_STADIUM.cz, SCOTT_STADIUM.radius);
  markCircle(MCINTIRE.cx, MCINTIRE.cz, MCINTIRE.radius);
  markCircle(VERVE_SITE.cx, VERVE_SITE.cz, VERVE_SITE.radius);
  for (const a of world.areas) {
    if (a.k !== 'pitch' && a.k !== 'track') continue;
    const p = dm(a.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    for (let x = x0 - 2; x <= x1 + 2; x += 2) for (let z = z0 - 2; z <= z1 + 2; z += 2) if (inside(x, z, p)) mark(x, z, 1);
  }
  const splat = paintSplat(world, terrain, quality === 'low' ? 2048 : 4096);
  scene.add(terrain.build(quality === 'low' ? 2 : 1, splatMaterial(splat, terrain)));

  await step(5, 'buildings');
  // the Academical Village is detected from names, then pavilions get hipped tin roofs and porticos
  const pre = world.buildings.filter(b => b.n || b.t === 'roof').map(b => { const p = cw(dm(b.p)); let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return { name: b.n, type: b.t, x: x / (p.length / 2), z: z / (p.length / 2), p, area: b.a || 0, part: false }; });
  const AV = findAcademicalVillage(pre);
  for (const b of world.buildings) {
    if (!b.n) continue;
    if (/^pavill?ion\s+[ivx]+\b/i.test(b.n)) { b.roof = b.roof || 'hipped'; b.mat = b.mat || 'brick'; if (b.h == null && b.lv == null) b.h = 13; }
  }
  const isScottSection = (b, r) => (b.n && /^\d{3}$/.test(b.n.trim()) && Math.hypot(r.x - SCOTT_STADIUM.cx, r.z - SCOTT_STADIUM.cz) < 145);
  const B = buildBuildings(world, terrain, { AV, isRoad, skip: (b, r) => {
    if (b.n && /\brotunda\b/i.test(b.n)) return true;
    // Skip generic brick-box extrusions of Scott Stadium seating sections, McIntire Amphitheatre & Contemplative Commons (rebuilt architecturally in landmarks.js)
    if (isScottSection(b, r)) return true;
    if (b.n && /^mcintire amphitheatre$/i.test(b.n.trim())) return true;
    if (b.n && /^contemplative commons$/i.test(b.n.trim())) return true;
    if (!AV) return false;
    // Never skip Lawn colonnade roofs or named Pavilions
    if (b.t === 'roof') return false;
    if (b.n && /^pavill?ion\s+[ivx]+\b/i.test(b.n)) return false;
    // Skip all overlapping OSM Rotunda footprints and small foreground building:part
    // fragments obscuring the South Portico steps; nearby Pavilions sit > 50 m away.
    if (Math.hypot(r.x - AV.rot.x, r.z - AV.rot.z) < 40 || inside(AV.rot.x, AV.rot.z, r.p)) return true;
    for (let i = 0; i < r.p.length; i += 2) {
      const j = (i + 2) % r.p.length;
      if (distToSeg(AV.rot.x, AV.rot.z, r.p[i], r.p[i + 1], r.p[j], r.p[j + 1])[0] < 30) return true;
    }
    return false;
  } });
  scene.add(B.group);
  const corner = buildCorner(world, terrain, B.records); scene.add(corner.group);
  const fp = new Footprints(B.records);
  if (corner.colliders?.length) fp.circles.push(...corner.colliders);
  if (corner.segments?.length) fp.addSegments(corner.segments);
  const blocked = (x, z, pad = 1) => {
    if (fp.insideAny(x, z, pad)) return true;
    const i = Math.floor((x - terrain.x0) / OC), j = Math.floor((z - terrain.z0) / OC);
    return i < 0 || j < 0 || i >= ow || j >= oh || (occ[j * ow + i] & 1) !== 0;
  };

  await step(6, 'lawn');
  const ground = buildRoads(world, terrain); scene.add(ground.group);
  const walls = buildWalls(world, terrain, serpentineTester(AV));
  scene.add(walls.group);
  if (walls.colliders?.length) fp.addSegments(walls.colliders);
  scene.add(buildRails(world, terrain));
  const courts = buildCourts(world, terrain); scene.add(courts.group);

  await step(7, 'rotunda');
  const av = buildAcademicalVillage(AV, terrain, world); scene.add(av.group);
  fp.circles.push(...av.colliders);
  if (av.segments?.length) fp.addSegments(av.segments);
  // statues from OSM points (Homer at the foot of the Lawn, Jefferson by the Rotunda, and others)
  for (const p of world.pois) {
    if (!p.n) continue;
    if ((p.k === 'artwork' || p.k === 'memorial' || p.k === 'monument' || p.art === 'statue' || p.art === 'sculpture') && /homer|jefferson|statue|washington|lincoln|aeneas|jouett|clark/i.test(p.n)) {
      const x = p.x / 10, z = p.z / 10; const face = AV ? Math.atan2(AV.rot.x - x, AV.rot.z - z) : 0;
      scene.add(statue(x, z, terrain, { seated: /homer/i.test(p.n), facing: face }));
      fp.circles.push({ x, z, r: 1.2 });
    }
  }

  await step(8, 'trees');
  const flora = buildFlora(world, terrain, blocked, quality);
  scene.add(flora.group);
  const ambient = buildAmbient(world, terrain, AV, quality, { stadiumInfo: av.stadiumInfo, fp, isRoad, cornerShops: corner.shops });
  scene.add(ambient.group);
  const verve = buildVerve(terrain, quality);
  scene.add(verve.group);
  if (verve.segments?.length) fp.addSegments(verve.segments);

  // Pre-decode named area polygons once so placeName() does zero per-frame allocations
  const areasDecoded = [];
  for (const a of world.areas) {
    if (!a.n) continue;
    const p = dm(a.p);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < z0) z0 = p[i + 1]; if (p[i + 1] > z1) z1 = p[i + 1];
    }
    areasDecoded.push({ n: a.n, k: a.k, p, x0, z0, x1, z1 });
  }

  // landmark list for the menu orbit, the map and "visited" tracking
  const seen = new Set();
  const namedBuildings = B.records.filter(r => r.name && !r.part && r.area > 60)
    .filter(r => !(/^\d{3}$/.test(r.name.trim()) && Math.hypot(r.x - SCOTT_STADIUM.cx, r.z - SCOTT_STADIUM.cz) < 145))
    .filter(r => !(/\brotunda\b/i.test(r.name) && AV && r.name !== AV.rot.name))
    .filter(r => { const k = r.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  const scottLandmark = { name: 'Scott Stadium', type: 'stadium', x: SCOTT_STADIUM.cx, z: SCOTT_STADIUM.cz, area: 18000, score: 12 };
  const named = [...namedBuildings, scottLandmark, verve.landmark, ...corner.shops, ...courts.courtLandmarks];
  const landmarks = namedBuildings.map(r => ({ ...r, score: (IMPORTANT.test(r.name) ? 2 : 0) + Math.log10(r.area) + (/rotunda/i.test(r.name) ? 50 : 0) + (/pavilion|lawn|cabell|chapel|library/i.test(r.name) ? 3 : 0) }))
    .sort((a, b) => b.score - a.score).slice(0, 70);
  landmarks.push(scottLandmark, verve.landmark, ...corner.shops, ...courts.courtLandmarks);
  return { terrain, records: B.records, fp, flora, facadeMats: B.facadeMats, AV, av, areasDecoded, landmarks, named, corner, cornerShops: corner.shops, ambient, verve, roadsNamed: ground.named, splat };
}
