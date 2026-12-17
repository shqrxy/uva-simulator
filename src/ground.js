// Everything on the ground: a painted "splat" map for land cover (grass, parking, fields, water, plazas) that drapes
// perfectly over the terrain, plus real geometry for roads, brick paths, steps, walls (serpentine walls too) and rails.
import * as THREE from 'three';
import { dm, obb, Acc } from './geom.js';
import { groundTex, roadTex, redBrickTex } from './textures.js';
import { MCINTIRE } from './landmarks.js';

// ---------- splat map ----------
// Detail codes written into the dedicated offscreen detail canvas (stored inverted in alpha: 255 - code):
// 0 = grass, 64 = asphalt/water, 128 = paving/concrete, 192 = dirt/track/mulch/wood
const DETAIL_CODE = { grass: 0, asphalt: 64, pave: 128, dirt: 192 };
const AREA_STYLE = {
  grass: ['#6c9a48', DETAIL_CODE.grass], lawn: ['#6fa449', DETAIL_CODE.grass], garden: ['#557f3a', DETAIL_CODE.grass],
  cemetery: ['#6a9145', DETAIL_CODE.grass], scrub: ['#5d7a3c', DETAIL_CODE.grass],
  wood: ['#4c6a34', DETAIL_CODE.dirt], parking: ['#5a5c60', DETAIL_CODE.asphalt], plazaArea: ['#b9b2a4', DETAIL_CODE.pave],
  pitch: ['#4a9442', DETAIL_CODE.grass], track: ['#a84a36', DETAIL_CODE.dirt], water: ['#3f6c88', DETAIL_CODE.asphalt],
  construction: ['#8a7658', DETAIL_CODE.dirt], bare: ['#9a9282', DETAIL_CODE.dirt], rail: ['#8c8274', DETAIL_CODE.dirt]
};

