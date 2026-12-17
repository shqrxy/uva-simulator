// The Academical Village, built by hand on top of the OSM footprints: the Rotunda (drum, stepped rings, dome with oculus,
// Corinthian porticos), the ten Pavilions' two-story porticos, the Lawn colonnades with their rooftop railings,
// statues, Scott Stadium, McIntire Amphitheatre, and serpentine-wall detection for the gardens.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { dm, centroid, obb, Acc } from './geom.js';
import { facade, redBrickTex } from './textures.js';

export const SCOTT_STADIUM = { cx: -906.4, cz: 516.0, radius: 128 };
export const MCINTIRE = { cx: -213.0, cz: 244.0, radius: 34 };

const WHITE = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.62 });
const DOME = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.48, metalness: 0.04 });
const TIN = new THREE.MeshStandardMaterial({ color: 0x8b9190, roughness: 0.45, metalness: 0.5 });
const BRONZE = new THREE.MeshStandardMaterial({ color: 0x4b3d2c, roughness: 0.45, metalness: 0.7 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x9fc2d6, roughness: 0.1, metalness: 0.6, emissive: 0xffe2a8, emissiveIntensity: 0 });

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const PAVILION_RE = /^pavill?ion\s+(x|ix|viii|vii|vi|v|iv|iii|ii|i)\b/i;

export function findAcademicalVillage(records) {
  // OSM spells the ten names "Pavillion I" through "Pavillion X" (two l's).
  // Prefer the named drum way; the larger Rotunda relation includes its wings.
  const rot = records.filter(r => r.name && /\brotunda\b/i.test(r.name) && !r.part)
    .sort((a, b) => (a.name.toLowerCase() === 'the rotunda' ? -1 : 1) - (b.name.toLowerCase() === 'the rotunda' ? -1 : 1) || b.area - a.area)[0];
  const pavs = records.filter(r => r.name && PAVILION_RE.test(r.name.trim()) && !r.part)
    .sort((a, b) => pavilionNumber(a.name) - pavilionNumber(b.name));
  if (!rot) return null;
  // Use the centers of the five opposite Pavilion pairs to find the real Lawn axis.
  let ax = 0, az = 1;
  if (pavs.length >= 4) {
    const byNumber = new Map(pavs.map(p => [pavilionNumber(p.name), p])); let mx = 0, mz = 0, pairs = 0;
    for (let n = 1; n <= 5; n++) { const west = byNumber.get(n * 2 - 1), east = byNumber.get(n * 2); if (!west || !east) continue; mx += (west.x + east.x) / 2; mz += (west.z + east.z) / 2; pairs++; }
    if (pairs) { ax = mx / pairs - rot.x; az = mz / pairs - rot.z; const L = Math.hypot(ax, az) || 1; ax /= L; az /= L; }
  }
  const roofs = records.filter(r => r.type === 'roof' && r.area > 25 && r.area < 220).filter(r => {
    const s = (r.x - rot.x) * ax + (r.z - rot.z) * az, l = (r.x - rot.x) * -az + (r.z - rot.z) * ax;
    return s > 25 && s < 300 && Math.abs(l) < 85;
  });
  return { rot, pavs, roofs, records, ax, az };
}
function pavilionNumber(name) { const m = name.match(/\s([ivx]+)$/i); return m ? ROMAN[m[1].toLowerCase()] || 99 : 99; }

// Helper to push a batch of box transforms into a single InstancedMesh
function makeInstancedBoxes(boxes, mat, cast = true, recv = true) {
  if (!boxes.length) return null;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const im = new THREE.InstancedMesh(geo, mat, boxes.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    p.set(b.x, b.y, b.z);
    e.set(0, b.ry || 0, 0);
    q.setFromEuler(e);
    s.set(b.w, b.h, b.d);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
  }
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = cast; im.receiveShadow = recv;
  return im;
}

