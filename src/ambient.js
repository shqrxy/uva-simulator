// §13 Living-Campus Simulation for UVA Simulator:
// - Directed road graph with smooth turns, real roadWidth()-based right-hand lanes, O(N) lane-bucketed
//   car-following, O(1) incremental chain sampling, 5 vehicle silhouettes (sedan/SUV/hatch/van/pickup),
//   headlight cones at dusk/night, corner-mounted traffic signals with crosswalks & cross-axis occupancy.
// - Live UTS Buses (Gold, Green, Silver, Orange, Northline) & Charlottesville Free Trolley on continuous
//   connected routes with 4–6 s dwells at real UVA stops, exposed for 2D map markers & hop-on riding.
// - Wall-filtered connected footpaths, walking pairs/trios, crosswalk pausing, seated students on Lawn
//   steps/benches & Corner patios, daylight Lawn frisbee toss, 16 instanced cyclists, aligned Scott Stadium
//   crowd, and road/wall-aware Lawn squirrels & colonnade-perched birds.
// - 3-tier distance LOD (<180 m full, 180–450 m reduced cadence, >450 m culled) with zero per-frame allocations.
import * as THREE from 'three';
import { dm, hash } from './geom.js';
import { roadWidth } from './ground.js';
import { inCorner } from './corner.js';
import { SCOTT_STADIUM } from './landmarks.js';

const MAJOR_ROAD_RE = /emmet|university avenue|jefferson park|west main|alderman|mccormick|ivy road|fontaine|barracks|rugby road|preston|roosevelt brown/i;
const BUS_ROAD_RE = /emmet|university avenue|jefferson park|alderman|mccormick|west main|ivy road/i;
const TROLLEY_ROAD_RE = /university avenue|west main/i;

const DENSITY_MULT = { low: 0.55, normal: 1.0, busy: 1.45 };

export function buildAmbient(world, terrain, AV, quality = 'medium', opts = {}) {
  const { stadiumInfo = null, fp = null, isRoad = null, cornerShops = [] } = opts;
  const group = new THREE.Group();
  group.name = 'ambient-life';
  const low = quality === 'low';

  const roadChains = buildRoadChains(world);
  const signals = buildTrafficSignals(world, roadChains, terrain, group);
  buildStopSigns(world, roadChains, signals, terrain, group);
  const stops = buildTransitStops(AV, cornerShops, roadChains);
  const traffic = buildTraffic(roadChains, signals, stops, terrain, group, low);
  const pedestrians = buildPedestrians(world, terrain, AV, group, low, stadiumInfo, fp, cornerShops, isRoad);
  const cyclists = buildCyclists(world, roadChains, terrain, group, low, fp);
  const animals = buildAnimals(terrain, AV, group, low, fp, isRoad);

  let densityKey = 'normal';
  let densityScale = 1.0;
  let lodFrame = 0;

  // Pre-allocated transit state objects exposed to map.js & main.js (zero per-frame allocations)
  const transitState = traffic.transit.map((b, idx) => ({
    id: idx,
    name: b.name,
    line: b.line,
    isTrolley: b.isTrolley,
    color: b.mapColor,
    x: 0, y: 0, z: 0, yaw: 0, speed: 0,
    stopped: false, stopName: ''
  }));

  const api = {
    group,
    trafficProx: 0,
    setDensity(d) {
      densityKey = DENSITY_MULT[d] ? d : 'normal';
      densityScale = DENSITY_MULT[densityKey];
    },
    getTransitState() { return transitState; },
    getStops() { return stops; },
    nearestTransit(x, z, maxDist = 8.5) {
      let best = null, bestD = maxDist;
      for (let i = 0; i < transitState.length; i++) {
        const b = transitState[i];
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < bestD) { bestD = d; best = b; }
      }
      return best;
    },
    update(dt, hour, night, tAll, focus = null, playerPos = null) {
      lodFrame = (lodFrame + 1) & 1023;
      updateSignals(signals, tAll);
      api.trafficProx = updateTraffic(traffic, signals, stops, terrain, dt, night, focus, playerPos, densityScale, lodFrame, transitState);
      updatePedestrians(pedestrians, signals, terrain, dt, hour, tAll, focus, densityScale, lodFrame, fp, isRoad);
      updateCyclists(cyclists, signals, terrain, dt, focus, densityScale, lodFrame);
      updateAnimals(animals, terrain, dt, tAll, focus, fp, isRoad);
    }
  };
  return api;
}

// ============================================================================
// 1. DIRECTED ROAD GRAPH, O(1) SAMPLING, CORNER SIGNALS & CROSSWALKS
// ============================================================================

function normalizeRoadName(n) {
  if (!n) return '';
  return n.replace(/\s+(north|south|east|west|extended)$/i, '').trim().toLowerCase();
}

function buildRoadChains(world) {
  const byName = new Map();
  for (const r of world.roads) {
    if (!r.n || !MAJOR_ROAD_RE.test(r.n)) continue;
    const p = dm(r.p);
    if (p.length < 4) continue;
    const pts = [];
    for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
    const key = normalizeRoadName(r.n);
    const rw = roadWidth(r);
    if (!byName.has(key)) byName.set(key, { name: r.n, key, segs: [], wSum: 0, wCnt: 0 });
    const entry = byName.get(key);
    entry.segs.push(pts);
    entry.wSum += rw;
    entry.wCnt += 1;
  }

  const chains = [];
  for (const { name, key, segs, wSum, wCnt } of byName.values()) {
    const avgW = wCnt ? wSum / wCnt : 7.6;
    const laneOff = Math.max(1.45, Math.min(3.1, avgW * 0.25));
    const unused = segs.map(s => s.slice());
    while (unused.length) {
      let cur = unused.pop();
      let grew = true;
      while (grew) {
        grew = false;
        const head = cur[0], tail = cur[cur.length - 1];
        let bestIdx = -1, bestMode = 0, bestD = 22;
        for (let i = 0; i < unused.length; i++) {
          const s = unused[i], s0 = s[0], s1 = s[s.length - 1];
          const dTT = Math.hypot(tail[0] - s0[0], tail[1] - s0[1]);
          const dTR = Math.hypot(tail[0] - s1[0], tail[1] - s1[1]);
          const dHT = Math.hypot(head[0] - s1[0], head[1] - s1[1]);
          const dHR = Math.hypot(head[0] - s0[0], head[1] - s0[1]);
          if (dTT < bestD) { bestD = dTT; bestIdx = i; bestMode = 1; }
          if (dTR < bestD) { bestD = dTR; bestIdx = i; bestMode = 2; }
          if (dHT < bestD) { bestD = dHT; bestIdx = i; bestMode = 3; }
          if (dHR < bestD) { bestD = dHR; bestIdx = i; bestMode = 4; }
        }
        if (bestIdx >= 0) {
          const s = unused.splice(bestIdx, 1)[0];
          if (bestMode === 1) cur = cur.concat(s.slice(1));
          else if (bestMode === 2) cur = cur.concat(s.reverse().slice(1));
          else if (bestMode === 3) cur = s.slice(0, -1).concat(cur);
          else cur = s.reverse().slice(0, -1).concat(cur);
          grew = true;
        }
      }
      const cum = [0];
      for (let i = 1; i < cur.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(cur[i][0] - cur[i - 1][0], cur[i][1] - cur[i - 1][1]));
      }
      const len = cum[cum.length - 1];
      if (len >= 55) {
        chains.push({
          id: chains.length, name, key, pts: cur, cum, len,
          width: avgW, laneOff,
          isBus: BUS_ROAD_RE.test(name),
          isTrolley: TROLLEY_ROAD_RE.test(name),
          startLinks: [], endLinks: []
        });
      }
    }
  }
  chains.sort((a, b) => b.len - a.len);
  chains.forEach((c, idx) => { c.id = idx; });

  // Build directed road graph: connect chain endpoints to any other chain vertex within 18 m
  const LINK_RADIUS = 18;
  for (let i = 0; i < chains.length; i++) {
    const A = chains[i];
    const ends = [
      { pt: A.pts[0], list: A.startLinks },
      { pt: A.pts[A.pts.length - 1], list: A.endLinks }
    ];
    for (const end of ends) {
      for (let j = 0; j < chains.length; j++) {
        if (i === j) continue;
        const B = chains[j];
        let bestK = -1, bestD = LINK_RADIUS;
        for (let k = 0; k < B.pts.length; k++) {
          const d = Math.hypot(B.pts[k][0] - end.pt[0], B.pts[k][1] - end.pt[1]);
          if (d < bestD) { bestD = d; bestK = k; }
        }
        if (bestK >= 0) {
          const distOnB = B.cum[bestK];
          if (B.len - distOnB > 35) end.list.push({ toChain: B, toDir: 1, toDist: distOnB, toSeg: Math.min(B.cum.length - 2, bestK) });
          if (distOnB > 35) end.list.push({ toChain: B, toDir: -1, toDist: distOnB, toSeg: Math.max(0, bestK - 1) });
        }
      }
    }
  }
  return chains;
}

const _sampleOut = { x: 0, z: 0, dx: 0, dz: 1, rx: -1, rz: 0, yaw: 0, segIdx: 0 };

function sampleChain(chain, dist, laneOffset = 0, dir = 1, hintIdx = -1, out = _sampleOut, fixedSide = false) {
  const d = Math.max(0, Math.min(chain.len, dist));
  const cum = chain.cum, pts = chain.pts, maxSeg = cum.length - 2;
  let lo = hintIdx;
  if (lo >= 0 && lo <= maxSeg) {
    while (lo < maxSeg && cum[lo + 1] < d) lo++;
    while (lo > 0 && cum[lo] > d) lo--;
  } else {
    lo = 0; let hi = maxSeg;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid - 1;
    }
  }
  const segLen = Math.max(1e-4, cum[lo + 1] - cum[lo]);
  const t = (d - cum[lo]) / segLen;
  const x0 = pts[lo][0], z0 = pts[lo][1], x1 = pts[lo + 1][0], z1 = pts[lo + 1][1];
  const baseDx = (x1 - x0) / segLen, baseDz = (z1 - z0) / segLen;
  let dx = baseDx, dz = baseDz;
  if (dir < 0) { dx = -dx; dz = -dz; }
  const rx = fixedSide ? -baseDz : -dz;
  const rz = fixedSide ? baseDx : dx;
  out.x = x0 + (x1 - x0) * t + rx * laneOffset;
  out.z = z0 + (z1 - z0) * t + rz * laneOffset;
  out.dx = dx; out.dz = dz;
  out.rx = rx; out.rz = rz;
  out.yaw = Math.atan2(dx, dz);
  out.segIdx = lo;
  return out;
}

