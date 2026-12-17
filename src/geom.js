// Small 2D geometry helpers. Points are flat arrays [x0,z0,x1,z1,...] in meters unless noted.
import * as THREE from 'three';

export const dm = a => { const o = new Float64Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / 10; return o; };
export function signedArea(p) { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; }
export function reverse(p) { const r = new Float64Array(p.length); for (let i = 0; i < p.length; i += 2) { r[i] = p[p.length - 2 - i]; r[i + 1] = p[p.length - 1 - i]; } return r; }
// ensure counter-clockwise in screen x/z (so wall normals face outward with our winding)
export const ccw = p => signedArea(p) < 0 ? reverse(p) : p;
export const cw = p => signedArea(p) > 0 ? reverse(p) : p;
export function centroid(p) { let x = 0, z = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / n, z / n]; }
export function bbox(p) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.min(b, p[i + 1]); c = Math.max(c, p[i]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; }
export function inside(x, z, p) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; } return c; }
export function perimeter(p) { let s = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; s += Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]); } return s; }
// minimum-area oriented bounding box over edge directions: {cx,cz,ux,uz,hl,hw} (u = long axis unit, hl/hw half sizes)
export function obb(p) {
  let best = null;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length; let ux = p[j] - p[i], uz = p[j + 1] - p[i + 1]; const L = Math.hypot(ux, uz); if (L < 0.5) continue; ux /= L; uz /= L;
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (let k = 0; k < p.length; k += 2) { const s = p[k] * ux + p[k + 1] * uz, t = -p[k] * uz + p[k + 1] * ux; a = Math.min(a, s); b = Math.max(b, s); c = Math.min(c, t); d = Math.max(d, t); }
    const ar = (b - a) * (d - c); if (!best || ar < best.ar) best = { ar, ux, uz, a, b, c, d };
  }
  if (!best) return null;
  let { ux, uz, a, b, c, d } = best; const ms = (a + b) / 2, mt = (c + d) / 2;
  let hl = (b - a) / 2, hw = (d - c) / 2;
  const cx = ms * ux - mt * uz, cz = ms * uz + mt * ux;
  if (hw > hl) { [hl, hw] = [hw, hl]; [ux, uz] = [-uz, ux]; }
  return { cx, cz, ux, uz, hl, hw, area: best.ar };
}
// outward offset by d meters of a ring with signedArea < 0 (the winding used for all footprints; see cw())
export function offset(p, d) {
  const n = p.length / 2, o = new Float64Array(p.length);
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    let e1x = p[i * 2] - p[a * 2], e1z = p[i * 2 + 1] - p[a * 2 + 1], e2x = p[b * 2] - p[i * 2], e2z = p[b * 2 + 1] - p[i * 2 + 1];
    const l1 = Math.hypot(e1x, e1z) || 1, l2 = Math.hypot(e2x, e2z) || 1; e1x /= l1; e1z /= l1; e2x /= l2; e2z /= l2;
    let nx = -(e1z + e2z), nz = e1x + e2x; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const cos = nx * -e1z + nz * e1x; const m = Math.min(3, 1 / Math.max(0.35, cos));
    o[i * 2] = p[i * 2] + nx * d * m; o[i * 2 + 1] = p[i * 2 + 1] + nz * d * m;
  }
  return o;
}
export function triangulate(outer, holes = []) {
  const v = []; const toV = r => { const a = []; for (let i = 0; i < r.length; i += 2) a.push(new THREE.Vector2(r[i], r[i + 1])); return a; };
  const O = toV(outer), Hs = holes.map(toV);
  let tris; try { tris = THREE.ShapeUtils.triangulateShape(O, Hs); } catch (e) { return { pts: [], tris: [] }; }
  const pts = O.concat(...Hs);
  return { pts, tris };
}
export function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz; let t = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0; t = Math.max(0, Math.min(1, t));
  const qx = ax + dx * t, qz = az + dz * t; return [Math.hypot(px - qx, pz - qz), qx, qz, t];
}
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

// geometry accumulator: push triangles, then make a BufferGeometry
export class Acc {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.hasC = false; }
  tri(a, b, c, ua = [0, 0], ub = [0, 0], uc = [0, 0], col = null) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(...a, ...b, ...c); this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); this.uv.push(...ua, ...ub, ...uc);
    if (col) { this.hasC = true; this.c.push(...col, ...col, ...col); } else this.c.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
  }
  // triangle forced to face up (+y)
  up(a, b, c, ua, ub, uc, col) { const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (ny < 0) this.tri(a, c, b, ua, uc, ub, col); else this.tri(a, b, c, ua, ub, uc, col); }
  quad(a, b, c, d, ua, ub, uc, ud, col) { this.tri(a, b, c, ua, ub, uc, col); this.tri(a, c, d, ua, uc, ud, col); }
  get empty() { return this.p.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.hasC) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); return g;
  }
}