export function buildAcademicalVillage(AV, terrain, world = null) {
  const g = new THREE.Group(); g.name = 'academical-village';
  if (!AV) return { group: g, colliders: [], segments: [], platforms: [], stadiumInfo: null, update: () => {} };
  const { rot, pavs, ax, az } = AV, px = -az, pz = ax; // px,pz = lateral (east-ish) axis
  const colliders = [], segments = [], platforms = [];
  const animatedFlags = [];

  // ---------- The Rotunda ----------
  const y0 = terrain.heightAt(rot.x, rot.z);
  const R = 11.7; // drum radius (77 ft diameter)
  const rotYaw = Math.atan2(ax, az);
  const ROT = new THREE.Group(); ROT.position.set(rot.x, y0, rot.z); ROT.rotation.y = rotYaw; // local +z = toward the Lawn
  g.add(ROT);
  // Helper: convert Rotunda-local (lx, lz) to world (wx, wz)
  const cosR = Math.cos(rotYaw), sinR = Math.sin(rotYaw);
  const rotWorld = (lx, lz) => [rot.x + lx * cosR + lz * sinR, rot.z - lx * sinR + lz * cosR];

  // Authentic Virginia red brick drum with white classical trim, 5 stepped Pantheon dome rings, and white dome.
  const rotBrickTex = redBrickTex(14, 3.6);
  const drumMat = new THREE.MeshStandardMaterial({ map: rotBrickTex, roughness: 0.86 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 19, 48, 1, true), drumMat); drum.position.y = 6.5; ROT.add(drum);
  const ring = (r, h, y, mat = WHITE, seg = 48) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.y = y; ROT.add(m); return m; };
  ring(R + 0.18, 0.55, 2.2, WHITE);                                  // white stone water-table base band
  ring(R + 0.48, 1.55, 15.65); ring(R + 0.28, 0.38, 14.65);          // entablature + cornice
  // 5 crisp Pantheon-style concentric dome step rings
  ring(R + 0.05, 0.55, 16.65);
  ring(R - 0.55, 0.55, 17.20);
  ring(R - 1.15, 0.55, 17.75);
  ring(R - 1.75, 0.55, 18.30);
  ring(R - 2.35, 0.50, 18.80);

  // Paired tiers of white-trimmed rectangular multi-pane sash windows with triangular lower pediments
  const winPaneMat = new THREE.MeshStandardMaterial({ color: 0x32414e, roughness: 0.25, metalness: 0.25 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x182b20, roughness: 0.85 });
  const winFrameGeo = new THREE.BoxGeometry(1.42, 2.45, 0.08);
  const winGlassGeo = new THREE.BoxGeometry(1.12, 2.18, 0.1);
  const pedShape = new THREE.Shape(); pedShape.moveTo(-0.88, 0); pedShape.lineTo(0.88, 0); pedShape.lineTo(0, 0.42); pedShape.closePath();
  const winPedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.14, bevelEnabled: false });
  const windowCount = 16;
  for (let i = 0; i < windowCount; i++) {
    const a = i / windowCount * Math.PI * 2;
    for (const [y, scale, hasPed] of [[4.2, 1.0, true], [9.6, 0.88, false]]) {
      const win = new THREE.Group(); win.position.set(Math.sin(a) * (R + .04), y, Math.cos(a) * (R + .04)); win.rotation.y = a;
      win.scale.setScalar(scale);
      win.add(new THREE.Mesh(winFrameGeo, WHITE));
      win.add(new THREE.Mesh(winGlassGeo, winPaneMat));
      const barV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.18, 0.12), WHITE); win.add(barV);
      for (const my of [-0.55, 0, 0.55]) { const barH = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.12), WHITE); barH.position.y = my; win.add(barH); }
      if (hasPed) { const wp = new THREE.Mesh(winPedGeo, WHITE); wp.position.set(0, 1.24, -0.02); win.add(wp); }
      ROT.add(win);
    }
  }
  // Fine radial ribs on the bright white shallow hemisphere dome
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, pts = [];
    for (let k = 0; k <= 18; k++) { const t = k / 18 * Math.PI / 2, rr = (R - 2.2) * Math.cos(t), yy = 19.0 + (R - 2.2) * .60 * Math.sin(t); pts.push(new THREE.Vector3(Math.sin(a) * (rr + .035), yy, Math.cos(a) * (rr + .035))); }
    ROT.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .085, 5, false), WHITE));
  }
  const domeG = new THREE.SphereGeometry(R - 2.2, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2); domeG.scale(1, 0.60, 1);
  const dome = new THREE.Mesh(domeG, DOME); dome.position.y = 19.0; ROT.add(dome);
  const ocul = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.65, 0.72, 24), GLASS); ocul.position.y = 19.0 + (R - 2.2) * 0.60 - 0.12; ROT.add(ocul);
  const ocRing = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.22, 6, 24), WHITE); ocRing.rotation.x = Math.PI / 2; ocRing.position.copy(ocul.position).y += .3; ROT.add(ocRing);

  // Porticos: south (Lawn, with the iconic black-and-white pediment clock) and north (grand double-flight marble steps)
  for (const dir of [1, -1]) {
    const por = portico({ cols: 6, spacing: 2.55, colH: 10.4, colR: 0.52, depth: 8.4, z: dir * (R + 0.3), dir, base: dir > 0 ? -1.0 : -0.6, steps: dir > 0 ? 11 : 12, corinthian: true });
    if (dir === 1) {
      const clockTex = makeRotundaClockTex();
      const clockRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.11, 8, 28), WHITE);
      clockRing.position.set(0, 12.6, (R + 0.3) + 8.4 + 0.36); por.add(clockRing);
      const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.85, 28), new THREE.MeshBasicMaterial({ map: clockTex }));
      clockFace.position.set(0, 12.6, (R + 0.3) + 8.4 + 0.39); por.add(clockFace);
    } else {
      // North portico grand lower marble flight + cheek walls
      for (const cs of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 7.6), WHITE);
        cheek.position.set(cs * 7.6, -0.6, -(R + 8.7 + 3.6)); cheek.castShadow = true; por.add(cheek);
      }
      for (let k = 0; k < 10; k++) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.22, 0.52), WHITE);
        st.position.set(0, -1.9 - k * 0.20, -(R + 13.4 + k * 0.52)); st.receiveShadow = true; por.add(st);
      }
    }
    ROT.add(por);
  }

  // Walkable raised platforms for Rotunda South & North portico decks and steps
  platforms.push({
    // Rotunda local-space sampler for portico platforms & steps
    heightAt(wx, wz) {
      const dx = wx - rot.x, dz = wz - rot.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (Math.abs(lx) > 8.2) return -Infinity;
      // South portico deck (z = 11.7..20.9) and steps (z = 20.9..25.6)
      if (lz >= 11.5 && lz <= 20.9) return y0 - 0.2;
      if (lz > 20.9 && lz <= 25.6) {
        const t = (lz - 20.9) / 4.7;
        return y0 - 0.2 - t * 2.0;
      }
      // North portico deck (z = -20.9..-11.5) and steps (z = -25.8..-20.9)
      if (lz <= -11.5 && lz >= -20.9) return y0 + 0.2;
      if (lz < -20.9 && lz >= -25.8) {
        const t = (-20.9 - lz) / 4.9;
        return y0 + 0.2 - t * 2.1;
      }
      return -Infinity;
    }
  });

  // U-shaped red-brick terraced courtyard wings (east & west) with white balustrades, white-framed arched windows & dark-green shutters
  const wingBrickTex = redBrickTex(4.2, 1.3);
  const wingSideMat = new THREE.MeshStandardMaterial({ map: wingBrickTex, roughness: 0.88 });
  const terraceTopMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.88 });
  const wingMats = [wingSideMat, wingSideMat, terraceTopMat, terraceTopMat, wingSideMat, wingSideMat];
  const lunetteGeo = new THREE.CircleGeometry(1.05, 16, 0, Math.PI);
  const lunetteFrameGeo = new THREE.RingGeometry(0.92, 1.16, 16, 1, 0, Math.PI);
  const darkArchMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.9 });

  for (const s of [1, -1]) {
    // South / main lateral terrace wing (front face at z = 2.6 + 3.7 = 6.30)
    const wx = s * (R + 9.2);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(19.5, 5.4, 7.4), wingMats);
    wing.position.set(wx, 1.2, 2.6); wing.castShadow = true; wing.receiveShadow = true; ROT.add(wing);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(19.9, 0.36, 7.8), WHITE); cornice.position.set(wx, 3.85, 2.6); ROT.add(cornice);
    const balS = balustrade(19.5, 0.95); balS.position.set(wx, 4.02, 2.6 + 3.6); ROT.add(balS);
    const balN = balustrade(19.5, 0.95); balN.position.set(wx, 4.02, 2.6 - 3.6); ROT.add(balN);

    // North-facing front courtyard wing (wrapping to form the U-shaped North Plaza courtyard)
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(20.5, 4.8, 5.8), wingMats);
    frontWing.position.set(s * (R + 9.8), 0.9, -18.5); frontWing.castShadow = true; frontWing.receiveShadow = true; ROT.add(frontWing);
    const fCornice = new THREE.Mesh(new THREE.BoxGeometry(20.9, 0.36, 6.2), WHITE); fCornice.position.set(s * (R + 9.8), 3.35, -18.5); ROT.add(fCornice);
    const fBal1 = balustrade(20.5, 0.92); fBal1.position.set(s * (R + 9.8), 3.52, -21.3); ROT.add(fBal1);
    const fBal2 = balustrade(20.5, 0.92); fBal2.position.set(s * (R + 9.8), 3.52, -15.7); ROT.add(fBal2);

    // Outer side connecting wing closing the U-courtyard
    const sideWing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.8, 17.0), wingMats);
    sideWing.position.set(s * (R + 17.8), 0.9, -7.8); sideWing.castShadow = true; sideWing.receiveShadow = true; ROT.add(sideWing);
    const sCornice = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.36, 17.4), WHITE); sCornice.position.set(s * (R + 17.8), 3.35, -7.8); ROT.add(sCornice);
    const sBal = balustrade(17.0, 0.92); sBal.rotation.y = Math.PI / 2; sBal.position.set(s * (R + 20.0), 3.52, -7.8); ROT.add(sBal);

    // White-framed arched windows with dark-green shutters along the North courtyard facade (wall face at z = -21.40)
    for (let k = 0; k < 4; k++) {
      const fx = s * (R + 3.2 + k * 4.4);
      const isDoor = k === 0;
      if (isDoor) {
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.65, 0.16), WHITE); doorFrame.position.set(fx, 0.9, -21.49); ROT.add(doorFrame);
        const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.35, 0.19), WHITE); doorPanel.position.set(fx, 0.85, -21.52); ROT.add(doorPanel);
      } else {
        const wFrame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.15, 0.14), WHITE); wFrame.position.set(fx, 1.05, -21.48); ROT.add(wFrame);
        const wGlass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.85, 0.17), winPaneMat); wGlass.position.set(fx, 1.05, -21.51); ROT.add(wGlass);
        const wArch = new THREE.Mesh(new THREE.CircleGeometry(0.68, 14, 0, Math.PI), WHITE); wArch.position.set(fx, 2.1, -21.50); wArch.rotation.y = Math.PI; ROT.add(wArch);
        for (const sh of [-0.95, 0.95]) {
          const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.05, 0.14), shutterMat);
          shutter.position.set(fx + sh, 1.05, -21.50); ROT.add(shutter);
        }
      }
    }

    // Semicircular white-framed lunette windows + arched passage cleanly offset from South wing wall (z = 6.30)
    for (let k = 0; k < 4; k++) {
      const lx = wx + s * (-6.8 + k * 4.5);
      if (k === 0) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 0.16), darkArchMat); door.position.set(lx, 1.05, 6.36); ROT.add(door);
        const top = new THREE.Mesh(new THREE.CircleGeometry(0.85, 16, 0, Math.PI), darkArchMat); top.position.set(lx, 2.2, 6.45); ROT.add(top);
      } else {
        const glass = new THREE.Mesh(lunetteGeo, winPaneMat); glass.position.set(lx, 1.55, 6.39); ROT.add(glass);
        const frame = new THREE.Mesh(lunetteFrameGeo, WHITE); frame.position.set(lx, 1.55, 6.42); ROT.add(frame);
      }
    }
  }

  // Two tall white flagpoles on the North Plaza flying animated US Flag (west) and Virginia State Flag (east)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.4, metalness: 0.35 });
  const usTex = makeUSFlagTex(), vaTex = makeVAFlagTex();
  for (const [idx, [fx, fTex]] of [[-(R + 12.5), usTex], [+(R + 12.5), vaTex]].entries()) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 15.5, 10), poleMat);
    pole.position.set(fx, 6.8, -24.5); pole.castShadow = true; ROT.add(pole);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe3bd56, roughness: 0.3, metalness: 0.8 }));
    finial.position.set(fx, 14.65, -24.5); ROT.add(finial);
    const flagGeo = new THREE.PlaneGeometry(3.4, 2.0, 14, 6);
    flagGeo.translate(1.7, 0, 0); // pivot at flagpole edge
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.85, side: THREE.DoubleSide }));
    flag.position.set(fx + 0.06, 13.4, -24.5); flag.rotation.y = 0.22; flag.castShadow = true; ROT.add(flag);
    animatedFlags.push({ pos: flagGeo.attributes.position, phase: idx * 1.9 });
  }
  colliders.push({ x: rot.x, z: rot.z, r: R + 0.4, innerR: R - 0.8, kind: 'rotunda' });

  // Reversible interior study: inner wall, gallery, paired column rings, and oculus
  const innerWallMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c1, roughness: .82, side: THREE.BackSide });
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R - .28, R - .28, 18.2, 48, 1, true), innerWallMat); inner.position.y = 6.4; ROT.add(inner);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R - .45, 48), new THREE.MeshStandardMaterial({ color: 0xd6cbb4, roughness: .86 })); floor.rotation.x = -Math.PI / 2; floor.position.y = .22; ROT.add(floor);
  const gallery = new THREE.Mesh(new THREE.TorusGeometry(R - 1.1, .22, 7, 64), WHITE); gallery.rotation.x = Math.PI / 2; gallery.position.y = 11.0; ROT.add(gallery);
  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(R - 1.35, R - 1.35, .32, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xd5cbb8, roughness: .8, side: THREE.DoubleSide })); balcony.position.y = 10.6; ROT.add(balcony);
  const innerDome = new THREE.Mesh(new THREE.SphereGeometry(R - 1.7, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: .72, side: THREE.BackSide })); innerDome.scale.y = .62; innerDome.position.y = 18.6; ROT.add(innerDome);
  const innerOculus = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), new THREE.MeshBasicMaterial({ color: 0xffe2a5, side: THREE.DoubleSide, transparent: true, opacity: .76 })); innerOculus.rotation.x = -Math.PI / 2; innerOculus.position.y = 25.0; ROT.add(innerOculus);
  const interiorColumns = new THREE.InstancedMesh(column(.34, 8.4, true), WHITE, 24), imat = new THREE.Matrix4();
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, ringR = i < 12 ? 7.1 : 10.25, base = i < 12 ? .25 : 10.7; imat.makeTranslation(Math.cos(a) * ringR, base, Math.sin(a) * ringR); interiorColumns.setMatrixAt(i, imat); }
  interiorColumns.castShadow = true; ROT.add(interiorColumns);

  // ---------- Pavilion porticos ----------
  for (const pv of pavs) {
    const p = pv.p; const side = Math.sign((pv.x - rot.x) * px + (pv.z - rot.z) * pz) || 1;
    let best = null;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, ex = p[j] - p[i], ez = p[j + 1] - p[i + 1], L = Math.hypot(ex, ez); if (L < 4) continue;
      const nx = -ez / L, nz = ex / L;
      const facing = -(nx * px + nz * pz) * side;
      if (!best || facing * L > best.score) best = { score: facing * L, mx: (p[i] + p[j]) / 2, mz: (p[i + 1] + p[j + 1]) / 2, nx, nz, L };
    }
    if (!best) continue;
    const yb = terrain.heightAt(best.mx + best.nx * 3, best.mz + best.nz * 3);
    const por = portico({ cols: 4, spacing: Math.min(3.2, (best.L - 2) / 3), colH: 8.4, colR: 0.42, depth: 3.6, z: 0, dir: 1, base: 0, steps: 2, corinthian: /\b(i|iii|v|vii|ix)\b/i.test(pv.name.split(/\s+/)[1] || '') === false });
    por.position.set(best.mx, yb, best.mz); por.rotation.y = Math.atan2(best.nx, best.nz);
    g.add(por);
  }

  const { stadiumInfo } = buildHistoricFronts(g, AV, terrain, world, segments, platforms);

  // ---------- Colonnades along both sides of the Lawn ----------
  if (pavs.length >= 4 && !(AV.roofs && AV.roofs.length >= 5)) {
    for (const side of [1, -1]) {
      const list = pavs.map(pv => ({ pv, s: (pv.x - rot.x) * ax + (pv.z - rot.z) * az, l: (pv.x - rot.x) * px + (pv.z - rot.z) * pz })).filter(o => Math.sign(o.l) === side).sort((a, b) => a.s - b.s);
      if (list.length < 2) continue;
      const lat = Math.min(...list.map(o => Math.abs(o.l))) - 7.5;
      const s0 = list[0].s - 6, s1 = list[list.length - 1].s + 6;
      const pts = [];
      for (let s = s0; s <= s1; s += 3.0) {
        if (list.some(o => Math.abs(o.s - s) < 7.5)) continue;
        pts.push(s);
      }
      g.add(colonnade(pts, lat * side, rot, ax, az, px, pz, terrain));
    }
  }

  // Gentle wind ripple update for North Plaza flags (zero per-frame heap allocations)
  const update = (tAll) => {
    for (let f = 0; f < animatedFlags.length; f++) {
      const { pos, phase } = animatedFlags[f];
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const amp = (x / 3.4) * 0.24;
        const z = Math.sin(x * 2.1 - tAll * 4.2 + phase) * amp + Math.sin(x * 4.3 + y * 1.4 - tAll * 6.5 + phase) * amp * 0.28;
        pos.setZ(i, z);
      }
      pos.needsUpdate = true;
    }
  };

  return { group: g, colliders, segments, platforms, stadiumInfo, update };
}

