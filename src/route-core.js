// Routing core for UVA Simulator "My Classes" route planner.
// Pure ES module, zero dependencies — runs in a Web Worker, browser main thread, or Node 18+.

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

// Binary min-heap keyed by priority f
class MinHeap {
  constructor() {
    this.nodes = [];
    this.keys = [];
  }
  get size() { return this.nodes.length; }
  clear() { this.nodes.length = 0; this.keys.length = 0; }
  push(node, f) {
    const N = this.nodes, K = this.keys;
    let i = N.length;
    N.push(node);
    K.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= K[i]) break;
      const tn = N[p]; N[p] = N[i]; N[i] = tn;
      const tk = K[p]; K[p] = K[i]; K[i] = tk;
      i = p;
    }
  }
  pop() {
    const N = this.nodes, K = this.keys;
    const len = N.length;
    if (len === 0) return -1;
    const top = N[0];
    const lastN = N.pop();
    const lastK = K.pop();
    if (len > 1) {
      N[0] = lastN;
      K[0] = lastK;
      const n = len - 1;
      let i = 0;
      for (;;) {
        let m = i;
        const l = (i << 1) + 1;
        const r = l + 1;
        if (l < n && K[l] < K[m]) m = l;
        if (r < n && K[r] < K[m]) m = r;
        if (m === i) break;
        const tn = N[i]; N[i] = N[m]; N[m] = tn;
        const tk = K[i]; K[i] = K[m]; K[m] = tk;
        i = m;
      }
    }
    return top;
  }
}

const TOBLER_FLAT_MS = (6 * Math.exp(-3.5 * 0.05)) / 3.6; // ~1.4043 m/s
const BASE_WALK_MS = 1.35; // Grounds walking pace
const BASE_BIKE_MS = 4.50; // ~10 mph casual campus biking

function isEdgeAllowed(e, mode, accessible) {
  const kind = e[3], flags = e[4];
  if (mode === 'bike') {
    if (kind === EDGE_KIND.STEPS) return false;
    if (flags & EDGE_FLAG.NO_BIKE) return false;
    if (flags & EDGE_FLAG.INDOOR) return false;
    return true;
  }
  // walk
  if (flags & EDGE_FLAG.NO_FOOT) return false;
  if (flags & EDGE_FLAG.INDOOR) return false;
  if (accessible && kind === EDGE_KIND.STEPS) return false;
  return true;
}

// Returns travel time in seconds along edge e (forward if !reverse, else backward).
export function edgeTime(e, reverse, opts = {}) {
  const mode = opts.mode || 'walk';
  const pace = opts.pace || 1.0;
  const len = e[2] / 10;
  const kind = e[3];
  const flags = e[4];
  const up = (reverse ? e[7] : e[6]) / 10;
  const down = (reverse ? e[6] : e[7]) / 10;
  const steps = e[8];
  const dy = up - down;
  const slope = len > 0.1 ? dy / len : 0;

  let sec;
  if (mode === 'bike') {
    const factor = slope >= 0
      ? 1 / (1 + 6.0 * slope)
      : Math.min(1.45, 1 + 2.2 * (-slope));
    const speed = Math.max(1.2, BASE_BIKE_MS * pace * factor);
    sec = len / speed;
    if (flags & EDGE_FLAG.SOFT_SURFACE) sec *= 1.18;
    return Math.max(0.05, sec);
  }

  if (kind === EDGE_KIND.STEPS && steps > 0) {
    sec = steps * (dy >= 0 ? 0.5 : 0.4);
    sec /= Math.max(0.5, pace);
  } else {
    const tobler = (6 * Math.exp(-3.5 * Math.abs(slope + 0.05))) / 3.6;
    const speed = Math.max(0.35, tobler * (BASE_WALK_MS / TOBLER_FLAT_MS) * pace);
    sec = len / speed;
  }
  if (flags & EDGE_FLAG.SOFT_SURFACE) sec *= 1.10;
  return Math.max(0.05, sec);
}

