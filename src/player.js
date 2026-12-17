// The player: a low-poly student, third-person camera with collision, walking/biking/flying on real terrain & raised platforms.
import * as THREE from 'three';

export const LOOK = {
  skin: ['#f1c9a5', '#e0ac85', '#c68863', '#a26a45', '#7c4a2d', '#5a3420'],
  hair: ['#1b1512', '#3b2618', '#6b4428', '#8a4a26', '#c9a25a', '#8d8d8d'],
  top: { Navy: '#232D4B', Orange: '#E57200', White: '#f2f0ea', Gray: '#8a8f98', Black: '#1d1f24' },
  bottom: { Khaki: '#c8b48c', Navy: '#2a3350', Denim: '#3d5878', Gray: '#6f747c', Black: '#22252b' }
};

export function makeAvatar(look) {
  const g = new THREE.Group();
  const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 });
  const skin = M(look.skinC), top = M(look.topC), bottom = M(look.bottomC), shoe = M('#f4f4f2'), hair = M(look.hairC);
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; return b; };
  const hip = new THREE.Group(); hip.position.y = 0.92; g.add(hip);
  const torso = box(0.46, 0.58, 0.26, top, 0, 0.33, 0); hip.add(torso);
  const stripe = box(0.47, 0.06, 0.27, M(look.topName === 'Orange' ? '#232D4B' : '#E57200'), 0, 0.42, 0); hip.add(stripe);
  const neck = box(0.12, 0.08, 0.12, skin, 0, 0.66, 0); hip.add(neck);
  const head = box(0.26, 0.28, 0.26, skin, 0, 0.84, 0); hip.add(head);
  const hairTop = box(0.28, look.hairStyle === 'buzz' ? 0.05 : 0.1, 0.28, hair, 0, 0.99, -0.01); hip.add(hairTop);
  if (look.hairStyle === 'long' || look.hairStyle === 'ponytail') hip.add(box(0.28, 0.3, 0.08, hair, 0, 0.82, -0.14));
  if (look.hairStyle === 'bun') hip.add(box(0.12, 0.12, 0.12, hair, 0, 1.06, -0.1));
  if (look.hairStyle === 'curly') { hairTop.scale.set(1.15, 1.6, 1.15); }
  const eyes = box(0.18, 0.035, 0.01, M('#1d1d1d'), 0, 0.86, 0.131); hip.add(eyes);
  if (look.hat === 'cap') { hip.add(box(0.3, 0.08, 0.3, M('#232D4B'), 0, 1.02, 0)); hip.add(box(0.26, 0.03, 0.16, M('#232D4B'), 0, 0.99, 0.2)); }
  if (look.hat === 'bucket') { const b = new THREE.Mesh(new THREE.CylinderGeometry(.2, .26, .14, 10), M('#E57200')); b.position.set(0, 1.03, 0); hip.add(b); }
  const limb = (w, h, m) => { const p = new THREE.Group(); const b = box(w, h, w, m, 0, -h / 2, 0); p.add(b); return p; };
  const armL = limb(0.13, 0.56, skin), armR = limb(0.13, 0.56, skin);
  const sleeveL = box(0.15, 0.2, 0.15, top, 0, -0.08, 0), sleeveR = sleeveL.clone(); armL.add(sleeveL); armR.add(sleeveR);
  armL.position.set(-0.3, 0.6, 0); armR.position.set(0.3, 0.6, 0); hip.add(armL, armR);
  const legL = limb(0.17, 0.86, bottom), legR = limb(0.17, 0.86, bottom);
  if (look.bottom === 'Shorts') { legL.children[0].scale.y = .45; legL.children[0].position.y = -.2; legR.children[0].scale.y = .45; legR.children[0].position.y = -.2; legL.add(box(.13, .48, .13, skin, 0, -.6, 0)); legR.add(box(.13, .48, .13, skin, 0, -.6, 0)); }
  legL.position.set(-0.12, 0, 0); legR.position.set(0.12, 0, 0); hip.add(legL, legR);
  legL.add(box(0.18, 0.09, 0.3, shoe, 0, -0.86, 0.05)); legR.add(box(0.18, 0.09, 0.3, shoe, 0, -0.86, 0.05));
  g.userData = { hip, armL, armR, legL, legR };
  return g;
}