function buildHistoricFronts(group, AV, terrain, world, segments, platforms) {
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: .72 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8f9093, roughness: .9 });
  const creamStone = new THREE.MeshStandardMaterial({ color: 0xd8cebc, roughness: .85 });
  const slate = new THREE.MeshStandardMaterial({ color: 0x383d46, roughness: .82 });
  const brick = new THREE.MeshStandardMaterial({ color: 0x984a39, roughness: .88 });
  const darkGlass = new THREE.MeshStandardMaterial({ color: 0x2a4560, roughness: .18, metalness: .45, emissive: 0x5c4420, emissiveIntensity: 0.25 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0x5c9684, roughness: .52, metalness: .3 });
  const findRec = re => AV.records?.find(r => re.test(r.name || '') && !r.part);
  let stadiumInfo = null;

  const addPorticoToBuilding = (rec, { cols = 6, colH = 9.5, colR = 0.45, depth = 4.6, steps = 3, corinthian = false, targetX = AV.rot.x, targetZ = AV.rot.z } = {}) => {
    if (!rec) return null;
    const b = obb(rec.p); if (!b) return null;
    const towardX = targetX - b.cx, towardZ = targetZ - b.cz, vx = -b.uz, vz = b.ux;
    const side = Math.sign(towardX * vx + towardZ * vz) || 1;
    const fx = b.cx + vx * side * (b.hw + 0.3), fz = b.cz + vz * side * (b.hw + 0.3), y = terrain.heightAt(fx, fz);
    const spacing = Math.min(3.6, Math.max(2.1, (b.hl * 0.95) / Math.max(1, cols - 1)));
    const porch = portico({ cols, spacing, colH, colR, depth, z: 0, dir: 1, base: 0, steps, corinthian });
    porch.position.set(fx, y, fz); porch.rotation.y = Math.atan2(vx * side, vz * side);
    group.add(porch);
    return b;
  };

  // 1. Old Cabell Hall: 8-column Lawn-facing classical portico + low saucer dome
  const cabell = findRec(/old cabell hall/i);
  if (cabell) {
    const b = addPorticoToBuilding(cabell, { cols: 8, colH: 12.2, colR: 0.56, depth: 6.6, steps: 4 });
    if (b) {
      const cy = terrain.heightAt(b.cx, b.cz) + 13.5;
      const dGeo = new THREE.SphereGeometry(Math.min(10, b.hw * 0.72), 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      dGeo.scale(1, 0.45, 1);
      const saucer = new THREE.Mesh(dGeo, copperMat); saucer.position.set(b.cx, cy, b.cz); saucer.castShadow = true; group.add(saucer);
    }
  }

  // 2. University Chapel: Gothic Revival grey stone bell tower, slate spire, pinnacles, rose window & buttresses
  const chapel = findRec(/university chapel/i);
  if (chapel) {
    const b = obb(chapel.p); if (b) {
      const tx = b.cx + b.ux * (b.hl * 0.45), tz = b.cz + b.uz * (b.hl * 0.45), ty = terrain.heightAt(tx, tz);
      const tower = new THREE.Group(); tower.position.set(tx, ty, tz); tower.rotation.y = Math.atan2(b.uz, b.ux);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 20.5, 5.2), stone); shaft.position.y = 10.25; shaft.castShadow = true; tower.add(shaft);
      const belfryBand = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 5.6), creamStone); belfryBand.position.y = 14.5; tower.add(belfryBand);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.65, 5.7), creamStone); cornice.position.y = 20.4; tower.add(cornice);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.6, 9.5, 4), slate); spire.position.y = 25.4; spire.rotation.y = Math.PI / 4; spire.castShadow = true; tower.add(spire);
      for (const [px2, pz2] of [[-2.4,-2.4],[2.4,-2.4],[2.4,2.4],[-2.4,2.4]]) {
        const pin = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.6, 4), creamStone); pin.position.set(px2, 21.8, pz2); tower.add(pin);
      }
      group.add(tower);
      const rose = new THREE.Mesh(new THREE.CircleGeometry(1.85, 20), new THREE.MeshStandardMaterial({ color: 0x5c4b8a, emissive: 0xd99b4e, emissiveIntensity: 0.45, roughness: 0.3, side: THREE.DoubleSide }));
      const rx = b.cx - b.ux * (b.hl + 0.12), rz = b.cz - b.uz * (b.hl + 0.12);
      rose.position.set(rx, terrain.heightAt(rx, rz) + 8.6, rz); rose.rotation.y = Math.atan2(-b.ux, -b.uz); group.add(rose);
      const vx = -b.uz, vz = b.ux;
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        const s = -b.hl * 0.72 + (b.hl * 1.44) * i / 4;
        const x = b.cx + b.ux * s + vx * side * (b.hw + 0.35), z = b.cz + b.uz * s + vz * side * (b.hw + 0.35);
        const but = new THREE.Mesh(new THREE.BoxGeometry(0.75, 9.2, 1.15), stone);
        but.position.set(x, terrain.heightAt(x, z) + 4.6, z); but.rotation.y = Math.atan2(vx * side, vz * side); but.castShadow = true; group.add(but);
      }
    }
  }

  // 3. Brooks Hall: Second Empire Victorian sandstone cornice & mansard crown
  const brooks = findRec(/brooks hall/i);
  if (brooks) {
    const b = obb(brooks.p); if (b) {
      const by = terrain.heightAt(b.cx, b.cz);
      const mansard = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(b.hl, b.hw) * 0.9, Math.min(b.hl, b.hw) * 1.18, 3.6, 4), slate);
      mansard.position.set(b.cx, by + 13.8, b.cz); mansard.rotation.y = Math.atan2(b.uz, b.ux) + Math.PI / 4; mansard.castShadow = true; group.add(mansard);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(b.hl * 2.04, 0.55, b.hw * 2.04), creamStone);
      belt.position.set(b.cx, by + 11.9, b.cz); belt.rotation.y = Math.atan2(b.uz, b.ux); group.add(belt);
    }
  }

  // 4. Memorial Gymnasium, Clark Hall, Thornton Hall, Newcomb Hall: authentic classical porticos
  addPorticoToBuilding(findRec(/memorial gymnasium/i), { cols: 6, colH: 9.6, colR: 0.48, depth: 4.8, steps: 4, targetX: -390, targetZ: -195 });
  addPorticoToBuilding(findRec(/^clark hall$/i), { cols: 6, colH: 9.8, colR: 0.48, depth: 5.0, steps: 4, corinthian: true });
  addPorticoToBuilding(findRec(/^thornton hall$/i), { cols: 4, colH: 9.2, colR: 0.44, depth: 4.2, steps: 3 });
  addPorticoToBuilding(findRec(/^newcomb hall$/i), { cols: 6, colH: 8.6, colR: 0.42, depth: 4.5, steps: 3 });

  // 5. School of Data Science: signature tall white modern colonnade porch
  const sds = findRec(/school of data science/i);
  if (sds) {
    const b = obb(sds.p); if (b) {
      const vx = -b.uz, vz = b.ux, fx = b.cx + vx * (b.hw + 2.2), fz = b.cz + vz * (b.hw + 2.2), y = terrain.heightAt(fx, fz);
      const porch = new THREE.Group(); porch.position.set(fx, y, fz); porch.rotation.y = Math.atan2(vx, vz);
      const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(b.hl * 1.5, 0.65, 5.2), white); roofSlab.position.set(0, 12.6, 0); roofSlab.castShadow = true; porch.add(roofSlab);
      for (let i = 0; i < 6; i++) {
        const sx = (-0.5 + i / 5) * b.hl * 1.35;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 12.6, 12), white); col.position.set(sx, 6.3, 1.8); col.castShadow = true; porch.add(col);
      }
      group.add(porch);
    }
  }

  // 6. John Paul Jones Arena: sweeping vaulted arena roof + grand glazed atrium entrance
  const jpj = findRec(/john paul jones arena/i);
  if (jpj) {
    const b = obb(jpj.p); if (b) {
      const jy = terrain.heightAt(b.cx, b.cz);
      const vaultGeo = new THREE.CylinderGeometry(b.hw * 0.78, b.hw * 0.78, b.hl * 1.65, 24, 1, false, 0, Math.PI);
      vaultGeo.rotateZ(Math.PI / 2); vaultGeo.scale(1, 0.32, 1);
      const vault = new THREE.Mesh(vaultGeo, TIN); vault.position.set(b.cx, jy + 15.5, b.cz); vault.rotation.y = Math.atan2(b.uz, b.ux); vault.castShadow = true; group.add(vault);
      const atrium = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 14, 24, 1, false, -Math.PI / 2, Math.PI), darkGlass);
      atrium.position.set(b.cx + b.ux * b.hl * 0.78, jy + 7.2, b.cz + b.uz * b.hl * 0.78); atrium.rotation.y = Math.atan2(b.ux, b.uz); group.add(atrium);
    }
  }

  // 7. Aquatic and Fitness Center: curved barrel-vaulted natatorium roof
  const afc = findRec(/aquatic and fitness center/i);
  if (afc) {
    const b = obb(afc.p); if (b) {
      const ay = terrain.heightAt(b.cx, b.cz);
      const archGeo = new THREE.CylinderGeometry(b.hw * 0.65, b.hw * 0.65, b.hl * 1.45, 18, 1, false, 0, Math.PI);
      archGeo.rotateZ(Math.PI / 2); archGeo.scale(1, 0.28, 1);
      const roof = new THREE.Mesh(archGeo, TIN); roof.position.set(b.cx, ay + 9.2, b.cz); roof.rotation.y = Math.atan2(b.uz, b.ux); roof.castShadow = true; group.add(roof);
    }
  }

  // 8. Scott Stadium: instanced horseshoe bowl, brick exterior shell, press box, The Hill + pergola, scoreboard & towers
  if (world && world.areas) {
    const field = world.areas.find(a => a.k === 'pitch' && a.s === 'american_football' && (() => {
      const p = dm(a.p); return Math.hypot(p[0] - SCOTT_STADIUM.cx, p[1] - SCOTT_STADIUM.cz) < 120;
    })());
    if (field) {
      const b = obb(dm(field.p));
      if (b) {
        const sy = terrain.heightAt(b.cx, b.cz);
        const st = new THREE.Group(); st.position.set(b.cx, sy, b.cz);
        const flip = b.uz < 0 ? -1 : 1;
        const fx = b.ux * flip, fz = b.uz * flip;
        const rotY = Math.atan2(fx, fz);
        st.rotation.y = rotY;
        const cosS = Math.cos(rotY), sinS = Math.sin(rotY);
        const stWorld = (lx, lz) => [b.cx + lx * cosS + lz * sinS, b.cz - lx * sinS + lz * cosS];

        const bleacherLight = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.72, metalness: 0.22 });
        const bleacherDark = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.82, metalness: 0.15 });
        const concWall = new THREE.MeshStandardMaterial({ color: 0xb7b3aa, roughness: 0.88 });
        const navyFascia = new THREE.MeshStandardMaterial({ color: 0x1e2c4a, roughness: 0.55 });
        const orangeStripe = new THREE.MeshStandardMaterial({ color: 0xe57200, roughness: 0.5 });
        const stadiumBrick = new THREE.MeshStandardMaterial({ map: redBrickTex(10, 2.2), roughness: 0.88 });
        const hillGrass = new THREE.MeshStandardMaterial({ color: 0x4b873e, roughness: 0.96 });
        const steelMat = new THREE.MeshStandardMaterial({ color: 0x484f58, roughness: 0.5, metalness: 0.65 });
        const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xffe8b0, emissiveIntensity: 0.95 });

        const halfW = b.hw + 5.5;
        const halfL = b.hl + 6.0;
        const sideLen = halfL * 1.92;
        const arcCenterZ = halfL - 6;

        stadiumInfo = { cx: b.cx, cz: b.cz, sy, rotY, halfW, halfL, sideLen, arcCenterZ };

        // Batch repeated geometry into InstancedMesh arrays by material
        const bLightBoxes = [], bDarkBoxes = [], brickBoxes = [], whiteBoxes = [];

        for (const side of [-1, 1]) {
          const fw = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, sideLen), concWall);
          fw.position.set(side * halfW, 1.2, 0); st.add(fw);
          // Lower bowl: 10 stepped silvery-aluminum bleacher tiers
          for (let r = 0; r < 10; r++) {
            const box = { x: side * (halfW + 1.5 + r * 1.85), y: 1.6 + r * 0.92, z: 0, w: 1.9, h: 1.15, d: sideLen };
            (r % 2 === 0 ? bLightBoxes : bDarkBoxes).push(box);
          }
          // Mid-level navy fascia ribbon board
          const midX = side * (halfW + 20.5);
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, sideLen + 2), navyFascia);
          fascia.position.set(midX, 11.4, 0); st.add(fascia);
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.35, sideLen + 2), orangeStripe);
          stripe.position.set(midX, 12.55, 0); st.add(stripe);
          // Upper deck: 9 stepped bleacher tiers
          for (let r = 0; r < 9; r++) {
            const box = { x: side * (halfW + 21.8 + r * 1.95), y: 13.0 + r * 1.18, z: 0, w: 2.0, h: 1.4, d: sideLen };
            (r % 2 === 0 ? bLightBoxes : bDarkBoxes).push(box);
          }
          // Virginia red-brick exterior shell & pilasters
          const extX = side * (halfW + 40.0);
          brickBoxes.push({ x: extX, y: 12.25, z: 0, w: 2.6, h: 24.5, d: sideLen + 4 });
          whiteBoxes.push({ x: extX, y: 24.7, z: 0, w: 3.4, h: 0.9, d: sideLen + 4.8 });
          for (let k = -7; k <= 7; k++) {
            brickBoxes.push({ x: extX, y: 12.1, z: k * (sideLen / 15), w: 3.2, h: 24.2, d: 1.5 });
          }
          // Exterior shell & lower bowl inner wall segment colliders
          const [wx0, wz0] = stWorld(extX, -sideLen / 2 - 2), [wx1, wz1] = stWorld(extX, sideLen / 2 + 2);
          segments.push({ x0: wx0, z0: wz0, x1: wx1, z1: wz1, r: 1.8 });
          const [ix0, iz0] = stWorld(side * (halfW + 1.0), -sideLen / 2), [ix1, iz1] = stWorld(side * (halfW + 1.0), sideLen / 2);
          segments.push({ x0: ix0, z0: iz0, x1: ix1, z1: iz1, r: 1.4 });
        }

        // West Sideline Glass Press Box & President's Suite
        const pressX = -(halfW + 39.2);
        brickBoxes.push({ x: pressX, y: 27.6, z: 0, w: 7.5, h: 6.2, d: sideLen * 0.56 });
        whiteBoxes.push({ x: pressX, y: 30.9, z: 0, w: 8.6, h: 0.7, d: sideLen * 0.58 });
        const pressGlass = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, sideLen * 0.52), darkGlass);
        pressGlass.position.set(pressX + 3.85, 27.6, 0); st.add(pressGlass);

        // Curving South End Zone Horseshoe Bowl (all instanced!)
        const curveSegs = 14;
        for (let i = 0; i < curveSegs; i++) {
          const a0 = (i / curveSegs) * Math.PI, a1 = ((i + 1) / curveSegs) * Math.PI, am = (a0 + a1) * 0.5;
          const ry = Math.PI / 2 - am;
          const segW = ((halfW + 22) * Math.PI / curveSegs) * 1.08;
          for (let r = 0; r < 10; r++) {
            const rad = halfW + 1.5 + r * 1.85;
            (r % 2 === 0 ? bLightBoxes : bDarkBoxes).push({ x: Math.cos(am) * rad, y: 1.6 + r * 0.92, z: arcCenterZ + Math.sin(am) * rad, w: segW, h: 1.15, d: 2.0, ry });
          }
          for (let r = 0; r < 8; r++) {
            const rad = halfW + 21.5 + r * 1.95;
            (r % 2 === 0 ? bLightBoxes : bDarkBoxes).push({ x: Math.cos(am) * rad, y: 13.0 + r * 1.18, z: arcCenterZ + Math.sin(am) * rad, w: segW * 1.35, h: 1.4, d: 2.1, ry });
          }
          const extRad = halfW + 38.0;
          brickBoxes.push({ x: Math.cos(am) * extRad, y: 12.0, z: arcCenterZ + Math.sin(am) * extRad, w: segW * 1.72, h: 24.0, d: 2.6, ry });
          // Curved exterior shell & inner bowl colliders
          const [ex0, ez0] = stWorld(Math.cos(a0) * extRad, arcCenterZ + Math.sin(a0) * extRad);
          const [ex1, ez1] = stWorld(Math.cos(a1) * extRad, arcCenterZ + Math.sin(a1) * extRad);
          segments.push({ x0: ex0, z0: ez0, x1: ex1, z1: ez1, r: 1.8 });
          const inRad = halfW + 1.2;
          const [ix0, iz0] = stWorld(Math.cos(a0) * inRad, arcCenterZ + Math.sin(a0) * inRad);
          const [ix1, iz1] = stWorld(Math.cos(a1) * inRad, arcCenterZ + Math.sin(a1) * inRad);
          segments.push({ x0: ix0, z0: iz0, x1: ix1, z1: iz1, r: 1.4 });
        }

        // South End Zone Hoo Vision Scoreboard
        const sbZ = arcCenterZ + halfW + 26;
        brickBoxes.push({ x: 0, y: 26.5, z: sbZ, w: 34, h: 16.5, d: 2.8 });
        whiteBoxes.push({ x: 0, y: 35.1, z: sbZ, w: 35.6, h: 1.1, d: 3.4 });
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(30.5, 13.2), new THREE.MeshBasicMaterial({ map: makeScoreboardTex() }));
        screen.position.set(0, 26.5, sbZ - 1.46); screen.rotation.y = Math.PI; st.add(screen);

        // North End Zone: Grassy Hill ("The Hill") + Instanced White Jeffersonian Pergola Colonnade
        for (let r = 0; r < 7; r++) {
          const hz = -(halfL + 4 + r * 3.8);
          const hy = 0.6 + r * 0.95;
          const berm = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.88, 1.4 + r * 1.2, 4.4), hillGrass);
          berm.position.set(0, hy * 0.5, hz); berm.receiveShadow = true; st.add(berm);
        }
        const pergZ = -(halfL + 30), pergY = 7.4;
        whiteBoxes.push({ x: 0, y: pergY + 4.4, z: pergZ, w: halfW * 1.85, h: 0.75, d: 4.2 });
        for (let k = -18; k <= 18; k++) {
          whiteBoxes.push({ x: k * (halfW * 1.8 / 36), y: pergY + 4.95, z: pergZ, w: 0.26, h: 0.36, d: 5.2 });
        }
        const pergCols = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.36, 4.4, 10), white, 17);
        const pm = new THREE.Matrix4();
        for (let k = -8; k <= 8; k++) {
          pm.makeTranslation(k * (halfW * 1.72 / 16), pergY + 2.2, pergZ);
          pergCols.setMatrixAt(k + 8, pm);
        }
        pergCols.castShadow = true; st.add(pergCols);

        // Add instanced stadium batches
        const blMesh = makeInstancedBoxes(bLightBoxes, bleacherLight, true, true); if (blMesh) st.add(blMesh);
        const bdMesh = makeInstancedBoxes(bDarkBoxes, bleacherDark, true, true); if (bdMesh) st.add(bdMesh);
        const brMesh = makeInstancedBoxes(brickBoxes, stadiumBrick, true, true); if (brMesh) st.add(brMesh);
        const whMesh = makeInstancedBoxes(whiteBoxes, white, true, true); if (whMesh) st.add(whMesh);

        // 4 Tall Slender Steel-Lattice Floodlight Towers
        for (const sx2 of [-1, 1]) for (const sz2 of [-0.62, 0.58]) {
          const tx = sx2 * (halfW + 39.5), tz = sz2 * halfL;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.78, 48, 8), steelMat);
          pole.position.set(tx, 24, tz); st.add(pole);
          const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.2, 8.2), steelMat);
          frame.position.set(tx, 49.5, tz); st.add(frame);
          const bank = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 7.4), lampMat);
          bank.position.set(tx - sx2 * 0.58, 49.5, tz); st.add(bank);
        }
        group.add(st);
      }
    }
  }

  // 9. McIntire Amphitheatre: instanced tiered stone benches & rear arcade + full colliders + walkable stage/bowl platform
  const amph = findRec(/mcintire amphitheatre/i);
  if (amph) {
    const b = obb(amph.p);
    if (b) {
      const ay = terrain.heightAt(b.cx, b.cz);
      const amp = new THREE.Group();
      amp.position.set(b.cx, ay, b.cz);
      const vx = -b.uz, vz = b.ux;
      const toGarrett = (-188.6 - b.cx) * vx + (188.8 - b.cz) * vz;
      const sgn = toGarrett >= 0 ? 1 : -1;
      const rotY = Math.atan2(vx * sgn, vz * sgn);
      amp.rotation.y = rotY;
      const cosA = Math.cos(rotY), sinA = Math.sin(rotY);
      const ampWorld = (lx, lz) => [b.cx + lx * cosA + lz * sinA, b.cz - lx * sinA + lz * cosA];

      const ampStone = new THREE.MeshStandardMaterial({ color: 0xebe6da, roughness: 0.72 });
      const ampBench = new THREE.MeshStandardMaterial({ color: 0xd9d1c2, roughness: 0.82 });
      const ampDark = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.85 });
      const ampGrass = new THREE.MeshStandardMaterial({ color: 0x4d8c3e, roughness: 0.96 });
      const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.5, metalness: 0.6 });

      const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(40, 1.2, 9.5), ampStone);
      stageDeck.position.set(0, 0.6, 0); stageDeck.receiveShadow = true; amp.add(stageDeck);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 6.2, 1.4), ampStone);
      backWall.position.set(0, 4.1, -3.6); backWall.castShadow = true; amp.add(backWall);
      for (let k = 0; k < 5; k++) {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.4, 0.25), ampDark);
        bay.position.set(-9.6 + k * 4.8, 3.6, -2.85); amp.add(bay);
      }
      const centerBeam = new THREE.Mesh(new THREE.BoxGeometry(27, 1.1, 8.2), ampStone);
      centerBeam.position.set(0, 7.6, -0.4); centerBeam.castShadow = true; amp.add(centerBeam);
      const stageCols = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.38, 6.0, 12), ampStone, 6);
      const sm = new THREE.Matrix4();
      for (let k = 0; k < 6; k++) { sm.makeTranslation(-11.5 + k * 4.6, 4.1, 2.8); stageCols.setMatrixAt(k, sm); }
      stageCols.castShadow = true; amp.add(stageCols);

      for (const side of [-1, 1]) {
        const wx = side * 16.8;
        const wingBox = new THREE.Mesh(new THREE.BoxGeometry(8.2, 7.2, 9.2), ampStone);
        wingBox.position.set(wx, 4.2, 0.4); wingBox.castShadow = true; amp.add(wingBox);
        const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.65, 9.8), ampStone);
        wingRoof.position.set(wx, 8.0, 0.4); amp.add(wingRoof);
        for (let k = -1; k <= 1; k++) {
          const openBay = new THREE.Mesh(new THREE.BoxGeometry(1.7, 4.6, 0.35), ampDark);
          openBay.position.set(wx + k * 2.4, 3.7, 4.95); amp.add(openBay);
        }
        // Wing box colliders
        const [wx0, wz0] = ampWorld(wx - 4.1, -4.2), [wx1, wz1] = ampWorld(wx + 4.1, -4.2);
        const [wx2, wz2] = ampWorld(wx + 4.1, 5.0), [wx3, wz3] = ampWorld(wx - 4.1, 5.0);
        segments.push({ x0: wx0, z0: wz0, x1: wx1, z1: wz1, r: 0.4 });
        segments.push({ x0: wx1, z0: wz1, x1: wx2, z1: wz2, r: 0.4 });
        segments.push({ x0: wx2, z0: wz2, x1: wx3, z1: wz3, r: 0.4 });
        segments.push({ x0: wx3, z0: wz3, x1: wx0, z1: wz0, r: 0.4 });
      }
      // Stage back wall collider
      {
        const [bx0, bz0] = ampWorld(-13, -3.6), [bx1, bz1] = ampWorld(13, -3.6);
        segments.push({ x0: bx0, z0: bz0, x1: bx1, z1: bz1, r: 0.9 });
      }

      // Semicircular green lawn bowl
      const bowlZ = 5.5;
      const lawnDisc = new THREE.Mesh(new THREE.CircleGeometry(18.5, 36, 0, Math.PI), ampGrass);
      lawnDisc.rotation.x = -Math.PI / 2; lawnDisc.position.set(0, 0.14, bowlZ); lawnDisc.receiveShadow = true; amp.add(lawnDisc);

      // 7 Curved Tiered Cream-Stone Amphitheatre Seating Benches — instanced into 2 draw calls!
      const benchStoneBoxes = [], benchAltBoxes = [];
      const segs = 24;
      for (let tier = 0; tier < 7; tier++) {
        const r = 18.6 + tier * 1.45;
        const h = 0.55 + tier * 0.42;
        for (let i = 0; i < segs; i++) {
          if (i === 2 || i === 7 || i === 12 || i === 17 || i === 22) continue;
          const a0 = (i / segs) * Math.PI, a1 = ((i + 1) / segs) * Math.PI, am = (a0 + a1) * 0.5;
          const len = (r * Math.PI / segs) * 1.04;
          (tier % 2 === 0 ? benchStoneBoxes : benchAltBoxes).push({
            x: Math.cos(am) * r, y: h * 0.5, z: bowlZ + Math.sin(am) * r, w: len, h, d: 1.25, ry: Math.PI / 2 - am
          });
        }
      }
      const bsMesh = makeInstancedBoxes(benchStoneBoxes, ampStone, true, true); if (bsMesh) amp.add(bsMesh);
      const baMesh = makeInstancedBoxes(benchAltBoxes, ampBench, true, true); if (baMesh) amp.add(baMesh);

      for (let i = 0; i <= 6; i++) {
        const a = 0.15 + (i / 6) * (Math.PI - 0.3), rr = 29.2;
        const lx = Math.cos(a) * rr, lz = bowlZ + Math.sin(a) * rr;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.8, 8), lampPostMat);
        post.position.set(lx, 4.9, lz); amp.add(post);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffd78a, emissiveIntensity: 0.6 }));
        globe.position.set(lx, 6.9, lz); amp.add(globe);
      }

      // Elevated white-colonnaded rear walkway arcade behind the stage (23 columns instanced!)
      const arcZ = -10.5;
      const arcBase = new THREE.Mesh(new THREE.BoxGeometry(56, 3.6, 5.2), brick);
      arcBase.position.set(0, 1.8, arcZ); arcBase.castShadow = true; amp.add(arcBase);
      const arcRoof = new THREE.Mesh(new THREE.BoxGeometry(57, 0.75, 5.8), ampStone);
      arcRoof.position.set(0, 7.8, arcZ); arcRoof.castShadow = true; amp.add(arcRoof);
      const arcColBoxes = [];
      for (let k = -11; k <= 11; k++) arcColBoxes.push({ x: k * 2.45, y: 5.6, z: arcZ + 2.3, w: 0.45, h: 3.9, d: 0.45 });
      const acMesh = makeInstancedBoxes(arcColBoxes, ampStone, true, true); if (acMesh) amp.add(acMesh);
      // Rear arcade collider
      {
        const [ax0, az0] = ampWorld(-28, arcZ), [ax1, az1] = ampWorld(28, arcZ);
        segments.push({ x0: ax0, z0: az0, x1: ax1, z1: az1, r: 2.7 });
      }
      // Walkable McIntire Amphitheatre stage deck & tiered bowl platform
      platforms.push({
        heightAt(wx, wz) {
          const dx = wx - b.cx, dz = wz - b.cz;
          const lx = dx * cosA - dz * sinA;
          const lz = dx * sinA + dz * cosA;
          if (Math.abs(lx) <= 13.0 && lz >= -2.9 && lz <= 4.75) return ay + 1.2;
          if (lz >= bowlZ) {
            const rad = Math.hypot(lx, lz - bowlZ);
            if (rad <= 18.4) return ay + 0.14;
            if (rad > 18.4 && rad <= 28.8) {
              const tier = Math.min(6, Math.floor((rad - 18.4) / 1.45));
              return ay + 0.55 + tier * 0.42;
            }
          }
          return -Infinity;
        }
      });
      group.add(amp);
    }
  }

  // 10. UVA Medical Center (University Hospital): seafoam-green rooftop mechanical penthouses & rooftop helipad
  const hospMat = new THREE.MeshStandardMaterial({ color: 0x6ea396, roughness: 0.62, metalness: 0.18 });
  const helipadMat = new THREE.MeshBasicMaterial({ map: makeHelipadTex() });
  const hospitalRecs = (AV.records || []).filter(r => r.name && !r.part && /university hospital|uva health|medical center|battle building|pinn hall/i.test(r.name));
  let helipadDone = false;
  for (const hr of hospitalRecs) {
    const b = obb(hr.p); if (!b || hr.area < 400) continue;
    const hy = hr.top || (terrain.heightAt(b.cx, b.cz) + 22);
    const pent = new THREE.Mesh(new THREE.BoxGeometry(b.hl * 1.1, 3.2, b.hw * 0.72), hospMat);
    pent.position.set(b.cx, hy + 1.5, b.cz); pent.rotation.y = Math.atan2(b.uz, b.ux); pent.castShadow = true; group.add(pent);
    if (!helipadDone && /university hospital|medical center/i.test(hr.name)) {
      helipadDone = true;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.8, 0.55, 24), new THREE.MeshStandardMaterial({ color: 0x5c636b, roughness: 0.85 }));
      pad.position.set(b.cx + b.ux * b.hl * 0.35, hy + 3.4, b.cz + b.uz * b.hl * 0.35); group.add(pad);
      const padTop = new THREE.Mesh(new THREE.CircleGeometry(7.2, 24), helipadMat);
      padTop.rotation.x = -Math.PI / 2; padTop.position.set(pad.position.x, pad.position.y + 0.31, pad.position.z); group.add(padTop);
    }
  }

  // 11. Alderman Road / First-Year Residence Halls: instanced crisp white entrance pergolas
  const dormRecs = (AV.records || []).filter(r => r.name && !r.part && /gibbons|kellogg|balz|dobie|watson|webb|lile|maupin|tuttle|dunnington|woody|cauthen|gooch|dillard|hereford|runk|bonnycastle|hancock|metcalf|lefevre|echols|humphreys/i.test(r.name));
  const dormPergBoxes = [];
  for (const dr of dormRecs) {
    const b = obb(dr.p); if (!b || dr.area < 250) continue;
    const vx = -b.uz, vz = b.ux;
    const px2 = b.cx + vx * (b.hw + 1.4), pz2 = b.cz + vz * (b.hw + 1.4), py2 = terrain.heightAt(px2, pz2);
    const ry = Math.atan2(vx, vz), c = Math.cos(ry), s = Math.sin(ry);
    const pw = Math.min(14, b.hl * 1.15);
    dormPergBoxes.push({ x: px2, y: py2 + 3.6, z: pz2, w: pw, h: 0.42, d: 3.2, ry });
    for (let k = -3; k <= 3; k++) {
      const lx = k * (pw / 6.5), lz = 1.3;
      dormPergBoxes.push({ x: px2 + lx * c + lz * s, y: py2 + 1.8, z: pz2 - lx * s + lz * c, w: 0.28, h: 3.6, d: 0.28, ry });
    }
  }
  const dpMesh = makeInstancedBoxes(dormPergBoxes, white, true, true);
  if (dpMesh) group.add(dpMesh);

  // 12. Contemplative Commons (403 Emmet St S, next to Dell Pond):
  //     55,000 sq ft 4-story U-shaped biophilic building (Aidlin Darling Design / VMDO, Sept 2024)
  //     with fieldstone plinth walls, glulam timber colonnade, glazed curtain walls,
  //     vertical bronze/aluminum brise-soleils, green roof, Dell reflecting courtyard,
  //     and accessible elevated 3rd-floor pedestrian bridge.
  const ccRec = findRec(/contemplative commons/i);
  {
    const cx = ccRec ? ccRec.x : -478.5;
    const cz = ccRec ? ccRec.z : 15.6;
    const cy = terrain.heightAt(cx, cz);
    const cc = new THREE.Group();
    cc.name = 'contemplative-commons';
    cc.position.set(cx, cy, cz);
    // Align with OSM north edge (-499.5, -23.0) -> (-435.2, 3.2): dx=64.3, dz=26.2
    const rotY = -Math.atan2(26.2, 64.3);
    cc.rotation.y = rotY;
    const cosC = Math.cos(rotY), sinC = Math.sin(rotY);
    const ccWorld = (lx, lz) => [cx + lx * cosC + lz * sinC, cz - lx * sinC + lz * cosC];

    const fieldstone = new THREE.MeshStandardMaterial({ color: 0x8f887d, roughness: 0.94 });
    const glulam = new THREE.MeshStandardMaterial({ color: 0xa47448, roughness: 0.72, metalness: 0.05 });
    const warmWood = new THREE.MeshStandardMaterial({ color: 0xbf9160, roughness: 0.68 });
    const bronze = new THREE.MeshStandardMaterial({ color: 0x4f4338, roughness: 0.45, metalness: 0.62 });
    const ccGlass = new THREE.MeshStandardMaterial({ color: 0x7ea2b8, roughness: 0.14, metalness: 0.55, emissive: 0xffd28a, emissiveIntensity: 0.18, transparent: true, opacity: 0.88 });
    const roofGreen = new THREE.MeshStandardMaterial({ color: 0x5c7c48, roughness: 0.95 });
    const deckSlate = new THREE.MeshStandardMaterial({ color: 0x585d63, roughness: 0.78 });
    const poolMat = new THREE.MeshStandardMaterial({ color: 0x3b6e88, roughness: 0.12, metalness: 0.45 });

    const addWing = (wx, wz, w, d, h, hasColonnadeZ = 0) => {
      // Fieldstone lower plinth (first floor)
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 4.4, d), fieldstone);
      base.position.set(wx, 2.2, wz); base.castShadow = true; base.receiveShadow = true; cc.add(base);
      // Glazed upper 3 floors (recessed behind timber frame)
      const glassCore = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, h - 4.4, d - 0.8), ccGlass);
      glassCore.position.set(wx, 4.4 + (h - 4.4) * 0.5, wz); glassCore.receiveShadow = true; cc.add(glassCore);
      // Exposed mass-timber floor slab edges & roof overhang fascia
      for (const fy of [4.4, 8.4, 12.4, h]) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, fy === h ? 0.65 : 0.36, d + 1.1), fy === h ? bronze : warmWood);
        slab.position.set(wx, fy, wz); slab.castShadow = true; cc.add(slab);
      }
      // Planted biophilic green roof terrace
      const gRoof = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.28, d - 0.6), roofGreen);
      gRoof.position.set(wx, h + 0.44, wz); gRoof.receiveShadow = true; cc.add(gRoof);
      // Clerestory skylight monitor
      const sky = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.95, d * 0.34), ccGlass);
      sky.position.set(wx, h + 0.85, wz); cc.add(sky);
      const skyCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.18, d * 0.38), bronze);
      skyCap.position.set(wx, h + 1.38, wz); cc.add(skyCap);
      // Vertical bronze/aluminum brise-soleil shading fins along outer/long facades
      const fins = [];
      const finSpacing = 1.65;
      const count = Math.floor((w - 1.6) / finSpacing);
      for (let i = 0; i <= count; i++) {
        const fx = wx - (w - 1.6) * 0.5 + i * finSpacing;
        for (const s of [-1, 1]) {
          fins.push({ x: fx, y: 4.4 + (h - 4.4) * 0.5, z: wz + s * (d * 0.5 + 0.25), w: 0.12, h: h - 4.6, d: 0.55 });
        }
      }
      const finMesh = makeInstancedBoxes(fins, bronze, true, false);
      if (finMesh) cc.add(finMesh);
      // Exterior glulam colonnade columns along courtyard/front edge
      if (hasColonnadeZ !== 0) {
        const cols = [];
        const cCount = Math.max(4, Math.floor(w / 5.2));
        for (let i = 0; i <= cCount; i++) {
          const fx = wx - (w * 0.5 - 1.2) + i * ((w - 2.4) / cCount);
          cols.push({ x: fx, y: h * 0.5, z: wz + hasColonnadeZ * (d * 0.5 + 0.72), w: 0.36, h, d: 0.36 });
        }
        const colMesh = makeInstancedBoxes(cols, glulam, true, true);
        if (colMesh) cc.add(colMesh);
      }
      // Segment colliders for solid wing walls
      const [p0x, p0z] = ccWorld(wx - w * 0.5, wz - d * 0.5);
      const [p1x, p1z] = ccWorld(wx + w * 0.5, wz - d * 0.5);
      const [p2x, p2z] = ccWorld(wx + w * 0.5, wz + d * 0.5);
      const [p3x, p3z] = ccWorld(wx - w * 0.5, wz + d * 0.5);
      segments.push({ x0: p0x, z0: p0z, x1: p1x, z1: p1z, r: 0.6 });
      segments.push({ x0: p1x, z0: p1z, x1: p2x, z1: p2z, r: 0.6 });
      segments.push({ x0: p2x, z0: p2z, x1: p3x, z1: p3z, r: 0.6 });
      segments.push({ x0: p3x, z0: p3z, x1: p0x, z1: p0z, r: 0.6 });
    };

    // Main north bar (66 m × 14 m, 16.4 m / 4 stories)
    addWing(0, -10.5, 66, 14, 16.4, 1);
    // East wing extending south toward Dell pond (16 m × 24 m, 16.4 m)
    addWing(25, 8.5, 16, 24, 16.4, -1);
    // West wing extending south toward Dell pond (16 m × 22 m, 15.2 m)
    addWing(-25, 7.5, 16, 22, 15.2, 1);

    // Central courtyard slate plaza & reflecting water basin overlooking the Dell
    const patio = new THREE.Mesh(new THREE.BoxGeometry(34, 0.35, 22), deckSlate);
    patio.position.set(0, 0.18, 7.5); patio.receiveShadow = true; cc.add(patio);
    const poolFrame = new THREE.Mesh(new THREE.BoxGeometry(20, 0.42, 8.5), fieldstone);
    poolFrame.position.set(0, 0.36, 11.2); cc.add(poolFrame);
    const poolWater = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.12, 7.3), poolMat);
    poolWater.position.set(0, 0.56, 11.2); cc.add(poolWater);

    // Elevated 3rd-floor accessible pedestrian bridge projecting out of the east wing
    const brY = 8.4;
    const brDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.52, 3.6), glulam);
    brDeck.position.set(42, brY, 4.0); brDeck.castShadow = true; cc.add(brDeck);
    for (const s of [-1.72, 1.72]) {
      const brRail = new THREE.Mesh(new THREE.BoxGeometry(22, 1.05, 0.12), ccGlass);
      brRail.position.set(42, brY + 0.78, 4.0 + s); cc.add(brRail);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(22, 0.12, 0.16), bronze);
      topRail.position.set(42, brY + 1.32, 4.0 + s); cc.add(topRail);
    }
    for (const px of [37, 48]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, brY + 0.5, 8), bronze);
      pier.position.set(px, (brY - 0.5) * 0.5, 4.0); pier.castShadow = true; cc.add(pier);
    }

    group.add(cc);
  }

  return { stadiumInfo };
}

