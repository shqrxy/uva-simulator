// Generic buildings from OpenStreetMap footprints: walls with facade textures, roofs by shape, cornices, lit windows at night.
import * as THREE from 'three';
import { dm, cw, signedArea, centroid, bbox, obb, offset, triangulate, hash, Acc, inside } from './geom.js';
import { facade, roofTex, FACADE } from './textures.js';
import { inCorner, BUSINESS } from './corner.js';

const LEVEL_H = 3.5;

function defaults(b, area) {
  const t = b.t || 'yes';
  if (/^(house|detached|semidetached_house|terrace|residential|bungalow)$/.test(t)) return { h: area > 400 ? 11 : 8.5, roof: 'hipped' };
  if (/^(apartments|dormitory)$/.test(t)) return { h: 14, roof: area < 900 ? 'hipped' : 'flat' };
  if (/^(university|college|school|public|civic|government)$/.test(t)) return { h: area > 3000 ? 16 : 13, roof: area < 1200 ? 'hipped' : 'flat' };
  if (/^(church|chapel|cathedral)$/.test(t)) return { h: 13, roof: 'gabled' };
  if (/^(garage|garages|carport|shed|hut|kiosk|service|roof|greenhouse|cabin|storage_tank)$/.test(t)) return { h: t === 'roof' ? 4 : 3.5, roof: 'flat' };
  if (/^(parking)$/.test(t)) return { h: 12, roof: 'flat' };
  if (/^(hospital)$/.test(t)) return { h: 28, roof: 'flat' };
  if (/^(commercial|retail|office|hotel)$/.test(t)) return { h: area > 2000 ? 18 : 8, roof: 'flat' };
  if (/^(stadium|grandstand)$/.test(t)) return { h: 18, roof: 'flat' };
  if (/^(industrial|warehouse)$/.test(t)) return { h: 8, roof: 'flat' };
  return { h: area < 60 ? 4 : area < 250 ? 8 : 11, roof: area < 300 ? 'hipped' : 'flat' };
}
function styleFor(b, area, hgt, cornerStore = false) {
  const n = b.n || '', m = (b.mat || '').toLowerCase(), c = (b.col || '').toLowerCase(), t = b.t || '', r = hash(n || String(b.p[0] * 7 + b.p[1]));
  if (/shannon library/i.test(n)) return 'shannon';
  if (/university chapel|saint paul memorial|st\.?\s*paul|wesley memorial/i.test(n)) return 'gothicStone';
  if (/rice hall|school of data science|wilsdorf|bavaro|battle building|orthopedic center|karsh|south lawn commons/i.test(n)) return 'modernGlassBrick';
  if (/clemons library|new cabell|gilmer hall|chemistry building|physics building|wilson hall/i.test(n)) return 'midcenturyBrick';
  if (/memorial gymnasium|clark hall|john paul jones|aquatic and fitness|slaughter rec|north grounds rec/i.test(n)) return 'memorialBrick';
  if (/brooks hall/i.test(n)) return 'victorianBrick';
  if (/pavill?ion|old cabell|newcomb hall|thornton hall|minor hall|bryan hall|garrett hall|monroe hall|madison hall|peabody hall|cocke hall|rouss hall|hotel [a-f]|carr's hill/i.test(n)) return 'jeff';
  if (/glass/.test(m)) return 'glass';
  if (/concrete/.test(m)) return 'concrete';
  if (/stone|limestone/.test(m)) return 'limestone';
  if (/brick/.test(m)) return r < .6 ? 'jeff' : 'brick';
  if (/^#(?:d7d082|ffff99)$/i.test(c)) return 'stuccoGold';
  if (/^#ff8c69$/i.test(c)) return 'stuccoCoral';
  if (/^#015d87$/i.test(c)) return 'stuccoBlue';
  if (/white|ivory|cream|#f/.test(c)) return 'stucco';
  if (/beige|tan|sand|grey|gray/.test(c)) return 'limestone';
  if (cornerStore) return 'storefront';
  if (/parking|garage/.test(t)) return 'garage';
  if (/^(house|detached|residential|semidetached_house|terrace|bungalow)$/.test(t)) return r < .55 ? 'housebrick' : 'house';
  if (/hospital/.test(t)) return r < .5 ? 'limestone' : 'concrete';
  if (/commercial|retail|office|hotel/.test(t)) return hgt > 25 ? (r < .5 ? 'glass' : 'concrete') : r < .4 ? 'brick' : r < .7 ? 'limestone' : 'concrete';
  // most of Grounds is red brick with white trim
  if (hgt > 30) return r < .5 ? 'concrete' : 'glass';
  return r < .55 ? 'jeff' : r < .85 ? 'brick' : r < .93 ? 'brickdark' : 'limestone';
}

export function buildBuildings(world, terrain, opts = {}) {
  const { skip = () => false, AV = null, isRoad = () => false } = opts;
  const styleAcc = {}, roofAcc = { slate: new Acc(), flat: new Acc(), tin: new Acc(), copper: new Acc() }, roofColorAcc = {}, trimAcc = new Acc();
  const colonnadeRoof = new Acc(), colonnadeRail = new Acc(), colonnadeRooms = new Acc(), colonnadePosts = [];
  const records = []; // for collision, names, scan
  const getAcc = s => styleAcc[s] || (styleAcc[s] = new Acc());
  const business = world.pois.filter(p => p.n && BUSINESS.test(p.k || '') && inCorner(p.x / 10, p.z / 10)).map(p => [p.x / 10, p.z / 10]);
  const commercialParents = world.buildings.map(b => cw(dm(b.p))).filter(p => {
    if (p.length < 6) return false;
    let x = 0, z = 0;
    for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; }
    x /= p.length / 2; z /= p.length / 2;
    return inCorner(x, z) && business.some(q => inside(q[0], q[1], p));
  });
  const shannonParent = world.buildings.find(b => /^shannon library$/i.test(b.n || ''));
  const shannonRing = shannonParent ? cw(dm(shannonParent.p)) : null;

  const list = [];
  for (const b of world.buildings) list.push([b, false]);
  for (const b of world.parts) list.push([b, true]);

  for (const [b, isPart] of list) {
    let p = cw(dm(b.p)); if (p.length < 6) continue;
    const holes = (b.holes || []).map(h => { const q = dm(h); return signedArea(q) < 0 ? q : (() => { const r = new Float64Array(q.length); for (let i = 0; i < q.length; i += 2) { r[i] = q[q.length - 2 - i]; r[i + 1] = q[q.length - 1 - i]; } return r; })(); });
    const area = Math.abs(signedArea(p));
    if (area < 6) continue;
    const [cx, cz] = centroid(p), bb = bbox(p);
    let gmin = 1e9, gmax = -1e9;
    for (let i = 0; i < p.length; i += 2) { const y = terrain.heightAt(p[i], p[i + 1]); gmin = Math.min(gmin, y); gmax = Math.max(gmax, y); }
    const d = defaults(b, area);
    let H = b.h ?? (b.lv != null ? b.lv * LEVEL_H + (b.roof && b.roof !== 'flat' ? 2 : 1) : d.h);
    let roofShape = b.roof || d.roof;
    const minH = b.mh ?? (b.ml != null ? b.ml * LEVEL_H : 0);
    const ground = (gmin + gmax) / 2;
    const rec = { name: b.n, osm: b.osm, type: b.t, part: isPart, x: cx, z: cz, bb, p, top: ground + H, base: ground + minH, area, solid: minH < 2.2 && !/^(roof|carport)$/.test(b.t || '') };
    if (!isPart || b.n) records.push(rec);
    if (!isPart && b.hasParts) continue; // parts draw this building
    if (skip(b, rec, isPart)) continue;

    // OSM maps the Lawn's covered walks as building=roof. Render them with authentic Jeffersonian
    // entablature beams, white Chinese lattice railings, Tuscan columns, and brick student-room fronts.
    const s = AV ? (cx - AV.rot.x) * AV.ax + (cz - AV.rot.z) * AV.az : 0;
    const l = AV ? (cx - AV.rot.x) * -AV.az + (cz - AV.rot.z) * AV.ax : Infinity;
    const lawnRoof = b.t === 'roof' && AV && s > 25 && s < 300 && Math.abs(l) > 15 && Math.abs(l) < 85 && area > 25;
    if (lawnRoof) {
      const { pts, tris } = triangulate(p, holes), top = pts.map(v => [v.x, terrain.heightAt(v.x, v.y) + 4.2, v.y]);
      for (const t of tris) colonnadeRoof.up(top[t[0]], top[t[1]], top[t[2]], [pts[t[0]].x / 5, pts[t[0]].y / 5], [pts[t[1]].x / 5, pts[t[1]].y / 5], [pts[t[2]].x / 5, pts[t[2]].y / 5]);
      for (let i = 0; i < p.length; i += 2) {
        const j = (i + 2) % p.length;
        const ya = terrain.heightAt(p[i], p[i + 1]), yb = terrain.heightAt(p[j], p[j + 1]);
        const a = [p[i], ya + 4.2, p[i + 1]], c = [p[j], yb + 4.2, p[j + 1]];
        const ab = [a[0], ya + 3.65, a[2]], cb = [c[0], yb + 3.65, c[2]];
        // Classical white entablature beam fascia
        colonnadeRoof.quad(ab, cb, c, a);
        const dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], length = Math.hypot(dx, dz);
        const sideA = (p[i] - AV.rot.x) * -AV.az + (p[i + 1] - AV.rot.z) * AV.ax;
        const sideB = (p[j] - AV.rot.x) * -AV.az + (p[j + 1] - AV.rot.z) * AV.ax;
        const alongLawn = Math.abs((dx * AV.ax + dz * AV.az) / Math.max(.001, length)) > .65;
        const midLat = Math.abs((sideA + sideB) / 2);
        const isFrontEdge = midLat < Math.abs(l) - .3;
        const isBackEdge = midLat > Math.abs(l) + .3;
        if (alongLawn && isFrontEdge) {
          const n = Math.max(1, Math.ceil(length / 3.0));
          for (let k = 0; k <= n; k++) {
            const t = k / n, x = p[i] + dx * t, z = p[i + 1] + dz * t;
            colonnadePosts.push([x, terrain.heightAt(x, z) + 1.85, z]);
          }
          // White Jeffersonian Chinese lattice rooftop railing along the Lawn-facing cornice
          const rh = 0.95;
          const rA = [a[0], a[1] + rh, a[2]], rC = [c[0], c[1] + rh, c[2]];
          colonnadeRail.quad(rA, rC, [rC[0], rC[1] + 0.09, rC[2]], [rA[0], rA[1] + 0.09, rA[2]]);
          const bays = Math.max(1, Math.round(length / 1.15));
          const ux = dx / Math.max(0.001, length), uz = dz / Math.max(0.001, length);
          for (let k = 0; k < bays; k++) {
            const t0 = k / bays, t1 = (k + 1) / bays;
            const x0 = p[i] + dx * t0, z0 = p[i + 1] + dz * t0, y0 = terrain.heightAt(x0, z0) + 4.2;
            const x1 = p[i] + dx * t1, z1 = p[i + 1] + dz * t1, y1 = terrain.heightAt(x1, z1) + 4.2;
            const w = 0.055;
            // Vertical post + X-lattice diagonals
            colonnadeRail.quad([x0, y0, z0], [x0 + ux * 0.07, y0, z0 + uz * 0.07], [x0 + ux * 0.07, y0 + rh, z0 + uz * 0.07], [x0, y0 + rh, z0]);
            colonnadeRail.quad([x0, y0, z0], [x0 + ux * w, y0, z0 + uz * w], [x1 + ux * w, y1 + rh, z1 + uz * w], [x1, y1 + rh, z1]);
            colonnadeRail.quad([x1, y1, z1], [x1 + ux * w, y1, z1 + uz * w], [x0 + ux * w, y0 + rh, z0 + uz * w], [x0, y0 + rh, z0]);
          }
        } else if (alongLawn && isBackEdge) {
          // Jeffersonian brick student-room facade wall behind the covered walk
          colonnadeRooms.quad(
            [p[i], ya - 0.3, p[i + 1]], [p[j], yb - 0.3, p[j + 1]],
            [p[j], yb + 4.2, p[j + 1]], [p[i], ya + 4.2, p[i + 1]],
            [0, 0], [length / 6.8, 0], [length / 6.8, 4.5 / 7.2], [0, 4.5 / 7.2]
          );
        }
      }
      continue;
    }

    // roof geometry decision
    const box = obb(p);
    const fill = box ? area / box.area : 0;
    const pitchedOK = box && fill > 0.78 && p.length <= 26 && box.hw < 22 && box.hw > 2;
    if ((roofShape === 'hipped' || roofShape === 'gabled' || roofShape === 'half-hipped' || roofShape === 'mansard' || roofShape === 'gambrel') && !pitchedOK) roofShape = 'flat';
    let roofH = 0;
    if (roofShape !== 'flat' && roofShape !== 'dome' && roofShape !== 'skillion') roofH = b.rh ?? Math.min(7, box ? box.hw * (roofShape === 'gabled' ? 0.75 : 0.6) : 3);
    if (roofShape === 'dome') roofH = b.rh ?? Math.sqrt(area / Math.PI) * 0.8;
    const wallTop = ground + H - roofH, wallBot = minH > 0 ? ground + minH : gmin - 0.2;
    if (wallTop - (gmax + minH) < 0.5) continue;
    const shannonPart = isPart && shannonRing && inside(cx, cz, shannonRing);
    const storePart = isPart && commercialParents.some(r => inside(cx, cz, r));
    const cornerStore = !isPart && inCorner(cx, cz) && business.some(q => inside(q[0], q[1], p));
    const style = shannonPart ? 'shannon' : (storePart || cornerStore) ? 'storefront' : styleFor(b, area, H, false);
    const acc = getAcc(style);
    const ref = gmin; // texture v origin: floors line up from the lowest ground
    const walls = (ring, flip) => {
      let u = 0;
      for (let i = 0; i < ring.length; i += 2) {
        const j = (i + 2) % ring.length, ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1];
        const L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
        const u0 = u / (FACADE.bayW * 2), u1 = (u + L) / (FACADE.bayW * 2); u += L;
        const v0 = (wallBot - ref) / (FACADE.floorH * 2), v1 = (wallTop - ref) / (FACADE.floorH * 2);
        const lowA = Math.min(wallTop - .35, terrain.heightAt(ax, az) + minH - .18), lowB = Math.min(wallTop - .35, terrain.heightAt(bx, bz) + minH - .18);
        const A = [ax, lowA, az], B = [bx, lowB, bz], C = [bx, wallTop, bz], D = [ax, wallTop, az];
        if (flip) acc.quad(B, A, D, C, [u1, v0], [u0, v0], [u0, v1], [u1, v1]);
        else acc.quad(A, B, C, D, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
      }
    };
    walls(p, false); for (const h of holes) walls(h, true);
    // Elevated skybridges: close underside soffit and place support piers near footprint ends off active road lanes
    if (minH > 1.5) {
      const { pts: sp, tris: st } = triangulate(p, holes);
      for (const [a, b2, c] of st) trimAcc.tri([sp[a].x, wallBot, sp[a].y], [sp[c].x, wallBot, sp[c].y], [sp[b2].x, wallBot, sp[b2].y]);
      if (box && box.hl > 8) {
        for (const endDir of [-1, 1]) {
          // Try footprint-end positions from outermost inward until clear of active vehicle lanes
          let chosen = null;
          for (const frac of [0.92, 0.84, 0.76, 0.68]) {
            const px = box.cx + box.ux * box.hl * endDir * frac;
            const pz = box.cz + box.uz * box.hl * endDir * frac;
            if (!isRoad(px, pz)) { chosen = [px, pz]; break; }
          }
          if (!chosen) continue;
          const [px, pz] = chosen;
          const py = terrain.heightAt(px, pz) - 0.5;
          if (wallBot - py > 0.8) boxAt(trimAcc, px, py, pz, 1.8, wallBot - py + 0.1, Math.min(box.hw * 1.35, 3.4), Math.atan2(box.uz, box.ux));
        }
      }
    }

    // cornice: a slim light band just under the roof line (classic UVA white trim)
    if (H > 5 && area > 40 && style !== 'glass') {
      const o = offset(p, 0.28), y0 = wallTop - 0.55, y1 = wallTop + (roofShape === 'flat' ? 0.6 : 0.05);
      for (let i = 0; i < o.length; i += 2) {
        const j = (i + 2) % o.length;
        trimAcc.quad([o[i], y0, o[i + 1]], [o[j], y0, o[j + 1]], [o[j], y1, o[j + 1]], [o[i], y1, o[i + 1]]);
        trimAcc.quad([p[i], y0, p[i + 1]], [p[j], y0, p[j + 1]], [o[j], y0, o[j + 1]], [o[i], y0, o[i + 1]]);
      }
      if (roofShape === 'flat') for (let i = 0; i < o.length; i += 2) { const j = (i + 2) % o.length; trimAcc.up([o[i], y1, o[i + 1]], [o[j], y1, o[j + 1]], [p[j], y1, p[j + 1]]); trimAcc.up([o[i], y1, o[i + 1]], [p[j], y1, p[j + 1]], [p[i], y1, p[i + 1]]); }
    }

    // roofs
    const rk = /tin|metal/.test(b.rc || '') ? 'tin' : /green|copper/.test(b.rc || '') ? 'copper' : (roofShape === 'flat' ? 'flat' : (hash(String(cx * 3 + cz)) < 0.2 ? 'tin' : 'slate'));
    const actualRoof = colorHex(b.rc), racc = actualRoof ? (roofColorAcc[actualRoof] || (roofColorAcc[actualRoof] = new Acc())) : roofAcc[rk];
    if (roofShape === 'flat' || roofShape === 'skillion') {
      const { pts, tris } = triangulate(p, holes);
      const y = wallTop + (H > 5 ? 0.1 : 0);
      for (const [a, b2, c] of tris) racc.up([pts[a].x, y, pts[a].y], [pts[b2].x, y, pts[b2].y], [pts[c].x, y, pts[c].y], [pts[a].x / 8, pts[a].y / 8], [pts[b2].x / 8, pts[b2].y / 8], [pts[c].x / 8, pts[c].y / 8]);
      if (area > 900 && H > 9) {
        const n = Math.min(4, Math.floor(area / 1200) + 1);
        for (let k = 0; k < n; k++) {
          const r1 = hash(cx + ':' + k), r2 = hash(cz + ':' + k);
          const mx = box ? box.cx + box.ux * (r1 - .5) * box.hl + -box.uz * (r2 - .5) * box.hw : cx, mz = box ? box.cz + box.uz * (r1 - .5) * box.hl + box.ux * (r2 - .5) * box.hw : cz;
          boxAt(trimAcc, mx, y, mz, 2 + r1 * 3, 1.6 + r2, 2 + r2 * 3, box ? Math.atan2(box.uz, box.ux) : 0);
        }
      }
    } else if (roofShape === 'dome') {
      const r = Math.sqrt(area / Math.PI), segs = 24, rings = 8;
      for (let i = 0; i < rings; i++) for (let k = 0; k < segs; k++) {
        const a0 = i / rings * Math.PI / 2, a1 = (i + 1) / rings * Math.PI / 2, t0 = k / segs * Math.PI * 2, t1 = (k + 1) / segs * Math.PI * 2;
        const P = (a, t) => [cx + Math.cos(t) * Math.cos(a) * r, wallTop + Math.sin(a) * roofH, cz + Math.sin(t) * Math.cos(a) * r];
        trimAcc.quad(P(a0, t0), P(a1, t0), P(a1, t1), P(a0, t1));
      }
    } else if (roofShape === 'pyramidal') {
      for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; racc.tri([p[i], wallTop, p[i + 1]], [p[j], wallTop, p[j + 1]], [cx, wallTop + roofH, cz], [0, 0], [1, 0], [.5, 1]); }
    } else {
      pitched(racc, trimAcc, box, wallTop, roofH, roofShape === 'gabled' ? 'gabled' : 'hipped', p);
    }
  }

  // meshes
  const group = new THREE.Group(); group.name = 'buildings';
  const facadeMats = [];
  if (!colonnadeRoof.empty) { const mesh = new THREE.Mesh(colonnadeRoof.geometry(), new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: .7, side: THREE.DoubleSide })); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
  if (!colonnadeRail.empty) { const mesh = new THREE.Mesh(colonnadeRail.geometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6, side: THREE.DoubleSide })); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
  if (!colonnadeRooms.empty) {
    const jf = facade('jeff');
    const rmat = new THREE.MeshStandardMaterial({ map: jf.map, emissiveMap: jf.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: .9, side: THREE.DoubleSide });
    facadeMats.push(rmat);
    const mesh = new THREE.Mesh(colonnadeRooms.geometry(), rmat); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  }
  if (colonnadePosts.length) {
    const material = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .62 });
    const geometry = new THREE.CylinderGeometry(.25, .31, 3.7, 12);
    const im = new THREE.InstancedMesh(geometry, material, colonnadePosts.length), m = new THREE.Matrix4();
    colonnadePosts.forEach((p, i) => { m.makeTranslation(p[0], p[1], p[2]); im.setMatrixAt(i, m); });
    im.castShadow = true; im.receiveShadow = true; group.add(im);
  }
  for (const [style, acc] of Object.entries(styleAcc)) {
    if (acc.empty) continue;
    const f = facade(style);
    const mat = new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: style === 'glass' ? 0.25 : 0.9, metalness: style === 'glass' ? 0.3 : 0 });
    facadeMats.push(mat);
    const m = new THREE.Mesh(acc.geometry(), mat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  for (const [k, acc] of Object.entries(roofAcc)) {
    if (acc.empty) continue;
    const m = new THREE.Mesh(acc.geometry(), new THREE.MeshStandardMaterial({ map: roofTex(k), roughness: k === 'tin' ? 0.5 : 0.95, metalness: k === 'tin' ? 0.4 : 0, side: THREE.DoubleSide }));
    m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  for (const [color, acc] of Object.entries(roofColorAcc)) if (!acc.empty) { const m = new THREE.Mesh(acc.geometry(), new THREE.MeshStandardMaterial({ color, roughness: .83, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
  if (!trimAcc.empty) { const m = new THREE.Mesh(trimAcc.geometry(), new THREE.MeshStandardMaterial({ color: 0xece7dc, roughness: 0.8, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
  addShannonEntry(group, records, terrain);
  return { group, records, facadeMats };
}

// Shannon Library's brick exterior is framed by a grounded stone portico with steps, columns, and classical cornice cap.
function addShannonEntry(group, records, terrain) {
  const r = records.find(x => /^shannon library$/i.test(x.name || '') && !x.part); if (!r) return;
  let best = null;
  for (let i = 0; i < r.p.length; i += 2) {
    const j = (i + 2) % r.p.length, ax = r.p[i], az = r.p[i + 1], bx = r.p[j], bz = r.p[j + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 4) continue;
    const nx = -dz / L, nz = dx / L, vx = -r.x, vz = -r.z, vl = Math.hypot(vx, vz) || 1, face = (nx * vx + nz * vz) / vl, score = face * Math.min(L, 22);
    if (face > .25 && (!best || score > best.score)) best = { ax, az, bx, bz, dx: dx / L, dz: dz / L, nx, nz, L, score };
  }
  if (!best) return;
  const span = Math.min(best.L * .82, 13);
  const midX = (best.ax + best.bx) / 2, midZ = (best.az + best.bz) / 2;
  const baseY = terrain.heightAt(midX, midZ);
  const top = baseY + 6.6;
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8e1d4, roughness: .78 });
  const stepMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: .85 });
  const rotQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(best.dx, 0, best.dz));

  // Grounded stone plinth & 4 entry steps extending onto the slope
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(span + 1.4, 1.4, 2.2), stepMat);
  plinth.position.set(midX + best.nx * 0.65, baseY - 0.15, midZ + best.nz * 0.65);
  plinth.quaternion.copy(rotQ); plinth.receiveShadow = true; plinth.castShadow = true; group.add(plinth);
  for (let k = 0; k < 4; k++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.24, 0.48), stepMat);
    st.position.set(midX + best.nx * (1.85 + k * 0.46), baseY + 0.35 - k * 0.20, midZ + best.nz * (1.85 + k * 0.46));
    st.quaternion.copy(rotQ); st.receiveShadow = true; group.add(st);
  }

  // 5 stone columns resting cleanly on the plinth
  const shaft = new THREE.CylinderGeometry(.25, .31, 1, 12), instances = new THREE.InstancedMesh(shaft, mat, 5), M = new THREE.Matrix4();
  for (let i = 0; i < 5; i++) {
    const s = (i / 4 - .5) * span, x = midX + best.dx * s + best.nx * 1.15, z = midZ + best.dz * s + best.nz * 1.15;
    const foot = Math.min(baseY + 0.55, terrain.heightAt(x, z) + 0.05), h = Math.max(3.5, top - foot);
    M.compose(new THREE.Vector3(x, foot + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)); instances.setMatrixAt(i, M);
  }
  instances.castShadow = true; instances.receiveShadow = true; group.add(instances);

  // Classical entablature frieze + projecting cornice cap
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.2, .68, 2.0), mat);
  beam.position.set(midX + best.nx * 0.72, top + 0.28, midZ + best.nz * 0.72);
  beam.quaternion.copy(rotQ); beam.castShadow = true; group.add(beam);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(span + 1.8, .32, 2.45), mat);
  cornice.position.set(midX + best.nx * 0.78, top + 0.74, midZ + best.nz * 0.78);
  cornice.quaternion.copy(rotQ); cornice.castShadow = true; group.add(cornice);
}

