// Walk-graph baker: raw/uva-walk.json + baked world & terrain -> data/walkgraph.json
// Pure ES module, zero external dependencies. Works in Node or browser.

export const NODE_FLAG = {
  ENTRANCE: 1,
  CROSSING: 2,
  SIGNAL: 4,
  STEPS_END: 8,
};

export const EDGE_KIND = {
  FOOTWAY: 0,
  SIDEWALK: 1,
  PATH: 2,
  STEPS: 3,
  PEDESTRIAN: 4,
  CROSSING: 5,
  RESIDENTIAL: 6,
  SERVICE: 7,
  MAJOR: 8,
  CYCLEWAY: 9,
};

export const EDGE_KIND_NAMES = [
  'footway', 'sidewalk', 'path', 'steps', 'pedestrian',
  'crossing', 'residential road', 'service road', 'major road', 'cycleway'
];

export const EDGE_FLAG = {
  NO_FOOT: 1,
  NO_BIKE: 2,
  INDOOR: 4,
  BRIDGE: 8,
  TUNNEL: 16,
  SOFT_SURFACE: 32,
  ACCESSIBLE: 64,
};

function makeHeightAt(terrain) {
  const bin = Buffer.from(terrain.b64, 'base64');
  const G = new Int16Array(bin.buffer, bin.byteOffset, bin.byteLength / 2);
  const { x0, z0, w, h, step, originElev } = terrain;
  return function heightAt(x, z) {
    const fx = (x - x0) / step;
    const fz = (z - z0) / step;
    const ix = Math.max(0, Math.min(w - 2, Math.floor(fx)));
    const iz = Math.max(0, Math.min(h - 2, Math.floor(fz)));
    const ax = Math.max(0, Math.min(1, fx - ix));
    const az = Math.max(0, Math.min(1, fz - iz));
    const h00 = G[iz * w + ix] / 10;
    const h10 = G[iz * w + ix + 1] / 10;
    const h01 = G[(iz + 1) * w + ix] / 10;
    const h11 = G[(iz + 1) * w + ix + 1] / 10;
    const hy = (h00 * (1 - ax) + h10 * ax) * (1 - az) + (h01 * (1 - ax) + h11 * ax) * az;
    return hy - originElev;
  };
}

function classifyWay(t) {
  const hw = t.highway || '';
  if (hw === 'steps') return EDGE_KIND.STEPS;
  if (hw === 'cycleway') return EDGE_KIND.CYCLEWAY;
  if (hw === 'pedestrian') return EDGE_KIND.PEDESTRIAN;
  if (hw === 'footway') {
    if (t.footway === 'crossing') return EDGE_KIND.CROSSING;
    if (t.footway === 'sidewalk') return EDGE_KIND.SIDEWALK;
    return EDGE_KIND.FOOTWAY;
  }
  if (hw === 'path') return EDGE_KIND.PATH;
  if (hw === 'living_street' || hw === 'residential' || hw === 'unclassified') return EDGE_KIND.RESIDENTIAL;
  if (hw === 'service' || hw === 'track') return EDGE_KIND.SERVICE;
  if (hw === 'corridor') return EDGE_KIND.FOOTWAY;
  if (/^(primary|secondary|tertiary)(_link)?$/.test(hw)) return EDGE_KIND.MAJOR;
  return -1;
}

function edgeFlags(t, kind) {
  let f = 0;
  const foot = t.foot || '';
  const bike = t.bicycle || '';
  const access = t.access || '';
  if (foot === 'no' || access === 'private' || access === 'no') f |= EDGE_FLAG.NO_FOOT;
  if (kind === EDGE_KIND.STEPS || bike === 'no' || bike === 'dismount') f |= EDGE_FLAG.NO_BIKE;
  if (t.indoor === 'yes' || t.highway === 'corridor' || (t.level != null && t.level !== '0')) {
    if (access !== 'yes') f |= EDGE_FLAG.INDOOR;
  }
  if (t.bridge && t.bridge !== 'no') f |= EDGE_FLAG.BRIDGE;
  if (t.tunnel && t.tunnel !== 'no') f |= EDGE_FLAG.TUNNEL;
  if (t.surface && /^(gravel|fine_gravel|compacted|dirt|earth|ground|grass|mud|sand|woodchips|unpaved)$/i.test(t.surface)) {
    f |= EDGE_FLAG.SOFT_SURFACE;
  }
  if (t.wheelchair === 'yes' || t.ramp === 'yes') f |= EDGE_FLAG.ACCESSIBLE;
  return f;
}