export function paintSplat(world, terrain, size) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  // Dedicated offscreen detail-code buffer (red channel stores 0, 64, 128, or 192 directly — no RGB guessing)
  const dc = document.createElement('canvas'); dc.width = dc.height = size; const dg = dc.getContext('2d');
  dg.imageSmoothingEnabled = false;
  dg.fillStyle = 'rgb(0,0,0)'; dg.fillRect(0, 0, size, size);

  const X0 = terrain.x0, Z0 = terrain.z0, SW = terrain.x1 - terrain.x0, SH = terrain.z1 - terrain.z0, sx = size / SW, sz = size / SH;
  const T = (x, z) => [(x - X0) * sx, (z - Z0) * sz];
  // base: grass with mottling
  g.fillStyle = 'rgb(108,150,70)'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 1800; i++) { const r = 20 + Math.random() * 90; const x = Math.random() * size, y = Math.random() * size; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, Math.random() < .5 ? 'rgba(80,120,50,.25)' : 'rgba(150,160,80,.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const tracePath = (ctx, p, holes) => {
    ctx.beginPath();
    const ring = q => { for (let i = 0; i < q.length; i += 2) { const [x, y] = T(q[i] / 10, q[i + 1] / 10); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); };
    ring(p); (holes || []).forEach(ring);
  };
  // paint order: big soft things first, hard surfaces last
  const order = ['wood', 'scrub', 'grass', 'cemetery', 'garden', 'construction', 'bare', 'rail', 'pitch', 'track', 'water', 'parking', 'plazaArea'];
  const areas = world.areas.slice().sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k));
  for (const a of areas) {
    let st = AREA_STYLE[a.k]; if (!st) continue;
    if (a.n && /^the lawn$/i.test(a.n)) st = AREA_STYLE.lawn;
    if (a.k === 'pitch') {
      const sp = (a.s || '').toLowerCase();
      if (sp === 'basketball') st = ['#384456', DETAIL_CODE.asphalt];
      else if (sp === 'beachvolleyball' || sp === 'volleyball') st = ['#d8c295', DETAIL_CODE.dirt];
      else if (sp === 'tennis') st = ['#2d6847', DETAIL_CODE.asphalt];
    }
    tracePath(g, a.p, a.holes); g.fillStyle = st[0]; g.globalAlpha = 1; g.fill('evenodd');
    tracePath(dg, a.p, a.holes); dg.fillStyle = `rgb(${st[1]},0,0)`; dg.fill('evenodd');
    if (a.k === 'pitch' || a.k === 'parking' || a.k === 'track') markings(g, a, T, sx);
  }
  // roads are geometry, but paint a darker under-layer so seams never show grass
  g.lineCap = 'round'; g.lineJoin = 'round';
  dg.lineCap = 'round'; dg.lineJoin = 'round';
  for (const r of world.roads) {
    if (r.tu) continue;
    const w = roadWidth(r); if (r.k === 'foot' || r.k === 'footb' || r.k === 'footc' || r.k === 'sidewalk' || r.k === 'steps') continue;
    const lw = (w + 0.8) * sx;
    g.strokeStyle = r.k === 'plaza' ? '#b4ab9b' : '#55575b'; g.lineWidth = lw;
    dg.strokeStyle = `rgb(${r.k === 'plaza' ? DETAIL_CODE.pave : DETAIL_CODE.asphalt},0,0)`; dg.lineWidth = lw;
    g.beginPath(); dg.beginPath();
    for (let i = 0; i < r.p.length; i += 2) {
      const [x, y] = T(r.p[i] / 10, r.p[i + 1] / 10);
      if (i) { g.lineTo(x, y); dg.lineTo(x, y); } else { g.moveTo(x, y); dg.moveTo(x, y); }
    }
    g.stroke(); dg.stroke();
  }
  // building footprints: a ring of mulch/foundation planting so buildings sit in the ground
  for (const b of world.buildings) {
    if ((b.a || 0) < 30) continue;
    tracePath(g, b.p); g.lineWidth = 2.2 * sx; g.strokeStyle = 'rgba(70,58,44,.55)'; g.stroke();
    tracePath(dg, b.p); dg.lineWidth = 2.2 * sx; dg.strokeStyle = `rgb(${DETAIL_CODE.dirt},0,0)`; dg.stroke();
  }
  // Copy exact detail codes from the offscreen detail canvas into splat alpha (inverted so premultiply never zeros RGB)
  const img = g.getImageData(0, 0, size, size), d = img.data;
  const det = dg.getImageData(0, 0, size, size).data;
  for (let i = 0; i < d.length; i += 4) d[i + 3] = 255 - det[i];
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
function markings(g, a, T, sx) {
  const p = dm(a.p), box = obb(p); if (!box) return;
  const P = (s, t) => T(box.cx + box.ux * s - box.uz * t, box.cz + box.uz * s + box.ux * t);
  const poly = pts => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...P(q[0], q[1])) : g.moveTo(...P(q[0], q[1]))); g.closePath(); };
  g.save(); g.lineWidth = Math.max(1, 0.16 * sx); g.strokeStyle = a.k === 'track' ? 'rgba(255,255,255,.7)' : 'rgba(245,245,238,.88)';
  const line = (s0, t0, s1, t1) => { g.beginPath(); g.moveTo(...P(s0, t0)); g.lineTo(...P(s1, t1)); g.stroke(); };
  const { hl, hw } = box;
  if (a.k === 'pitch') {
    const sp = (a.s || '').toLowerCase();
    if (hl < 5) { g.restore(); return; }
    if (sp === 'tennis') {
      // Two-tone US Open / UVA blue inner court on forest-green surround
      const il = Math.min(11.89, hl * 0.72), iw = Math.min(5.48, hw * 0.64), sw = iw * 0.75, sl = il * 0.54;
      poly([[-il, -iw], [il, -iw], [il, iw], [-il, iw]]); g.fillStyle = '#2b5d8c'; g.fill(); g.stroke();
      line(-il, -sw, il, -sw); line(-il, sw, il, sw); // singles sidelines
      line(-sl, -sw, -sl, sw); line(sl, -sw, sl, sw); // service lines
      line(-sl, 0, sl, 0); // center service line
      line(0, -iw - 0.6, 0, iw + 0.6); // net line
    } else if (sp === 'basketball') {
      const drawBball = (cs, ct, cl, cw, rotated) => {
        const Q = (u, v) => rotated ? [cs + v, ct + u] : [cs + u, ct + v];
        const lq = (u0, v0, u1, v1) => { const a1 = Q(u0, v0), b1 = Q(u1, v1); line(a1[0], a1[1], b1[0], b1[1]); };
        // Court surface fill (UVA slate-blue court with orange painted keys)
        poly([Q(-cl, -cw), Q(cl, -cw), Q(cl, cw), Q(-cl, cw)]); g.fillStyle = '#2a4569'; g.fill(); g.stroke();
        lq(0, -cw, 0, cw);
        const [ccx, ccy] = P(...Q(0, 0)); g.beginPath(); g.arc(ccx, ccy, Math.min(2.1, cw * 0.28) * sx, 0, 6.283); g.stroke();
        const keyL = Math.min(5.2, cl * 0.38), keyW = Math.min(2.4, cw * 0.34);
        for (const sgn of [-1, 1]) {
          poly([Q(sgn * cl, -keyW), Q(sgn * (cl - keyL), -keyW), Q(sgn * (cl - keyL), keyW), Q(sgn * cl, keyW)]);
          g.fillStyle = '#c85c1b'; g.fill(); g.stroke();
        }
      };
      if (hl > 20 && hw > 12) {
        // Multi-court complex (Mem Gym 3-court pad)
        const count = hl > 24 ? 3 : 2, step = (hl * 2 - 4) / count;
        for (let k = 0; k < count; k++) drawBball(-hl + 2 + step * (k + 0.5), 0, Math.min(hw - 1.8, 13.5), step * 0.43, true);
      } else {
        drawBball(0, 0, hl - 1.0, hw - 1.0, false);
      }
    } else if (sp === 'beachvolleyball' || sp === 'volleyball') {
      g.strokeStyle = 'rgba(255,255,255,.92)';
      if (hl > 11 && hw > 9) {
        for (const side of [-1, 1]) {
          const cs = side * hl * 0.45, cw = Math.min(4.0, hl * 0.36), cl = Math.min(8.0, hw * 0.72);
          poly([[cs - cw, -cl], [cs + cw, -cl], [cs + cw, cl], [cs - cw, cl]]); g.stroke();
          line(cs - cw, 0, cs + cw, 0);
        }
      } else {
        const m = 1.5; poly([[-hl + m, -hw + m], [hl - m, -hw + m], [hl - m, hw - m], [-hl + m, hw - m]]); g.stroke();
        line(0, -hw + m, 0, hw - m);
      }
    } else if (sp === 'baseball' || sp === 'softball') {
      const r = Math.min(hl, hw) * 0.42;
      poly([[0, -r], [r, 0], [0, r], [-r, 0]]); g.fillStyle = '#b5865a'; g.fill(); g.stroke();
    } else if (/american/.test(sp)) {
      // Crisp American football field: alternating mowed turf stripes, UVA navy/orange end zones, 5-yard lines & hash marks
      const m = 1.2, fl = hl - m, fw = hw - m, ez = fl * (10 / 60), play = fl - ez;
      for (let k = -10; k < 10; k++) {
        const s0 = k * play / 10, s1 = (k + 1) * play / 10;
        poly([[s0, -fw], [s1, -fw], [s1, fw], [s0, fw]]);
        g.fillStyle = k % 2 === 0 ? '#3f7f38' : '#4a8e40'; g.fill();
      }
      for (const sgn of [-1, 1]) {
        const e0 = sgn * play, e1 = sgn * fl;
        poly([[e0, -fw], [e1, -fw], [e1, fw], [e0, fw]]);
        g.fillStyle = '#1e2c4a'; g.fill();
        g.strokeStyle = '#e57200'; g.lineWidth = Math.max(1.5, 0.35 * sx); g.stroke();
      }
      g.strokeStyle = 'rgba(250,250,245,.95)'; g.lineWidth = Math.max(1.2, 0.22 * sx);
      poly([[-fl, -fw], [fl, -fw], [fl, fw], [-fl, fw]]); g.stroke();
      for (let k = -10; k <= 10; k++) {
        const s = k * play / 10;
        line(s, -fw, s, fw);
        if (k < 10) {
          const sm = (k + 0.5) * play / 10;
          line(sm, -fw, sm, fw);
        }
      }
      for (let k = -48; k <= 48; k++) {
        const s = k * play / 50;
        for (const ht of [-fw * 0.22, fw * 0.22]) line(s, ht - 0.6, s, ht + 0.6);
      }
    } else {
      const m = 1.5; line(-hl + m, -hw + m, hl - m, -hw + m); line(hl - m, -hw + m, hl - m, hw - m); line(hl - m, hw - m, -hl + m, hw - m); line(-hl + m, hw - m, -hl + m, -hw + m);
      line(0, -hw + m, 0, hw - m);
      if (/soccer|football|lacrosse|field_hockey/.test(sp || 'soccer') || !sp) {
        g.beginPath(); const [cx, cy] = P(0, 0); g.arc(cx, cy, Math.min(9, hw * .3) * sx, 0, 6.283); g.stroke();
        for (const sgn of [-1, 1]) { const s = sgn * (hl - m); line(s, -Math.min(20, hw * .6), s - sgn * 16, -Math.min(20, hw * .6)); line(s - sgn * 16, -Math.min(20, hw * .6), s - sgn * 16, Math.min(20, hw * .6)); line(s - sgn * 16, Math.min(20, hw * .6), s, Math.min(20, hw * .6)); }
      }
    }
  } else if (a.k === 'parking' && hl > 8 && hw > 5) {
    g.strokeStyle = 'rgba(235,235,225,.75)';
    const rows = Math.floor(hw * 2 / 16); for (let r = 0; r < Math.max(1, rows); r++) { const t0 = -hw + 1 + r * 16; for (let s = -hl + 2; s < hl - 2; s += 2.7) { line(s, t0, s, t0 + 5.2); line(s, t0 + 14.8 - 5.2, s, t0 + 14.8); } }
  } else if (a.k === 'track') { for (let k = 1; k < 6; k++) { const d = k * 1.22; g.beginPath(); const [cx, cy] = P(0, 0); g.ellipse(cx, cy, Math.max(1, (hl - d)) * sx, Math.max(1, (hw - d)) * sx, Math.atan2(box.uz, box.ux), 0, 6.283); g.stroke(); } }
  g.restore();
}