function buildTrafficSignals(world, chains, terrain, parent) {
  const spots = [];
  if (Array.isArray(world.signals) && world.signals.length) {
    for (const s of world.signals) spots.push({ x: s.x / 10, z: s.z / 10 });
  } else {
    for (let i = 0; i < chains.length; i++) {
      for (let j = i + 1; j < chains.length; j++) {
        if (chains[i].key === chains[j].key) continue;
        const A = chains[i].pts, B = chains[j].pts;
        for (let a = 0; a < A.length; a += 2) {
          for (let b = 0; b < B.length; b += 2) {
            if (Math.hypot(A[a][0] - B[b][0], A[a][1] - B[b][1]) < 16) {
              const mx = (A[a][0] + B[b][0]) * 0.5, mz = (A[a][1] + B[b][1]) * 0.5;
              if (!spots.some(s => Math.hypot(s.x - mx, s.z - mz) < 38)) spots.push({ x: mx, z: mz });
            }
          }
        }
      }
    }
  }

  const chosen = spots.slice(0, 24);
  const signals = [];
  if (!chosen.length) return signals;

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.45, metalness: 0.72 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.6, metalness: 0.3 });
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 6.2, 8);
  const armGeo = new THREE.CylinderGeometry(0.075, 0.095, 5.4, 7);
  armGeo.rotateZ(Math.PI / 2);
  const headGeo = new THREE.BoxGeometry(0.36, 1.02, 0.34);
  const bulbGeo = new THREE.SphereGeometry(0.115, 8, 8);

  const sigGroup = new THREE.Group();
  sigGroup.name = 'traffic-signals';

  // Compute real road tangent & road width at each intersection
  const intersectionGeom = (px, pz) => {
    let bestD = 1e9, bestDx = 0, bestDz = 1, bestW = 9.0, crossW = 7.6;
    for (const ch of chains) {
      const pts = ch.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) * 0.5, mz = (pts[i][1] + pts[i + 1][1]) * 0.5;
        const d = Math.hypot(mx - px, mz - pz);
        if (d < bestD) {
          const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz) || 1;
          bestD = d; bestDx = dx / L; bestDz = dz / L; bestW = ch.width;
        } else if (d < 22) {
          const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz) || 1;
          if (Math.abs((dx / L) * bestDx + (dz / L) * bestDz) < 0.45) crossW = Math.max(crossW, ch.width);
        }
      }
    }
    return { ax: bestDx, az: bestDz, ang: Math.atan2(bestDx, bestDz), halfA: bestW * 0.5, halfB: crossW * 0.5 };
  };

  // Pre-collect crosswalk stripe transforms for a single InstancedMesh
  const crosswalkBars = [];

  chosen.forEach((pt, idx) => {
    const y = terrain.heightAt(pt.x, pt.z);
    const phaseOffset = hash(idx * 17.3) * 34;
    const { ax, az, ang, halfA, halfB } = intersectionGeom(pt.x, pt.z);
    const rx = -az, rz = ax;
    // Place poles cleanly outside the actual road width on the sidewalk corners
    const offA = Math.max(5.4, halfB + 1.9);
    const offB = Math.max(5.4, halfA + 1.9);
    const corners = [
      { sa: 1, sb: 1, rotY: ang + Math.PI, axis: 'A' },
      { sa: -1, sb: -1, rotY: ang, axis: 'A' },
      { sa: 1, sb: -1, rotY: ang - Math.PI / 2, axis: 'B' },
      { sa: -1, sb: 1, rotY: ang + Math.PI / 2, axis: 'B' },
    ];
    const aMats = {
      r: new THREE.MeshBasicMaterial({ color: 0x3a0c0c }),
      y: new THREE.MeshBasicMaterial({ color: 0x3a2f08 }),
      g: new THREE.MeshBasicMaterial({ color: 0x0b3a1c })
    };
    const bMats = {
      r: new THREE.MeshBasicMaterial({ color: 0x3a0c0c }),
      y: new THREE.MeshBasicMaterial({ color: 0x3a2f08 }),
      g: new THREE.MeshBasicMaterial({ color: 0x0b3a1c })
    };

    for (const c of corners) {
      const cx = pt.x + ax * c.sa * offA + rx * c.sb * offB;
      const cz = pt.z + az * c.sa * offA + rz * c.sb * offB;
      const g = new THREE.Group();
      g.position.set(cx, terrain.heightAt(cx, cz), cz);
      g.rotation.y = c.rotY;
      const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.y = 3.1; g.add(pole);
      const arm = new THREE.Mesh(armGeo, poleMat); arm.position.set(2.6, 5.85, 0); g.add(arm);
      const mats = c.axis === 'A' ? aMats : bMats;
      for (const hx of [2.4, 4.3]) {
        const box = new THREE.Mesh(headGeo, housingMat); box.position.set(hx, 5.38, 0); g.add(box);
        for (const fz of [0.18, -0.18]) {
          const bR = new THREE.Mesh(bulbGeo, mats.r); bR.position.set(hx, 5.68, fz); g.add(bR);
          const bY = new THREE.Mesh(bulbGeo, mats.y); bY.position.set(hx, 5.38, fz); g.add(bY);
          const bG = new THREE.Mesh(bulbGeo, mats.g); bG.position.set(hx, 5.08, fz); g.add(bG);
        }
      }
      sigGroup.add(g);
    }

    // Subtle white crosswalk bars on all 4 approaches
    const stripeSpacing = 1.15;
    for (const side of [-1, 1]) {
      // Crosswalk across axis A (bars oriented along axis A)
      const nA = Math.max(4, Math.floor((halfA * 2 - 1.0) / stripeSpacing));
      for (let k = 0; k < nA; k++) {
        const lat = (k - (nA - 1) * 0.5) * stripeSpacing;
        const bx = pt.x + ax * side * (halfB + 1.35) + rx * lat;
        const bz = pt.z + az * side * (halfB + 1.35) + rz * lat;
        crosswalkBars.push({ x: bx, y: terrain.heightAt(bx, bz) + 0.045, z: bz, rotY: ang });
      }
      // Crosswalk across axis B (bars oriented along axis B)
      const nB = Math.max(4, Math.floor((halfB * 2 - 1.0) / stripeSpacing));
      for (let k = 0; k < nB; k++) {
        const lat = (k - (nB - 1) * 0.5) * stripeSpacing;
        const bx = pt.x + rx * side * (halfA + 1.35) + ax * lat;
        const bz = pt.z + rz * side * (halfA + 1.35) + az * lat;
        crosswalkBars.push({ x: bx, y: terrain.heightAt(bx, bz) + 0.045, z: bz, rotY: ang + Math.PI / 2 });
      }
    }

    signals.push({
      x: pt.x, z: pt.z, y, ax, az, halfA, halfB,
      phaseOffset, aState: 'green', bState: 'red',
      occA: false, occB: false,
      aMats, bMats
    });
  });

  if (crosswalkBars.length) {
    const barGeo = new THREE.PlaneGeometry(0.46, 2.35);
    barGeo.rotateX(-Math.PI / 2);
    const barMat = new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2 });
    const cwMesh = new THREE.InstancedMesh(barGeo, barMat, crosswalkBars.length);
    const dObj = new THREE.Object3D();
    for (let i = 0; i < crosswalkBars.length; i++) {
      const b = crosswalkBars[i];
      dObj.position.set(b.x, b.y, b.z);
      dObj.rotation.set(0, b.rotY, 0);
      dObj.updateMatrix();
      cwMesh.setMatrixAt(i, dObj.matrix);
    }
    cwMesh.instanceMatrix.needsUpdate = true;
    cwMesh.receiveShadow = true;
    sigGroup.add(cwMesh);
  }

  parent.add(sigGroup);
  return signals;
}

function updateSignals(signals, tAll) {
  const CYCLE = 34;
  for (let i = 0; i < signals.length; i++) {
    const s = signals[i];
    const t = (tAll + s.phaseOffset) % CYCLE;
    let a = 'red', b = 'red';
    if (t < 13.5) { a = 'green'; b = 'red'; }
    else if (t < 16.5) { a = 'yellow'; b = 'red'; }
    else if (t < 17.5) { a = 'red'; b = 'red'; }
    else if (t < 30.5) { a = 'red'; b = 'green'; }
    else if (t < 33.5) { a = 'red'; b = 'yellow'; }

    if (a !== s.aState) {
      s.aState = a;
      s.aMats.r.color.setHex(a === 'red' ? 0xff2b22 : 0x330d0d);
      s.aMats.y.color.setHex(a === 'yellow' ? 0xffc418 : 0x332908);
      s.aMats.g.color.setHex(a === 'green' ? 0x1ee668 : 0x0a3319);
    }
    if (b !== s.bState) {
      s.bState = b;
      s.bMats.r.color.setHex(b === 'red' ? 0xff2b22 : 0x330d0d);
      s.bMats.y.color.setHex(b === 'yellow' ? 0xffc418 : 0x332908);
      s.bMats.g.color.setHex(b === 'green' ? 0x1ee668 : 0x0a3319);
    }
    // Reset per-frame cross-axis intersection occupancy
    s.occA = false;
    s.occB = false;
  }
}

function makeStopSignTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  const cx = 128, cy = 128, r = 118;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#c81d25'; ctx.fill();
  ctx.lineWidth = 10; ctx.strokeStyle = '#f8f8f6'; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 66px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('STOP', cx, cy + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildStopSigns(world, chains, signals, terrain, parent) {
  const spots = [];
  const nearSignal = (x, z) => signals.some(s => Math.hypot(s.x - x, s.z - z) < 28);
  const nearStop = (x, z) => spots.some(s => Math.hypot(s.x - x, s.z - z) < 34);

  // Collect secondary/non-signal intersections from road chains and smaller named streets
  const localSegs = [];
  for (const r of world.roads) {
    if (!/^(residential|service|tertiary|unclassified|minor)$/.test(r.k || '')) continue;
    const p = dm(r.p);
    if (p.length >= 4 && Math.hypot(p[0], p[1]) < 1200) {
      localSegs.push({ x0: p[0], z0: p[1], x1: p[p.length - 2], z1: p[p.length - 1], w: roadWidth(r) });
    }
  }

  for (let i = 0; i < chains.length && spots.length < 60; i++) {
    const ch = chains[i];
    for (let k = 0; k < ch.pts.length - 1 && spots.length < 60; k += 2) {
      const px = ch.pts[k][0], pz = ch.pts[k][1];
      const nx = ch.pts[k + 1][0], nz = ch.pts[k + 1][1];
      const dx = nx - px, dz = nz - pz, L = Math.hypot(dx, dz) || 1;
      const ax = dx / L, az = dz / L, rx = -az, rz = ax;
      const side = (k % 4 === 0 ? 1 : -1) * (ch.width * 0.5 + 1.55);
      // Match endpoints of local streets meeting this corridor
      let hit = false;
      for (let j = 0; j < localSegs.length; j++) {
        const s = localSegs[j];
        if (Math.hypot(s.x0 - px, s.z0 - pz) < 16 || Math.hypot(s.x1 - px, s.z1 - pz) < 16) { hit = true; break; }
      }
      if (!hit) continue;
      const sx = px + rx * side, sz = pz + rz * side;
      if (nearSignal(sx, sz) || nearStop(sx, sz)) continue;
      spots.push({ x: sx, z: sz, yaw: Math.atan2(ax, az) + Math.PI });
    }
  }

  if (!spots.length) return;
  const g = new THREE.Group(); g.name = 'stop-signs';
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.045, 2.55, 6);
  poleGeo.translate(0, 1.275, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x767c84, roughness: 0.5, metalness: 0.65 });
  const signGeo = new THREE.PlaneGeometry(0.76, 0.76);
  const signMat = new THREE.MeshStandardMaterial({ map: makeStopSignTex(), transparent: true, alphaTest: 0.15, roughness: 0.35, side: THREE.DoubleSide });

  const poles = new THREE.InstancedMesh(poleGeo, poleMat, spots.length);
  const signs = new THREE.InstancedMesh(signGeo, signMat, spots.length);
  const dObj = new THREE.Object3D();
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const y = terrain.heightAt(s.x, s.z);
    dObj.position.set(s.x, y, s.z);
    dObj.rotation.set(0, s.yaw, 0);
    dObj.scale.set(1, 1, 1);
    dObj.updateMatrix();
    poles.setMatrixAt(i, dObj.matrix);
    dObj.position.set(s.x, y + 2.38, s.z);
    dObj.updateMatrix();
    signs.setMatrixAt(i, dObj.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  signs.instanceMatrix.needsUpdate = true;
  poles.castShadow = false;
  signs.castShadow = false;
  g.add(poles, signs);
  parent.add(g);
}

// ============================================================================
// 2. VEHICLES (5 SILHOUETTES, HEADLIGHT CONES, ROAD GRAPH) & LIVE UVA TRANSIT
// ============================================================================

const CAR_COLORS = [
  0xd8dde3, 0x2a3038, 0x6c7580, 0xf2f3f5, 0x1e3557, 0x7c2228,
  0x2c4a3a, 0x4b5c73, 0xb8a892, 0x1c1e22, 0xc95a22, 0x3d4654
];

// Vehicle archetype proportions (sedan, suv, hatch, van, pickup)
const VEH_TYPES = [
  { name: 'sedan',  bw: 1.0,  bh: 1.0,  bl: 1.0,  cw: 1.0,  ch: 1.0,  cl: 1.0,  cz: -0.22, cy: 1.08 },
  { name: 'suv',    bw: 1.04, bh: 1.24, bl: 1.06, cw: 1.04, ch: 1.18, cl: 1.32, cz: -0.28, cy: 1.32 },
  { name: 'hatch',  bw: 0.94, bh: 0.98, bl: 0.86, cw: 0.96, ch: 1.04, cl: 1.08, cz: -0.34, cy: 1.06 },
  { name: 'van',    bw: 1.06, bh: 1.48, bl: 1.14, cw: 1.04, ch: 1.38, cl: 1.72, cz: -0.18, cy: 1.46 },
  { name: 'pickup', bw: 1.05, bh: 1.16, bl: 1.14, cw: 1.02, ch: 1.12, cl: 0.72, cz:  0.48, cy: 1.24 },
];