function colorHex(value) {
  if (/^#[0-9a-f]{6}$/i.test(value || '')) return value;
  const named = { brown: '#6f4e37', grey: '#858585', gray: '#858585', darkgrey: '#555555', white: '#f2f0e8' };
  return named[String(value || '').toLowerCase()] || null;
}

function boxAt(acc, x, y, z, w, h, d, rot) {
  const c = Math.cos(rot), s = Math.sin(rot), P = (a, b, yy) => [x + a * c - b * s, yy, z + a * s + b * c];
  const hw = w / 2, hd = d / 2, q = [P(-hw, -hd, 0), P(hw, -hd, 0), P(hw, hd, 0), P(-hw, hd, 0)].map(v => (v[1] = y, v)), t = q.map(v => [v[0], y + h, v[2]]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; acc.quad(q[i], q[j], t[j], t[i]); acc.quad(q[j], q[i], t[i], t[j]); }
  acc.up(t[0], t[1], t[2]); acc.up(t[0], t[2], t[3]);
}

// hipped / gabled roof over the oriented bounding box, with a small eave
function pitched(racc, trimAcc, box, y, rh, kind, ring) {
  const eave = 0.45, hl = box.hl + eave, hw = box.hw + eave, ux = box.ux, uz = box.uz, vx = -uz, vz = ux;
  const P = (s, t, yy) => [box.cx + ux * s + vx * t, yy, box.cz + uz * s + vz * t];
  const ridge = kind === 'gabled' ? hl : Math.max(0.3, hl - hw);
  const c1 = P(-hl, -hw, y), c2 = P(hl, -hw, y), c3 = P(hl, hw, y), c4 = P(-hl, hw, y), r1 = P(-ridge, 0, y + rh), r2 = P(ridge, 0, y + rh);
  const U = v => [(v[0]) / 4, (v[2] + v[1] * 1.3) / 4];
  racc.quad(c1, c2, r2, r1, U(c1), U(c2), U(r2), U(r1)); racc.quad(c3, c4, r1, r2, U(c3), U(c4), U(r1), U(r2));
  if (kind === 'gabled') {
    trimAcc.tri(c4, c1, r1); trimAcc.tri(c2, c3, r2);
  } else { racc.tri(c4, c1, r1, U(c4), U(c1), U(r1)); racc.tri(c2, c3, r2, U(c2), U(c3), U(r2)); }
  trimAcc.quad(c2, c1, c4, c3);
}