// terrain material using the splat map + tiled detail textures chosen by the splat alpha
export function splatMaterial(splat, terrain) {
  const mat = new THREE.MeshStandardMaterial({ map: splat, roughness: 1, metalness: 0, vertexColors: true });
  const det = { grass: groundTex('grass'), asphalt: groundTex('asphalt'), pave: groundTex('concrete'), dirt: groundTex('dirt') };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDG = { value: det.grass }; sh.uniforms.uDA = { value: det.asphalt }; sh.uniforms.uDP = { value: det.pave }; sh.uniforms.uDD = { value: det.dirt };
    sh.uniforms.uBox = { value: new THREE.Vector4(terrain.x0, terrain.z0, terrain.x1 - terrain.x0, terrain.z1 - terrain.z0) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uBox; varying vec2 vW;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xz; vMapUv = (wp.xz - uBox.xy) / uBox.zw;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDG; uniform sampler2D uDA; uniform sampler2D uDP; uniform sampler2D uDD; varying vec2 vW;')
      .replace('#include <map_fragment>', `
        vec4 sp = texture2D(map, vMapUv);
        float kind = 1.0 - sp.a;
        vec2 wu = vW / 7.0;
        vec3 dg = texture2D(uDG, wu).rgb, da = texture2D(uDA, wu * 1.6).rgb, dp = texture2D(uDP, wu * 1.4).rgb, dd = texture2D(uDD, wu * 1.3).rgb;
        // big-scale variation so tiling never reads
        float big = 0.5 + 0.5 * texture2D(uDG, vW / 97.0).g;
        vec3 L = vec3(0.299, 0.587, 0.114);
        float det = kind < 0.12 ? dot(dg, L) / 0.46 * (0.85 + 0.3 * big) : kind < 0.37 ? dot(da, L) / 0.3 : kind < 0.62 ? dot(dp, L) / 0.7 : dot(dd, L) / 0.43;
        vec3 tint = kind < 0.12 ? mix(vec3(1.0), dg / max(0.001, dot(dg, L)) * 0.5, 0.25) : vec3(1.0);
        diffuseColor.rgb *= sp.rgb * det * tint;
      `);
  };
  mat.customProgramCacheKey = () => 'splat';
  return mat;
}