function buildTransitStops(AV, cornerShops, chains) {
  const rx = AV?.rot?.x ?? 0, rz = AV?.rot?.z ?? 0;
  const bodos = cornerShops.find(s => /bodo/i.test(s.name));
  const rawStops = [
    { name: 'Rotunda / University Ave', x: rx + 24, z: rz - 44 },
    { name: 'The Corner', x: bodos ? bodos.x : 340, z: bodos ? bodos.z : 58 },
    { name: 'Central Grounds / Emmet St', x: -165, z: 22 },
    { name: 'Alderman Rd Dorms', x: -580, z: 185 },
    { name: 'Scott Stadium', x: SCOTT_STADIUM.cx + 125, z: SCOTT_STADIUM.cz - 85 },
    { name: 'UVA Hospital / JPA', x: 185, z: 420 }
  ];
  // Snap each stop onto the nearest bus/trolley road chain point so dwell checks are exact
  const stops = [];
  for (const rs of rawStops) {
    let bestX = rs.x, bestZ = rs.z, bestD = 1e9;
    for (const ch of chains) {
      if (!ch.isBus && !ch.isTrolley) continue;
      for (let i = 0; i < ch.pts.length; i++) {
        const d = Math.hypot(ch.pts[i][0] - rs.x, ch.pts[i][1] - rs.z);
        if (d < bestD) { bestD = d; bestX = ch.pts[i][0]; bestZ = ch.pts[i][1]; }
      }
    }
    stops.push({ name: rs.name, x: bestX, z: bestZ });
  }
  return stops;
}

function buildTraffic(chains, signals, stops, terrain, parent, low) {
  const maxCars = low ? 85 : 165;
  const cars = [];
  const totalLen = chains.reduce((s, c) => s + c.len, 0) || 1;
  const laneBuckets = Array.from({ length: chains.length * 2 }, () => []);

  if (chains.length) {
    for (let i = 0; i < maxCars; i++) {
      let pick = hash(i * 31.7) * totalLen;
      let chain = chains[0];
      for (const c of chains) {
        if (pick <= c.len) { chain = c; break; }
        pick -= c.len;
      }
      const dir = i % 2 === 0 ? 1 : -1;
      const dist = hash(i * 19.1 + 3) * chain.len;
      const maxSpeed = 8.4 + hash(i * 7.3) * 4.4;
      const rType = hash(i * 11.9);
      const typeIdx = rType < 0.44 ? 0 : rType < 0.72 ? 1 : rType < 0.84 ? 2 : rType < 0.92 ? 3 : 4;
      const vType = VEH_TYPES[typeIdx];
      const color = typeIdx === 3 ? (i % 2 === 0 ? 0xf2f3f5 : 0x1e3557) : CAR_COLORS[i % CAR_COLORS.length];
      const car = {
        idx: i, chain, dir, dist, segIdx: -1,
        speed: maxSpeed * 0.75, prevSpeed: maxSpeed * 0.75,
        maxSpeed, vType,
        slotRank: i / maxCars,
        wheelSpin: hash(i * 5.1) * Math.PI * 2,
        suspPitch: 0,
        color,
        x: 0, z: 0, yaw: 0, blocked: false, hidden: false
      };
      cars.push(car);
    }
  }

  const bodyGeo = new THREE.BoxGeometry(1.86, 0.64, 4.32);
  const cabinGeo = new THREE.BoxGeometry(1.56, 0.56, 2.25);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 1.98, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const lampGeo = new THREE.BoxGeometry(1.52, 0.16, 0.12);
  // Subtle forward headlight pool quad projected onto the road at dusk/night
  const glowGeo = new THREE.PlaneGeometry(2.6, 7.2);
  glowGeo.rotateX(-Math.PI / 2);
  glowGeo.translate(0, 0, 5.6);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.30, metalness: 0.45 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.16, metalness: 0.58 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.85, metalness: 0.2 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8e2, emissive: 0xfff2c2, emissiveIntensity: 0.35, roughness: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff2218, emissiveIntensity: 0.55, roughness: 0.25 });
  const glowMat = new THREE.MeshBasicMaterial({
    map: makeHeadlightGlowTex(), transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending
  });

  const n = Math.max(1, cars.length);
  const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, n);
  const cabinMesh = new THREE.InstancedMesh(cabinGeo, cabinMat, n);
  const wheelFrontMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, n);
  const wheelRearMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, n);
  const headMesh = new THREE.InstancedMesh(lampGeo, headMat, n);
  const tailMesh = new THREE.InstancedMesh(lampGeo, tailMat, n);
  const headGlowMesh = new THREE.InstancedMesh(glowGeo, glowMat, n);

  const col = new THREE.Color();
  cars.forEach((c, i) => {
    bodyMesh.setColorAt(i, col.setHex(c.color));
    tailMesh.setColorAt(i, col.setHex(0xb81a1a));
  });
  if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
  if (tailMesh.instanceColor) tailMesh.instanceColor.needsUpdate = true;
  bodyMesh.castShadow = false;
  for (const m of [bodyMesh, cabinMesh, wheelFrontMesh, wheelRearMesh, headMesh, tailMesh, headGlowMesh]) {
    m.frustumCulled = false;
    parent.add(m);
  }

  // UTS Buses (Gold, Green, Silver, Orange, Northline) & Charlottesville Free Trolley
  const busChains = chains.filter(c => c.isBus);
  const trolleyChains = chains.filter(c => c.isTrolley);
  const transit = [];
  const utsDefs = [
    { line: 'GOLD LINE',   color: '#e5b024' },
    { line: 'GREEN LINE',  color: '#2ca85c' },
    { line: 'SILVER LINE', color: '#9aa8bd' },
    { line: 'ORANGE LINE', color: '#e57200' },
    { line: 'NORTHLINE',   color: '#4a88e0' },
    { line: 'GOLD LINE',   color: '#e5b024' },
    { line: 'SILVER LINE', color: '#9aa8bd' },
    { line: 'GREEN LINE',  color: '#2ca85c' },
  ];

  for (let i = 0; i < (low ? 7 : 12); i++) {
    const ch = busChains[i % Math.max(1, busChains.length)] || chains[0];
    if (!ch) break;
    const def = utsDefs[i % utsDefs.length];
    const bus = createUTSBusMesh(def.line);
    parent.add(bus.group);
    transit.push({
      mesh: bus.group, axles: bus.axles,
      name: `UTS ${def.line}`, line: def.line, isTrolley: false, mapColor: def.color,
      chain: ch, dir: i % 2 === 0 ? 1 : -1,
      dist: ((i + 0.35) / 12) * ch.len, segIdx: -1,
      speed: 7.2, maxSpeed: 8.8, wheelSpin: 0,
      dwellTimer: 0, stopCooldown: 0, stopName: ''
    });
  }

  for (let i = 0; i < 3; i++) {
    const ch = trolleyChains[i % Math.max(1, trolleyChains.length)] || busChains[0] || chains[0];
    if (!ch) break;
    const trol = createTrolleyMesh();
    parent.add(trol.group);
    transit.push({
      mesh: trol.group, axles: trol.axles,
      name: 'FREE TROLLEY', line: 'FREE TROLLEY', isTrolley: true, mapColor: '#1c7a4c',
      chain: ch, dir: i === 0 ? 1 : -1,
      dist: (i === 0 ? 0.25 : 0.72) * ch.len, segIdx: -1,
      speed: 6.4, maxSpeed: 7.4, wheelSpin: 0,
      dwellTimer: 0, stopCooldown: 0, stopName: ''
    });
  }

  return {
    chains, cars, laneBuckets, transit,
    bodyMesh, cabinMesh, wheelFrontMesh, wheelRearMesh, headMesh, tailMesh, headGlowMesh,
    cabinMat, headMat, tailMat, glowMat,
    dummy: new THREE.Object3D(),
    tmpCol: new THREE.Color(),
    posA: { x: 0, z: 0, dx: 0, dz: 1, yaw: 0, segIdx: 0 },
    posB: { x: 0, z: 0, dx: 0, dz: 1, yaw: 0, segIdx: 0 }
  };
}

function makeHeadlightGlowTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 118, 4, 64, 62, 62);
  grad.addColorStop(0, 'rgba(255,244,205,0.65)');
  grad.addColorStop(0.45, 'rgba(255,235,180,0.22)');
  grad.addColorStop(1, 'rgba(255,235,180,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createUTSBusMesh(routeLabel) {
  const g = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: 0x1c2b4a, roughness: 0.42, metalness: 0.28 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xe57200, roughness: 0.42, metalness: 0.2 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x18222c, roughness: 0.15, metalness: 0.65 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 });
  const head = new THREE.MeshBasicMaterial({ color: 0xfff6d4 });
  const tail = new THREE.MeshBasicMaterial({ color: 0xff2820 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.92, 10.6), navy); lower.position.y = 0.88; lower.castShadow = true; g.add(lower);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.42, 10.62), orange); mid.position.y = 1.54; g.add(mid);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.52, 1.25, 10.5), white); upper.position.y = 2.36; upper.castShadow = true; g.add(upper);
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.86, 8.8), glass); sideWin.position.set(0, 2.28, -0.2); g.add(sideWin);
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.05, 0.14), glass); frontWin.position.set(0, 2.15, 5.26); g.add(frontWin);
  const ac = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 3.4), white); ac.position.set(0, 3.12, -0.6); g.add(ac);

  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e1116'; ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ff9d22'; ctx.font = '700 44px monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`UTS · ${routeLabel}`, 256, 50);
  const ledTex = new THREE.CanvasTexture(c); ledTex.colorSpace = THREE.SRGBColorSpace;
  const led = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.34), new THREE.MeshBasicMaterial({ map: ledTex }));
  led.position.set(0, 2.78, 5.29); g.add(led);

  const wGeo = new THREE.CylinderGeometry(0.46, 0.46, 2.62, 12); wGeo.rotateZ(Math.PI / 2);
  const axles = [];
  for (const wz of [3.2, -3.1]) {
    const axle = new THREE.Mesh(wGeo, tire); axle.position.set(0, 0.46, wz); g.add(axle); axles.push(axle);
  }
  const hl = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 0.1), head); hl.position.set(0, 0.78, 5.31); g.add(hl);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.1), tail); tl.position.set(0, 0.92, -5.31); g.add(tl);
  return { group: g, axles };
}

function createTrolleyMesh() {
  const g = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: 0x1a4d34, roughness: 0.48, metalness: 0.2 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf4ecd6, roughness: 0.55 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9b154, roughness: 0.3, metalness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x202b30, roughness: 0.18, metalness: 0.5, emissive: 0x6b4b1e, emissiveIntensity: 0.35 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.35, 9.2), green); body.position.y = 1.15; body.castShadow = true; g.add(body);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.15, 9.0), cream); upper.position.y = 2.38; upper.castShadow = true; g.add(upper);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.24, 9.5), green); roof.position.y = 3.05; g.add(roof);
  const cupola = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 7.6), cream); cupola.position.y = 3.28; g.add(cupola);
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.82, 7.6), glass); win.position.set(0, 2.32, 0); g.add(win);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.22, 0.25), brass); bumper.position.set(0, 0.58, 4.65); g.add(bumper);

  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1a4d34'; ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#d9b154'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = '#f8f0dc'; ctx.font = '700 44px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('FREE TROLLEY', 256, 50);
  const tTex = new THREE.CanvasTexture(c); tTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.34), new THREE.MeshBasicMaterial({ map: tTex }));
  sign.position.set(0, 2.86, 4.54); g.add(sign);

  const wGeo = new THREE.CylinderGeometry(0.44, 0.44, 2.52, 12); wGeo.rotateZ(Math.PI / 2);
  const axles = [];
  for (const wz of [2.8, -2.7]) {
    const axle = new THREE.Mesh(wGeo, tire); axle.position.set(0, 0.44, wz); g.add(axle); axles.push(axle);
  }
  return { group: g, axles };
}