export class Player {
  constructor(scene, terrain, fp, look, platforms = []) {
    this.scene = scene; this.terrain = terrain;
    this.fp = typeof fp === 'function' ? null : fp;
    this.collide = typeof fp === 'function' ? fp : (x, z, r) => fp.resolve(x, z, r);
    this.platforms = platforms;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.camYaw = 0; this.camPitch = 0.28; this.camDist = 6;
    this.onGround = true; this.stamina = 1; this.walkPhase = 0; this.wheelSpin = 0; this.speed = 0; this.mode = 'walk';
    // Pre-allocated scratch vectors (zero per-frame heap allocations)
    this._target = new THREE.Vector3();
    this._back = new THREE.Vector3();
    this._head = new THREE.Vector3();
    this._want = new THREE.Vector3();
    this.wahoo = makeWahoo();
    scene.add(this.wahoo);
    // Pre-allocated morph FX (expanding splash ring + 14 droplets, zero per-frame allocations)
    this.morphFx = new THREE.Group();
    this.morphRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.11, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, depthWrite: false })
    );
    this.morphRing.rotation.x = Math.PI / 2;
    this.morphRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xe57200, transparent: true, opacity: 0.85, depthWrite: false })
    );
    this.morphRing2.rotation.x = Math.PI / 2;
    this.morphFx.add(this.morphRing, this.morphRing2);
    this.morphDrops = [];
    const dropGeo = new THREE.OctahedronGeometry(0.16, 0);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xe57200 : 0x38bdf8, transparent: true, opacity: 0.9, depthWrite: false });
      const m = new THREE.Mesh(dropGeo, mat);
      this.morphFx.add(m);
      this.morphDrops.push({ mesh: m, ang: (i / 14) * Math.PI * 2, spd: 2.8 + (i % 3) * 0.9, up: 3.4 + (i % 4) * 0.7 });
    }
    this.morphFx.visible = false;
    scene.add(this.morphFx);
    this.morph = { active: false, t: 0, dur: 0.72, from: 'walk', to: 'walk' };
    this.setLook(look);
  }
  groundHeightAt(x, z) {
    let h = this.terrain.heightAt(x, z);
    for (let i = 0; i < this.platforms.length; i++) {
      const ph = this.platforms[i].heightAt(x, z);
      if (ph > h) h = ph;
    }
    return h;
  }
  setLook(look) {
    if (this.mesh) this.scene.remove(this.mesh);
    if (this.bike) this.scene.remove(this.bike);
    this.mesh = makeAvatar(look);
    this.bike = makeBike(look);
    this.mesh.visible = this.mode === 'walk';
    this.bike.visible = this.mode === 'bike';
    this.scene.add(this.mesh, this.bike);
  }
  setMode(mode) {
    const prev = this.mode;
    this.mode = mode;
    if (prev !== mode) {
      this.morph.active = true;
      this.morph.t = 0;
      this.morph.dur = (prev === 'wahoo' || mode === 'wahoo') ? 0.72 : 0.34;
      this.morph.from = prev;
      this.morph.to = mode;
      this.morphFx.position.copy(this.pos);
      this.morphFx.position.y += 0.6;
      this.morphFx.visible = true;
    }
    this.mesh.visible = mode === 'walk';
    this.bike.visible = mode === 'bike';
    this.wahoo.visible = mode === 'wahoo';
    if (mode === 'wahoo') {
      this.pos.y = Math.max(this.pos.y, this.groundHeightAt(this.pos.x, this.pos.z) + 7);
      this.yaw = this.camYaw + Math.PI;
      this.wahoo.position.copy(this.pos);
      this.wahoo.rotation.set(0, this.yaw, 0);
    } else {
      this.pos.y = this.groundHeightAt(this.pos.x, this.pos.z);
      this.vel.y = 0; this.onGround = true;
      this.mesh.scale.set(1, 1, 1);
      this.bike.scale.set(1, 1, 1);
    }
  }
  place(x, z, yaw = 0) {
    this.pos.set(x, this.groundHeightAt(x, z), z);
    this.yaw = yaw; this.camYaw = yaw + Math.PI; this.vel.set(0, 0, 0);
  }
  update(dt, input, camera) {
    const run = input.run && this.stamina > 0.05;
    const f = (input.f || 0), s = (input.s || 0);
    const len = Math.min(1, Math.hypot(f, s));
    const sin = Math.sin(this.camYaw), cos = Math.cos(this.camYaw);
    let wx = 0, wz = 0;
    if (len > 0.05) {
      const norm = Math.max(1, Math.hypot(f, s));
      wx = (-sin * f + cos * s) / norm * len;
      wz = (-cos * f - sin * s) / norm * len;
    }
    if (this.mode === 'wahoo') {
      const speed = run ? 30 : 16, k = 5.5;
      this.vel.x += (wx * speed - this.vel.x) * Math.min(1, k * dt);
      this.vel.z += (wz * speed - this.vel.z) * Math.min(1, k * dt);
      this.vel.y += (((input.up ? 1 : 0) - (input.down ? 1 : 0)) * (speed * 0.85) - this.vel.y) * Math.min(1, k * dt);
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      this.pos.y = Math.max(this.groundHeightAt(this.pos.x, this.pos.z) + 3, this.pos.y + this.vel.y * dt);
      const horiz = Math.hypot(this.vel.x, this.vel.z);
      this.speed = Math.hypot(horiz, this.vel.y);
      const want = horiz > 0.45 ? Math.atan2(this.vel.x, this.vel.z) : (this.camYaw + Math.PI);
      let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * (horiz > 0.45 ? 7.5 : 5.5));
      this.walkPhase += dt * (4.2 + horiz * 0.35);
      this.wahoo.position.copy(this.pos);
      this.wahoo.rotation.y = this.yaw;
      const wantPitch = -Math.atan2(this.vel.y, Math.max(3.5, horiz)) * 0.55;
      this.wahoo.rotation.x += (wantPitch - this.wahoo.rotation.x) * Math.min(1, dt * 7);
      const wantBank = Math.max(-0.42, Math.min(0.42, -d * 0.65));
      this.wahoo.rotation.z += (wantBank - this.wahoo.rotation.z) * Math.min(1, dt * 7);
      if (this.wahoo.userData.tail) this.wahoo.userData.tail.rotation.y = Math.sin(this.walkPhase) * 0.24;
    } else {
      const max = this.mode === 'bike' ? (run ? 14 : 8) : (run ? 5.2 : 1.9);
      this._target.set(wx * max, 0, wz * max);
      const k = this.onGround ? (this.mode === 'bike' ? 4 : 10) : 2;
      this.vel.x += (this._target.x - this.vel.x) * Math.min(1, k * dt);
      this.vel.z += (this._target.z - this.vel.z) * Math.min(1, k * dt);
      if (this.mode === 'walk' && run && len > .1) this.stamina = Math.max(0, this.stamina - dt * 0.06);
      else this.stamina = Math.min(1, this.stamina + dt * 0.12);
      if (input.jump && this.onGround && this.mode === 'walk') { this.vel.y = 4.8; this.onGround = false; }
      this.vel.y -= 13 * dt;
      const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
      const [cx, cz] = this.collide(nx, nz, this.mode === 'bike' ? .62 : .34);
      const gNow = this.groundHeightAt(this.pos.x, this.pos.z), gNext = this.groundHeightAt(cx, cz);
      if (gNext - gNow < Math.max(0.6, Math.hypot(cx - this.pos.x, cz - this.pos.z) * 1.2) || !this.onGround) {
        this.pos.x = cx; this.pos.z = cz;
      }
      this.pos.y += this.vel.y * dt;
      const g = this.groundHeightAt(this.pos.x, this.pos.z);
      if (this.pos.y <= g) { this.pos.y = g; this.vel.y = 0; this.onGround = true; }
      else if (this.pos.y - g > 0.25) this.onGround = false;
      if (this.onGround && this.pos.y - g < .3) this.pos.y = g;
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      if (this.speed > 0.2) {
        const want = Math.atan2(this.vel.x, this.vel.z);
        let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += d * Math.min(1, dt * 10);
      }
      // Walk & Bike animations
      const u = this.mesh.userData;
      this.walkPhase += dt * this.speed * 3.4;
      const sw = Math.sin(this.walkPhase) * Math.min(1, this.speed / 2) * (run ? .9 : .6);
      u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw * .8; u.armR.rotation.x = sw * .8;
      u.hip.position.y = 0.92 + Math.abs(Math.cos(this.walkPhase)) * 0.04 * Math.min(1, this.speed / 2);
      if (!this.onGround) { u.legL.rotation.x = .5; u.legR.rotation.x = -.2; u.armL.rotation.x = -2.6; u.armR.rotation.x = -2.6; }
      this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;

      // Sync bike wheels & rider pedal motion to speed
      this.wheelSpin += (this.speed * dt) / 0.45;
      const bu = this.bike.userData;
      if (bu && bu.wheels) {
        bu.wheels[0].rotation.x = this.wheelSpin;
        bu.wheels[1].rotation.x = this.wheelSpin;
      }
      if (bu && bu.legL) {
        const ped = Math.sin(this.wheelSpin * 1.4) * 0.42;
        bu.legL.rotation.x = -0.35 + ped;
        bu.legR.rotation.x = -0.35 - ped;
      }
      this.bike.position.copy(this.pos); this.bike.rotation.y = this.yaw;
    }

    // Smooth Wahoo ↔ Human/Bike morph animation & splash FX (zero allocations)
    if (this.morph && this.morph.active) {
      this.morph.t += dt;
      const p = Math.min(1, this.morph.t / this.morph.dur);
      const ease = 1 - Math.pow(1 - p, 3);
      if (this.mode === 'wahoo') {
        const sc = 0.22 + ease * 0.78 + Math.sin(p * Math.PI) * 0.22;
        this.wahoo.scale.set(sc, sc, sc);
        this.wahoo.rotation.y = this.yaw + (1 - ease) * Math.PI * 2;
        this.wahoo.position.y = this.pos.y + Math.sin(p * Math.PI) * 2.2;
      } else if (this.mode === 'bike') {
        const pop = 0.65 + ease * 0.35 + Math.sin(p * Math.PI) * 0.14;
        this.bike.scale.set(pop, pop, pop);
        this.bike.position.y = this.pos.y + Math.sin(p * Math.PI) * 0.45;
      } else {
        const sy = 1 + Math.sin(p * Math.PI) * 0.22;
        const sx = 1 - Math.sin(p * Math.PI) * 0.10;
        this.mesh.scale.set(sx, sy, sx);
        if (this.morph.from === 'wahoo') {
          this.mesh.rotation.y = this.yaw + (1 - ease) * Math.PI * 1.5;
          this.mesh.position.y = this.pos.y + Math.sin(p * Math.PI) * 1.6;
        }
      }
      // Expanding splash rings + radial droplets
      const r1 = 0.55 + ease * 3.4;
      const r2 = 0.35 + ease * 2.4;
      this.morphRing.scale.set(r1, r1, 1);
      this.morphRing.material.opacity = (1 - p) * 0.85;
      this.morphRing2.scale.set(r2, r2, 1);
      this.morphRing2.material.opacity = (1 - p) * 0.78;
      this.morphRing2.position.y = ease * 1.1;
      for (let i = 0; i < this.morphDrops.length; i++) {
        const d = this.morphDrops[i];
        const rad = ease * d.spd * 1.35;
        const yOff = d.up * p - 4.2 * p * p;
        d.mesh.position.set(Math.cos(d.ang) * rad, yOff, Math.sin(d.ang) * rad);
        d.mesh.rotation.set(p * 6, p * 4, 0);
        const ds = Math.max(0.05, 1 - p * 0.85);
        d.mesh.scale.set(ds, ds, ds);
        d.mesh.material.opacity = (1 - p) * 0.92;
      }
      if (p >= 1) {
        this.morph.active = false;
        this.morphFx.visible = false;
        this.wahoo.scale.set(1, 1, 1);
        this.mesh.scale.set(1, 1, 1);
        this.bike.scale.set(1, 1, 1);
      }
    }

    // Third-person camera with building & terrain collision check (zero allocations)
    const cp = Math.cos(this.camPitch);
    this._back.set(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
    this._head.copy(this.pos);
    this._head.y += this.mode === 'wahoo' ? .25 : 1.6;
    let d = this.camDist * (this.mode === 'bike' ? 1.2 : this.mode === 'wahoo' ? 1.6 : 1);
    if (this.fp && this.mode !== 'wahoo') {
      // Step-check ray from head along camera arm so buildings never occlude the player
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const dist = (d * i) / steps;
        const px = this._head.x + this._back.x * dist;
        const py = this._head.y + this._back.y * dist;
        const pz = this._head.z + this._back.z * dist;
        const hit = this.fp.insideAny(px, pz, 0.35);
        if (hit && py < (hit.top || 100) + 0.4) {
          d = Math.max(1.4, (d * (i - 1)) / steps);
          break;
        }
      }
    }
    this._want.copy(this._head).addScaledVector(this._back, d);
    const gy = this.terrain.heightAt(this._want.x, this._want.z) + 0.5;
    if (this._want.y < gy) this._want.y = gy;
    camera.position.lerp(this._want, Math.min(1, dt * (this.mode === 'wahoo' ? 9 : 12)));
    camera.lookAt(this._head);
  }
}