// ---------- roads, paths, steps ----------
export function roadWidth(r) {
  if (r.w && r.w > 1 && r.w < 40) return r.w;
  switch (r.k) {
    case 'major': return (r.ln || (r.ow ? 2 : 3)) * 3.5 + 1;
    case 'minor': return r.ow ? 5 : 7.5;
    case 'service': return r.sv === 'parking_aisle' ? 6 : r.sv === 'driveway' ? 3.5 : 4.5;
    case 'plaza': return 5; case 'steps': return 2.6; case 'sidewalk': return 1.8; case 'footc': return 2.2;
    default: return 2.4;
  }
}
const ROAD_Y = { major: 0.10, minor: 0.10, service: 0.09, plaza: 0.08, sidewalk: 0.14, foot: 0.13, footb: 0.13, footc: 0.13, steps: 0.12 };
function ribbon(acc, pts, width, yAt, vScale, uFull = 1) {
  const n = pts.length / 2; if (n < 2) return 0;
  // resample every <= 3 m so the ribbon follows the ground
  const P = [];
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3], L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(L / 3));
    for (let s = 0; s < k; s++) P.push([ax + (bx - ax) * s / k, az + (bz - az) * s / k]);
  }
  P.push([pts[n * 2 - 2], pts[n * 2 - 1]]);
  let v = 0; const hw = width / 2; let prev = null;
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const nx = -dz, nz = dx, y = yAt(P[i][0], P[i][1], i / (P.length - 1));
    if (i) v += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) / vScale;
    const cur = { l: [P[i][0] + nx * hw, y, P[i][1] + nz * hw], r: [P[i][0] - nx * hw, y, P[i][1] - nz * hw], v };
    if (prev) acc.up(prev.l, prev.r, cur.r, [0, prev.v], [uFull, prev.v], [uFull, cur.v]), acc.up(prev.l, cur.r, cur.l, [0, prev.v], [uFull, cur.v], [0, cur.v]);
    prev = cur;
  }
  return P.length;
}