function shouldStopAtSignal(x, z, dx, dz, signals) {
  for (let i = 0; i < signals.length; i++) {
    const s = signals[i];
    const rx = s.x - x, rz = s.z - z;
    if (Math.abs(rx) > 24 || Math.abs(rz) > 24) continue;
    const alignA = Math.abs(dx * s.ax + dz * s.az) >= 0.707;
    const stopNear = (alignA ? s.halfB : s.halfA) + 2.8;
    const stopFar = stopNear + 12.5;
    const forward = rx * dx + rz * dz;
    const lateral = Math.abs(rx * -dz + rz * dx);
    if (lateral > 9.5) continue;
    // Mark intersection interior occupied for our axis so cross-traffic waits
    if (forward > -stopNear && forward < stopNear) {
      if (alignA) s.occA = true; else s.occB = true;
      continue;
    }
    if (forward >= stopNear && forward <= stopFar) {
      const axisState = alignA ? s.aState : s.bState;
      const crossOccupied = alignA ? s.occB : s.occA;
      if (axisState !== 'green' || crossOccupied) return true;
    }
  }
  return false;
}

function playerInLaneAhead(x, z, dx, dz, playerPos) {
  if (!playerPos) return false;
  const rx = playerPos.x - x, rz = playerPos.z - z;
  if (Math.abs(rx) > 14 || Math.abs(rz) > 14) return false;
  const fwd = rx * dx + rz * dz;
  if (fwd < 2.2 || fwd > 11.5) return false;
  const lat = Math.abs(rx * -dz + rz * dx);
  return lat < 2.2;
}

function advanceRoadEntity(ent, chains, focus, isBusOnly = false, isTrolleyOnly = false, seed = 0) {
  const links = ent.dir > 0 ? ent.chain.endLinks : ent.chain.startLinks;
  // Filter eligible connected chains (for buses/trolleys stay on bus/trolley corridors when possible)
  if (links && links.length) {
    let pick = null;
    for (let k = 0; k < links.length; k++) {
      const cand = links[(k + seed) % links.length];
      if (isTrolleyOnly && !cand.toChain.isTrolley) continue;
      if (isBusOnly && !cand.toChain.isBus) continue;
      pick = cand; break;
    }
    if (!pick && !isBusOnly && !isTrolleyOnly) pick = links[seed % links.length];
    if (pick) {
      ent.chain = pick.toChain;
      ent.dir = pick.toDir;
      ent.dist = pick.toDist;
      ent.segIdx = pick.toSeg;
      return;
    }
  }
  // Fallback when no outgoing link: wrap cleanly out of view (>150 m from focus) instead of reversing in place
  const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
  if (!isBusOnly && !isTrolleyOnly && chains.length > 1) {
    for (let k = 0; k < chains.length; k++) {
      const alt = chains[(ent.chain.id + 1 + k + seed) % chains.length];
      const pt = ent.dir > 0 ? alt.pts[0] : alt.pts[alt.pts.length - 1];
      if (Math.hypot(pt[0] - fx, pt[1] - fz) > 150) {
        ent.chain = alt;
        ent.dist = ent.dir > 0 ? 0 : alt.len;
        ent.segIdx = ent.dir > 0 ? 0 : alt.cum.length - 2;
        return;
      }
    }
  }
  // Same-chain clean wrap keeping right-hand lane
  if (ent.dir > 0) { ent.dist = 0; ent.segIdx = 0; }
  else { ent.dist = ent.chain.len; ent.segIdx = ent.chain.cum.length - 2; }
}

const byDistAsc = (a, b) => a.dist - b.dist;
const byDistDesc = (a, b) => b.dist - a.dist;

function updateTraffic(T, signals, stops, terrain, dt, night, focus, playerPos, densityScale, lodFrame, transitState) {
  T.headMat.emissiveIntensity = 0.25 + night * 2.4;
  T.tailMat.emissiveIntensity = 0.45 + night * 1.4;
  T.cabinMat.color.setHex(night > 0.25 ? 0x111720 : 0x1b222c);
  const showHeadGlow = night > 0.15;
  T.headGlowMesh.visible = showHeadGlow;
  T.glowMat.opacity = showHeadGlow ? Math.min(0.62, (night - 0.15) * 0.78) : 0;

  // Rebuild O(N) lane buckets cleanly (zero allocations: clear length = 0 and push active cars)
  const activeCap = Math.min(1.0, densityScale * 0.94);
  for (let b = 0; b < T.laneBuckets.length; b++) T.laneBuckets[b].length = 0;
  for (let i = 0; i < T.cars.length; i++) {
    const c = T.cars[i];
    c.hidden = c.slotRank > activeCap;
    if (!c.hidden) {
      T.laneBuckets[c.chain.id * 2 + (c.dir > 0 ? 0 : 1)].push(c);
    }
  }

  for (let b = 0; b < T.laneBuckets.length; b++) {
    const lane = T.laneBuckets[b];
    const len = lane.length;
    if (!len) continue;
    const dir = b % 2 === 0 ? 1 : -1;
    if (len > 1) lane.sort(dir > 0 ? byDistAsc : byDistDesc);
    for (let k = 0; k < len; k++) {
      const c = lane[k];
      c.blocked = false;
      if (k < len - 1) {
        const ahead = lane[k + 1];
        const gap = (ahead.dist - c.dist) * dir;
        if (gap > 0 && gap < 9.5) c.blocked = true;
      }
    }
  }

  const dummy = T.dummy;
  const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
  let nearTrafficScore = 0;

  for (let i = 0; i < T.cars.length; i++) {
    const c = T.cars[i];
    if (c.hidden) {
      dummy.position.set(0, -500, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      T.bodyMesh.setMatrixAt(i, dummy.matrix);
      T.cabinMesh.setMatrixAt(i, dummy.matrix);
      T.wheelFrontMesh.setMatrixAt(i, dummy.matrix);
      T.wheelRearMesh.setMatrixAt(i, dummy.matrix);
      T.headMesh.setMatrixAt(i, dummy.matrix);
      T.tailMesh.setMatrixAt(i, dummy.matrix);
      if (showHeadGlow) T.headGlowMesh.setMatrixAt(i, dummy.matrix);
      continue;
    }

    const cur = sampleChain(c.chain, c.dist, c.chain.laneOff, c.dir, c.segIdx, T.posA);
    c.segIdx = cur.segIdx;
    const stop = c.blocked
      || shouldStopAtSignal(cur.x, cur.z, cur.dx, cur.dz, signals)
      || playerInLaneAhead(cur.x, cur.z, cur.dx, cur.dz, playerPos);

    const targetSpeed = stop ? 0 : c.maxSpeed;
    const accelRate = stop ? 13.5 : 6.0;
    c.prevSpeed = c.speed;
    c.speed += Math.sign(targetSpeed - c.speed) * Math.min(Math.abs(targetSpeed - c.speed), accelRate * dt);
    const dv = (c.speed - c.prevSpeed) / Math.max(dt, 0.001);
    const wantSusp = Math.max(-0.045, Math.min(0.035, -dv * 0.004));
    c.suspPitch += (wantSusp - c.suspPitch) * Math.min(1, dt * 8);
    c.wheelSpin += (c.speed * dt) / 0.34;

    c.dist += c.dir * c.speed * dt;
    if ((c.dir > 0 && c.dist > c.chain.len) || (c.dir < 0 && c.dist < 0)) {
      advanceRoadEntity(c, T.chains, focus, false, false, (i + lodFrame) & 15);
    }

    const pos = sampleChain(c.chain, c.dist, c.chain.laneOff, c.dir, c.segIdx, T.posA);
    c.segIdx = pos.segIdx;
    c.x = pos.x; c.z = pos.z; c.yaw = pos.yaw;

    const dxCam = Math.abs(pos.x - fx), dzCam = Math.abs(pos.z - fz);
    const distCam = dxCam > dzCam ? dxCam : dzCam;
    if (distCam < 52 && c.speed > 1.5) nearTrafficScore += (1 - distCam / 52) * 0.35;

    // 3-tier distance LOD
    if (distCam > 450 && (lodFrame % 6) !== (i % 6)) continue;
    if (distCam > 180 && (lodFrame % 3) !== (i % 3)) continue;

    const y = terrain.heightAt(pos.x, pos.z);
    const ahead = sampleChain(c.chain, Math.max(0, Math.min(c.chain.len, c.dist + c.dir * 2.2)), c.chain.laneOff, c.dir, c.segIdx, T.posB);
    const pitch = Math.atan2(y - terrain.heightAt(ahead.x, ahead.z), 2.2) + c.suspPitch;
    const vt = c.vType;

    dummy.position.set(pos.x, y + 0.56 * vt.bh, pos.z);
    dummy.rotation.set(pitch, pos.yaw, 0, 'YXZ');
    dummy.scale.set(vt.bw, vt.bh, vt.bl);
    dummy.updateMatrix();
    T.bodyMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pos.x + pos.dx * vt.cz, y + vt.cy, pos.z + pos.dz * vt.cz);
    dummy.scale.set(vt.cw, vt.ch, vt.cl);
    dummy.updateMatrix();
    T.cabinMesh.setMatrixAt(i, dummy.matrix);

    if (distCam <= 180) {
      const wOff = 1.32 * vt.bl;
      dummy.scale.set(vt.bw, 1, 1);
      dummy.rotation.set(c.wheelSpin, pos.yaw, 0, 'YXZ');
      dummy.position.set(pos.x + pos.dx * wOff, y + 0.34, pos.z + pos.dz * wOff);
      dummy.updateMatrix();
      T.wheelFrontMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pos.x - pos.dx * wOff, y + 0.34, pos.z - pos.dz * wOff);
      dummy.updateMatrix();
      T.wheelRearMesh.setMatrixAt(i, dummy.matrix);

      const lOff = 2.16 * vt.bl;
      dummy.scale.set(vt.bw, 1, 1);
      dummy.rotation.set(pitch, pos.yaw, 0, 'YXZ');
      dummy.position.set(pos.x + pos.dx * lOff, y + 0.58, pos.z + pos.dz * lOff);
      dummy.updateMatrix();
      T.headMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pos.x - pos.dx * lOff, y + 0.62, pos.z - pos.dz * lOff);
      dummy.updateMatrix();
      T.tailMesh.setMatrixAt(i, dummy.matrix);
      const braking = stop || dv < -1.2;
      T.tailMesh.setColorAt(i, T.tmpCol.setHex(braking ? 0xff2818 : 0x8f1818));

      if (showHeadGlow) {
        dummy.scale.set(1, 1, 1);
        dummy.position.set(pos.x, y + 0.14, pos.z);
        dummy.rotation.set(pitch, pos.yaw, 0, 'YXZ');
        dummy.updateMatrix();
        T.headGlowMesh.setMatrixAt(i, dummy.matrix);
      }
    } else if (showHeadGlow) {
      dummy.position.set(0, -500, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      T.headGlowMesh.setMatrixAt(i, dummy.matrix);
    }
  }

  T.bodyMesh.instanceMatrix.needsUpdate = true;
  T.cabinMesh.instanceMatrix.needsUpdate = true;
  T.wheelFrontMesh.instanceMatrix.needsUpdate = true;
  T.wheelRearMesh.instanceMatrix.needsUpdate = true;
  T.headMesh.instanceMatrix.needsUpdate = true;
  T.tailMesh.instanceMatrix.needsUpdate = true;
  if (showHeadGlow) T.headGlowMesh.instanceMatrix.needsUpdate = true;
  if (T.tailMesh.instanceColor) T.tailMesh.instanceColor.needsUpdate = true;

  // Live UTS Buses & Free Trolley with 4–6 s stop dwells
  for (let i = 0; i < T.transit.length; i++) {
    const b = T.transit[i];
    const laneOff = Math.max(2.0, b.chain.laneOff);
    const cur = sampleChain(b.chain, b.dist, laneOff, b.dir, b.segIdx, T.posA);
    b.segIdx = cur.segIdx;

    if (b.stopCooldown > 0) b.stopCooldown -= dt;
    if (b.dwellTimer > 0) {
      b.dwellTimer -= dt;
      if (b.dwellTimer <= 0) b.stopName = '';
    } else if (b.stopCooldown <= 0) {
      for (let si = 0; si < stops.length; si++) {
        const st = stops[si];
        if (Math.hypot(cur.x - st.x, cur.z - st.z) < 14) {
          b.dwellTimer = 4.2 + hash(i * 19.3 + si * 7.1) * 1.8;
          b.stopCooldown = 28;
          b.stopName = st.name;
          break;
        }
      }
    }

    const stop = b.dwellTimer > 0
      || shouldStopAtSignal(cur.x, cur.z, cur.dx, cur.dz, signals)
      || playerInLaneAhead(cur.x, cur.z, cur.dx, cur.dz, playerPos);
    const targetSpeed = stop ? 0 : b.maxSpeed;
    b.speed += Math.sign(targetSpeed - b.speed) * Math.min(Math.abs(targetSpeed - b.speed), (stop ? 8.5 : 4.2) * dt);
    b.wheelSpin += (b.speed * dt) / 0.46;

    b.dist += b.dir * b.speed * dt;
    if ((b.dir > 0 && b.dist > b.chain.len) || (b.dir < 0 && b.dist < 0)) {
      advanceRoadEntity(b, T.chains, focus, !b.isTrolley, b.isTrolley, i);
    }

    const pos = sampleChain(b.chain, b.dist, Math.max(2.0, b.chain.laneOff), b.dir, b.segIdx, T.posA);
    b.segIdx = pos.segIdx;
    const y = terrain.heightAt(pos.x, pos.z);
    const ahead = sampleChain(b.chain, Math.max(0, Math.min(b.chain.len, b.dist + b.dir * 3.5)), Math.max(2.0, b.chain.laneOff), b.dir, b.segIdx, T.posB);
    const pitch = Math.atan2(y - terrain.heightAt(ahead.x, ahead.z), 3.5);
    b.mesh.position.set(pos.x, y, pos.z);
    b.mesh.rotation.set(pitch, pos.yaw, 0, 'YXZ');
    for (let ai = 0; ai < b.axles.length; ai++) b.axles[ai].rotation.x = b.wheelSpin;

    const ts = transitState[i];
    ts.x = pos.x; ts.y = y; ts.z = pos.z; ts.yaw = pos.yaw; ts.speed = b.speed;
    ts.stopped = b.speed < 0.8;
    ts.stopName = b.stopName;

    const bd = Math.hypot(pos.x - fx, pos.z - fz);
    if (bd < 55 && b.speed > 1.0) nearTrafficScore += (1 - bd / 55) * 0.45;
  }

  return Math.min(1, nearTrafficScore);
}