function pointInRing(px, pz, r) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i] / 10, zi = r[i + 1] / 10;
    const xj = r[j] / 10, zj = r[j + 1] / 10;
    if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) c = !c;
  }
  return c;
}

function distToSegSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L = dx * dx + dz * dz;
  let t = L > 0 ? ((px - ax) * dx + (pz - az) * dz) / L : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const cx = ax + dx * t, cz = az + dz * t;
  const ex = px - cx, ez = pz - cz;
  return { d2: ex * ex + ez * ez, x: cx, z: cz };
}

function distToRing(px, pz, r) {
  let bestD2 = Infinity, bx = 0, bz = 0;
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length;
    const res = distToSegSq(px, pz, r[i] / 10, r[i + 1] / 10, r[j] / 10, r[j + 1] / 10);
    if (res.d2 < bestD2) { bestD2 = res.d2; bx = res.x; bz = res.z; }
  }
  return { d: Math.sqrt(bestD2), x: bx, z: bz };
}

// Ramer-Douglas-Peucker simplification for intermediate polyline points (in meters)
function rdpSimplify(pts, tol) {
  if (pts.length <= 2) return pts;
  const tol2 = tol * tol;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b - a <= 1) continue;
    const ax = pts[a].x, az = pts[a].z, bx = pts[b].x, bz = pts[b].z;
    let maxD2 = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d2 = distToSegSq(pts[i].x, pts[i].z, ax, az, bx, bz).d2;
      if (d2 > maxD2) { maxD2 = d2; idx = i; }
    }
    if (maxD2 > tol2 && idx > a && idx < b) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out = [];
  for (let i = 1; i < pts.length - 1; i++) {
    if (keep[i]) out.push(Math.round(pts[i].x * 10), Math.round(pts[i].z * 10));
  }
  return out;
}

function findComponents(nNodes, edges, filterFn) {
  const parent = new Int32Array(nNodes);
  for (let i = 0; i < nNodes; i++) parent[i] = i;
  const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (!filterFn || filterFn(e)) union(e[0], e[1]);
  }
  const sizes = new Map();
  for (let i = 0; i < nNodes; i++) {
    const r = find(i);
    sizes.set(r, (sizes.get(r) || 0) + 1);
  }
  let mainRoot = 0, mainSize = -1;
  for (const [r, sz] of sizes) {
    if (sz > mainSize) { mainSize = sz; mainRoot = r; }
  }
  return { parent, find, sizes, mainRoot, mainSize };
}

