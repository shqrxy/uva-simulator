// VERVE Charlottesville (100 Stadium Road / Jefferson Park Avenue)
// Active topped-out construction state (December 2026): three 12-story towers (A, B, C) around
// a central amenity podium, yellow DensGlass & dark blue weather-barrier sheathing, partial
// completed ESG cream/charcoal precast cladding, exposed concrete slab decks, twin exterior
// construction hoists, three lattice tower cranes with blinking aviation beacons, mast climbers,
// blue boom lift, stacked site trailers, shipping containers, dumpsters, and perimeter scrim fencing.
import * as THREE from 'three';

export const VERVE_SITE = {
  cx: -468.0,
  cz: 452.0,
  radius: 58.0,
  rotY: 0.42, // aligned parallel to Emmet St South / Stadium Rd corridor
};

const FLOOR_H = 3.35;
const FLOORS = 12;
const FULL_H = FLOORS * FLOOR_H; // ~40.2 m

function makeBoxInstanced(boxes, mat, cast = true, recv = true) {
  if (!boxes.length) return null;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, boxes.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    p.set(b.x, b.y, b.z);
    e.set(b.rx || 0, b.ry || 0, b.rz || 0);
    q.setFromEuler(e);
    s.set(b.w, b.h, b.d);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
  }
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = cast;
  im.receiveShadow = recv;
  return im;
}