function edgeRoutingCost(e, reverse, mode, accessible, pace, nodes) {
  let sec = edgeTime(e, reverse, { mode, pace });
  const kind = e[3], flags = e[4];
  const len = e[2] / 10;
  const dy = ((reverse ? e[7] : e[6]) - (reverse ? e[6] : e[7])) / 10;
  const slope = len > 0.1 ? Math.abs(dy / len) : 0;

  if (mode === 'bike') {
    if (kind === EDGE_KIND.CYCLEWAY) sec *= 0.88;
    else if (kind === EDGE_KIND.PEDESTRIAN || kind === EDGE_KIND.FOOTWAY || kind === EDGE_KIND.SIDEWALK) sec *= 1.18;
    else if (kind === EDGE_KIND.MAJOR) sec *= 1.25;
  } else {
    if (kind === EDGE_KIND.RESIDENTIAL || kind === EDGE_KIND.SERVICE) sec *= 1.05;
    else if (kind === EDGE_KIND.MAJOR) sec *= 1.20;
    if (accessible) {
      if (slope > 0.08) sec *= 2.2;
      else if (slope > 0.05) sec *= 1.4;
      if (flags & EDGE_FLAG.ACCESSIBLE) sec *= 0.95;
    }
  }

  const dstNode = reverse ? e[0] : e[1];
  const dstFlags = nodes[dstNode][2];
  if (kind === EDGE_KIND.CROSSING) {
    sec += (dstFlags & NODE_FLAG.SIGNAL) ? 10 : 3.5;
  } else if (dstFlags & NODE_FLAG.SIGNAL) {
    sec += 6;
  }

  return Math.max(0.05, sec);
}

function bearingDeg(ax, az, bx, bz) {
  const rad = Math.atan2(bx - ax, -(bz - az));
  return ((rad * 180) / Math.PI + 360) % 360;
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function dirWord(deg) {
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(deg / 45) % 8];
}

function fmtStepText(diff) {
  const ad = Math.abs(diff);
  const side = diff > 0 ? 'right' : 'left';
  if (ad >= 120) return `Turn sharply ${side}`;
  if (ad >= 50) return `Turn ${side}`;
  return `Bear ${side}`;
}

