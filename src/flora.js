// Trees (OSM trees plus seeded fill for woods and lawns), lamp posts and benches, all instanced.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { dm, bbox, inside, hash } from './geom.js';
import { barkTex, glowTex } from './textures.js';

let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;

function blob(r, lumps, seed) {
  s = seed; const parts = [];
  const count = Math.max(6, lumps + 3);
  for (let i = 0; i < count; i++) {
    const g = new THREE.IcosahedronGeometry(r * (0.42 + rnd() * 0.28), 1);
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const f = 0.93 + rnd() * 0.14;
      pos.setXYZ(k, pos.getX(k) * f, pos.getY(k) * f * 0.92, pos.getZ(k) * f);
    }
    const a = (i / Math.max(1, count - 1)) * 6.28 + rnd() * 0.55;
    const d = i ? r * (0.28 + rnd() * 0.32) : 0;
    const dy = i ? (rnd() - 0.35) * r * 0.42 : r * 0.16;
    g.translate(Math.cos(a) * d, dy, Math.sin(a) * d);
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  const m = BGU.mergeGeometries(parts); m.computeVertexNormals();
  // Smooth outward foliage normals so crowns look lush and rounded instead of faceted polygons
  const p = m.attributes.position, n = m.attributes.normal;
  for (let k = 0; k < p.count; k++) {
    const v = new THREE.Vector3(p.getX(k), p.getY(k) - r * 0.12, p.getZ(k)).normalize();
    n.setXYZ(k, n.getX(k) * 0.35 + v.x * 0.65, n.getY(k) * 0.35 + v.y * 0.65, n.getZ(k) * 0.35 + v.z * 0.65);
  }
  return m;
}
function cone() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.ConeGeometry(1 - i * 0.2, 0.92, 12);
    g.translate(0, i * 0.44, 0);
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  const m = BGU.mergeGeometries(parts); m.computeVertexNormals(); return m;
}
// October in Charlottesville: mostly green with yellows, oranges and some reds coming in
const FALL = [[0.29, 0.42, 0.18], [0.24, 0.38, 0.16], [0.33, 0.46, 0.2], [0.55, 0.52, 0.16], [0.78, 0.56, 0.12], [0.72, 0.34, 0.1], [0.6, 0.18, 0.1], [0.36, 0.44, 0.17], [0.85, 0.7, 0.2]];