// High-detail procedural construction pad texture (compacted clay/gravel with tire tracks)
function makeSitePadTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#9b8468'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * 512, py = Math.abs(y) * 512;
    g.fillStyle = i % 3 === 0 ? 'rgba(130,115,96,0.38)' : i % 3 === 1 ? 'rgba(182,166,142,0.32)' : 'rgba(92,78,62,0.28)';
    g.fillRect(px, py, 3 + (i % 7), 2 + (i % 5));
  }
  g.strokeStyle = 'rgba(72,62,50,0.28)'; g.lineWidth = 10;
  for (const ty of [110, 134, 370, 394]) {
    g.beginPath(); g.moveTo(0, ty); g.bezierCurveTo(180, ty + 18, 340, ty - 14, 512, ty + 8); g.stroke();
  }
  g.fillStyle = 'rgba(148,146,140,0.42)';
  g.fillRect(36, 36, 440, 68);
  g.fillRect(36, 408, 440, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

// Yellow DensGlass / blue weather-barrier sheathing texture with concrete slab bands & punch-out windows
function makeSheathingTex(isBlueZone = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = isBlueZone ? '#1c4f73' : '#e6be3a';
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = isBlueZone ? 'rgba(12,32,50,0.45)' : 'rgba(155,118,22,0.35)';
  g.lineWidth = 2;
  for (let x = 0; x < 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (let y = 0; y < 512; y += 128) {
    g.fillStyle = '#bab6ae'; g.fillRect(0, y, 512, 16);
    g.fillStyle = 'rgba(60,58,54,0.35)'; g.fillRect(0, y + 16, 512, 4);
    g.fillStyle = isBlueZone ? 'rgba(18,54,82,0.35)' : 'rgba(185,145,25,0.28)';
    g.fillRect(0, y + 72, 512, 2);
  }
  for (let row = 0; row < 4; row++) {
    const wy = row * 128 + 30;
    for (let col = 0; col < 5; col++) {
      const wx = col * 102 + 20;
      const openUnfinished = (row === 3 && col === 2) || (isBlueZone && row === 0 && col === 4);
      g.fillStyle = '#e8eaed'; g.fillRect(wx - 4, wy - 4, 62, 74);
      if (openUnfinished) {
        g.fillStyle = '#181a1e'; g.fillRect(wx, wy, 54, 66);
      } else {
        g.fillStyle = '#243242'; g.fillRect(wx, wy, 54, 66);
        g.fillStyle = 'rgba(165,205,235,0.24)';
        g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + 32, wy); g.lineTo(wx, wy + 40); g.closePath(); g.fill();
        g.fillStyle = '#d4d8dc';
        g.fillRect(wx + 25, wy, 4, 66);
        g.fillRect(wx, wy + 40, 54, 3);
      }
      g.fillStyle = isBlueZone ? '#111418' : '#2f3946';
      g.fillRect(wx - 6, wy - 8, 66, 5);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Completed ESG Architecture precast cream masonry + dark bronze/charcoal window grid texture
function makeFinishedCladdingTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#dcd5c9'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(120,112,100,0.25)'; g.lineWidth = 2;
  for (let x = 0; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (let row = 0; row < 4; row++) {
    const y0 = row * 128;
    g.fillStyle = '#332f2b'; g.fillRect(0, y0, 512, 18);
    for (let col = 0; col < 4; col++) {
      const wx = col * 128 + 16;
      const wy = y0 + 26;
      g.fillStyle = '#2c2926'; g.fillRect(wx - 4, wy - 4, 104, 96);
      g.fillStyle = '#223344'; g.fillRect(wx, wy, 96, 88);
      g.fillStyle = 'rgba(170,210,235,0.22)';
      g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + 52, wy); g.lineTo(wx, wy + 58); g.closePath(); g.fill();
      if ((row + col) % 3 === 0) {
        g.fillStyle = 'rgba(255,222,165,0.16)';
        g.fillRect(wx + 4, wy + 44, 88, 40);
      }
      g.fillStyle = '#1f1d1a';
      g.fillRect(wx + 31, wy, 3, 88);
      g.fillRect(wx + 63, wy, 3, 88);
      g.fillRect(wx, wy + 58, 96, 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Iconic dark lowercase "verve" parapet signage texture (matching ESG rendering)
function makeVerveSignTex(darkBg = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  if (darkBg) {
    g.fillStyle = '#1c2432'; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = '#e57200'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 144);
    g.fillStyle = '#f8f5ee'; g.font = 'bold 74px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('verve', 256, 62);
    g.fillStyle = '#e5be48'; g.font = 'bold 26px sans-serif';
    g.fillText('CHARLOTTESVILLE  ·  COMING SUMMER 2027', 256, 122);
  } else {
    g.fillStyle = '#dcd5c9'; g.fillRect(0, 0, 512, 160);
    g.fillStyle = '#1b1d20'; g.font = 'bold 116px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('verve', 256, 86);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Builds a single detailed yellow lattice tower crane with slewing jib, cab, trolley, cable & beacons
function buildTowerCrane(x, baseY, z, mastH, jibLen, initYaw, craneMat, darkMat, concreteMat, beaconMat) {
  const root = new THREE.Group();
  root.position.set(x, baseY, z);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.2, 3.8), concreteMat);
  pad.position.y = 0.6; root.add(pad);

  const mastBoxes = [];
  const half = 0.85;
  for (const sx of [-half, half]) for (const sz of [-half, half]) {
    mastBoxes.push({ x: sx, y: mastH * 0.5, z: sz, w: 0.18, h: mastH, d: 0.18 });
  }
  const bayH = 2.8;
  const bays = Math.floor(mastH / bayH);
  for (let b = 1; b <= bays; b++) {
    const by = b * bayH;
    mastBoxes.push({ x: 0, y: by, z: half, w: half * 2, h: 0.11, d: 0.11 });
    mastBoxes.push({ x: 0, y: by, z: -half, w: half * 2, h: 0.11, d: 0.11 });
    mastBoxes.push({ x: half, y: by, z: 0, w: 0.11, h: 0.11, d: half * 2 });
    mastBoxes.push({ x: -half, y: by, z: 0, w: 0.11, h: 0.11, d: half * 2 });
    const ang = b % 2 === 0 ? 0.68 : -0.68;
    mastBoxes.push({ x: 0, y: by - bayH * 0.5, z: half, w: half * 2.2, h: 0.09, d: 0.09, rz: ang });
    mastBoxes.push({ x: 0, y: by - bayH * 0.5, z: -half, w: half * 2.2, h: 0.09, d: 0.09, rz: -ang });
  }
  const mastMesh = makeBoxInstanced(mastBoxes, craneMat, true, false);
  if (mastMesh) root.add(mastMesh);

  const slew = new THREE.Group();
  slew.position.y = mastH;
  slew.rotation.y = initYaw;
  root.add(slew);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.35, 1.1, 12), darkMat);
  slew.add(ring);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 2.1), craneMat);
  cab.position.set(1.35, 1.0, 0.8); slew.add(cab);
  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.16), new THREE.MeshStandardMaterial({ color: 0x203244, roughness: 0.2, metalness: 0.6 }));
  cabWin.position.set(1.35, 1.15, 1.88); slew.add(cabWin);

  const apexH = 6.2;
  const apex = new THREE.Mesh(new THREE.ConeGeometry(1.1, apexH, 4), craneMat);
  apex.position.y = 0.8 + apexH * 0.5; apex.rotation.y = Math.PI / 4; slew.add(apex);

  const counterLen = 11.5;
  const jibBoxes = [
    { x: 0, y: 1.45, z: (jibLen - counterLen) * 0.5, w: 1.25, h: 0.18, d: jibLen + counterLen },
    { x: -0.62, y: 2.3, z: jibLen * 0.5, w: 0.14, h: 0.14, d: jibLen },
    { x: 0.62, y: 2.3, z: jibLen * 0.5, w: 0.14, h: 0.14, d: jibLen },
  ];
  for (let d = 4; d <= jibLen; d += 4.2) {
    jibBoxes.push({ x: 0, y: 2.3, z: d, w: 1.25, h: 0.12, d: 0.12 });
    jibBoxes.push({ x: -0.62, y: 1.88, z: d, w: 0.1, h: 0.9, d: 0.1 });
    jibBoxes.push({ x: 0.62, y: 1.88, z: d, w: 0.1, h: 0.9, d: 0.1 });
  }
  const jibMesh = makeBoxInstanced(jibBoxes, craneMat, true, false);
  if (jibMesh) slew.add(jibMesh);

  const cw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.6), concreteMat);
  cw.position.set(0, 1.8, -counterLen + 2.0); slew.add(cw);

  const cableMat = new THREE.MeshBasicMaterial({ color: 0x33363b });
  const addCable = (tx, ty, tz) => {
    const start = new THREE.Vector3(0, 0.8 + apexH, 0);
    const end = new THREE.Vector3(tx, ty, tz);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 4), cableMat);
    cyl.position.copy(start).addScaledVector(dir, 0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    slew.add(cyl);
  };
  addCable(0, 2.35, jibLen * 0.68);
  addCable(0, 2.35, -counterLen + 1.2);

  const trolleyZ = jibLen * 0.58;
  const cableDrop = 16.0;
  const hookLine = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, cableDrop, 4), darkMat);
  hookLine.position.set(0, 1.4 - cableDrop * 0.5, trolleyZ);
  slew.add(hookLine);
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.6), craneMat);
  hookBlock.position.set(0, 1.4 - cableDrop, trolleyZ);
  slew.add(hookBlock);

  const bPeak = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), beaconMat);
  bPeak.position.set(0, 1.2 + apexH, 0); slew.add(bPeak);
  const bTip = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), beaconMat);
  bTip.position.set(0, 2.6, jibLen - 0.5); slew.add(bTip);

  return { root, slew, initYaw };
}