export function bakeWalkGraph(walkRaw, world, terrain) {
  const { lat: lat0, lon: lon0 } = world.origin;
  const { kx, kz } = world;
  const toXZ = (lat, lon) => [(lon - lon0) * kx, (lat0 - lat) * kz];
  const heightAt = makeHeightAt(terrain);
  const { x0: bx0, x1: bx1, z0: bz0, z1: bz1 } = world.bounds;

  // 1. Index raw OSM nodes
  const rawNodes = new Map();
  const entranceNodes = [];
  for (let i = 0; i < walkRaw.nodes.length; i++) {
    const entry = walkRaw.nodes[i];
    const id = entry[0], lat = entry[1], lon = entry[2], t = entry[3] || null;
    const [x, z] = toXZ(lat, lon);
    let flags = 0;
    if (t) {
      if (t.entrance || t.door) flags |= NODE_FLAG.ENTRANCE;
      if (t.highway === 'crossing' || t.crossing) flags |= NODE_FLAG.CROSSING;
      if (t.highway === 'traffic_signals' || t['crossing:signals'] === 'yes' || t.crossing === 'traffic_signals') {
        flags |= NODE_FLAG.SIGNAL;
        if (t.crossing || t.highway === 'crossing') flags |= NODE_FLAG.CROSSING;
      }
    }
    rawNodes.set(id, { id, x, z, flags, deg: 0 });
    if ((flags & NODE_FLAG.ENTRANCE) && x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1) {
      entranceNodes.push({ id, x, z, tags: t });
    }
  }

  // 2. Filter ways & build raw way list + node degrees
  const ways = [];
  const nameMap = new Map();
  const names = [];
  const getNameIdx = name => {
    if (!name) return -1;
    let idx = nameMap.get(name);
    if (idx === undefined) { idx = names.length; names.push(name); nameMap.set(name, idx); }
    return idx;
  };

  const wayCount = new Map();
  for (let i = 0; i < walkRaw.ways.length; i++) {
    const [, nodeIds, t] = walkRaw.ways[i];
    if (!t || t.area === 'yes' || nodeIds.length < 2) continue;
    const kind = classifyWay(t);
    if (kind < 0) continue;
    if (t.layer && +t.layer < -1) continue;
    const flags = edgeFlags(t, kind);
    const nameIdx = getNameIdx(t.name || '');
    const stepCountTag = t.step_count ? parseInt(t.step_count, 10) : 0;
    ways.push({ nodeIds, kind, flags, nameIdx, stepCountTag: Number.isFinite(stepCountTag) ? stepCountTag : 0 });
    for (let j = 0; j < nodeIds.length; j++) {
      const nid = nodeIds[j];
      const n = rawNodes.get(nid);
      if (!n) continue;
      if (j === 0 || j === nodeIds.length - 1) n.deg += 1;
      else n.deg += 2;
      wayCount.set(nid, (wayCount.get(nid) || 0) + 1);
      if (kind === EDGE_KIND.STEPS && (j === 0 || j === nodeIds.length - 1)) {
        n.flags |= NODE_FLAG.STEPS_END;
      }
    }
  }

  // Keep intersections, endpoints, entrances, crossings, signals, steps endpoints
  const keptMap = new Map();
  const nodes = [];
  const keepNode = (nid) => {
    let idx = keptMap.get(nid);
    if (idx !== undefined) return idx;
    const rn = rawNodes.get(nid);
    if (!rn) return -1;
    idx = nodes.length;
    keptMap.set(nid, idx);
    nodes.push([Math.round(rn.x * 10), Math.round(rn.z * 10), rn.flags]);
    return idx;
  };

  for (const [nid, rn] of rawNodes) {
    if (rn.deg === 0) continue;
    const wc = wayCount.get(nid) || 0;
    if (wc >= 2 || rn.deg === 1 || rn.deg >= 3 || rn.flags !== 0) {
      keepNode(nid);
    }
  }

  // 3. Contract ways into edges between kept nodes (with RDP-simplified geometry)
  const edges = [];
  const sampleSegClimb = (ax, az, bx, bz) => {
    const d = Math.hypot(bx - ax, bz - az);
    const nSeg = Math.max(1, Math.ceil(d / 5));
    let prevY = heightAt(ax, az);
    let up = 0, down = 0;
    for (let s = 1; s <= nSeg; s++) {
      const f = s / nSeg;
      const y = heightAt(ax + (bx - ax) * f, az + (bz - az) * f);
      const dy = y - prevY;
      if (dy > 0) up += dy; else down -= dy;
      prevY = y;
    }
    return { len: d, up, down };
  };

  for (let wi = 0; wi < ways.length; wi++) {
    const w = ways[wi];
    const ids = w.nodeIds;
    let startIdx = 0;
    while (startIdx < ids.length && !rawNodes.has(ids[startIdx])) startIdx++;
    if (startIdx >= ids.length - 1) continue;

    keepNode(ids[startIdx]);
    let segStartOsm = ids[startIdx];
    let chain = [rawNodes.get(segStartOsm)];
    const wayTotalLen = { len: 0, segs: [] };

    for (let j = startIdx + 1; j < ids.length; j++) {
      const nid = ids[j];
      const rn = rawNodes.get(nid);
      if (!rn) continue;
      chain.push(rn);
      if (j === ids.length - 1) keepNode(nid);
      if (keptMap.has(nid)) {
        const a = keptMap.get(segStartOsm);
        const b = keptMap.get(nid);
        if (a !== b && chain.length >= 2) {
          let totalLen = 0, totalUp = 0, totalDown = 0;
          for (let k = 1; k < chain.length; k++) {
            const res = sampleSegClimb(chain[k - 1].x, chain[k - 1].z, chain[k].x, chain[k].z);
            totalLen += res.len;
            totalUp += res.up;
            totalDown += res.down;
          }
          const geom = chain.length > 2 ? rdpSimplify(chain, 0.75) : [];
          const dy = Math.abs(heightAt(chain[chain.length - 1].x, chain[chain.length - 1].z) - heightAt(chain[0].x, chain[0].z));
          const steps = w.kind === EDGE_KIND.STEPS ? Math.max(1, Math.round(dy / 0.17)) : 0;
          const e = [
            a, b,
            Math.max(1, Math.round(totalLen * 10)),
            w.kind,
            w.flags,
            w.nameIdx,
            Math.round(totalUp * 10),
            Math.round(totalDown * 10),
            steps
          ];
          if (geom.length > 0) e.push(geom);
          wayTotalLen.len += totalLen;
          wayTotalLen.segs.push(e);
        }
        segStartOsm = nid;
        chain = [rn];
      }
    }
    if (w.kind === EDGE_KIND.STEPS && w.stepCountTag > 0 && wayTotalLen.len > 0) {
      for (const e of wayTotalLen.segs) {
        e[8] = Math.max(1, Math.round(w.stepCountTag * (e[2] / 10) / wayTotalLen.len));
      }
    }
    for (const e of wayTotalLen.segs) edges.push(e);
  }

  // 4. Spatial grid for fast nearest lookups
  const CELL = 25;
  const grid = new Map();
  for (let i = 0; i < nodes.length; i++) {
    const x = nodes[i][0] / 10, z = nodes[i][1] / 10;
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let arr = grid.get(key);
    if (!arr) { arr = []; grid.set(key, arr); }
    arr.push(i);
  }

  const findNearestNodes = (px, pz, maxR = 45, maxCount = 1) => {
    const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
    const cr = Math.ceil(maxR / CELL);
    const hits = [];
    for (let dz = -cr; dz <= cr; dz++) {
      for (let dx = -cr; dx <= cr; dx++) {
        const arr = grid.get(`${cx + dx},${cz + dz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const ni = arr[i];
          const d = Math.hypot(nodes[ni][0] / 10 - px, nodes[ni][1] / 10 - pz);
          if (d <= maxR) hits.push({ ni, d });
        }
      }
    }
    hits.sort((a, b) => a.d - b.d);
    return hits.slice(0, maxCount);
  };

  // 5. Connect disconnected walkable components across short OSM gaps (<= 14 m)
  const isWalkable = e => !(e[4] & EDGE_FLAG.NO_FOOT) && !(e[4] & EDGE_FLAG.INDOOR);
  let comps = findComponents(nodes.length, edges, isWalkable);
  let snappedGaps = 0;
  for (let pass = 0; pass < 2; pass++) {
    const maxGap = pass === 0 ? 6 : 14;
    for (let ni = 0; ni < nodes.length; ni++) {
      const rA = comps.find(ni);
      if (rA === comps.mainRoot) continue;
      const px = nodes[ni][0] / 10, pz = nodes[ni][1] / 10;
      const near = findNearestNodes(px, pz, maxGap, 12);
      for (const h of near) {
        const rB = comps.find(h.ni);
        if (rB !== rA && (rB === comps.mainRoot || comps.sizes.get(rB) > comps.sizes.get(rA))) {
          const seg = sampleSegClimb(px, pz, nodes[h.ni][0] / 10, nodes[h.ni][1] / 10);
          edges.push([ni, h.ni, Math.max(1, Math.round(seg.len * 10)), EDGE_KIND.FOOTWAY, 0, -1, Math.round(seg.up * 10), Math.round(seg.down * 10), 0]);
          snappedGaps++;
          break;
        }
      }
    }
    comps = findComponents(nodes.length, edges, isWalkable);
  }

  // 6. Link buildings to doors & ensure exact entrances connect into the main component
  const buildingDoors = {};
  const buildingDoorExact = [];
  const mainWalkableSet = new Set();
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (!isWalkable(e)) continue;
    mainWalkableSet.add(e[0]);
    mainWalkableSet.add(e[1]);
  }

  const findNearestMainNode = (px, pz, maxR = 80) => {
    const hits = findNearestNodes(px, pz, maxR, 40);
    for (const h of hits) {
      if (comps.find(h.ni) === comps.mainRoot && mainWalkableSet.has(h.ni)) return h;
    }
    return hits[0] || null;
  };

  for (let bi = 0; bi < world.buildings.length; bi++) {
    const b = world.buildings[bi];
    const p = b.p;
    if (!p || p.length < 6) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i] / 10, z = p[i + 1] / 10;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const doors = [];
    const seen = new Set();
    for (let ei = 0; ei < entranceNodes.length; ei++) {
      const en = entranceNodes[ei];
      if (en.x < x0 - 3 || en.x > x1 + 3 || en.z < z0 - 3 || en.z > z1 + 3) continue;
      if (pointInRing(en.x, en.z, p) || distToRing(en.x, en.z, p).d <= 3.0) {
        let ni = keptMap.get(en.id);
        if (ni === undefined || seen.has(ni)) continue;
        if (mainWalkableSet.has(ni) && comps.find(ni) === comps.mainRoot) {
          doors.push(ni); seen.add(ni);
        } else {
          // Connect isolated/unlinked entrance node to nearest main-component node (<= 45 m)
          const near = findNearestMainNode(en.x, en.z, 45);
          if (near && comps.find(near.ni) === comps.mainRoot) {
            const seg = sampleSegClimb(en.x, en.z, nodes[near.ni][0] / 10, nodes[near.ni][1] / 10);
            edges.push([ni, near.ni, Math.max(1, Math.round(seg.len * 10)), EDGE_KIND.FOOTWAY, 0, -1, Math.round(seg.up * 10), Math.round(seg.down * 10), 0]);
            mainWalkableSet.add(ni);
            doors.push(ni); seen.add(ni);
          }
        }
      }
    }

    if (doors.length > 0) {
      buildingDoorExact.push(bi);
    } else {
      const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
      const rad = Math.hypot(x1 - x0, z1 - z0) * 0.5;
      const near = findNearestMainNode(cx, cz, Math.max(80, rad + 60));
      if (near) doors.push(near.ni);
    }

    if (doors.length > 0) buildingDoors[bi] = doors;
  }

  // Final component check
  const finalComps = findComponents(nodes.length, edges, isWalkable);
  let totalDoors = 0, mainDoors = 0;
  const isolatedBuildings = [];
  for (const [biStr, dList] of Object.entries(buildingDoors)) {
    const bi = +biStr;
    let inMain = false;
    for (const ni of dList) {
      totalDoors++;
      if (finalComps.find(ni) === finalComps.mainRoot) { mainDoors++; inMain = true; }
    }
    if (!inMain && world.buildings[bi]?.n) isolatedBuildings.push(world.buildings[bi].n);
  }

  const activeRoots = new Set();
  for (let i = 0; i < edges.length; i++) {
    if (isWalkable(edges[i])) activeRoots.add(finalComps.find(edges[i][0]));
  }

  const walkgraph = {
    v: 1,
    osmTimestamp: walkRaw.ts || '',
    names,
    nodes,
    edges,
    buildingDoors,
    buildingDoorExact,
  };

  return {
    walkgraph,
    stats: {
      nodes: nodes.length,
      edges: edges.length,
      names: names.length,
      components: activeRoots.size,
      mainComponentNodes: finalComps.mainSize,
      snappedGaps,
      buildingsLinked: Object.keys(buildingDoors).length,
      buildingsTotal: world.buildings.length,
      exactBuildings: buildingDoorExact.length,
      approxBuildings: Object.keys(buildingDoors).length - buildingDoorExact.length,
      totalDoors,
      mainDoors,
      doorPct: totalDoors ? (mainDoors / totalDoors * 100) : 0,
      isolatedBuildings,
    }
  };
}