function makeBike(look) {
  const g = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: '#232D4B', roughness: .6 });
  const orange = new THREE.MeshStandardMaterial({ color: '#E57200', roughness: .5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: .88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c9c3b1', metalness: .55, roughness: .36 });
  const skinMat = new THREE.MeshStandardMaterial({ color: look?.skinC || '#e0ac85', roughness: .8 });
  const topMat = new THREE.MeshStandardMaterial({ color: look?.topC || '#232D4B', roughness: .8 });
  const botMat = new THREE.MeshStandardMaterial({ color: look?.bottomC || '#3d5878', roughness: .8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: look?.hairC || '#3b2618', roughness: .8 });

  const tube = (a, b, r, m) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m);
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    mesh.castShadow = true;
    g.add(mesh);
  };

  // Rotating front & rear wheels with spokes so rotation is clearly visible!
  const wheels = [];
  for (const z of [-.78, .78]) {
    const wg = new THREE.Group();
    wg.position.set(0, .46, z);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(.42, .052, 8, 22), tireMat); tire.rotation.y = Math.PI / 2; wg.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.36, .018, 6, 18), rimMat); rim.rotation.y = Math.PI / 2; wg.add(rim);
    for (let k = 0; k < 4; k++) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .74, 4), rimMat);
      sp.rotation.x = (k * Math.PI) / 4;
      wg.add(sp);
    }
    g.add(wg);
    wheels.push(wg);
  }

  // Frame facing +Z (front wheel at +0.78, rear wheel at -0.78)
  const rear = new THREE.Vector3(0, .46, -.78), front = new THREE.Vector3(0, .46, .78), crank = new THREE.Vector3(0, .44, -.04);
  const seat = new THREE.Vector3(0, .96, -.22), handle = new THREE.Vector3(0, 1.02, .56);
  tube(rear, crank, .032, orange); tube(crank, seat, .032, orange); tube(seat, rear, .032, orange);
  tube(crank, handle, .032, orange); tube(front, handle, .032, orange); tube(seat, handle, .03, orange);
  // Saddle & handlebars
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(.16, .06, .28), navy); saddle.position.set(0, 1.0, -.22); g.add(saddle);
  const bars = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .56, 8), navy); bars.rotation.z = Math.PI / 2; bars.position.set(0, 1.04, .56); g.add(bars);

  // Stylized student rider matching player's look colors
  const rider = new THREE.Group();
  rider.position.set(0, 1.04, -.16);
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; return b; };
  const torso = box(.40, .54, .24, topMat, 0, .28, .08); torso.rotation.x = .36; rider.add(torso);
  const head = box(.24, .25, .24, skinMat, 0, .64, .22); rider.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), look?.hat === 'bucket' ? orange : navy);
  helmet.position.set(0, .70, .22); rider.add(helmet);
  rider.add(box(.24, .06, .24, hairMat, 0, .73, .20));
  for (const sx of [-.24, .24]) {
    const arm = box(.11, .52, .11, skinMat, sx, .26, .38); arm.rotation.x = -.95; rider.add(arm);
    const sl = box(.13, .18, .13, topMat, sx, .42, .22); sl.rotation.x = -.95; rider.add(sl);
  }
  const legL = new THREE.Group(); legL.position.set(-.13, 0, 0); legL.add(box(.14, .56, .14, botMat, 0, -.28, 0)); rider.add(legL);
  const legR = new THREE.Group(); legR.position.set(.13, 0, 0); legR.add(box(.14, .56, .14, botMat, 0, -.28, 0)); rider.add(legR);
  g.add(rider);
  g.userData = { wheels, legL, legR };
  g.visible = false;
  return g;
}