export function buildRoads(world, terrain) {
  const accs = { major: new Acc(), minor: new Acc(), service: new Acc(), plaza: new Acc(), foot: new Acc(), footc: new Acc(), steps: new Acc(), side: new Acc() };
  const rails = new Acc(), curbs = new Acc(), bridgeConc = new Acc(), bridgeSteel = new Acc();
  const named = [];
  for (const r of world.roads) {
    if (r.tu) continue;
    const pts = dm(r.p), w = roadWidth(r), off = ROAD_Y[r.k] ?? 0.1;
    // Skip coarse flat OSM step ribbons inside McIntire Amphitheatre (replaced by true 3D tiered stone seating & aisles)
    if (r.k === 'steps' && pts.length >= 2 && Math.hypot(pts[0] - MCINTIRE.cx, pts[1] - MCINTIRE.cz) < MCINTIRE.radius - 4) continue;
    let yAt = (x, z) => terrain.heightAt(x, z) + off;
    if (r.br) { // bridge deck: straight line between the two ends, at least 0.65 m above ground for clear girder thickness
      const n = pts.length / 2, ya = terrain.heightAt(pts[0], pts[1]), yb = terrain.heightAt(pts[n * 2 - 2], pts[n * 2 - 1]);
      yAt = (x, z, t) => Math.max(ya + (yb - ya) * t, terrain.heightAt(x, z) + 0.65) + off;
    }
    const kind = r.k === 'sidewalk' ? 'side' : r.k === 'footb' ? 'foot' : r.k;
    const acc = accs[kind] || accs.foot;
    if (r.k === 'major' || r.k === 'minor') ribbon(acc, pts, w, yAt, 12);
    else if (r.k === 'steps') ribbon(acc, pts, w, yAt, 0.35, w / 1.5);
    else ribbon(acc, pts, w, yAt, 4, w / 4);
    if (r.br) {
      // Realistic bridge superstructure: fascia girders, soffit, steel handrails/posts, piers & abutments
      buildBridgeStructure(bridgeConc, bridgeSteel, rails, pts, w, yAt, terrain, r.k === 'major' || r.k === 'minor');
    }
    if ((r.k === 'major' || r.k === 'minor') && !r.br) for (const s of [-1, 1]) ribbonWall(curbs, pts, s * (w / 2 + 0.05), (x, z, t) => yAt(x, z, t) - 0.12, 0.17);
    if (r.n && (r.k === 'major' || r.k === 'minor')) named.push({ n: r.n, p: pts });
  }
  const group = new THREE.Group(); group.name = 'roads';
  const mk = (acc, mat, order) => { if (acc.empty) return; const m = new THREE.Mesh(acc.geometry(), mat); m.receiveShadow = true; m.renderOrder = order; m.matrixAutoUpdate = false; group.add(m); };
  const po = (o) => ({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 - o });
  mk(accs.service, new THREE.MeshStandardMaterial({ map: roadTex('service'), roughness: .95, ...po(1) }), 1);
  mk(accs.minor, new THREE.MeshStandardMaterial({ map: roadTex('minor'), roughness: .9, ...po(2) }), 2);
  mk(accs.major, new THREE.MeshStandardMaterial({ map: roadTex('major'), roughness: .9, ...po(3) }), 3);
  mk(accs.plaza, new THREE.MeshStandardMaterial({ map: groundTex('concrete'), roughness: .9, ...po(3) }), 3);
  mk(accs.side, new THREE.MeshStandardMaterial({ map: groundTex('concrete'), roughness: .9, ...po(4) }), 4);
  mk(accs.footc, new THREE.MeshStandardMaterial({ map: groundTex('concrete'), roughness: .9, ...po(4) }), 4);
  mk(accs.foot, new THREE.MeshStandardMaterial({ map: groundTex('brickpave'), roughness: .9, ...po(5) }), 5);
  mk(accs.steps, new THREE.MeshStandardMaterial({ map: stepsTex(), roughness: .8, ...po(6) }), 6);
  mk(rails, new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: .55, metalness: .6, side: THREE.DoubleSide }), 0);
  mk(bridgeConc, new THREE.MeshStandardMaterial({ color: 0xb7b1a6, roughness: .92, side: THREE.DoubleSide }), 0);
  mk(bridgeSteel, new THREE.MeshStandardMaterial({ color: 0x333c47, roughness: .52, metalness: .68, side: THREE.DoubleSide }), 0);
  mk(curbs, new THREE.MeshStandardMaterial({ color: 0xb9b5ab, roughness: .9, side: THREE.DoubleSide }), 0);
  return { group, named };
}