export function createRouter(wg) {
  const { nodes, edges, names = [], buildingDoors = {}, buildingDoorExact = [] } = wg;
  const nNodes = nodes.length;
  const exactSet = new Set(buildingDoorExact);

  const nx = new Float32Array(nNodes);
  const nz = new Float32Array(nNodes);
  for (let i = 0; i < nNodes; i++) {
    nx[i] = nodes[i][0] / 10;
    nz[i] = nodes[i][1] / 10;
  }

  const adj = Array.from({ length: nNodes }, () => []);
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei];
    adj[e[0]].push({ to: e[1], ei, rev: 0 });
    adj[e[1]].push({ to: e[0], ei, rev: 1 });
  }

  function hasAllowedEdge(ni, mode, accessible) {
    const list = adj[ni];
    for (let i = 0; i < list.length; i++) {
      if (isEdgeAllowed(edges[list[i].ei], mode, accessible)) return true;
    }
    return false;
  }

  function computeMaxSpeed(mode, accessible) {
    let maxS = mode === 'bike' ? BASE_BIKE_MS * 1.45 : (6 / 3.6) * (BASE_WALK_MS / TOBLER_FLAT_MS);
    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei];
      if (!isEdgeAllowed(e, mode, accessible)) continue;
      const d = Math.hypot(nx[e[1]] - nx[e[0]], nz[e[1]] - nz[e[0]]);
      const c0 = edgeRoutingCost(e, false, mode, accessible, 1.0, nodes);
      const c1 = edgeRoutingCost(e, true, mode, accessible, 1.0, nodes);
      const minC = c0 < c1 ? c0 : c1;
      if (minC > 0 && d / minC > maxS) maxS = d / minC;
    }
    return maxS;
  }

  const maxSpeedCache = {
    walk: computeMaxSpeed('walk', false),
    walk_acc: computeMaxSpeed('walk', true),
    bike: computeMaxSpeed('bike', false),
  };

  // Spatial grid for snapping arbitrary (x, z) points or step-free fallbacks
  const CELL = 25;
  const grid = new Map();
  for (let i = 0; i < nNodes; i++) {
    const key = `${Math.floor(nx[i] / CELL)},${Math.floor(nz[i] / CELL)}`;
    let arr = grid.get(key);
    if (!arr) { arr = []; grid.set(key, arr); }
    arr.push(i);
  }

  function nearestNode(x, z, maxR = 120, mode = 'walk', accessible = false) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const cr = Math.ceil(maxR / CELL);
    let best = -1, bestD2 = maxR * maxR;
    for (let dz = -cr; dz <= cr; dz++) {
      for (let dx = -cr; dx <= cr; dx++) {
        const arr = grid.get(`${cx + dx},${cz + dz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const ni = arr[i];
          if (!hasAllowedEdge(ni, mode, accessible)) continue;
          const ex = nx[ni] - x, ez = nz[ni] - z;
          const d2 = ex * ex + ez * ez;
          if (d2 < bestD2) { bestD2 = d2; best = ni; }
        }
      }
    }
    return best;
  }

  function resolveEndpoint(end, mode = 'walk', accessible = false) {
    if (end == null) return { nodes: [], exact: false, fallback: false };
    if (typeof end === 'number') return { nodes: [end], exact: false, fallback: false };
    if (end.node != null) return { nodes: [end.node], exact: false, fallback: false };
    if (end.building != null) {
      const list = buildingDoors[end.building];
      if (list && list.length) {
        const ok = list.filter(ni => hasAllowedEdge(ni, mode, accessible));
        if (ok.length) {
          return { nodes: ok, exact: exactSet.has(end.building), fallback: false };
        }
        // Fallback for buildings whose only mapped door is on a stair flight (e.g. Rotunda portico)
        const ref = list[0];
        const near = nearestNode(nx[ref], nz[ref], 80, mode, accessible);
        if (near >= 0) {
          return { nodes: [near], exact: false, fallback: true };
        }
      }
      return { nodes: [], exact: false, fallback: false };
    }
    if (end.x != null && end.z != null) {
      const ni = nearestNode(end.x, end.z, 120, mode, accessible);
      return { nodes: ni >= 0 ? [ni] : [], exact: false, fallback: false };
    }
    return { nodes: [], exact: false, fallback: false };
  }

  // Reusable typed buffers for fast zero-GC repeated queries
  const gScore = new Float64Array(nNodes);
  const parentNode = new Int32Array(nNodes);
  const parentEdge = new Int32Array(nNodes);
  const parentRev = new Uint8Array(nNodes);
  const closed = new Uint8Array(nNodes);
  const heap = new MinHeap();

  function buildInstructions(edgeList, points) {
    const out = [];
    if (!edgeList.length || points.length < 4) return out;
    const startB = bearingDeg(points[0], points[1], points[2], points[3]);
    const firstName = edgeList[0].name;
    out.push({
      type: 'start',
      text: firstName ? `Head ${dirWord(startB)} on ${firstName}` : `Head ${dirWord(startB)}`,
      x: points[0],
      z: points[1],
      dist: 0,
      bearing: Math.round(startB),
    });

    let accDist = 0;
    let prevB = startB;
    let prevName = firstName;
    let runSteps = 0;
    for (let i = 0; i < edgeList.length; i++) {
      const seg = edgeList[i];
      const b = bearingDeg(seg.ax, seg.az, seg.bx, seg.bz);
      if (i > 0) {
        const diff = angleDiff(prevB, b);
        if (seg.kind === EDGE_KIND.STEPS && seg.steps > 0) {
          runSteps += seg.steps;
          if (i === edgeList.length - 1 || edgeList[i + 1].kind !== EDGE_KIND.STEPS) {
            const upDown = seg.dy >= 0 ? 'up' : 'down';
            out.push({
              type: 'steps',
              text: `Take steps ${upDown} (~${runSteps} steps)`,
              x: seg.ax,
              z: seg.az,
              dist: Math.round(accDist),
              bearing: Math.round(b),
            });
            runSteps = 0;
          }
        } else if (seg.kind === EDGE_KIND.CROSSING) {
          const sig = (nodes[seg.to][2] & NODE_FLAG.SIGNAL) ? ' (signal)' : '';
          out.push({
            type: 'crossing',
            text: `Cross the street${sig}`,
            x: seg.ax,
            z: seg.az,
            dist: Math.round(accDist),
            bearing: Math.round(b),
          });
        } else if (Math.abs(diff) >= 32) {
          const onto = seg.name && seg.name !== prevName ? ` onto ${seg.name}` : '';
          out.push({
            type: 'turn',
            text: `${fmtStepText(diff)}${onto}`,
            x: seg.ax,
            z: seg.az,
            dist: Math.round(accDist),
            bearing: Math.round(b),
          });
        } else if (seg.name && seg.name !== prevName && seg.len >= 20) {
          out.push({
            type: 'straight',
            text: `Continue onto ${seg.name}`,
            x: seg.ax,
            z: seg.az,
            dist: Math.round(accDist),
            bearing: Math.round(b),
          });
        }
      }
      accDist += seg.len;
      prevB = b;
      if (seg.name) prevName = seg.name;
    }

    const n = points.length;
    out.push({
      type: 'arrive',
      text: 'Arrive at destination',
      x: points[n - 2],
      z: points[n - 1],
      dist: Math.round(accDist),
      bearing: Math.round(prevB),
    });
    return out;
  }

  function route(req) {
    const mode = req.mode === 'bike' ? 'bike' : 'walk';
    const accessible = mode === 'walk' && !!req.accessible;
    const pace = Number.isFinite(req.pace) && req.pace > 0.3 ? req.pace : 1.0;
    const useDijkstra = !!req.dijkstra;

    const srcRes = resolveEndpoint(req.from, mode, accessible);
    const dstRes = resolveEndpoint(req.to, mode, accessible);
    if (!srcRes.nodes.length || !dstRes.nodes.length) {
      return { ok: false, reason: 'Endpoint not linked to walking network' };
    }
    const srcList = srcRes.nodes;
    const dstList = dstRes.nodes;
    const dstSet = new Set(dstList);

    for (let i = 0; i < srcList.length; i++) {
      if (dstSet.has(srcList[i])) {
        const u = srcList[i];
        return {
          ok: true,
          points: [nx[u], nz[u], nx[u], nz[u]],
          dist: 0,
          time: 0,
          cost: 0,
          climbUp: 0,
          climbDown: 0,
          steps: 0,
          stepCount: 0,
          crossings: 0,
          signals: 0,
          srcNode: u,
          dstNode: u,
          exactFrom: srcRes.exact,
          exactTo: dstRes.exact,
          fallbackFrom: srcRes.fallback,
          fallbackTo: dstRes.fallback,
          mode,
          accessible,
          instructions: [{ type: 'arrive', text: 'Already at destination', x: nx[u], z: nz[u], dist: 0, bearing: 0 }],
        };
      }
    }

    gScore.fill(Infinity);
    parentNode.fill(-1);
    parentEdge.fill(-1);
    closed.fill(0);
    heap.clear();

    const baseMaxS = mode === 'bike'
      ? maxSpeedCache.bike
      : (accessible ? maxSpeedCache.walk_acc : maxSpeedCache.walk);
    const maxS = baseMaxS * pace;

    const heuristic = u => {
      if (useDijkstra) return 0;
      let bestD2 = Infinity;
      const ux = nx[u], uz = nz[u];
      for (let i = 0; i < dstList.length; i++) {
        const d = dstList[i];
        const ex = nx[d] - ux, ez = nz[d] - uz;
        const d2 = ex * ex + ez * ez;
        if (d2 < bestD2) bestD2 = d2;
      }
      return Math.sqrt(bestD2) / maxS;
    };

    for (let i = 0; i < srcList.length; i++) {
      const s = srcList[i];
      gScore[s] = 0;
      heap.push(s, heuristic(s));
    }

    let found = -1;
    while (heap.size > 0) {
      const u = heap.pop();
      if (closed[u]) continue;
      if (dstSet.has(u)) { found = u; break; }
      closed[u] = 1;
      const list = adj[u];
      const gu = gScore[u];
      for (let i = 0; i < list.length; i++) {
        const arc = list[i];
        const v = arc.to;
        if (closed[v]) continue;
        const e = edges[arc.ei];
        if (!isEdgeAllowed(e, mode, accessible)) continue;
        const ng = gu + edgeRoutingCost(e, arc.rev === 1, mode, accessible, pace, nodes);
        if (ng < gScore[v]) {
          gScore[v] = ng;
          parentNode[v] = u;
          parentEdge[v] = arc.ei;
          parentRev[v] = arc.rev;
          heap.push(v, ng + heuristic(v));
        }
      }
    }

    if (found < 0) {
      return { ok: false, reason: accessible ? 'No step-free path found' : 'No route found' };
    }

    const revEdges = [];
    let cur = found;
    let srcNode = found;
    while (parentNode[cur] !== -1) {
      revEdges.push({ ei: parentEdge[cur], rev: parentRev[cur] === 1, from: parentNode[cur], to: cur });
      cur = parentNode[cur];
      srcNode = cur;
    }
    revEdges.reverse();

    const points = [nx[srcNode], nz[srcNode]];
    const segInfo = [];
    let dist = 0, time = 0, climbUp = 0, climbDown = 0, steps = 0, stepCount = 0, crossings = 0, signals = 0;

    for (let i = 0; i < revEdges.length; i++) {
      const { ei, rev, from, to } = revEdges[i];
      const e = edges[ei];
      const geom = e[9];
      if (geom && geom.length >= 2) {
        if (!rev) {
          for (let g = 0; g < geom.length; g += 2) points.push(geom[g] / 10, geom[g + 1] / 10);
        } else {
          for (let g = geom.length - 2; g >= 0; g -= 2) points.push(geom[g] / 10, geom[g + 1] / 10);
        }
      }
      points.push(nx[to], nz[to]);

      const len = e[2] / 10;
      const up = (rev ? e[7] : e[6]) / 10;
      const down = (rev ? e[6] : e[7]) / 10;
      dist += len;
      time += edgeTime(e, rev, { mode, pace });
      climbUp += up;
      climbDown += down;
      if (e[3] === EDGE_KIND.STEPS) {
        steps++;
        stepCount += e[8] || 0;
      }
      if (e[3] === EDGE_KIND.CROSSING) {
        crossings++;
        time += (nodes[to][2] & NODE_FLAG.SIGNAL) ? 10 : 3.5;
        if (nodes[to][2] & NODE_FLAG.SIGNAL) signals++;
      } else if (nodes[to][2] & NODE_FLAG.SIGNAL) {
        signals++;
        time += 6;
      }
      segInfo.push({
        ax: nx[from], az: nz[from], bx: nx[to], bz: nz[to],
        len, dy: up - down, kind: e[3], steps: e[8] || 0,
        name: e[5] >= 0 ? (names[e[5]] || '') : '',
        to,
      });
    }

    const instructions = buildInstructions(segInfo, points);
    return {
      ok: true,
      points,
      dist,
      time,
      cost: gScore[found],
      climbUp,
      climbDown,
      steps,
      stepCount,
      crossings,
      signals,
      srcNode,
      dstNode: found,
      exactFrom: srcRes.exact,
      exactTo: dstRes.exact,
      fallbackFrom: srcRes.fallback,
      fallbackTo: dstRes.fallback,
      mode,
      accessible,
      instructions,
    };
  }

  return {
    route,
    nearestNode,
    maxSpeed: maxSpeedCache,
    stats: () => ({ nodes: nNodes, edges: edges.length, names: names.length, maxSpeed: maxSpeedCache }),
  };
}