export function buildFlora(world, terrain, blocked, quality) {
  const group = new THREE.Group(); group.name = 'flora';
  // ---- tree positions ----
  const T = []; // [x,z,height,kind]
  for (let i = 0; i < world.trees.length; i += 3) T.push([world.trees[i] / 10, world.trees[i + 1] / 10, world.trees[i + 2] || 0, 0]);
  s = 99;
  const density = quality === 'low' ? 0.78 : 1.38;
  const shrubs = [];
  for (const a of world.areas) {
    const per = a.k === 'wood' ? 36 : a.k === 'garden' ? 68 : (a.k === 'grass' || a.k === 'cemetery') ? 195 : a.k === 'scrub' ? 88 : a.k === 'park' ? 165 : 0;
    if (!per) continue;
    const p = dm(a.p), b = bbox(p), area = (b[2] - b[0]) * (b[3] - b[1]);
    const n = Math.min(4500, Math.floor(area / per * density));
    for (let k = 0; k < n; k++) {
      const x = b[0] + rnd() * (b[2] - b[0]), z = b[1] + rnd() * (b[3] - b[1]);
      if (!inside(x, z, p) || blocked(x, z, 2.2)) continue;
      if (a.n && /^the lawn$/i.test(a.n)) continue; // the Lawn's center stays open
      T.push([x, z, 0, a.k === 'wood' && rnd() < .25 ? 1 : 0]);
      // Add dense understory shrubs/ornamental plantings in gardens, woods, parks & grass edges
      if ((a.k === 'garden' || a.k === 'scrub' || a.k === 'wood' || a.k === 'park') && shrubs.length < 2200 && rnd() < (a.k === 'garden' ? 0.78 : a.k === 'park' ? 0.22 : 0.34)) {
        shrubs.push([x + (rnd() - 0.5) * 4.5, z + (rnd() - 0.5) * 4.5, 0.75 + rnd() * 0.95]);
      }
    }
  }
  // Avenue / sidewalk trees along roads on Grounds & Corner (every ~28 m, clear of buildings/lanes)
  for (const r of world.roads) {
    if (!/^(foot|footb|residential|service|tertiary|secondary)$/.test(r.k || '')) continue;
    const p = dm(r.p);
    let acc = 16 * hash((r.p[0] || 0) + 'Tr');
    const step = /^(foot|footb)$/.test(r.k) ? 26 : 36;
    const off = /^(foot|footb)$/.test(r.k) ? 3.2 : 6.2;
    for (let i = 0; i < p.length - 2; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      while (acc < len) {
        const t = acc / len;
        const side = (T.length % 2 === 0 ? 1 : -1) * off;
        const x = ax + (bx - ax) * t - dz * side;
        const z = az + (bz - az) * t + dx * side;
        if (Math.hypot(x, z) < 1350 && !blocked(x, z, 2.0)) {
          T.push([x, z, 0, rnd() < 0.14 ? 1 : 0]);
          if (shrubs.length < 2200 && rnd() < 0.28) shrubs.push([x + (rnd() - 0.5) * 2.2, z + (rnd() - 0.5) * 2.2, 0.65 + rnd() * 0.55]);
        }
        acc += step;
      }
      acc -= len;
    }
  }
  // remove trees inside buildings / on roads (bad OSM or our fill)
  const keep = T.filter(t => !blocked(t[0], t[1], 1));
  const decid = keep.filter(t => t[3] === 0 && hash(t[0] + ',' + t[1]) > 0.12), conif = keep.filter(t => t[3] === 1 || hash(t[0] + ',' + t[1]) <= 0.12);

  const bark = new THREE.MeshStandardMaterial({ map: barkTex(), roughness: 1 });
  const leaf = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, flatShading: false });
  const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 1, 6); trunkG.translate(0, 0.5, 0);
  const crowns = [blob(1, 4, 3), blob(1, 5, 8), blob(1, 3, 21)];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
  const trunks = new THREE.InstancedMesh(trunkG, bark, keep.length);
  const crownMeshes = crowns.map(g => new THREE.InstancedMesh(g, leaf, decid.length));
  const counts = [0, 0, 0];
  let ti = 0;
  for (const t of decid) {
    const h = hash(t[0] * 13.1 + ':' + t[1]), y = terrain.heightAt(t[0], t[1]);
    const H = t[2] > 3 ? Math.min(28, t[2]) : 9 + h * 12, cr = H * (0.26 + hash(t[1] + 'r') * .1);
    sc.set(1 + h * .6, H * 0.45, 1 + h * .6); ps.set(t[0], y - .2, t[1]); m4.compose(ps, q.identity(), sc); trunks.setMatrixAt(ti++, m4);
    const k = Math.floor(h * 3) % 3; e.set(0, h * 6.28, 0); q.setFromEuler(e); sc.set(cr * (1.1 + h * .2), cr * (.9 + hash(t[0] + 'y') * .3), cr * (1.1 + h * .2)); ps.set(t[0], y + H * 0.62, t[1]);
    m4.compose(ps, q, sc); const mi = counts[k]++; crownMeshes[k].setMatrixAt(mi, m4);
    const f = FALL[Math.floor(hash(t[0] + '|' + t[1]) * FALL.length)]; col.setRGB(f[0], f[1], f[2]); crownMeshes[k].setColorAt(mi, col);
  }
  const coneM = new THREE.InstancedMesh(cone(), new THREE.MeshStandardMaterial({ color: 0x2f4a2c, roughness: 1 }), conif.length);
  let ci = 0;
  for (const t of conif) {
    const h = hash(t[0] + 'c' + t[1]), y = terrain.heightAt(t[0], t[1]), H = 8 + h * 12;
    sc.set(.8, H * .25, .8); ps.set(t[0], y - .2, t[1]); m4.compose(ps, q.identity(), sc); trunks.setMatrixAt(ti++, m4);
    sc.set(H * .22, H * .55, H * .22); ps.set(t[0], y + H * .25, t[1]); m4.compose(ps, q.identity(), sc); coneM.setMatrixAt(ci++, m4);
  }
  trunks.count = ti; coneM.count = ci;
  for (let k = 0; k < 3; k++) { crownMeshes[k].count = counts[k]; crownMeshes[k].instanceMatrix.needsUpdate = true; if (crownMeshes[k].instanceColor) crownMeshes[k].instanceColor.needsUpdate = true; }
  // Disable shadow casting on thousands of instanced tree crowns/trunks (huge FPS win while keeping lush canopy)
  for (const m of [trunks, ...crownMeshes]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
  coneM.castShadow = false; coneM.receiveShadow = true; coneM.frustumCulled = false; group.add(coneM);

  // ---- lamp posts: OSM lamps + generated along paths on Grounds ----
  const L = [];
  for (let i = 0; i < world.lamps.length; i += 2) L.push([world.lamps[i] / 10, world.lamps[i + 1] / 10]);
  for (const r of world.roads) {
    if (!/^(foot|footb|plaza)$/.test(r.k)) continue;
    const p = dm(r.p); let acc = 14 * hash(r.p[0] + 'L');
    for (let i = 0; i < p.length - 2; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az);
      while (acc < len) { const t = acc / len, dx = (bx - ax) / len, dz = (bz - az) / len, side = (L.length % 2 ? 1 : -1) * 2; const x = ax + (bx - ax) * t - dz * side, z = az + (bz - az) * t + dx * side; if (Math.hypot(x, z) < 1600 && !blocked(x, z, .8)) L.push([x, z]); acc += 30; }
      acc -= len;
    }
  }
  const poleG = BGU.mergeGeometries([
    (() => { const g = new THREE.CylinderGeometry(0.06, 0.1, 3.6, 8); g.translate(0, 1.8, 0); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8); g.translate(0, 0.25, 0); return g; })(),
    (() => { const g = new THREE.CylinderGeometry(0.24, 0.12, 0.12, 6); g.translate(0, 4.32, 0); return g; })()
  ]);
  const lanternG = new THREE.CylinderGeometry(0.2, 0.14, 0.55, 6); lanternG.translate(0, 4.0, 0);
  const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: .5, metalness: .6 }), L.length);
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffd38a, emissiveIntensity: 0, roughness: .3 });
  const lanterns = new THREE.InstancedMesh(lanternG, lanternMat, L.length);
  const glowPos = new Float32Array(L.length * 3);
  L.forEach(([x, z], i) => { const y = terrain.heightAt(x, z); ps.set(x, y, z); m4.compose(ps, q.identity(), sc.set(1, 1, 1)); poles.setMatrixAt(i, m4); lanterns.setMatrixAt(i, m4); glowPos.set([x, y + 4.0, z], i * 3); });
  poles.castShadow = false; group.add(poles, lanterns);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
  const glow = new THREE.Points(gg, new THREE.PointsMaterial({ map: glowTex(), size: 7, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  group.add(glow);

  // ---- benches ----
  const B = []; for (let i = 0; i < world.benches.length; i += 2) B.push([world.benches[i] / 10, world.benches[i + 1] / 10]);
  // Add extra benches along main Grounds walkways
  for (const r of world.roads) {
    if (!/^(foot|footb|plaza)$/.test(r.k || '') || B.length >= 520) continue;
    const p = dm(r.p); let acc = 24 * hash((r.p[0] || 0) + 'Bn');
    for (let i = 0; i < p.length - 2; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      while (acc < len && B.length < 520) {
        const t = acc / len, side = (B.length % 2 ? 1 : -1) * 2.2;
        const x = ax + (bx - ax) * t - dz * side, z = az + (bz - az) * t + dx * side;
        if (Math.hypot(x, z) < 950 && !blocked(x, z, 0.9)) B.push([x, z]);
        acc += 48;
      }
      acc -= len;
    }
  }
  const benchG = BGU.mergeGeometries([
    (() => { const g = new THREE.BoxGeometry(1.7, .06, .45); g.translate(0, .45, 0); return g; })(),
    (() => { const g = new THREE.BoxGeometry(1.7, .4, .06); g.translate(0, .75, -.2); return g; })(),
    (() => { const g = new THREE.BoxGeometry(.06, .45, .45); g.translate(-.75, .22, 0); return g; })(),
    (() => { const g = new THREE.BoxGeometry(.06, .45, .45); g.translate(.75, .22, 0); return g; })()
  ]);
  const benches = new THREE.InstancedMesh(benchG, new THREE.MeshStandardMaterial({ color: 0x2c3a2e, roughness: .7, metalness: .3 }), Math.max(1, B.length));
  B.forEach(([x, z], i) => { e.set(0, hash(x + 'b' + z) * 6.28, 0); q.setFromEuler(e); ps.set(x, terrain.heightAt(x, z), z); m4.compose(ps, q, sc.set(1, 1, 1)); benches.setMatrixAt(i, m4); });
  benches.count = B.length; benches.castShadow = false; group.add(benches);

  // ---- understory shrubs & ornamental plantings ----
  if (shrubs.length) {
    const SHRUB_COL = [[0.20, 0.34, 0.16], [0.24, 0.39, 0.19], [0.16, 0.28, 0.15], [0.36, 0.42, 0.17], [0.46, 0.34, 0.14], [0.29, 0.36, 0.18]];
    const shrubG = blob(0.65, 2, 77);
    const shrubMat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, flatShading: false });
    const shrubMesh = new THREE.InstancedMesh(shrubG, shrubMat, shrubs.length);
    for (let i = 0; i < shrubs.length; i++) {
      const [x, z, r] = shrubs[i];
      const h = hash(x * 7.3 + 's' + z);
      const y = terrain.heightAt(x, z);
      e.set(0, h * 6.28, 0); q.setFromEuler(e);
      sc.set(r * (0.95 + h * 0.45), r * (0.55 + h * 0.25), r * (0.95 + hash(z + 'sz') * 0.4));
      ps.set(x, y + r * 0.28, z);
      m4.compose(ps, q, sc);
      shrubMesh.setMatrixAt(i, m4);
      const fc = SHRUB_COL[Math.floor(h * SHRUB_COL.length)];
      col.setRGB(fc[0], fc[1], fc[2]);
      shrubMesh.setColorAt(i, col);
    }
    shrubMesh.instanceMatrix.needsUpdate = true;
    if (shrubMesh.instanceColor) shrubMesh.instanceColor.needsUpdate = true;
    shrubMesh.castShadow = false;
    shrubMesh.receiveShadow = true;
    shrubMesh.frustumCulled = false;
    group.add(shrubMesh);
  }

  return { group, lanternMat, glow, treeCount: keep.length, lampCount: L.length, shrubCount: shrubs.length, trees: keep };
}