function buildBridgeStructure(concAcc, steelAcc, railAcc, pts, width, yAt, terrain, isRoadBridge) {
  const n = pts.length / 2; if (n < 2) return;
  const deckH = isRoadBridge ? 0.72 : 0.42;
  const railH = isRoadBridge ? 1.08 : 1.15;
  const hw = width * 0.5 + (isRoadBridge ? 0.22 : 0.14);
  const P = [];
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3];
    const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(L / 4));
    for (let s = 0; s < k; s++) P.push([ax + (bx - ax) * s / k, az + (bz - az) * s / k]);
  }
  P.push([pts[n * 2 - 2], pts[n * 2 - 1]]);
  let cumDist = 0, totalDist = 0;
  for (let i = 1; i < P.length; i++) totalDist += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  const addBox = (acc, cx, y0, cz, y1, nx, nz, tx, tz, wHalf, dHalf) => {
    const p00 = [cx - nx * wHalf - tx * dHalf, y0, cz - nz * wHalf - tz * dHalf];
    const p10 = [cx + nx * wHalf - tx * dHalf, y0, cz + nz * wHalf - tz * dHalf];
    const p11 = [cx + nx * wHalf + tx * dHalf, y0, cz + nz * wHalf + tz * dHalf];
    const p01 = [cx - nx * wHalf + tx * dHalf, y0, cz - nz * wHalf + tz * dHalf];
    const q00 = [p00[0], y1, p00[2]], q10 = [p10[0], y1, p10[2]], q11 = [p11[0], y1, p11[2]], q01 = [p01[0], y1, p01[2]];
    acc.quad(p00, p10, q10, q00);
    acc.quad(p10, p11, q11, q10);
    acc.quad(p11, p01, q01, q11);
    acc.quad(p01, p00, q00, q01);
    acc.up(q00, q10, q11); acc.up(q00, q11, q01);
  };
  let pierNext = 12, postNext = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    const segL = Math.hypot(b[0] - a[0], b[1] - a[1]); if (segL < 0.05) continue;
    const tx = (b[0] - a[0]) / segL, tz = (b[1] - a[1]) / segL;
    const nx = -tz, nz = tx;
    const t0 = i / (P.length - 1), t1 = (i + 1) / (P.length - 1);
    const y0 = yAt(a[0], a[1], t0), y1 = yAt(b[0], b[1], t1);
    const b0 = y0 - deckH, b1 = y1 - deckH;
    // Left/right concrete parapet curb + thick fascia girder sides
    const la = [a[0] + nx * hw, y0, a[1] + nz * hw], lb = [b[0] + nx * hw, y1, b[1] + nz * hw];
    const ra = [a[0] - nx * hw, y0, a[1] - nz * hw], rb = [b[0] - nx * hw, y1, b[1] - nz * hw];
    const lba = [la[0], b0, la[2]], lbb = [lb[0], b1, lb[2]];
    const rba = [ra[0], b0, ra[2]], rbb = [rb[0], b1, rb[2]];
    concAcc.quad(lba, lbb, lb, la);
    concAcc.quad(rb, ra, rba, rbb);
    // Closed underside soffit between girders
    concAcc.quad(rba, rbb, lbb, lba);
    // Steel side girder flange along mid-beam
    const gOff = hw + 0.05, gy0 = y0 - deckH * 0.58, gy1 = y1 - deckH * 0.58;
    for (const s of [-1, 1]) {
      const gx0 = a[0] + nx * gOff * s, gz0 = a[1] + nz * gOff * s;
      const gx1 = b[0] + nx * gOff * s, gz1 = b[1] + nz * gOff * s;
      steelAcc.quad([gx0, gy0 - 0.16, gz0], [gx1, gy1 - 0.16, gz1], [gx1, gy1 + 0.16, gz1], [gx0, gy0 + 0.16, gz0]);
    }
    // Concrete curb lip & steel top/mid horizontal handrails
    for (const s of [-1, 1]) {
      const lx0 = a[0] + nx * (hw - 0.14) * s, lz0 = a[1] + nz * (hw - 0.14) * s;
      const lx1 = b[0] + nx * (hw - 0.14) * s, lz1 = b[1] + nz * (hw - 0.14) * s;
      concAcc.quad([lx0, y0 - 0.02, lz0], [lx1, y1 - 0.02, lz1], [lx1, y1 + 0.24, lz1], [lx0, y0 + 0.24, lz0]);
      // Top & mid steel rails
      railAcc.quad([lx0, y0 + railH - 0.05, lz0], [lx1, y1 + railH - 0.05, lz1], [lx1, y1 + railH + 0.05, lz1], [lx0, y0 + railH + 0.05, lz0]);
      railAcc.quad([lx0, y0 + railH * 0.56 - 0.03, lz0], [lx1, y1 + railH * 0.56 - 0.03, lz1], [lx1, y1 + railH * 0.56 + 0.03, lz1], [lx0, y0 + railH * 0.56 + 0.03, lz0]);
    }
    // Vertical railing posts every ~3 m
    if (cumDist >= postNext || i === P.length - 2) {
      for (const s of [-1, 1]) {
        const px = a[0] + nx * (hw - 0.14) * s, pz = a[1] + nz * (hw - 0.14) * s;
        addBox(railAcc, px, y0, pz, y0 + railH + 0.06, nx, nz, tx, tz, 0.055, 0.055);
      }
      postNext = cumDist + 3.0;
    }
    // Concrete end abutments
    if (i === 0 || i === P.length - 2) {
      const ex = i === 0 ? a[0] : b[0], ez = i === 0 ? a[1] : b[1], ey = i === 0 ? b0 : b1;
      const gy = terrain.heightAt(ex, ez) - 0.8;
      if (ey > gy + 0.2) addBox(concAcc, ex, gy, ez, ey, nx, nz, tx, tz, hw + 0.2, 0.65);
    }
    // Concrete support piers wherever deck rises > 1.25 m above terrain
    if (cumDist >= pierNext && cumDist < totalDist - 6) {
      const gy = terrain.heightAt(a[0], a[1]);
      if (b0 - gy > 1.25) {
        if (isRoadBridge) {
          addBox(concAcc, a[0] + nx * (hw * 0.56), gy - 0.6, a[1] + nz * (hw * 0.56), b0 + 0.05, nx, nz, tx, tz, 0.58, 0.48);
          addBox(concAcc, a[0] - nx * (hw * 0.56), gy - 0.6, a[1] - nz * (hw * 0.56), b0 + 0.05, nx, nz, tx, tz, 0.58, 0.48);
          // Pier cap beam connecting twin columns
          addBox(concAcc, a[0], b0 - 0.55, a[1], b0 + 0.05, nx, nz, tx, tz, hw * 0.82, 0.52);
        } else {
          addBox(concAcc, a[0], gy - 0.5, a[1], b0 + 0.05, nx, nz, tx, tz, 0.34, 0.34);
        }
        pierNext = cumDist + (isRoadBridge ? 18 : 13);
      }
    }
    cumDist += segL;
  }
}
function stepsTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#c9c3b6'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#8f897d'; g.fillRect(0, 54, 64, 10);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// thin vertical wall along a polyline at a lateral offset
function ribbonWall(acc, pts, lat, yAt, h, thick = 0.12) {
  const n = pts.length / 2;
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3]; let dx = bx - ax, dz = bz - az; const L = Math.hypot(dx, dz); if (L < .1) continue; dx /= L; dz /= L;
    const k = Math.max(1, Math.ceil(L / 3));
    for (let s = 0; s < k; s++) {
      const t0 = s / k, t1 = (s + 1) / k;
      const x0 = ax + (bx - ax) * t0 - dz * lat, z0 = az + (bz - az) * t0 + dx * lat, x1 = ax + (bx - ax) * t1 - dz * lat, z1 = az + (bz - az) * t1 + dx * lat;
      const y0 = yAt(ax + (bx - ax) * t0, az + (bz - az) * t0, (i + t0) / (n - 1)), y1 = yAt(ax + (bx - ax) * t1, az + (bz - az) * t1, (i + t1) / (n - 1));
      acc.quad([x0, y0, z0], [x1, y1, z1], [x1, y1 + h, z1], [x0, y0 + h, z0]);
      acc.up([x0, y0 + h, z0], [x1, y1 + h, z1], [x1 - dz * thick, y1 + h, z1 + dx * thick]); acc.up([x0, y0 + h, z0], [x1 - dz * thick, y1 + h, z1 + dx * thick], [x0 - dz * thick, y0 + h, z0 + dx * thick]);
    }
  }
}