function makeWahoo() {
  const g = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: '#E57200', roughness: 0.42, metalness: 0.08 });
  const darkOrange = new THREE.MeshStandardMaterial({ color: '#c85c00', roughness: 0.48 });
  const navy = new THREE.MeshStandardMaterial({ color: '#232D4B', roughness: 0.55, metalness: 0.12 });
  const cream = new THREE.MeshStandardMaterial({ color: '#F7F5EF', roughness: 0.65 });
  g.rotation.order = 'YXZ';
  const bodyGeo = new THREE.SphereGeometry(1, 28, 18);
  const bp = bodyGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    const taper = z < 0 ? Math.max(0.22, 1 + z * 0.72) : Math.max(0.18, 1 - z * z * 0.42);
    bp.setXYZ(i, x * 0.56 * taper, y * 0.48 * taper, z * 1.55);
  }
  bodyGeo.computeVertexNormals();
  g.add(new THREE.Mesh(bodyGeo, orange));
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), cream);
  belly.scale.set(0.38, 0.22, 1.15); belly.position.set(0, -0.22, 0.12); g.add(belly);
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0.45, 0); dorsalShape.quadraticCurveTo(0.1, 0.58, -0.68, 0.34); dorsalShape.lineTo(-0.55, 0); dorsalShape.closePath();
  const dorsalGeo = new THREE.ExtrudeGeometry(dorsalShape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  dorsalGeo.translate(0, 0, -0.035); dorsalGeo.rotateY(Math.PI / 2);
  const dorsal = new THREE.Mesh(dorsalGeo, navy); dorsal.position.set(0, 0.36, -0.08); g.add(dorsal);
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0); pecShape.quadraticCurveTo(0.18, 0.34, -0.45, 0.52); pecShape.lineTo(-0.28, 0); pecShape.closePath();
  const pecGeo = new THREE.ExtrudeGeometry(pecShape, { depth: 0.04, bevelEnabled: false });
  for (const side of [-1, 1]) {
    const pec = new THREE.Mesh(pecGeo, darkOrange);
    pec.position.set(side * 0.44, -0.1, 0.25);
    pec.rotation.set(-0.25, side > 0 ? -Math.PI / 2 : Math.PI / 2, -side * 1.05);
    g.add(pec);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), cream); eye.position.set(side * 0.36, 0.14, 0.88); g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), navy); pupil.position.set(side * 0.41, 0.14, 0.94); g.add(pupil);
  }
  const tailPivot = new THREE.Group(); tailPivot.position.set(0, 0, -1.32);
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0.14); tailShape.lineTo(-0.68, 0.62); tailShape.quadraticCurveTo(-0.46, 0.15, -0.26, 0);
  tailShape.quadraticCurveTo(-0.46, -0.15, -0.68, -0.62); tailShape.lineTo(0, -0.14); tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  tailGeo.translate(0, 0, -0.03); tailGeo.rotateY(-Math.PI / 2);
  tailPivot.add(new THREE.Mesh(tailGeo, darkOrange));
  g.add(tailPivot);
  g.userData = { tail: tailPivot };
  g.visible = false; return g;
}