// ============================================================================
// 3. PEDESTRIANS (CONNECTED PATHS, PAIRS/TRIOS, CROSSWALKS, SEATED & FRISBEE)
// ============================================================================

const SHIRT_COLORS = [
  0x1d2b4c, 0xe57200, 0x26395c, 0xd8dce2, 0x7c8594, 0xf2f0eb,
  0x354d3e, 0x732934, 0x2c4b6e, 0xc76424, 0x3a3e47, 0xd9c7a8
];
const PANTS_COLORS = [0x26344a, 0x1e2126, 0xb8a382, 0x3b4452, 0x453d34];
const SKIN_COLORS = [0xf2c8a2, 0xdca57c, 0xb97e56, 0x875638, 0xf6d5b8, 0xc89268];
const PACK_COLORS = [0x1c222e, 0x2f3b32, 0x6b2c26, 0x233859, 0x4d473e];

function makePathObj(pts, sidewalkOff = 0) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return { pts, cum, len: cum[cum.length - 1], sidewalkOff, startLinks: [], endLinks: [] };
}

function pathHitsBuilding(pts, fp) {
  if (!fp) return false;
  for (let i = 0; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) * 0.5, mz = (pts[i][1] + pts[i + 1][1]) * 0.5;
    if (fp.insideAny(mx, mz, 0.38)) return true;
  }
  return false;
}

function linkFootpaths(paths) {
  const R = 16;
  for (let i = 0; i < paths.length; i++) {
    const A = paths[i];
    const ends = [
      { pt: A.pts[0], list: A.startLinks },
      { pt: A.pts[A.pts.length - 1], list: A.endLinks }
    ];
    for (const end of ends) {
      for (let j = 0; j < paths.length; j++) {
        if (i === j) continue;
        const B = paths[j];
        const d0 = Math.hypot(B.pts[0][0] - end.pt[0], B.pts[0][1] - end.pt[1]);
        const d1 = Math.hypot(B.pts[B.pts.length - 1][0] - end.pt[0], B.pts[B.pts.length - 1][1] - end.pt[1]);
        if (d0 < R) end.list.push({ toPath: B, toDir: 1, toDist: 0, toSeg: 0 });
        if (d1 < R) end.list.push({ toPath: B, toDir: -1, toDist: B.len, toSeg: B.cum.length - 2 });
      }
    }
  }
}

function pathBlockedRatio(pts, latOff, fp, isRoad) {
  if (!fp && !isRoad) return 0;
  let total = 0, blocked = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const x0 = pts[i][0], z0 = pts[i][1], x1 = pts[i + 1][0], z1 = pts[i + 1][1];
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    const rx = -(z1 - z0) / len, rz = (x1 - x0) / len;
    const mx = (x0 + x1) * 0.5 + rx * latOff;
    const mz = (z0 + z1) * 0.5 + rz * latOff;
    total++;
    if ((isRoad && isRoad(mx, mz)) || (fp && fp.insideAny(mx, mz, 0.35))) blocked++;
  }
  return total ? blocked / total : 0;
}

function buildPedestrians(world, terrain, AV, parent, low, stadiumInfo, fp, cornerShops, isRoad = null) {
  const groundsPaths = [];
  const cornerPaths = [];

  if (AV?.rot) {
    const rx = AV.rot.x, rz = AV.rot.z, ax = AV.ax, az = AV.az, lx = -az, lz = ax;
    groundsPaths.push(
      makePathObj([[rx + ax * 30 + lx * 18, rz + az * 30 + lz * 18], [rx + ax * 235 + lx * 18, rz + az * 235 + lz * 18]]),
      makePathObj([[rx + ax * 30 - lx * 18, rz + az * 30 - lz * 18], [rx + ax * 235 - lx * 18, rz + az * 235 - lz * 18]]),
      makePathObj([[rx + ax * 42 + lx * 14, rz + az * 42 + lz * 14], [rx + ax * 195 - lx * 14, rz + az * 195 - lz * 14]]),
      makePathObj([[rx - ax * 30 - lx * 34, rz - az * 30 - lz * 34], [rx - ax * 30 + lx * 34, rz - az * 30 + lz * 34]])
    );
  }

  for (const r of world.roads) {
    if (!/foot|path|pedestrian|steps/i.test(r.k || '')) continue;
    const p = dm(r.p);
    if (p.length < 4) continue;
    const pts = [];
    for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
    const pathObj = makePathObj(pts);
    if (pathObj.len < 16 || pathHitsBuilding(pts, fp) || pathBlockedRatio(pts, 0, fp, isRoad) > 0.35) continue;
    const mid = pts[pts.length >> 1];
    if (inCorner(mid[0], mid[1])) cornerPaths.push(pathObj);
    else if (Math.hypot(mid[0], mid[1]) < 950) groundsPaths.push(pathObj);
  }

  for (const r of world.roads) {
    if (!r.n || !/university avenue|elliewood|14th street|west main/i.test(r.n)) continue;
    const p = dm(r.p);
    if (p.length < 4) continue;
    const pts = [];
    for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
    const mid = pts[pts.length >> 1];
    if (inCorner(mid[0], mid[1])) {
      const off = Math.max(4.8, roadWidth(r) * 0.5 + 1.85);
      const po = makePathObj(pts, off);
      if (po.len < 20) continue;
      const allowedSides = [];
      if (pathBlockedRatio(pts, -off, fp, isRoad) <= 0.45) allowedSides.push(-1);
      if (pathBlockedRatio(pts, off, fp, isRoad) <= 0.45) allowedSides.push(1);
      if (!allowedSides.length) continue;
      po.allowedSides = allowedSides;
      cornerPaths.push(po);
    }
  }

  linkFootpaths(groundsPaths);
  linkFootpaths(cornerPaths);

  const groundsCount = low ? 75 : 140;
  const cornerCount = low ? 45 : 80;
  const totalWalkers = groundsCount + cornerCount;

  const walkers = [];
  let i = 0;
  while (i < totalWalkers) {
    const isCorner = i >= groundsCount;
    const pool = isCorner ? (cornerPaths.length ? cornerPaths : groundsPaths) : groundsPaths;
    if (!pool.length) break;
    const path = (!isCorner && i < 28 && groundsPaths.length >= 4)
      ? groundsPaths[i % 4]
      : pool[Math.floor(hash(i * 41.3 + 7) * pool.length)];

    // ~28% of walkers form social walking pairs or trios moving side-by-side
    const groupRoll = hash(i * 71.9);
    const groupSize = (groupRoll < 0.20 && i + 1 < totalWalkers) ? 2 : (groupRoll < 0.28 && i + 2 < totalWalkers) ? 3 : 1;
    const baseDist = hash(i * 17.9) * path.len;
    const dir = i % 2 === 0 ? 1 : -1;
    const baseSpeed = 1.28 + hash(i * 23.1) * 0.50;
    const sideSign = path.allowedSides
      ? path.allowedSides[i % path.allowedSides.length]
      : (i % 2 === 0 ? 1 : -1);
    const baseLane = (path.sidewalkOff || 0) * sideSign + (hash(i * 9.7) - 0.5) * 0.64;
    const pairSpread = path.sidewalkOff > 0 ? 0.42 : 0.68;

    for (let g = 0; g < groupSize; g++) {
      const idx = i + g;
      const latDelta = groupSize === 1 ? 0 : (g - (groupSize - 1) * 0.5) * pairSpread;
      const distDelta = groupSize === 1 ? 0 : (g % 2 === 0 ? 0.18 : -0.18);
      walkers.push({
        isCorner, path,
        dist: Math.max(0, Math.min(path.len, baseDist + distDelta)),
        segIdx: -1, dir,
        speed: baseSpeed,
        laneOff: baseLane + latDelta,
        phase: hash(idx * 53.7) * Math.PI * 2,
        slotRank: (isCorner ? (idx - groundsCount) / cornerCount : idx / groundsCount),
        heightScale: 0.92 + hash(idx * 13.3) * 0.16,
        shirt: SHIRT_COLORS[idx % SHIRT_COLORS.length],
        pants: PANTS_COLORS[idx % PANTS_COLORS.length],
        skin: SKIN_COLORS[idx % SKIN_COLORS.length],
        pack: PACK_COLORS[idx % PACK_COLORS.length],
        paused: false
      });
    }
    i += groupSize;
  }

  const nw = Math.max(1, walkers.length);
  const matBase = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });

  const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.145, 7, 6), matBase(), nw);
  const torsoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.40, 0.56, 0.22), matBase(), nw);
  const packMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.30, 0.40, 0.15), matBase(), nw);
  const legGeo = new THREE.BoxGeometry(0.14, 0.72, 0.15); legGeo.translate(0, -0.34, 0);
  const armGeo = new THREE.BoxGeometry(0.11, 0.54, 0.12); armGeo.translate(0, -0.25, 0);

  const legLMesh = new THREE.InstancedMesh(legGeo, matBase(), nw);
  const legRMesh = new THREE.InstancedMesh(legGeo, matBase(), nw);
  const armLMesh = new THREE.InstancedMesh(armGeo, matBase(), nw);
  const armRMesh = new THREE.InstancedMesh(armGeo, matBase(), nw);

  const col = new THREE.Color();
  walkers.forEach((w, idx) => {
    headMesh.setColorAt(idx, col.setHex(w.skin));
    torsoMesh.setColorAt(idx, col.setHex(w.shirt));
    packMesh.setColorAt(idx, col.setHex(w.pack));
    legLMesh.setColorAt(idx, col.setHex(w.pants));
    legRMesh.setColorAt(idx, col.setHex(w.pants));
    armLMesh.setColorAt(idx, col.setHex(w.shirt));
    armRMesh.setColorAt(idx, col.setHex(w.shirt));
  });
  for (const m of [headMesh, torsoMesh, packMesh, legLMesh, legRMesh, armLMesh, armRMesh]) {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.frustumCulled = false;
    parent.add(m);
  }

  const campusLife = buildCampusLifeClusters(terrain, AV, parent, low, cornerShops);
  const stadiumCrowd = buildScottStadiumCrowd(terrain, parent, low, stadiumInfo);

  return {
    walkers, groundsPaths, cornerPaths,
    headMesh, torsoMesh, packMesh, legLMesh, legRMesh, armLMesh, armRMesh,
    campusLife, stadiumCrowd,
    dummy: new THREE.Object3D(),
    posOut: { x: 0, z: 0, dx: 0, dz: 1, yaw: 0, segIdx: 0 }
  };
}