// ---------- walls, fences, hedges (serpentine walls get their famous one-brick-thick curve) ----------
export function buildWalls(world, terrain, isSerpentine) {
  const brick = new Acc(), fence = new Acc(), hedge = new Acc(), stone = new Acc();
  const colliders = []; // segment colliders { x0, z0, x1, z1, r }
  const addSegs = (pts, halfThick) => {
    for (let i = 0; i < pts.length - 2; i += 2) {
      const x0 = pts[i], z0 = pts[i + 1], x1 = pts[i + 2], z1 = pts[i + 3];
      if (Math.hypot(x1 - x0, z1 - z0) > 0.2) colliders.push({ x0, z0, x1, z1, r: halfThick });
    }
  };
  for (const w of world.walls) {
    const pts = dm(w.p);
    if (w.k === 'hedge') { thickWall(hedge, pts, terrain, w.h || 1.3, 0.9, 0); addSegs(pts, 0.45); continue; }
    if (/fence|guard_rail/.test(w.k)) { thickWall(fence, pts, terrain, w.h || 1.6, 0.05, 0); addSegs(pts, 0.15); continue; }
    if (w.k === 'retaining_wall') { thickWall(stone, pts, terrain, w.h || 1.2, 0.45, 0); addSegs(pts, 0.28); continue; }
    if (isSerpentine(w, pts)) { thickWall(brick, pts, terrain, w.h || 2.1, 0.24, 0.62, true); addSegs(pts, 0.55); continue; }
    thickWall(brick, pts, terrain, w.h || 1.3, 0.35, 0); addSegs(pts, 0.24);
  }
  const group = new THREE.Group(); group.name = 'walls';
  const mk = (acc, mat) => { if (acc.empty) return; const m = new THREE.Mesh(acc.geometry(), mat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); };
  mk(brick, new THREE.MeshStandardMaterial({ map: redBrickTex(1, 1), roughness: .95 }));
  mk(stone, new THREE.MeshStandardMaterial({ color: 0x9c968a, roughness: .95 }));
  mk(fence, new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: .6, metalness: .4, side: THREE.DoubleSide, transparent: true, opacity: .85 }));
  mk(hedge, new THREE.MeshStandardMaterial({ color: 0x3d6230, roughness: 1 }));
  return { group, colliders };
}
// a wall with thickness; amp>0 makes it serpentine (sine wave laterally, wavelength ~ 5.5 m)
function thickWall(acc, pts, terrain, h, th, amp, cap = false) {
  const n = pts.length / 2; const S = [];
  let dist = 0;
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3]; const L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
    const k = Math.max(1, Math.ceil(L / (amp ? 0.45 : 2.5)));
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    for (let s = 0; s < k; s++) { const t = s / k, d = dist + L * t; const o = amp ? Math.sin(d / 5.5 * Math.PI * 2) * amp : 0; S.push([ax + (bx - ax) * t - dz * o, az + (bz - az) * t + dx * o, dx, dz, d]); }
    dist += L;
  }
  if (n >= 2) S.push([pts[n * 2 - 2], pts[n * 2 - 1], S.length ? S[S.length - 1][2] : 1, S.length ? S[S.length - 1][3] : 0, dist]);
  for (let i = 0; i < S.length - 1; i++) {
    const [x0, z0, , , d0] = S[i], [x1, z1, , , d1] = S[i + 1];
    let dx = x1 - x0, dz = z1 - z0; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const nx = -dz * th / 2, nz = dx * th / 2;
    const g0 = terrain.heightAt(x0, z0) - 0.3, g1 = terrain.heightAt(x1, z1) - 0.3, t0 = g0 + 0.3 + h, t1 = g1 + 0.3 + h;
    const u0 = d0 / 2.4, u1 = d1 / 2.4, v = h / 1.2;
    acc.quad([x0 + nx, g0, z0 + nz], [x1 + nx, g1, z1 + nz], [x1 + nx, t1, z1 + nz], [x0 + nx, t0, z0 + nz], [u0, 0], [u1, 0], [u1, v], [u0, v]);
    acc.quad([x1 - nx, g1, z1 - nz], [x0 - nx, g0, z0 - nz], [x0 - nx, t0, z0 - nz], [x1 - nx, t1, z1 - nz], [u1, 0], [u0, 0], [u0, v], [u1, v]);
    const cp = cap ? 0.04 : 0;
    acc.up([x0 + nx * (1 + cp * 8), t0, z0 + nz * (1 + cp * 8)], [x1 + nx * (1 + cp * 8), t1, z1 + nz * (1 + cp * 8)], [x1 - nx * (1 + cp * 8), t1, z1 - nz * (1 + cp * 8)], [u0, 0], [u1, 0], [u1, .1]);
    acc.up([x0 + nx * (1 + cp * 8), t0, z0 + nz * (1 + cp * 8)], [x1 - nx * (1 + cp * 8), t1, z1 - nz * (1 + cp * 8)], [x0 - nx * (1 + cp * 8), t0, z0 - nz * (1 + cp * 8)], [u0, 0], [u1, .1], [u0, .1]);
  }
}