function buildTowerWing(parent, opts) {
  const {
    x, z, w, d, rotY = 0,
    yellowMat, blueMat, finishedMat, concreteMat, darkMat, guardrailMat,
    addCompletedBay = false, addSign = false, signMat = null,
    finishedSide = 'front'
  } = opts;

  const wing = new THREE.Group();
  wing.position.set(x, 0, z);
  wing.rotation.y = rotY;
  parent.add(wing);

  const podH = FLOOR_H * 2;
  const podium = new THREE.Mesh(new THREE.BoxGeometry(w, podH, d), blueMat);
  podium.position.y = podH * 0.5;
  podium.castShadow = true; podium.receiveShadow = true;
  wing.add(podium);

  const blueH = FLOOR_H * 2;
  const blueZone = new THREE.Mesh(new THREE.BoxGeometry(w, blueH, d), blueMat);
  blueZone.position.y = podH + blueH * 0.5;
  blueZone.castShadow = true; blueZone.receiveShadow = true;
  wing.add(blueZone);

  const yellowH = FLOOR_H * 6;
  const yellowZone = new THREE.Mesh(new THREE.BoxGeometry(w, yellowH, d), yellowMat);
  yellowZone.position.y = podH + blueH + yellowH * 0.5;
  yellowZone.castShadow = true; yellowZone.receiveShadow = true;
  wing.add(yellowZone);

  if (addCompletedBay) {
    const bw = Math.min(w * 0.42, 11.5);
    const bh = FLOOR_H * 8.6;
    const cladding = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.42), finishedMat);
    const fz = finishedSide === 'front' ? (d * 0.5 + 0.16) : (-d * 0.5 - 0.16);
    cladding.position.set(-w * 0.5 + bw * 0.5 + 0.2, FLOOR_H * 1.4 + bh * 0.5, fz);
    cladding.castShadow = true; cladding.receiveShadow = true;
    wing.add(cladding);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, bh + FLOOR_H * 1.8, 0.65), darkMat);
    pil.position.set(-w * 0.5 + 0.35, FLOOR_H * 1.2 + (bh + FLOOR_H * 1.8) * 0.5, fz);
    wing.add(pil);
  }

  const slabBoxes = [];
  const colBoxes = [];
  for (let fl = 2; fl <= FLOORS; fl++) {
    slabBoxes.push({ x: 0, y: fl * FLOOR_H, z: 0, w: w + 0.65, h: 0.36, d: d + 0.65 });
  }
  const openBase = FLOOR_H * 10;
  const openH = FLOOR_H * 2;
  const nx = Math.max(3, Math.round(w / 6.2));
  const nz = Math.max(2, Math.round(d / 6.2));
  for (let ix = 0; ix <= nx; ix++) {
    const cx = -w * 0.5 + 0.6 + (ix / nx) * (w - 1.2);
    for (let iz = 0; iz <= nz; iz++) {
      if (ix > 0 && ix < nx && iz > 0 && iz < nz) continue;
      const cz = -d * 0.5 + 0.6 + (iz / nz) * (d - 1.2);
      colBoxes.push({ x: cx, y: openBase + openH * 0.5, z: cz, w: 0.52, h: openH, d: 0.52 });
    }
  }
  const slabsMesh = makeBoxInstanced(slabBoxes, concreteMat, true, true);
  if (slabsMesh) wing.add(slabsMesh);
  const colsMesh = makeBoxInstanced(colBoxes, concreteMat, true, true);
  if (colsMesh) wing.add(colsMesh);

  const railBoxes = [];
  for (const ry of [FLOOR_H * 10 + 1.05, FLOOR_H * 11 + 1.05, FULL_H + 1.05]) {
    railBoxes.push({ x: 0, y: ry, z: d * 0.5 + 0.15, w: w + 0.4, h: 0.12, d: 0.12 });
    railBoxes.push({ x: 0, y: ry, z: -d * 0.5 - 0.15, w: w + 0.4, h: 0.12, d: 0.12 });
    railBoxes.push({ x: w * 0.5 + 0.15, y: ry, z: 0, w: 0.12, h: 0.12, d: d + 0.4 });
    railBoxes.push({ x: -w * 0.5 - 0.15, y: ry, z: 0, w: 0.12, h: 0.12, d: d + 0.4 });
  }
  const railMesh = makeBoxInstanced(railBoxes, guardrailMat, false, false);
  if (railMesh) wing.add(railMesh);

  const ph = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 3.8, d * 0.46), concreteMat);
  ph.position.set(w * 0.12, FULL_H + 1.9, -d * 0.08);
  ph.castShadow = true; wing.add(ph);

  if (addSign && signMat) {
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(10.8, 3.2, 0.48), new THREE.MeshStandardMaterial({ color: 0xdcd5c9, roughness: 0.65 }));
    fascia.position.set(w * 0.5 - 6.0, FULL_H + 1.8, d * 0.5 + 0.35);
    wing.add(fascia);
    const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 3.0), signMat);
    signPlane.position.set(w * 0.5 - 6.0, FULL_H + 1.8, d * 0.5 + 0.62);
    wing.add(signPlane);
  }
  return wing;
}