// Stationary ambient campus life: seated students on Rotunda/Cabell steps & Lawn benches,
// Corner café patio patrons (Bodo's, Trinity, Virginian, Corner Juice), and daylight Lawn frisbee toss.
function buildCampusLifeClusters(terrain, AV, parent, low, cornerShops) {
  const rotX = AV?.rot?.x ?? 0, rotZ = AV?.rot?.z ?? 0;
  const ax = AV?.ax ?? 0, az = AV?.az ?? 1;
  const lx = -az, lz = ax;
  const rotYaw = Math.atan2(ax, az);

  const seated = [];
  // 1. Students sitting on the Rotunda South Portico steps
  for (let i = 0; i < (low ? 4 : 8); i++) {
    const step = i % 4;
    const sx = rotX + ax * (21.5 + step * 1.1) + lx * ((hash(i * 11.3) - 0.5) * 10);
    const sz = rotZ + az * (21.5 + step * 1.1) + lz * ((hash(i * 11.3) - 0.5) * 10);
    seated.push({ x: sx, y: terrain.heightAt(sx, sz) + 1.5 - step * 0.34, z: sz, yaw: rotYaw, isCorner: false, phase: hash(i * 19.7) * 6.28 });
  }
  // 2. Students sitting on Old Cabell Hall steps & Lawn benches
  for (let i = 0; i < (low ? 6 : 12); i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const along = 52 + (i * 17) % 165;
    const sx = rotX + ax * along + lx * (side * 19.8);
    const sz = rotZ + az * along + lz * (side * 19.8);
    seated.push({ x: sx, y: terrain.heightAt(sx, sz) + 0.36, z: sz, yaw: Math.atan2(-side * lx, -side * lz), isCorner: false, phase: hash(i * 23.1) * 6.28 });
  }
  // 3. Patrons seated at Corner café patios (Bodo's, Trinity, Virginian, Corner Juice)
  const patioNames = /bodo|trinity|virginian|corner\s*juice|boylan|starbucks|roots\s*natural/i;
  for (const shop of cornerShops) {
    if (!patioNames.test(shop.name)) continue;
    for (let k = 0; k < (low ? 2 : 3); k++) {
      const ang = hash(shop.x + k * 13.7) * Math.PI * 2;
      const px = shop.x + Math.cos(ang) * 2.4, pz = shop.z + Math.sin(ang) * 2.4;
      seated.push({ x: px, y: terrain.heightAt(px, pz) + 0.38, z: pz, yaw: ang + Math.PI, isCorner: true, phase: hash(k * 31.3 + shop.z) * 6.28 });
    }
  }
  // 4. Daylight Lawn lounging students on the grassy center of the Lawn
  for (let i = 0; i < (low ? 4 : 8); i++) {
    const along = 75 + hash(i * 37.3) * 105;
    const lat = (hash(i * 19.9) - 0.5) * 22;
    const sx = rotX + ax * along + lx * lat;
    const sz = rotZ + az * along + lz * lat;
    seated.push({ x: sx, y: terrain.heightAt(sx, sz) + 0.08, z: sz, yaw: hash(i * 7.1) * Math.PI * 2, isCorner: false, daylightOnly: true, phase: hash(i * 41.7) * 6.28 });
  }

  const ns = Math.max(1, seated.length);
  const matBase = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const sHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.145, 7, 6), matBase(), ns);
  const sTorso = new THREE.InstancedMesh(new THREE.BoxGeometry(0.40, 0.52, 0.22), matBase(), ns);
  const sLegs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.16, 0.52), matBase(), ns);
  const col = new THREE.Color();
  seated.forEach((p, idx) => {
    sHead.setColorAt(idx, col.setHex(SKIN_COLORS[idx % SKIN_COLORS.length]));
    sTorso.setColorAt(idx, col.setHex(SHIRT_COLORS[(idx + 3) % SHIRT_COLORS.length]));
    sLegs.setColorAt(idx, col.setHex(PANTS_COLORS[idx % PANTS_COLORS.length]));
  });
  for (const m of [sHead, sTorso, sLegs]) {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.frustumCulled = false;
    parent.add(m);
  }

  // Daylight Lawn frisbee toss (2 standing throwers + arcing orange frisbee)
  const fA = { x: rotX + ax * 112 - lx * 9, z: rotZ + az * 112 - lz * 9 };
  const fB = { x: rotX + ax * 124 + lx * 9, z: rotZ + az * 124 + lz * 9 };
  fA.y = terrain.heightAt(fA.x, fA.z);
  fB.y = terrain.heightAt(fB.x, fB.z);
  const frisbeeGroup = new THREE.Group();
  const frisbeeDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.035, 12),
    new THREE.MeshStandardMaterial({ color: 0xe57200, roughness: 0.45 })
  );
  frisbeeGroup.add(frisbeeDisc);
  for (const [pt, other, shirtHex] of [[fA, fB, 0x1d2b4c], [fB, fA, 0xe57200]]) {
    const sg = new THREE.Group();
    sg.position.set(pt.x, pt.y, pt.z);
    sg.rotation.y = Math.atan2(other.x - pt.x, other.z - pt.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.58, 0.22), new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.85 }));
    body.position.y = 1.06; sg.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 7, 6), new THREE.MeshStandardMaterial({ color: 0xdca57c, roughness: 0.85 }));
    head.position.y = 1.50; sg.add(head);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.74, 0.18), new THREE.MeshStandardMaterial({ color: 0x26344a, roughness: 0.85 }));
    legs.position.y = 0.37; sg.add(legs);
    frisbeeGroup.add(sg);
  }
  parent.add(frisbeeGroup);

  return { seated, sHead, sTorso, sLegs, frisbeeGroup, frisbeeDisc, fA, fB };
}

function buildScottStadiumCrowd(terrain, parent, low, stadiumInfo) {
  const count = low ? 140 : 260;
  const cx = stadiumInfo ? stadiumInfo.cx : SCOTT_STADIUM.cx;
  const cz = stadiumInfo ? stadiumInfo.cz : SCOTT_STADIUM.cz;
  const fieldY = stadiumInfo ? stadiumInfo.sy : terrain.heightAt(cx, cz);
  const rotY = stadiumInfo ? stadiumInfo.rotY : 0;
  const halfW = stadiumInfo ? stadiumInfo.halfW : 36;
  const halfL = stadiumInfo ? stadiumInfo.halfL : 64;
  const sideLen = stadiumInfo ? stadiumInfo.sideLen : 118;
  const arcCenterZ = stadiumInfo ? stadiumInfo.arcCenterZ : 58;
  const cosS = Math.cos(rotY), sinS = Math.sin(rotY);
  const toWorld = (lx, lz) => [cx + lx * cosS + lz * sinS, cz - lx * sinS + lz * cosS];

  const seats = [];
  for (let i = 0; i < count; i++) {
    const r = hash(i * 29.3);
    let lx, y, lz;
    if (r < 0.56) {
      const side = i % 2 === 0 ? 1 : -1;
      const upper = hash(i * 17.1) > 0.55;
      const row = Math.floor(hash(i * 43.7) * (upper ? 9 : 10));
      lx = side * (upper ? (halfW + 21.8 + row * 1.95) : (halfW + 1.5 + row * 1.85));
      lz = (hash(i * 53.3) - 0.5) * (sideLen - 8);
      y = fieldY + (upper ? (13.7 + row * 1.18) : (2.2 + row * 0.92));
    } else if (r < 0.80) {
      const ang = 0.08 + hash(i * 19.7) * (Math.PI - 0.16);
      const upper = hash(i * 31.1) > 0.58;
      const row = Math.floor(hash(i * 23.9) * (upper ? 8 : 10));
      const rad = upper ? (halfW + 21.5 + row * 1.95) : (halfW + 1.5 + row * 1.85);
      lx = Math.cos(ang) * rad;
      lz = arcCenterZ + Math.sin(ang) * rad;
      y = fieldY + (upper ? (13.7 + row * 1.18) : (2.2 + row * 0.92));
    } else {
      const row = Math.floor(hash(i * 37.9) * 7);
      lx = (hash(i * 11.3) - 0.5) * (halfW * 1.65);
      lz = -(halfL + 4 + row * 3.8);
      y = fieldY + 1.1 + row * 0.95;
    }
    const [wx, wz] = toWorld(lx, lz);
    const isOrange = hash(i * 7.7) < 0.52;
    const isWhite = !isOrange && hash(i * 13.1) < 0.22;
    seats.push({
      x: wx, y, z: wz, phase: hash(i * 61.1) * Math.PI * 2,
      color: isOrange ? 0xe57200 : isWhite ? 0xf2f0eb : 0x1d2b4c,
      skin: SKIN_COLORS[i % SKIN_COLORS.length]
    });
  }

  const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const torsoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.72, 0.30), torsoMat, count);
  const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), headMat, count);
  const col = new THREE.Color();
  seats.forEach((s, i) => {
    torsoMesh.setColorAt(i, col.setHex(s.color));
    headMesh.setColorAt(i, col.setHex(s.skin));
  });
  torsoMesh.instanceColor.needsUpdate = true;
  headMesh.instanceColor.needsUpdate = true;
  torsoMesh.frustumCulled = false;
  headMesh.frustumCulled = false;
  parent.add(torsoMesh, headMesh);
  return { cx, cz, seats, torsoMesh, headMesh };
}

function classChangeWave(hour) {
  if (hour < 7 || hour > 21.5) return 0.25;
  const min = (hour % 1) * 60;
  const distToChange = Math.min(min, Math.abs(min - 30), 60 - min);
  const surge = Math.exp(-(distToChange * distToChange) / 42);
  const daytime = hour >= 8 && hour <= 19 ? 1.0 : 0.55;
  return Math.min(1, 0.58 + surge * 0.42 * daytime);
}

function cornerCrowdFactor(hour) {
  if (hour >= 17.5 || hour < 1.5) return 1.0;
  if (hour >= 11.0 && hour <= 17.5) return 0.82;
  if (hour >= 8.0) return 0.55;
  return 0.20;
}

function pedestrianWaitAtCrosswalk(x, z, dx, dz, signals) {
  for (let i = 0; i < signals.length; i++) {
    const s = signals[i];
    const rx = s.x - x, rz = s.z - z;
    if (Math.abs(rx) > 16 || Math.abs(rz) > 16) continue;
    const alignA = Math.abs(dx * s.ax + dz * s.az) >= 0.707;
    const curb = (alignA ? s.halfB : s.halfA) + 1.2;
    const fwd = rx * dx + rz * dz;
    if (fwd >= curb && fwd <= curb + 3.2) {
      const state = alignA ? s.aState : s.bState;
      if (state !== 'green') return true;
    }
  }
  return false;
}

function advanceWalker(w, pool, focus, seed) {
  const links = w.dir > 0 ? w.path.endLinks : w.path.startLinks;
  if (links && links.length) {
    const pick = links[seed % links.length];
    w.path = pick.toPath;
    w.dir = pick.toDir;
    w.dist = pick.toDist;
    w.segIdx = pick.toSeg;
    return;
  }
  // Respawn out of sight (>150 m) on another footpath instead of spinning 180° in place
  const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
  for (let k = 0; k < Math.min(8, pool.length); k++) {
    const alt = pool[(seed + k * 7) % pool.length];
    const pt = w.dir > 0 ? alt.pts[0] : alt.pts[alt.pts.length - 1];
    if (Math.hypot(pt[0] - fx, pt[1] - fz) > 140) {
      w.path = alt;
      w.dist = w.dir > 0 ? 0 : alt.len;
      w.segIdx = w.dir > 0 ? 0 : alt.cum.length - 2;
      return;
    }
  }
  if (w.dir > 0) { w.dist = 0; w.segIdx = 0; }
  else { w.dist = w.path.len; w.segIdx = w.path.cum.length - 2; }
}

const NUDGE_OFFSETS = [1.4, -1.4, 2.6, -2.6, 3.8, -3.8];

function hideWalkerInstances(P, i, dummy) {
  dummy.position.set(0, -500, 0);
  dummy.scale.set(0.001, 0.001, 0.001);
  dummy.updateMatrix();
  P.headMesh.setMatrixAt(i, dummy.matrix);
  P.torsoMesh.setMatrixAt(i, dummy.matrix);
  P.packMesh.setMatrixAt(i, dummy.matrix);
  P.legLMesh.setMatrixAt(i, dummy.matrix);
  P.legRMesh.setMatrixAt(i, dummy.matrix);
  P.armLMesh.setMatrixAt(i, dummy.matrix);
  P.armRMesh.setMatrixAt(i, dummy.matrix);
}