// ---------- railway: ballast, ties, two rails ----------
export function buildRails(world, terrain) {
  const bal = new Acc(), rail = new Acc();
  for (const r of world.rails) {
    const pts = dm(r.p), n = pts.length / 2;
    const ya = terrain.heightAt(pts[0], pts[1]), yb = terrain.heightAt(pts[n * 2 - 2], pts[n * 2 - 1]);
    const yAt = r.br ? (x, z, t) => Math.max(ya + (yb - ya) * t, terrain.heightAt(x, z) + .5) + .25 : (x, z) => terrain.heightAt(x, z) + .25;
    ribbon(bal, pts, 4, yAt, 1.2, 1);
    for (const s of [-0.72, 0.72]) ribbonWall(rail, pts, s, (x, z, t) => yAt(x, z, t) + 0.02, 0.16, 0.08);
  }
  const g = new THREE.Group(); g.name = 'rails';
  if (!bal.empty) { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#7d756a'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 900; i++) { const k = Math.random() * 60; x.fillStyle = `rgb(${110 + k},${104 + k},${96 + k})`; x.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); } x.fillStyle = '#5b4535'; for (let y = 0; y < 64; y += 16) x.fillRect(4, y, 56, 6); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(bal.geometry(), new THREE.MeshStandardMaterial({ map: t, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.receiveShadow = true; g.add(m); }
  if (!rail.empty) g.add(new THREE.Mesh(rail.geometry(), new THREE.MeshStandardMaterial({ color: 0x8a8580, metalness: .8, roughness: .35, side: THREE.DoubleSide })));
  return g;
}
