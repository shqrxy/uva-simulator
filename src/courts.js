// 3D athletic courts across Grounds built directly from the OSM pitch footprints:
// basketball hoops & lighting (Mem Gym 3-court complex, Copeley half-courts, and all others),
// sand volleyball nets & timber borders (Nameless Field), tennis nets & backstops (Snyder, Dell, etc.),
// and football goalposts.
import * as THREE from 'three';
import { dm, obb, Acc } from './geom.js';

export function buildCourts(world, terrain) {
  const g = new THREE.Group(); g.name = 'uva-courts';
  const courtLandmarks = [];

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.45, metalness: 0.65 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.25, metalness: 0.08, transparent: true, opacity: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe5531a, roughness: 0.4, metalness: 0.5 });
  const netMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
  const darkNetMat = new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.7 });
  const antennaMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.6 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x7b5c3e, roughness: 0.92 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x25382d, roughness: 0.75, metalness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.62 });
  const goalMat = new THREE.MeshStandardMaterial({ color: 0xf2c229, roughness: 0.38, metalness: 0.45 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffe4a8, emissiveIntensity: 0.85, roughness: 0.3 });

  const poleGeo = new THREE.CylinderGeometry(0.065, 0.085, 3.65, 8);
  const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.05);
  const boardGeo = new THREE.BoxGeometry(1.82, 1.08, 0.06);
  const squareGeo = new THREE.BoxGeometry(0.62, 0.46, 0.075);
  const rimGeo = new THREE.TorusGeometry(0.24, 0.024, 6, 16);
  const bNetGeo = new THREE.CylinderGeometry(0.23, 0.14, 0.44, 10, 1, true);

  const addHoop = (x, z, dirX, dirZ) => {
    const y = terrain.heightAt(x, z);
    const h = new THREE.Group();
    h.position.set(x, y, z);
    h.rotation.y = Math.atan2(dirX, dirZ); // local +Z faces into the court
    const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.set(0, 1.82, -0.45); pole.castShadow = true; h.add(pole);
    const arm = new THREE.Mesh(armGeo, poleMat); arm.position.set(0, 3.45, 0.05); h.add(arm);
    const board = new THREE.Mesh(boardGeo, boardMat); board.position.set(0, 3.38, 0.56); board.castShadow = true; h.add(board);
    const sq = new THREE.Mesh(squareGeo, rimMat); sq.position.set(0, 3.16, 0.565); h.add(sq);
    const rim = new THREE.Mesh(rimGeo, rimMat); rim.rotation.x = Math.PI / 2; rim.position.set(0, 3.05, 0.84); h.add(rim);
    const net = new THREE.Mesh(bNetGeo, netMat); net.position.set(0, 2.82, 0.84); h.add(net);
    g.add(h);
  };

  const addLightPole = (x, z, height = 10.5) => {
    const y = terrain.heightAt(x, z);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, height, 8), poleMat);
    p.position.set(x, y + height / 2, z); p.castShadow = true; g.add(p);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 0.45), lampHeadMat);
    head.position.set(x, y + height + 0.1, z); g.add(head);
  };

  const addNet = (x, z, axisX, axisZ, width, topH, netH, antennas = false) => {
    const y = terrain.heightAt(x, z);
    const ng = new THREE.Group();
    ng.position.set(x, y, z);
    ng.rotation.y = Math.atan2(axisX, axisZ); // local +Z runs along the net width
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, topH + 0.12, 8), poleMat);
      post.position.set(0, (topH + 0.12) / 2, s * (width / 2 + 0.15)); post.castShadow = true; ng.add(post);
      if (antennas) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.55, 6), antennaMat);
        ant.position.set(0, topH + 0.3, s * (width / 2 - 0.1)); ng.add(ant);
      }
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, netH), darkNetMat);
    mesh.rotation.y = Math.PI / 2; mesh.position.set(0, topH - netH / 2, 0); ng.add(mesh);
    const topTape = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, width + 0.06), tapeMat);
    topTape.position.set(0, topH, 0); ng.add(topTape);
    if (antennas) {
      const botTape = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, width + 0.06), tapeMat);
      botTape.position.set(0, topH - netH, 0); ng.add(botTape);
    } else {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, netH, 0.06), tapeMat);
      strap.position.set(0, topH - netH / 2, 0); ng.add(strap);
    }
    g.add(ng);
  };

  const addGoalpost = (x, z, dirX, dirZ) => {
    const y = terrain.heightAt(x, z);
    const gp = new THREE.Group(); gp.position.set(x, y, z); gp.rotation.y = Math.atan2(dirX, dirZ);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.05, 8), goalMat); stem.position.set(0, 1.52, -0.5); gp.add(stem);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8), goalMat); neck.rotation.x = Math.PI / 2; neck.position.set(0, 3.05, 0.1); gp.add(neck);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 5.64, 8), goalMat); bar.rotation.z = Math.PI / 2; bar.position.set(0, 3.05, 0.65); gp.add(bar);
    for (const s of [-1, 1]) {
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 7.6, 8), goalMat); up.position.set(s * 2.82, 6.85, 0.65); gp.add(up);
    }
    g.add(gp);
  };

  const fenceAcc = new Acc(), railAcc = new Acc(), borderAcc = new Acc();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x242a2e, roughness: 0.48, metalness: 0.65 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x6c5137, roughness: 0.85 });

  // Procedural diamond chain-link fence CanvasTexture
  const mkChainLinkTex = () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    ctx.strokeStyle = 'rgba(28, 42, 34, 0.72)';
    ctx.lineWidth = 2.2;
    for (let o = -64; o < 128; o += 16) {
      ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o + 64, 64); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(o + 64, 0); ctx.lineTo(o, 64); ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const chainTex = mkChainLinkTex();
  const chainFenceMat = new THREE.MeshStandardMaterial({
    map: chainTex, color: 0x2a4033, roughness: 0.65, metalness: 0.45,
    side: THREE.DoubleSide, transparent: true, alphaTest: 0.14, opacity: 0.88
  });

  const addBeam = (ax, ay, az, bx, by, bz, r = 0.045) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.05) return;
    const upX = -dz / len * r, upZ = dx / len * r;
    const h = r;
    railAcc.quad([ax + upX, ay - h, az + upZ], [bx + upX, by - h, bz + upZ], [bx + upX, by + h, bz + upZ], [ax + upX, ay + h, az + upZ]);
    railAcc.quad([bx - upX, by - h, bz - upZ], [ax - upX, ay - h, az - upZ], [ax - upX, ay + h, az - upZ], [bx - upX, by + h, bz - upZ]);
    railAcc.up([ax + upX, ay + h, az + upZ], [bx + upX, by + h, bz + upZ], [bx - upX, by + h, bz - upZ]);
    railAcc.up([ax + upX, ay + h, az + upZ], [bx - upX, by + h, bz - upZ], [ax - upX, ay + h, az - upZ]);
  };

  const addPost = (x, z, h = 3.2, thick = 0.06) => {
    const y = terrain.heightAt(x, z);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(thick * 0.85, thick, h + 0.15, 6), postMat);
    p.position.set(x, y + (h + 0.05) / 2, z);
    p.castShadow = false;
    g.add(p);
  };

  const addFencePanel = (ax, az, bx, bz, h = 3.2, withPosts = true) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.3) return;
    const ya = terrain.heightAt(ax, az), yb = terrain.heightAt(bx, bz);
    const uMax = len / 1.4, vMax = h / 1.4;
    fenceAcc.quad([ax, ya, az], [bx, yb, bz], [bx, yb + h, bz], [ax, ya + h, az], [0, 0], [uMax, 0], [uMax, vMax], [0, vMax]);
    // Top, mid, and bottom galvanized steel rails
    addBeam(ax, ya + h, az, bx, yb + h, bz, 0.048);
    addBeam(ax, ya + h * 0.52, az, bx, yb + h * 0.52, bz, 0.032);
    addBeam(ax, ya + 0.08, az, bx, yb + 0.08, bz, 0.032);
    if (withPosts) {
      const segs = Math.max(1, Math.round(len / 3.4));
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        addPost(ax + (bx - ax) * t, az + (bz - az) * t, h, i === 0 || i === segs ? 0.072 : 0.048);
      }
    }
  };

  // Fence edge with a framed walk-in entry gate (slightly ajar door leaf!)
  const addFenceEdgeWithGate = (ax, az, bx, bz, h = 3.2, gatePos = 0.5, gateW = 1.65) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < gateW + 2.2) { addFencePanel(ax, az, bx, bz, h, true); return; }
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    const gStart = Math.max(0.8, Math.min(len - gateW - 0.8, len * gatePos - gateW * 0.5));
    const gEnd = gStart + gateW;
    const sx = ax + ux * gStart, sz = az + uz * gStart;
    const ex = ax + ux * gEnd, ez = az + uz * gEnd;
    addFencePanel(ax, az, sx, sz, h, true);
    addFencePanel(ex, ez, bx, bz, h, true);
    // Gate jamb posts + header transom
    const sy = terrain.heightAt(sx, sz), ey = terrain.heightAt(ex, ez);
    addPost(sx, sz, h + 0.15, 0.082);
    addPost(ex, ez, h + 0.15, 0.082);
    addBeam(sx, sy + h + 0.05, sz, ex, ey + h + 0.05, ez, 0.052);
    // Ajar gate leaf swinging slightly inward
    const nx = -uz, nz = ux;
    const doorH = Math.min(h - 0.12, 2.35);
    const openAng = 0.55;
    const dx = ux * Math.cos(openAng) + nx * Math.sin(openAng);
    const dz = uz * Math.cos(openAng) + nz * Math.sin(openAng);
    const lx = sx + dx * (gateW - 0.08), lz = sz + dz * (gateW - 0.08);
    const ly = terrain.heightAt(lx, lz);
    const uD = gateW / 1.4, vD = doorH / 1.4;
    fenceAcc.quad([sx, sy + 0.08, sz], [lx, ly + 0.08, lz], [lx, ly + doorH, lz], [sx, sy + doorH, sz], [0, 0], [uD, 0], [uD, vD], [0, vD]);
    addBeam(sx, sy + doorH, sz, lx, ly + doorH, lz, 0.036);
    addBeam(sx, sy + 0.12, sz, lx, ly + 0.12, lz, 0.036);
    addPost(lx, lz, doorH, 0.038);
  };

  const addCourtsideBench = (x, z, faceX, faceZ) => {
    const y = terrain.heightAt(x, z);
    const bg = new THREE.Group();
    bg.position.set(x, y, z);
    bg.rotation.y = Math.atan2(faceX, faceZ);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 0.44), benchMat);
    seat.position.set(0, 0.44, 0); seat.castShadow = true; bg.add(seat);
    for (const sx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.38), postMat);
      leg.position.set(sx, 0.21, 0); bg.add(leg);
    }
    g.add(bg);
  };

  let snyderAdded = false, dellAdded = false;

  for (const a of world.areas) {
    if (a.k !== 'pitch') continue;
    const sport = (a.s || '').toLowerCase();
    const p = dm(a.p);
    const box = obb(p);
    if (!box || box.hl < 4 || box.hw < 3) continue;
    const { cx, cz, ux, uz, hl, hw } = box;
    const vx = -uz, vz = ux; // perpendicular axis (along hw)
    const pt = (s, t) => [cx + ux * s + vx * t, cz + uz * s + vz * t];

    if (sport === 'basketball') {
      // Multi-court complex (like Mem Gym's 3-court outdoor complex: ~51m x 33m)
      if (hl > 20 && hw > 12) {
        const count = hl > 24 ? 3 : 2;
        const step = (hl * 2 - 4) / count;
        const courtHalf = Math.min(hw - 2.2, 13.5);
        for (let k = 0; k < count; k++) {
          const s = -hl + 2 + step * (k + 0.5);
          const [x1, z1] = pt(s, -courtHalf);
          const [x2, z2] = pt(s, courtHalf);
          addHoop(x1, z1, vx, vz);
          addHoop(x2, z2, -vx, -vz);
        }
        // Full 4-sided steel chain-link perimeter fence with walk-in gates & benches
        const c0 = pt(-hl, -hw), c1 = pt(hl, -hw), c2 = pt(hl, hw), c3 = pt(-hl, hw);
        addFenceEdgeWithGate(c0[0], c0[1], c1[0], c1[1], 3.4, 0.25, 1.8);
        addFencePanel(c1[0], c1[1], c2[0], c2[1], 3.4, true);
        addFenceEdgeWithGate(c2[0], c2[1], c3[0], c3[1], 3.4, 0.75, 1.8);
        addFencePanel(c3[0], c3[1], c0[0], c0[1], 3.4, true);
        for (const [bx, bz] of [pt(-hl * 0.45, -hw + 1.1), pt(hl * 0.45, -hw + 1.1)]) addCourtsideBench(bx, bz, vx, vz);
        for (const [lx, lz] of [c0, c1, c2, c3]) addLightPole(lx, lz, 11);
      } else if (hl > 10.5) {
        // Single full basketball court: hoops at +/- (hl - 1.8) + low sideline fences
        const [x1, z1] = pt(-hl + 1.8, 0);
        const [x2, z2] = pt(hl - 1.8, 0);
        addHoop(x1, z1, ux, uz);
        addHoop(x2, z2, -ux, -uz);
        const c0 = pt(-hl, -hw), c1 = pt(hl, -hw), c2 = pt(hl, hw), c3 = pt(-hl, hw);
        addFencePanel(c0[0], c0[1], c3[0], c3[1], 2.8, true);
        addFencePanel(c1[0], c1[1], c2[0], c2[1], 2.8, true);
        addFenceEdgeWithGate(c0[0], c0[1], c1[0], c1[1], 1.6, 0.5, 1.6);
      } else {
        // Half-court (e.g. Copeley Field 3 half-courts)
        const [x1, z1] = pt(-hl + 1.4, 0);
        addHoop(x1, z1, ux, uz);
        const b0 = pt(-hl, -hw), b1 = pt(-hl, hw);
        addFencePanel(b0[0], b0[1], b1[0], b1[1], 2.6, true);
      }
      if (a.n) {
        const gy = terrain.heightAt(cx, cz);
        courtLandmarks.push({ name: a.n, x: cx, z: cz, area: hl * hw * 4, base: gy, top: gy + 4, type: 'basketball', court: true });
      }
    } else if (sport === 'beachvolleyball' || sport === 'volleyball') {
      // Timber/concrete retaining border around the sand pit
      for (let i = 0; i < p.length; i += 2) {
        const j = (i + 2) % p.length;
        const ax = p[i], az = p[i + 1], bx = p[j], bz = p[j + 1];
        const ya = terrain.heightAt(ax, az), yb = terrain.heightAt(bx, bz);
        borderAcc.quad([ax, ya - 0.1, az], [bx, yb - 0.1, bz], [bx, yb + 0.28, bz], [ax, ya + 0.28, az]);
        borderAcc.quad([bx, yb - 0.1, bz], [ax, ya - 0.1, az], [ax, ya + 0.28, az], [bx, yb + 0.28, bz]);
      }
      // Nameless Sand Volleyball Courts has 2 side-by-side courts (~30m x 26m)
      if (hl > 11 && hw > 9) {
        for (const side of [-1, 1]) {
          const [nx, nz] = pt(side * (hl * 0.45), 0);
          addNet(nx, nz, ux, uz, Math.min(9.0, hl * 0.65), 2.43, 1.0, true);
        }
        const c0 = pt(-hl - 0.8, -hw - 0.8), c1 = pt(hl + 0.8, -hw - 0.8), c2 = pt(hl + 0.8, hw + 0.8), c3 = pt(-hl - 0.8, hw + 0.8);
        addFenceEdgeWithGate(c0[0], c0[1], c1[0], c1[1], 1.8, 0.5, 1.8);
        addFencePanel(c2[0], c2[1], c3[0], c3[1], 1.8, true);
        for (const [lx, lz] of [pt(-hl, -hw), pt(hl, -hw), pt(hl, hw), pt(-hl, hw)]) addLightPole(lx, lz, 9.5);
      } else {
        addNet(cx, cz, vx, vz, Math.min(9.0, hw * 1.4), 2.43, 1.0, true);
      }
      const gy = terrain.heightAt(cx, cz);
      courtLandmarks.push({ name: a.n || 'Sand Volleyball Courts', x: cx, z: cz, area: hl * hw * 4, base: gy, top: gy + 3, type: 'volleyball', court: true });
    } else if (sport === 'tennis') {
      // Tennis net runs across the narrower dimension (vx, vz) at court center
      const netW = Math.min(11.6, Math.max(8.2, hw * 1.35));
      addNet(cx, cz, vx, vz, netW, 1.02, 0.92, false);
      // Full 4-sided chain-link enclosure with steel posts, rails & walk-in gate
      const c0 = pt(-hl, -hw * 0.92), c1 = pt(hl, -hw * 0.92), c2 = pt(hl, hw * 0.92), c3 = pt(-hl, hw * 0.92);
      addFencePanel(c0[0], c0[1], c3[0], c3[1], 3.15, true); // baseline backstop
      addFencePanel(c1[0], c1[1], c2[0], c2[1], 3.15, true); // baseline backstop
      addFenceEdgeWithGate(c0[0], c0[1], c1[0], c1[1], 3.15, 0.5, 1.5);
      addFenceEdgeWithGate(c2[0], c2[1], c3[0], c3[1], 3.15, 0.5, 1.5);
      const [bx, bz] = pt(0, -hw * 0.80);
      addCourtsideBench(bx, bz, vx, vz);
      // Register Snyder Tennis Center & Dell Tennis Courts as navigable landmarks
      if (!snyderAdded && cx > -330 && cx < -210 && cz > -390 && cz < -240) {
        snyderAdded = true;
        const gy = terrain.heightAt(-270, -310);
        courtLandmarks.push({ name: 'Snyder Tennis Center', x: -270, z: -310, area: 4800, base: gy, top: gy + 4, type: 'tennis', court: true });
        for (const [lx, lz] of [[-312, -268], [-228, -268], [-312, -365], [-228, -365]]) addLightPole(lx, lz, 11.5);
      }
      if (!dellAdded && cx > -660 && cx < -580 && cz > -80 && cz < -20) {
        dellAdded = true;
        const gy = terrain.heightAt(-620, -47);
        courtLandmarks.push({ name: a.n || 'Dell Tennis Courts', x: -620, z: -47, area: 2200, base: gy, top: gy + 4, type: 'tennis', court: true });
        for (const [lx, lz] of [[-594, -32], [-646, -62]]) addLightPole(lx, lz, 10.5);
      }
    } else if (sport === 'american_football' && hl > 35) {
      const [e1x, e1z] = pt(-hl + 2.5, 0);
      const [e2x, e2z] = pt(hl - 2.5, 0);
      addGoalpost(e1x, e1z, ux, uz);
      addGoalpost(e2x, e2z, -ux, -uz);
    }
  }

  if (!fenceAcc.empty) {
    const fm = new THREE.Mesh(fenceAcc.geometry(), chainFenceMat);
    fm.matrixAutoUpdate = false; g.add(fm);
  }
  if (!railAcc.empty) {
    const rm = new THREE.Mesh(railAcc.geometry(), postMat);
    rm.castShadow = false; rm.matrixAutoUpdate = false; g.add(rm);
  }
  if (!borderAcc.empty) {
    const bm = new THREE.Mesh(borderAcc.geometry(), timberMat);
    bm.castShadow = true; bm.receiveShadow = true; bm.matrixAutoUpdate = false; g.add(bm);
  }

  return { group: g, courtLandmarks };
}