export function buildVerve(terrain, quality = 'medium') {
  const { cx, cz, rotY } = VERVE_SITE;
  const baseY = terrain.heightAt(cx, cz);
  const group = new THREE.Group();
  group.name = 'verve-charlottesville';
  group.position.set(cx, baseY, cz);
  group.rotation.y = rotY;

  const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
  const toWorld = (lx, lz) => [cx + lx * cosR + lz * sinR, cz - lx * sinR + lz * cosR];

  const padMat = new THREE.MeshStandardMaterial({ map: makeSitePadTex(), roughness: 0.96 });
  const yellowTex = makeSheathingTex(false); yellowTex.repeat.set(2, 1.5);
  const blueTex = makeSheathingTex(true); blueTex.repeat.set(2, 0.65);
  const finishTex = makeFinishedCladdingTex(); finishTex.repeat.set(1.5, 2.2);
  const yellowMat = new THREE.MeshStandardMaterial({ map: yellowTex, roughness: 0.85 });
  const blueMat = new THREE.MeshStandardMaterial({ map: blueTex, roughness: 0.82 });
  const finishedMat = new THREE.MeshStandardMaterial({ map: finishTex, roughness: 0.62, metalness: 0.14 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbab6ae, roughness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.55, metalness: 0.45 });
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xe3a826, roughness: 0.46, metalness: 0.35 });
  const hoistMat = new THREE.MeshStandardMaterial({ color: 0xa63c24, roughness: 0.6, metalness: 0.4 });
  const guardrailMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.6, metalness: 0.5 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xd9581a, roughness: 0.62 });
  const boomBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e6bb8, roughness: 0.48, metalness: 0.3 });
  const fenceScrimMat = new THREE.MeshStandardMaterial({ color: 0x22303c, roughness: 0.92, side: THREE.DoubleSide });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff261b });
  const workLightMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
  const signMat = new THREE.MeshBasicMaterial({ map: makeVerveSignTex(false) });
  const bannerMat = new THREE.MeshBasicMaterial({ map: makeVerveSignTex(true), side: THREE.DoubleSide });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(78, 1.4, 62), padMat);
  pad.position.set(0, -0.52, 0); pad.receiveShadow = true;
  group.add(pad);

  buildTowerWing(group, {
    x: 15.5, z: -6.0, w: 30, d: 18,
    yellowMat, blueMat, finishedMat, concreteMat, darkMat, guardrailMat,
    addCompletedBay: true, addSign: true, signMat, finishedSide: 'front'
  });
  buildTowerWing(group, {
    x: -16.5, z: -8.0, w: 26, d: 18,
    yellowMat, blueMat, finishedMat, concreteMat, darkMat, guardrailMat,
    addCompletedBay: true, finishedSide: 'front'
  });
  buildTowerWing(group, {
    x: 0.0, z: 13.5, w: 36, d: 16,
    yellowMat, blueMat, finishedMat, concreteMat, darkMat, guardrailMat,
    addCompletedBay: false
  });

  const podiumDeck = new THREE.Mesh(new THREE.BoxGeometry(28, 6.8, 22), concreteMat);
  podiumDeck.position.set(-1.0, 3.4, -2.5); podiumDeck.castShadow = true; podiumDeck.receiveShadow = true;
  group.add(podiumDeck);
  const poolRecess = new THREE.Mesh(new THREE.BoxGeometry(12, 0.25, 6.5), new THREE.MeshStandardMaterial({ color: 0x3b8ea8, roughness: 0.22, metalness: 0.3 }));
  poolRecess.position.set(-1.0, 6.95, -2.0);
  group.add(poolRecess);
  const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(12.5, 5.4, 7.2), new THREE.MeshStandardMaterial({ color: 0x22384a, roughness: 0.14, metalness: 0.55, emissive: 0xffd28a, emissiveIntensity: 0.28 }));
  lobbyGlass.position.set(15.5, 2.7, 5.2);
  group.add(lobbyGlass);
  const lobbyRoof = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.65, 8.2), darkMat);
  lobbyRoof.position.set(15.5, 5.65, 5.2);
  group.add(lobbyRoof);

  const hoists = [];
  const hoistDefs = [
    { x: 20.5, z: 4.1, phase: 0.0 },
    { x: -12.5, z: 2.1, phase: 2.1 },
  ];
  for (const hd of hoistDefs) {
    const hMast = new THREE.Mesh(new THREE.BoxGeometry(1.1, FULL_H + 1.5, 1.1), hoistMat);
    hMast.position.set(hd.x, (FULL_H + 1.5) * 0.5, hd.z); hMast.castShadow = true;
    group.add(hMast);
    const gateBoxes = [];
    for (let fl = 2; fl <= 10; fl += 2) {
      gateBoxes.push({ x: hd.x, y: fl * FLOOR_H + 1.0, z: hd.z - 0.8, w: 3.4, h: 1.5, d: 0.18 });
    }
    const gMesh = makeBoxInstanced(gateBoxes, orangeMat, false, false);
    if (gMesh) group.add(gMesh);
    const car = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, 1.9), new THREE.MeshStandardMaterial({ color: 0xb84a28, roughness: 0.6, metalness: 0.3 }));
    car.position.set(hd.x, 8.0, hd.z + 1.0); car.castShadow = true;
    group.add(car);
    hoists.push({ car, phase: hd.phase });
  }

  const scaffoldBoxes = [
    { x: 6.5, y: 18.2, z: 3.8, w: 11.0, h: 1.25, d: 1.5 },
    { x: 6.5, y: 9.1, z: 3.8, w: 0.35, h: 18.2, d: 0.35 },
    { x: -25.2, y: 21.5, z: -8.0, w: 1.5, h: 1.25, d: 11.5 },
    { x: -25.2, y: 10.8, z: -8.0, w: 0.35, h: 21.5, d: 0.35 },
    { x: 11.0, y: 14.0, z: 22.0, w: 0.9, h: 26.0, d: 0.9 },
  ];
  const scMesh = makeBoxInstanced(scaffoldBoxes, orangeMat, true, false);
  if (scMesh) group.add(scMesh);

  const cranes = [
    buildTowerCrane(24.0, 0, -10.0, 56, 36, 0.9, craneMat, darkMat, concreteMat, beaconMat),
    buildTowerCrane(-22.0, 0, -13.0, 52, 34, -0.7, craneMat, darkMat, concreteMat, beaconMat),
    buildTowerCrane(-2.0, 0, 17.5, 49, 32, 2.3, craneMat, darkMat, concreteMat, beaconMat),
  ];
  for (const c of cranes) group.add(c.root);

  const trailerBoxes = [
    { x: 29.0, y: 1.55, z: 16.0, w: 4.0, h: 3.1, d: 10.5 },
    { x: 29.0, y: 4.65, z: 16.0, w: 4.0, h: 3.1, d: 10.5 },
  ];
  const trMesh = makeBoxInstanced(trailerBoxes, new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.72 }), true, true);
  if (trMesh) group.add(trMesh);
  const containerBoxes = [
    { x: -30.5, y: 1.35, z: 11.0, w: 2.6, h: 2.7, d: 6.4 },
    { x: -30.5, y: 1.35, z: 19.0, w: 2.6, h: 2.7, d: 6.4 },
    { x: 10.0, y: 1.25, z: 25.0, w: 6.8, h: 2.1, d: 2.6 },
    { x: -16.0, y: 1.25, z: 25.0, w: 6.8, h: 2.1, d: 2.6 },
    { x: 31.0, y: 1.1, z: -2.0, w: 2.8, h: 2.2, d: 5.8 },
  ];
  const cMesh = makeBoxInstanced(containerBoxes, orangeMat, true, true);
  if (cMesh) group.add(cMesh);

  const liftGroup = new THREE.Group();
  liftGroup.position.set(27.5, 0.2, 6.0);
  const liftBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 3.8), boomBlueMat); liftBase.position.y = 0.65; liftGroup.add(liftBase);
  const boomArm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 13.5, 0.45), boomBlueMat);
  boomArm.position.set(0, 6.4, -3.6); boomArm.rotation.x = 0.56; boomArm.castShadow = true; liftGroup.add(boomArm);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.2), darkMat);
  basket.position.set(0, 12.2, -7.2); liftGroup.add(basket);
  group.add(liftGroup);

  const palletBoxes = [
    { x: 2.0, y: 0.7, z: 24.5, w: 3.4, h: 1.4, d: 2.2 },
    { x: -4.5, y: 0.6, z: 24.8, w: 2.8, h: 1.2, d: 2.0 },
    { x: -24.0, y: 0.65, z: 24.5, w: 3.2, h: 1.3, d: 2.4 },
    { x: 30.5, y: 0.6, z: -12.0, w: 3.2, h: 1.2, d: 2.2 },
  ];
  const pMesh = makeBoxInstanced(palletBoxes, new THREE.MeshStandardMaterial({ color: 0xd9c27a, roughness: 0.9 }), true, true);
  if (pMesh) group.add(pMesh);

  const coneGeo = new THREE.CylinderGeometry(0.18, 0.26, 0.9, 8);
  const cones = new THREE.InstancedMesh(coneGeo, orangeMat, 14);
  const cm = new THREE.Matrix4();
  for (let i = 0; i < 14; i++) {
    const px = -34 + (i % 7) * 11.2;
    const pz = i < 7 ? -29.2 : 29.2;
    cm.makeTranslation(px, 0.45, pz);
    cones.setMatrixAt(i, cm);
  }
  group.add(cones);

  for (const [lx, lz] of [[34.0, 22.0], [-34.0, 22.0], [34.0, -24.0], [-34.0, -24.0]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 7.2, 6), darkMat);
    pole.position.set(lx, 3.6, lz); group.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.35), workLightMat);
    head.position.set(lx, 7.3, lz); group.add(head);
  }

  const fw = 77.6, fd = 61.6;
  const fenceBoxes = [
    { x: 0, y: 1.2, z: fd * 0.5, w: fw, h: 2.4, d: 0.14 },
    { x: 0, y: 1.2, z: -fd * 0.5, w: fw, h: 2.4, d: 0.14 },
    { x: fw * 0.5, y: 1.2, z: 0, w: 0.14, h: 2.4, d: fd },
    { x: -fw * 0.5, y: 1.2, z: 0, w: 0.14, h: 2.4, d: fd },
  ];
  const fMesh = makeBoxInstanced(fenceBoxes, fenceScrimMat, false, true);
  if (fMesh) group.add(fMesh);

  const banner = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 3.4), bannerMat);
  banner.position.set(22.0, 1.85, -fd * 0.5 - 0.15);
  banner.rotation.y = Math.PI;
  group.add(banner);
  const banner2 = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 3.4), bannerMat);
  banner2.position.set(fw * 0.5 + 0.15, 1.85, -10.0);
  banner2.rotation.y = Math.PI * 0.5;
  group.add(banner2);

  const segments = [];
  const corners = [
    [-fw * 0.5, -fd * 0.5],
    [ fw * 0.5, -fd * 0.5],
    [ fw * 0.5,  fd * 0.5],
    [-fw * 0.5,  fd * 0.5],
  ];
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = toWorld(corners[i][0], corners[i][1]);
    const [x1, z1] = toWorld(corners[(i + 1) % 4][0], corners[(i + 1) % 4][1]);
    segments.push({ x0, z0, x1, z1, r: 0.6 });
  }

  const landmark = {
    name: 'VERVE Charlottesville',
    type: 'apartments',
    x: cx,
    z: cz,
    base: baseY,
    top: baseY + FULL_H,
    area: 4800,
    score: 18,
  };

  const update = (tAll, night = 0) => {
    for (let i = 0; i < cranes.length; i++) {
      cranes[i].slew.rotation.y = cranes[i].initYaw + Math.sin(tAll * 0.055 + i * 2.09) * 0.55;
    }
    for (let i = 0; i < hoists.length; i++) {
      const h = hoists[i];
      h.car.position.y = 4.0 + ((Math.sin(tAll * 0.18 + h.phase) + 1) * 0.5) * (FULL_H - 9.0);
    }
    const blink = Math.sin(tAll * 3.4) > 0.25 ? 1 : 0.15;
    beaconMat.color.setRGB(blink, 0.08 * blink, 0.06 * blink);
    const wl = 0.55 + night * 0.45;
    workLightMat.color.setRGB(wl, wl * 0.92, wl * 0.72);
  };

  return { group, colliders: [], segments, landmark, update };
}