function updatePedestrians(P, signals, terrain, dt, hour, tAll, focus, densityScale, lodFrame, fp = null, isRoad = null) {
  const gWave = Math.min(1, classChangeWave(hour) * densityScale);
  const cWave = Math.min(1, cornerCrowdFactor(hour) * densityScale);
  const dummy = P.dummy;
  const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;

  for (let i = 0; i < P.walkers.length; i++) {
    const w = P.walkers[i];
    const active = w.slotRank <= (w.isCorner ? cWave : gWave);
    if (!active) {
      hideWalkerInstances(P, i, dummy);
      continue;
    }

    const cur = sampleChain(w.path, w.dist, w.laneOff, w.dir, w.segIdx, P.posOut, true);
    w.segIdx = cur.segIdx;
    w.paused = pedestrianWaitAtCrosswalk(cur.x, cur.z, cur.dx, cur.dz, signals);

    const pace = w.paused ? 0 : w.speed * (!w.isCorner && gWave > 0.8 ? 1.18 : 1.0);
    w.dist += w.dir * pace * dt;
    if ((w.dir > 0 && w.dist > w.path.len) || (w.dir < 0 && w.dist < 0)) {
      advanceWalker(w, w.isCorner ? P.cornerPaths : P.groundsPaths, focus, (i + lodFrame) & 63);
    }

    const pos = sampleChain(w.path, w.dist, w.laneOff, w.dir, w.segIdx, P.posOut, true);
    w.segIdx = pos.segIdx;
    const dxCam = Math.abs(pos.x - fx), dzCam = Math.abs(pos.z - fz);
    const distCam = dxCam > dzCam ? dxCam : dzCam;

    // 3-tier distance LOD
    if (distCam > 450) continue;
    if (distCam > 180 && (lodFrame % 3) !== (i % 3)) continue;

    // Never render a walker inside an active vehicle road lane or building footprint
    let wx = pos.x, wz = pos.z;
    if ((isRoad && isRoad(wx, wz)) || (fp && fp.insideAny(wx, wz, 0.25))) {
      let found = false;
      for (let k = 0; k < NUDGE_OFFSETS.length; k++) {
        const off = NUDGE_OFFSETS[k];
        const nx = wx + pos.rx * off;
        const nz = wz + pos.rz * off;
        if ((!isRoad || !isRoad(nx, nz)) && (!fp || !fp.insideAny(nx, nz, 0.25))) {
          wx = nx; wz = nz; found = true;
          break;
        }
      }
      if (!found) {
        hideWalkerInstances(P, i, dummy);
        continue;
      }
    }

    const y = terrain.heightAt(wx, wz);
    const s = w.heightScale;

    const stride = w.paused ? 0 : (tAll * pace * 4.6 + w.phase);
    const bob = w.paused ? 0 : Math.abs(Math.sin(stride)) * 0.065;
    const twist = w.paused ? 0 : Math.sin(stride) * 0.08;

    dummy.scale.set(s, s, s);
    dummy.position.set(wx, y + (1.06 + bob) * s, wz);
    dummy.rotation.set(w.paused ? 0 : 0.05, pos.yaw + twist, w.paused ? 0 : Math.sin(stride) * 0.035, 'YXZ');
    dummy.updateMatrix();
    P.torsoMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(wx + pos.dx * 0.02 * s, y + (1.51 + bob * 0.85) * s, wz + pos.dz * 0.02 * s);
    dummy.rotation.set(0, pos.yaw, 0, 'YXZ');
    dummy.updateMatrix();
    P.headMesh.setMatrixAt(i, dummy.matrix);

    if (distCam <= 180) {
      const legSwing = w.paused ? 0 : Math.sin(stride) * 0.58;
      const armSwing = w.paused ? 0 : -Math.sin(stride) * 0.48;
      const rx = -pos.dz, rz = pos.dx;

      dummy.position.set(wx - pos.dx * 0.17 * s, y + (1.08 + bob) * s, wz - pos.dz * 0.17 * s);
      dummy.rotation.set(w.paused ? 0 : 0.05, pos.yaw + twist, 0, 'YXZ');
      dummy.updateMatrix();
      P.packMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx - rx * 0.11 * s, y + 0.74 * s, wz - rz * 0.11 * s);
      dummy.rotation.set(legSwing, pos.yaw, 0, 'YXZ');
      dummy.updateMatrix();
      P.legLMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx + rx * 0.11 * s, y + 0.74 * s, wz + rz * 0.11 * s);
      dummy.rotation.set(-legSwing, pos.yaw, 0, 'YXZ');
      dummy.updateMatrix();
      P.legRMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx - rx * 0.25 * s, y + (1.30 + bob) * s, wz - rz * 0.25 * s);
      dummy.rotation.set(armSwing, pos.yaw + twist, 0.06, 'YXZ');
      dummy.updateMatrix();
      P.armLMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx + rx * 0.25 * s, y + (1.30 + bob) * s, wz + rz * 0.25 * s);
      dummy.rotation.set(-armSwing, pos.yaw + twist, -0.06, 'YXZ');
      dummy.updateMatrix();
      P.armRMesh.setMatrixAt(i, dummy.matrix);
    }
  }

  for (const m of [P.headMesh, P.torsoMesh, P.packMesh, P.legLMesh, P.legRMesh, P.armLMesh, P.armRMesh]) {
    m.instanceMatrix.needsUpdate = true;
  }

  // Update stationary campus life clusters (seated students + daylight frisbee toss)
  const cl = P.campusLife;
  const daylight = hour >= 9.0 && hour <= 19.0;
  if ((lodFrame % 4) === 0) {
    for (let i = 0; i < cl.seated.length; i++) {
      const p = cl.seated[i];
      const show = p.daylightOnly ? daylight : (p.isCorner ? (hour >= 8 || hour < 1.5) : (hour >= 7 && hour <= 22));
      if (!show) {
        dummy.position.set(0, -500, 0); dummy.scale.set(0.001, 0.001, 0.001); dummy.updateMatrix();
        cl.sHead.setMatrixAt(i, dummy.matrix); cl.sTorso.setMatrixAt(i, dummy.matrix); cl.sLegs.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const sway = Math.sin(tAll * 1.4 + p.phase) * 0.06;
      const sx = Math.sin(p.yaw), sz = Math.cos(p.yaw);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, p.yaw + sway, 0, 'YXZ');
      dummy.position.set(p.x, p.y + 0.30, p.z);
      dummy.updateMatrix(); cl.sTorso.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 0.72, p.z);
      dummy.updateMatrix(); cl.sHead.setMatrixAt(i, dummy.matrix);

      dummy.rotation.set(0, p.yaw, 0, 'YXZ');
      dummy.position.set(p.x + sx * 0.24, p.y + 0.08, p.z + sz * 0.24);
      dummy.updateMatrix(); cl.sLegs.setMatrixAt(i, dummy.matrix);
    }
    cl.sHead.instanceMatrix.needsUpdate = true;
    cl.sTorso.instanceMatrix.needsUpdate = true;
    cl.sLegs.instanceMatrix.needsUpdate = true;
  }

  cl.frisbeeGroup.visible = daylight;
  if (daylight) {
    const u = (Math.sin(tAll * 1.15) + 1) * 0.5;
    const arc = Math.sin(u * Math.PI) * 2.4;
    cl.frisbeeDisc.position.set(
      cl.fA.x + (cl.fB.x - cl.fA.x) * u,
      cl.fA.y + (cl.fB.y - cl.fA.y) * u + 1.25 + arc,
      cl.fA.z + (cl.fB.z - cl.fA.z) * u
    );
    cl.frisbeeDisc.rotation.y = tAll * 12;
  }

  // Scott Stadium Game Day crowd
  const sc = P.stadiumCrowd;
  const gameOn = hour >= 10.5 && hour <= 20.5;
  sc.torsoMesh.visible = gameOn;
  sc.headMesh.visible = gameOn;
  if (gameOn && (!focus || Math.hypot(sc.cx - fx, sc.cz - fz) < 450)) {
    for (let i = 0; i < sc.seats.length; i++) {
      const s = sc.seats[i];
      const cheer = Math.max(0, Math.sin(tAll * 2.6 + s.phase + (s.x - sc.cx) * 0.04)) * 0.22;
      const yaw = Math.atan2(sc.cx - s.x, sc.cz - s.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, yaw, 0);
      dummy.position.set(s.x, s.y + 0.42 + cheer, s.z);
      dummy.updateMatrix(); sc.torsoMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(s.x, s.y + 0.94 + cheer, s.z);
      dummy.updateMatrix(); sc.headMesh.setMatrixAt(i, dummy.matrix);
    }
    sc.torsoMesh.instanceMatrix.needsUpdate = true;
    sc.headMesh.instanceMatrix.needsUpdate = true;
  }
}

// ============================================================================
// 4. AMBIENT CYCLISTS (16 INSTANCED RIDERS ALONG BIKE PATHS & ROAD EDGES)
// ============================================================================

function buildCyclists(world, roadChains, terrain, parent, low, fp) {
  const bikePaths = [];
  for (const r of world.roads) {
    if (!/cycleway|service|minor/i.test(r.k || '')) continue;
    const p = dm(r.p);
    if (p.length < 4) continue;
    const pts = [];
    for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
    const po = makePathObj(pts, r.k === 'cycleway' ? 0.5 : Math.max(2.6, roadWidth(r) * 0.42));
    if (po.len >= 45 && !pathHitsBuilding(pts, fp)) bikePaths.push(po);
  }
  for (const ch of roadChains) {
    if (ch.len >= 80) bikePaths.push({ pts: ch.pts, cum: ch.cum, len: ch.len, sidewalkOff: ch.width * 0.44, startLinks: [], endLinks: [] });
  }
  linkFootpaths(bikePaths);

  const count = low ? 10 : 18;
  const riders = [];
  for (let i = 0; i < count; i++) {
    const path = bikePaths[i % Math.max(1, bikePaths.length)];
    if (!path) break;
    riders.push({
      path, dist: hash(i * 29.7) * path.len, segIdx: -1,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 5.0 + hash(i * 13.9) * 2.2,
      laneOff: path.sidewalkOff || 1.2,
      wheelSpin: 0, slotRank: i / count
    });
  }

  const nr = Math.max(1, riders.length);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.85 });
  const riderMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

  const frameMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.56, 1.38), frameMat, nr);
  const wheelGeo = new THREE.TorusGeometry(0.35, 0.045, 6, 14); wheelGeo.rotateY(Math.PI / 2);
  const wheelF = new THREE.InstancedMesh(wheelGeo, tireMat, nr);
  const wheelR = new THREE.InstancedMesh(wheelGeo, tireMat, nr);
  const torsoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 0.54, 0.24), riderMat, nr);
  const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 7, 6), headMat, nr);

  const col = new THREE.Color();
  riders.forEach((_, i) => {
    frameMesh.setColorAt(i, col.setHex(i % 2 === 0 ? 0xe57200 : 0x232d4b));
    torsoMesh.setColorAt(i, col.setHex(SHIRT_COLORS[(i + 5) % SHIRT_COLORS.length]));
    headMesh.setColorAt(i, col.setHex(SKIN_COLORS[i % SKIN_COLORS.length]));
  });
  for (const m of [frameMesh, wheelF, wheelR, torsoMesh, headMesh]) {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.frustumCulled = false;
    parent.add(m);
  }

  return {
    riders, bikePaths, frameMesh, wheelF, wheelR, torsoMesh, headMesh,
    dummy: new THREE.Object3D(),
    posOut: { x: 0, z: 0, dx: 0, dz: 1, yaw: 0, segIdx: 0 }
  };
}