// spatial hash of building footprints, circles, and wall/fence segments for collision
export class Footprints {
  constructor(records, cell = 24) {
    this.cell = cell; this.map = new Map(); this.segMap = new Map();
    for (const r of records) {
      if (!r.solid) continue;
      const [a, b, c, d] = r.bb;
      for (let i = Math.floor(a / cell); i <= Math.floor(c / cell); i++) for (let j = Math.floor(b / cell); j <= Math.floor(d / cell); j++) {
        const k = i * 100000 + j; let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(r);
      }
    }
    this.circles = [];
    this.ignoreRotunda = false;
  }
  addSegments(list) {
    const cell = this.cell;
    for (const s of list) {
      const pad = (s.r || 0.25) + 1;
      const x0 = Math.min(s.x0, s.x1) - pad, x1 = Math.max(s.x0, s.x1) + pad;
      const z0 = Math.min(s.z0, s.z1) - pad, z1 = Math.max(s.z0, s.z1) + pad;
      for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) {
        for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
          const k = i * 100000 + j; let l = this.segMap.get(k); if (!l) this.segMap.set(k, l = []); l.push(s);
        }
      }
    }
  }
  near(x, z) { return this.map.get(Math.floor(x / this.cell) * 100000 + Math.floor(z / this.cell)) || []; }
  nearSegs(x, z) { return this.segMap.get(Math.floor(x / this.cell) * 100000 + Math.floor(z / this.cell)) || []; }
  insideAny(x, z, pad = 0) {
    for (const r of this.near(x, z)) {
      const [a, b, c, d] = r.bb;
      if (x < a - pad || x > c + pad || z < b - pad || z > d + pad) continue;
      if (pointInPoly(x, z, r.p) || (pad && edgeDist(x, z, r.p) < pad)) return r;
    }
    return null;
  }
  // push a circle out of every footprint edge, wall segment, and circle collider near it
  resolve(x, z, rad) {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const r of this.near(x, z)) {
        const [a, b, c, d] = r.bb; if (x < a - rad || x > c + rad || z < b - rad || z > d + rad) continue;
        const p = r.p, ins = pointInPoly(x, z, p);
        let best = 1e9, bx = 0, bz = 0;
        for (let i = 0; i < p.length; i += 2) {
          const j = (i + 2) % p.length;
          const q = closest(x, z, p[i], p[i + 1], p[j], p[j + 1]);
          const dd = Math.hypot(x - q[0], z - q[1]);
          if (dd < best) { best = dd; bx = q[0]; bz = q[1]; }
        }
        if (ins) { const dx = bx - x, dz = bz - z, L = Math.hypot(dx, dz) || 1; x = bx + dx / L * rad; z = bz + dz / L * rad; moved = true; }
        else if (best < rad) { const dx = x - bx, dz = z - bz, L = Math.hypot(dx, dz) || 1; x = bx + dx / L * rad; z = bz + dz / L * rad; moved = true; }
      }
      for (const s of this.nearSegs(x, z)) {
        const q = closest(x, z, s.x0, s.z0, s.x1, s.z1);
        const dx = x - q[0], dz = z - q[1], d = Math.hypot(dx, dz), minD = (s.r || 0.25) + rad;
        if (d < minD) {
          const L = d || 1;
          x = q[0] + (dx / L) * minD;
          z = q[1] + (dz / L) * minD;
          moved = true;
        }
      }
      for (const cc of this.circles) {
        const dx = x - cc.x, dz = z - cc.z, L = Math.hypot(dx, dz);
        if (cc.kind === 'rotunda' && this.ignoreRotunda) {
          // Keep player cleanly inside the Dome Room interior circular wall (r = R - 0.8)
          const maxR = (cc.innerR || (cc.r - 1.2)) - rad;
          if (L > maxR) {
            x = cc.x + (dx / (L || 1)) * maxR;
            z = cc.z + (dz / (L || 1)) * maxR;
            moved = true;
          }
          continue;
        }
        if (L < cc.r + rad) {
          x = cc.x + dx / (L || 1) * (cc.r + rad);
          z = cc.z + dz / (L || 1) * (cc.r + rad);
          moved = true;
        }
      }
      if (!moved) break;
    }
    return [x, z];
  }
}
function pointInPoly(x, z, p) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; } return c; }
function closest(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz; let t = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0; t = Math.max(0, Math.min(1, t)); return [ax + dx * t, az + dz * t]; }
function edgeDist(x, z, p) { let best = 1e9; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; const q = closest(x, z, p[i], p[i + 1], p[j], p[j + 1]); best = Math.min(best, Math.hypot(x - q[0], z - q[1])); } return best; }