// A classical portico: platform + steps, columns, entablature, pediment. Local +z points out from the building.
function portico({ cols, spacing, colH, colR, depth, z, dir, base = 0, steps = 3, corinthian = false }) {
  const P = new THREE.Group();
  const W = (cols - 1) * spacing + colR * 4;
  const zc = z + dir * depth / 2;
  const plat = new THREE.Mesh(new THREE.BoxGeometry(W + 1, 1.2, depth + 1), WHITE); plat.position.set(0, base + 0.2, zc); P.add(plat);
  for (let k = 0; k < steps; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(W - 1, 0.18, 0.4), WHITE); st.position.set(0, base + 0.7 - (k + 1) * 0.18, z + dir * (depth + 0.5 + k * 0.4)); P.add(st); }
  const colG = column(colR, colH, corinthian);
  const yb = base + 0.8;
  for (let i = 0; i < cols; i++) {
    const x = -((cols - 1) * spacing) / 2 + i * spacing;
    const c = new THREE.Mesh(colG, WHITE); c.position.set(x, yb, z + dir * (depth - colR - 0.2)); c.castShadow = true; P.add(c);
    if (i === 0 || i === cols - 1) { const c2 = c.clone(); c2.position.z = z + dir * (colR + 0.6); P.add(c2); }
  }
  const ent = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 1.4, depth + 0.6), WHITE); ent.position.set(0, yb + colH + 0.7, zc); ent.castShadow = true; P.add(ent);
  const ph = W * 0.18, shape = new THREE.Shape(); shape.moveTo(-W / 2 - .4, 0); shape.lineTo(W / 2 + .4, 0); shape.lineTo(0, ph); shape.closePath();
  const pg = new THREE.ExtrudeGeometry(shape, { depth: depth + 0.6, bevelEnabled: false }); pg.translate(0, 0, -(depth + 0.6) / 2);
  const ped = new THREE.Mesh(pg, WHITE); ped.position.set(0, yb + colH + 1.4, zc); ped.castShadow = true; P.add(ped);
  const rs = new THREE.Shape(); rs.moveTo(-W / 2 - .55, 0); rs.lineTo(W / 2 + .55, 0); rs.lineTo(0, ph + .15); rs.closePath();
  const rg = new THREE.ExtrudeGeometry(rs, { depth: depth + 0.2, bevelEnabled: false }); rg.translate(0, 0.08, -(depth + 0.2) / 2 - .05);
  const roof = new THREE.Mesh(rg, TIN); roof.position.copy(ped.position); roof.scale.set(1, 1.02, 0.98); P.add(roof);
  P.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return P;
}
const colCache = {};
function column(r, h, cor) {
  const key = r + ':' + h + ':' + cor; if (colCache[key]) return colCache[key];
  const parts = [];
  const base = new THREE.CylinderGeometry(r * 1.35, r * 1.45, 0.35, 16); base.translate(0, 0.18, 0); parts.push(base);
  const plinth = new THREE.BoxGeometry(r * 3, 0.25, r * 3); plinth.translate(0, 0.0, 0); parts.push(plinth);
  const shaft = new THREE.CylinderGeometry(r * 0.86, r, h - 1.3, 20, 4); shaft.translate(0, (h - 1.3) / 2 + 0.35, 0);
  const sp = shaft.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i) / h; const k = 1 + Math.sin(y * Math.PI) * 0.04; sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); }
  parts.push(shaft);
  if (cor) {
    const bell = new THREE.CylinderGeometry(r * 1.25, r * 0.88, 0.95, 16, 2); bell.translate(0, h - 0.47, 0); parts.push(bell);
    for (let k = 0; k < 8; k++) { const lf = new THREE.SphereGeometry(r * 0.32, 6, 4); const a = k / 8 * Math.PI * 2; lf.scale(1, 1.6, .6); lf.translate(Math.cos(a) * r * 0.95, h - 0.7, Math.sin(a) * r * 0.95); parts.push(lf); }
    const ab = new THREE.BoxGeometry(r * 2.9, 0.25, r * 2.9); ab.translate(0, h - 0.05, 0); parts.push(ab);
  } else {
    const ech = new THREE.CylinderGeometry(r * 1.25, r * 0.88, 0.35, 16); ech.translate(0, h - 0.6, 0); parts.push(ech);
    const ab = new THREE.BoxGeometry(r * 2.7, 0.35, r * 2.7); ab.translate(0, h - 0.25, 0); parts.push(ab);
  }
  return (colCache[key] = BGU.mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p)));
}
function balustrade(len, h) {
  const grp = new THREE.Group(); const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.15, 0.4), WHITE); rail.position.y = h; grp.add(rail);
  const bot = rail.clone(); bot.position.y = 0.05; grp.add(bot);
  const n = Math.floor(len / 0.32), bg = new THREE.CylinderGeometry(0.07, 0.1, h - 0.1, 6);
  const im = new THREE.InstancedMesh(bg, WHITE, n); const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { m.makeTranslation(-len / 2 + 0.16 + i * 0.32, h / 2, 0); im.setMatrixAt(i, m); }
  grp.add(im); return grp;
}
// Lawn colonnade: Tuscan columns, an entablature beam, a walkable roof deck and the white "Chinese" lattice railing above
function colonnade(ss, lat, rot, ax, az, px, pz, terrain) {
  const G = new THREE.Group();
  if (!ss.length) return G;
  const colG = column(0.3, 3.7, false);
  const cols = new THREE.InstancedMesh(colG, WHITE, ss.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(ax, az));
  const roof = new Acc(), rail = new Acc(), rooms = new Acc();
  const yAt = s => terrain.heightAt(rot.x + ax * s + px * lat, rot.z + az * s + pz * lat);
  ss.forEach((s, i) => { const x = rot.x + ax * s + px * lat, z = rot.z + az * s + pz * lat, y = yAt(s); m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); cols.setMatrixAt(i, m); });
  cols.castShadow = true; G.add(cols);
  const sgn = Math.sign(lat), back = lat + sgn * 3.2, roomBack = lat + sgn * 8.5;
  const P = (s, l, y) => [rot.x + ax * s + px * l, y, rot.z + az * s + pz * l];
  for (let i = 0; i < ss.length - 1; i++) {
    const a = ss[i], b = ss[i + 1]; if (b - a > 3.5) continue;
    const ya = yAt(a), yb = yAt(b), ta = ya + 3.7, tb = yb + 3.7;
    roof.quad(P(a, lat - sgn * .4, ta), P(b, lat - sgn * .4, tb), P(b, lat - sgn * .4, tb + .6), P(a, lat - sgn * .4, ta + .6));
    roof.up(P(a, lat - sgn * .4, ta + .6), P(b, lat - sgn * .4, tb + .6), P(b, back, tb + .6)); roof.up(P(a, lat - sgn * .4, ta + .6), P(b, back, tb + .6), P(a, back, ta + .6));
    roof.quad(P(b, lat - sgn * .4, ta), P(a, lat - sgn * .4, ta), P(a, back, ta), P(b, back, tb));
    const rh = 1.0, y1a = ta + .6, y1b = tb + .6;
    rail.quad(P(a, lat - sgn * .35, y1a + rh), P(b, lat - sgn * .35, y1b + rh), P(b, lat - sgn * .35, y1b + rh + .1), P(a, lat - sgn * .35, y1a + rh + .1));
    for (let k = 0; k < 3; k++) {
      const s0 = a + (b - a) * k / 3, s1 = a + (b - a) * (k + 1) / 3, yy0 = ya + (yb - ya) * k / 3 + 4.3, yy1 = ya + (yb - ya) * (k + 1) / 3 + 4.3;
      const L = lat - sgn * .35, w = 0.05;
      rail.quad(P(s0, L, yy0), P(s0 + w, L, yy0), P(s1 + w, L, yy1 + rh), P(s1, L, yy1 + rh));
      rail.quad(P(s1, L, yy1), P(s1 + w, L, yy1), P(s0 + w, L, yy0 + rh), P(s0, L, yy0 + rh));
      rail.quad(P(s0, L, yy0), P(s0 + .08, L, yy0), P(s0 + .08, L, yy0 + rh), P(s0, L, yy0 + rh));
    }
    const fy = Math.min(ya, yb) - 1;
    rooms.quad(P(a, back, fy), P(b, back, fy), P(b, back, tb + .6), P(a, back, ta + .6), [0, 0], [(b - a) / 6.8, 0], [(b - a) / 6.8, (tb + .6 - fy) / 7.2], [0, (ta + .6 - fy) / 7.2]);
    rooms.up(P(a, back, ta + .6), P(b, back, tb + .6), P(b, roomBack, tb + .6)); rooms.up(P(a, back, ta + .6), P(b, roomBack, tb + .6), P(a, roomBack, ta + .6));
  }
  const add = (acc, mat) => { if (acc.empty) return; const mm = new THREE.Mesh(acc.geometry(), mat); mm.castShadow = true; mm.receiveShadow = true; G.add(mm); };
  add(roof, new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: .7, side: THREE.DoubleSide }));
  add(rail, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6, side: THREE.DoubleSide }));
  const rf = facade('jeff'); add(rooms, new THREE.MeshStandardMaterial({ map: rf.map, emissiveMap: rf.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: .9, side: THREE.DoubleSide }));
  return G;
}