function updateCyclists(C, signals, terrain, dt, focus, densityScale, lodFrame) {
  const cap = Math.min(1, densityScale * 0.85);
  const dummy = C.dummy;
  const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;

  for (let i = 0; i < C.riders.length; i++) {
    const r = C.riders[i];
    if (r.slotRank > cap) {
      dummy.position.set(0, -500, 0); dummy.scale.set(0.001, 0.001, 0.001); dummy.updateMatrix();
      C.frameMesh.setMatrixAt(i, dummy.matrix); C.wheelF.setMatrixAt(i, dummy.matrix); C.wheelR.setMatrixAt(i, dummy.matrix);
      C.torsoMesh.setMatrixAt(i, dummy.matrix); C.headMesh.setMatrixAt(i, dummy.matrix);
      continue;
    }
    const cur = sampleChain(r.path, r.dist, r.laneOff, r.dir, r.segIdx, C.posOut);
    r.segIdx = cur.segIdx;
    const stop = shouldStopAtSignal(cur.x, cur.z, cur.dx, cur.dz, signals);
    const spd = stop ? 0 : r.speed;
    r.wheelSpin += (spd * dt) / 0.35;
    r.dist += r.dir * spd * dt;
    if ((r.dir > 0 && r.dist > r.path.len) || (r.dir < 0 && r.dist < 0)) {
      advanceWalker(r, C.bikePaths, focus, (i + lodFrame) & 31);
    }

    const pos = sampleChain(r.path, r.dist, r.laneOff, r.dir, r.segIdx, C.posOut);
    r.segIdx = pos.segIdx;
    const distCam = Math.max(Math.abs(pos.x - fx), Math.abs(pos.z - fz));
    if (distCam > 450) continue;
    if (distCam > 180 && (lodFrame % 3) !== (i % 3)) continue;

    const y = terrain.heightAt(pos.x, pos.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, pos.yaw, 0, 'YXZ');
    dummy.position.set(pos.x, y + 0.68, pos.z);
    dummy.updateMatrix(); C.frameMesh.setMatrixAt(i, dummy.matrix);

    dummy.rotation.set(0.28, pos.yaw, 0, 'YXZ');
    dummy.position.set(pos.x - pos.dx * 0.12, y + 1.26, pos.z - pos.dz * 0.12);
    dummy.updateMatrix(); C.torsoMesh.setMatrixAt(i, dummy.matrix);

    dummy.rotation.set(0, pos.yaw, 0, 'YXZ');
    dummy.position.set(pos.x + pos.dx * 0.02, y + 1.66, pos.z + pos.dz * 0.02);
    dummy.updateMatrix(); C.headMesh.setMatrixAt(i, dummy.matrix);

    if (distCam <= 180) {
      dummy.rotation.set(r.wheelSpin, pos.yaw, 0, 'YXZ');
      dummy.position.set(pos.x + pos.dx * 0.62, y + 0.36, pos.z + pos.dz * 0.62);
      dummy.updateMatrix(); C.wheelF.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pos.x - pos.dx * 0.62, y + 0.36, pos.z - pos.dz * 0.62);
      dummy.updateMatrix(); C.wheelR.setMatrixAt(i, dummy.matrix);
    }
  }
  for (const m of [C.frameMesh, C.wheelF, C.wheelR, C.torsoMesh, C.headMesh]) m.instanceMatrix.needsUpdate = true;
}

// ============================================================================
// 5. WILDLIFE: ROAD/WALL-AWARE LAWN SQUIRRELS & COLONNADE-PERCHED BIRDS
// ============================================================================

function buildAnimals(terrain, AV, parent, low, fp, isRoad) {
  const rotX = AV?.rot?.x ?? 0, rotZ = AV?.rot?.z ?? 0;
  const ax = AV?.ax ?? 0, az = AV?.az ?? 1;
  const lx = -az, lz = ax;

  const sqCount = low ? 14 : 24;
  const squirrels = [];
  for (let i = 0; i < sqCount; i++) {
    let x = rotX + ax * 100, z = rotZ + az * 100;
    for (let tries = 0; tries < 8; tries++) {
      const along = 38 + hash(i * 23.7 + tries * 3.1) * 195;
      const lat = (hash(i * 41.1 + tries * 5.7) - 0.5) * 40;
      const cx = rotX + ax * along + lx * lat;
      const cz = rotZ + az * along + lz * lat;
      if ((!fp || !fp.insideAny(cx, cz, 1.0)) && (!isRoad || !isRoad(cx, cz))) { x = cx; z = cz; break; }
    }
    squirrels.push({
      x, z, tx: x, tz: z, yaw: hash(i * 7.3) * Math.PI * 2,
      state: 'pause', timer: 0.5 + hash(i * 19.3) * 3.0,
      phase: hash(i * 13.7) * 10
    });
  }

  const sqBodyMat = new THREE.MeshStandardMaterial({ color: 0x7b6a5b, roughness: 0.92 });
  const sqTailMat = new THREE.MeshStandardMaterial({ color: 0x8f7e6e, roughness: 0.95 });
  const sqBodyMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 7, 6), sqBodyMat, sqCount);
  const sqTailMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.065, 0.22, 4, 6), sqTailMat, sqCount);
  sqBodyMesh.frustumCulled = false;
  sqTailMesh.frustumCulled = false;
  parent.add(sqBodyMesh, sqTailMesh);

  const birdCount = low ? 22 : 38;
  const birds = [];
  for (let i = 0; i < birdCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const along = 44 + hash(i * 31.3) * 198;
    const lat = side * (25.5 + (hash(i * 11.7) - 0.5) * 4.2);
    const px = rotX + ax * along + lx * lat;
    const pz = rotZ + az * along + lz * lat;
    const py = terrain.heightAt(px, pz) + 5.25;
    birds.push({
      homeX: px, homeY: py, homeZ: pz,
      x: px, y: py, z: pz,
      yaw: hash(i * 17.9) * Math.PI * 2,
      flying: false,
      timer: 2.0 + hash(i * 47.3) * 14.0,
      orbitAng: hash(i * 5.9) * Math.PI * 2,
      orbitRad: 14 + hash(i * 19.1) * 18,
      orbitAlt: py + 11.5 + hash(i * 29.7) * 8.0,
      phase: hash(i * 37.1) * Math.PI * 2
    });
  }

  const birdBodyMat = new THREE.MeshStandardMaterial({ color: 0x4b535e, roughness: 0.85 });
  const birdWingMat = new THREE.MeshStandardMaterial({ color: 0x353c45, roughness: 0.85, side: THREE.DoubleSide });
  const bBodyMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 6, 5), birdBodyMat, birdCount);
  const wingGeo = new THREE.PlaneGeometry(0.26, 0.14);
  wingGeo.translate(0.13, 0, 0);
  const bWingL = new THREE.InstancedMesh(wingGeo, birdWingMat, birdCount);
  const bWingR = new THREE.InstancedMesh(wingGeo, birdWingMat, birdCount);
  bBodyMesh.frustumCulled = false;
  bWingL.frustumCulled = false;
  bWingR.frustumCulled = false;
  parent.add(bBodyMesh, bWingL, bWingR);

  return {
    rotX, rotZ, ax, az, lx, lz,
    squirrels, sqBodyMesh, sqTailMesh,
    birds, bBodyMesh, bWingL, bWingR,
    dummy: new THREE.Object3D()
  };
}

function updateAnimals(A, terrain, dt, tAll, focus, fp, isRoad) {
  // Beyond 450 m from the Lawn, skip per-frame wildlife matrix updates
  if (focus && Math.hypot(focus.x - (A.rotX + A.ax * 130), focus.z - (A.rotZ + A.az * 130)) > 450) return;

  const dummy = A.dummy;

  for (let i = 0; i < A.squirrels.length; i++) {
    const s = A.squirrels[i];
    s.timer -= dt;
    let hop = 0;
    if (s.state === 'pause') {
      if (s.timer <= 0) {
        const along = 38 + Math.random() * 195;
        const lat = (Math.random() - 0.5) * 40;
        const nx = A.rotX + A.ax * along + A.lx * lat;
        const nz = A.rotZ + A.az * along + A.lz * lat;
        const dx = nx - s.x, dz = nz - s.z, d = Math.hypot(dx, dz) || 1;
        const step = Math.min(d, 5 + Math.random() * 10);
        const tx = s.x + dx / d * step, tz = s.z + dz / d * step;
        if ((!fp || !fp.insideAny(tx, tz, 1.0)) && (!isRoad || !isRoad(tx, tz))) {
          s.state = 'run'; s.tx = tx; s.tz = tz; s.timer = 4.0;
        } else {
          s.timer = 0.8;
        }
      }
    } else {
      const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
      if (d < 0.35 || s.timer <= 0) {
        s.state = 'pause';
        s.timer = 1.4 + Math.random() * 3.8;
      } else {
        const spd = 3.4;
        const nx = s.x + (dx / d) * spd * dt, nz = s.z + (dz / d) * spd * dt;
        if ((!fp || !fp.insideAny(nx, nz, 0.8)) && (!isRoad || !isRoad(nx, nz))) {
          s.x = nx; s.z = nz; s.yaw = Math.atan2(dx, dz);
          hop = Math.abs(Math.sin(tAll * 14 + s.phase)) * 0.14;
        } else {
          s.state = 'pause'; s.timer = 1.0;
        }
      }
    }

    const y = terrain.heightAt(s.x, s.z);
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);

    dummy.position.set(s.x, y + 0.13 + hop, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(0.85, 0.85, 1.45);
    dummy.updateMatrix();
    A.sqBodyMesh.setMatrixAt(i, dummy.matrix);

    const twitch = s.state === 'pause' ? Math.sin(tAll * 9 + s.phase) * 0.25 : 0.12;
    dummy.position.set(s.x - fx * 0.18, y + 0.25 + hop, s.z - fz * 0.18);
    dummy.rotation.set(-0.65 + twitch, s.yaw, 0, 'YXZ');
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    A.sqTailMesh.setMatrixAt(i, dummy.matrix);
  }
  A.sqBodyMesh.instanceMatrix.needsUpdate = true;
  A.sqTailMesh.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < A.birds.length; i++) {
    const b = A.birds[i];
    b.timer -= dt;
    let flap = 0;

    if (!b.flying) {
      if (b.timer <= 0) {
        b.flying = true;
        b.timer = 6.5 + Math.random() * 8.0;
        b.orbitAng = Math.atan2(b.z - b.homeZ, b.x - b.homeX);
      } else {
        const hop = Math.max(0, Math.sin(tAll * 3.2 + b.phase) - 0.92) * 1.4;
        b.x = b.homeX; b.y = b.homeY + hop; b.z = b.homeZ;
      }
    } else {
      b.orbitAng += dt * 0.62;
      const cx = (b.homeX + A.rotX + A.ax * 130) * 0.5;
      const cz = (b.homeZ + A.rotZ + A.az * 130) * 0.5;
      const targetX = b.timer < 2.0 ? b.homeX : cx + Math.cos(b.orbitAng) * b.orbitRad;
      const targetZ = b.timer < 2.0 ? b.homeZ : cz + Math.sin(b.orbitAng) * b.orbitRad;
      const targetY = b.timer < 2.0 ? b.homeY : b.orbitAlt + Math.sin(tAll * 1.7 + b.phase) * 1.4;
      const dx = targetX - b.x, dy = targetY - b.y, dz = targetZ - b.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const spd = Math.min(d * 3.0, 9.5);
      b.x += (dx / d) * spd * dt;
      b.y += (dy / d) * spd * dt;
      b.z += (dz / d) * spd * dt;
      b.yaw = Math.atan2(dx, dz);
      flap = Math.sin(tAll * 18 + b.phase) * 0.72;

      if (b.timer <= 0 && Math.hypot(b.x - b.homeX, b.z - b.homeZ) < 1.2) {
        b.flying = false;
        b.x = b.homeX; b.y = b.homeY; b.z = b.homeZ;
        b.timer = 5.0 + Math.random() * 14.0;
      }
    }

    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(0.9, 0.85, 1.55);
    dummy.updateMatrix();
    A.bBodyMesh.setMatrixAt(i, dummy.matrix);

    const wingPitch = b.flying ? flap : -1.15;
    dummy.scale.set(1, 1, 1);
    dummy.position.set(b.x, b.y + 0.02, b.z);
    dummy.rotation.set(Math.PI / 2, b.yaw, wingPitch, 'YXZ');
    dummy.updateMatrix();
    A.bWingL.setMatrixAt(i, dummy.matrix);

    dummy.rotation.set(Math.PI / 2, b.yaw + Math.PI, -wingPitch, 'YXZ');
    dummy.updateMatrix();
    A.bWingR.setMatrixAt(i, dummy.matrix);
  }
  A.bBodyMesh.instanceMatrix.needsUpdate = true;
  A.bWingL.instanceMatrix.needsUpdate = true;
  A.bWingR.instanceMatrix.needsUpdate = true;
}