// Statue on a pedestal (stylized: a seated or standing figure in bronze)
export function statue(x, z, terrain, { seated = false, h = 2.4, facing = 0 } = {}) {
  const G = new THREE.Group(); const y = terrain.heightAt(x, z);
  const ped = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 1.8), WHITE); ped.position.y = 1.1; G.add(ped);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 2.1), WHITE); cap.position.y = 2.3; G.add(cap);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, seated ? h * .45 : h * .6, 10), BRONZE); body.position.y = 2.45 + (seated ? h * .3 : h * .3); G.add(body);
  if (seated) { const lap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 1), BRONZE); lap.position.set(0, 2.45 + h * .12, 0.25); G.add(lap); }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), BRONZE); head.position.y = 2.45 + (seated ? h * .62 : h * .72); G.add(head);
  G.position.set(x, y, z); G.rotation.y = facing; G.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return G;
}

// garden walls in the Academical Village are serpentine
export function serpentineTester(AV) {
  if (!AV) return () => false;
  const { rot, ax, az } = AV, px = -az, pz = ax;
  return (w, pts) => {
    if (w.n && /serpentine/i.test(w.n)) return true;
    if (w.w && /serpentine/i.test(w.w)) return true;
    if (w.k !== 'wall') return false;
    const [cx, cz] = centroid(pts); const s = (cx - rot.x) * ax + (cz - rot.z) * az, l = (cx - rot.x) * px + (cz - rot.z) * pz;
    return s > -10 && s < 330 && Math.abs(l) > 40 && Math.abs(l) < 140;
  };
}

function makeRotundaClockTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1d22'; g.beginPath(); g.arc(128, 128, 122, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f2efe8'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 114, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#f5f2eb';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.lineWidth = i % 3 === 0 ? 7 : 4.5;
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
    g.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104);
    g.stroke();
  }
  g.lineCap = 'round'; g.strokeStyle = '#ffffff';
  g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 - 44, 128 - 26); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 56, 128 - 38); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 128, 7, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeUSFlagTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 144;
  const g = c.getContext('2d');
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 === 0 ? '#b22234' : '#ffffff'; g.fillRect(0, i * (144 / 13), 256, 144 / 13 + 1); }
  g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 108, 78);
  g.fillStyle = '#ffffff';
  for (let r = 0; r < 5; r++) for (let k = 0; k < 6; k++) g.fillRect(10 + k * 16 + (r % 2) * 8, 8 + r * 14, 4, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeVAFlagTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = '#002868'; g.fillRect(0, 0, 256, 144);
  g.fillStyle = '#f8f5ec'; g.beginPath(); g.arc(128, 72, 44, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d4a638'; g.lineWidth = 5; g.beginPath(); g.arc(128, 72, 38, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#2d5a3c'; g.beginPath(); g.arc(128, 72, 22, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeHelipadTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4f565e'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#f2f4f7'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 106, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#d62828'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 86, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffffff'; g.font = '900 120px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 134);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeScoreboardTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 224;
  const g = c.getContext('2d');
  g.fillStyle = '#121c30'; g.fillRect(0, 0, 512, 224);
  g.fillStyle = '#e57200'; g.fillRect(0, 0, 512, 10); g.fillRect(0, 214, 512, 10);
  g.fillStyle = '#f4f1ea'; g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center';
  g.fillText('SCOTT STADIUM', 256, 54);
  g.fillStyle = '#e57200'; g.font = 'bold 20px sans-serif';
  g.fillText('CHARLOTTESVILLE  •  VIRGINIA', 256, 84);
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.strokeRect(36, 104, 440, 88);
  g.fillStyle = '#9bb2d4'; g.font = 'bold 18px monospace';
  g.fillText('HOME', 110, 132); g.fillText('CLOCK', 256, 132); g.fillText('GUEST', 402, 132);
  g.fillStyle = '#ffffff'; g.font = 'bold 36px monospace';
  g.fillText('24', 110, 174); g.fillStyle = '#ffb84d'; g.fillText('12:00', 256, 174); g.fillStyle = '#ffffff'; g.fillText('14', 402, 174);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
