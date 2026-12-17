// Section 7: Minigames Engine for UVA Simulator
// All-ages, positive Grounds traditions. Zero official logos/trademarks.
// Zero per-frame heap allocations in update().
import * as THREE from 'three';
import { store } from './ui.js';
import { SCOTT_STADIUM } from './landmarks.js';

const MEDAL_ORDER = { none: 0, participation: 1, bronze: 2, silver: 3, gold: 4 };
const MEDAL_LABEL = { none: '—', participation: 'PARTICIPATION', bronze: 'BRONZE', silver: 'SILVER', gold: 'GOLD' };
const PROFANITY_BLOCK = [
  'damn','hell','shit','fuck','bitch','ass','bastard','crap','dick','cock','pussy',
  'slut','whore','fag','nigger','nigga','retard','cunt','piss','sex','porn','nude'
];

// Sanitize Beta Bridge custom message: max 24 chars, letters + spaces only, strict filter
export function sanitizeBridgeMessage(raw) {
  const cleaned = String(raw || '').replace(/[^a-zA-Z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (!cleaned) return { ok: false, reason: 'Enter letters only (up to 24 characters).' };
  const lower = cleaned.toLowerCase();
  const compact = lower.replace(/\s+/g, '');
  for (let i = 0; i < PROFANITY_BLOCK.length; i++) {
    const w = PROFANITY_BLOCK[i];
    if (lower.includes(w) || compact.includes(w)) {
      return { ok: false, reason: 'Please keep the message all-ages and Grounds-friendly.' };
    }
  }
  return { ok: true, text: cleaned.toUpperCase() };
}

export const CATEGORIES = [
  { id: 'main', label: 'MAIN FEATURED GAME' },
  { id: 'race', label: 'FOOTRACES & TIME TRIALS' },
  { id: 'arena', label: 'ARENA, ACTION & STEALTH' },
  { id: 'vehicle', label: 'VEHICLES & PARADES' },
  { id: 'rivalry', label: 'RIVALRY SPORTS ARCADE' },
  { id: 'tradition', label: 'TRADITIONS & EVENTS' }
];

// Main game + full Grounds minigame registry
export const MINIGAME_DEFS = [
  // Main featured tradition: Dash the Lawn (all-ages athletic shorts & tee)
  {
    id: 'dash-the-lawn', cat: 'main', num: 'MAIN', name: 'Dash the Lawn',
    location: 'Rotunda South Portico ↔ Homer Statue', mode: 'foot', party: true,
    desc: 'The main Grounds sprint! Suit up in athletic shorts & tee, race from the Rotunda South Portico down the Lawn to tap the Homer Statue, and dash back before the clock beats you.',
    medals: ['Lawn Legend (<55s)', 'Wahoo Sprinter (<80s)', 'Night Runner (<110s)', 'Finisher'],
    kind: 'lawn-dash', match: /\brotunda\b/i, fallback: [0, 35]
  },
  // 7.1 Footraces & Time Trials
  {
    id: 'late-for-class', cat: 'race', num: '01', name: 'Late for Class',
    location: 'McCormick Rd / Alderman Rd', mode: 'foot', party: true,
    desc: 'A randomized schedule assigns 4 academic buildings. Sprint between doors (Shift) before each bell rings.',
    medals: ['Perfect Attendance', 'Dean\'s List', 'Front Row', 'Slept In'],
    kind: 'checkpoint-race', match: /mccormick|alderman/i, fallback: [-320, 120]
  },
  {
    id: 'founders-run', cat: 'race', num: '02', name: '1819: The Founders Run',
    location: 'South Portico of the Rotunda', mode: 'foot', party: true,
    desc: 'Distance time-trial around Grounds celebrating UVA\'s 1819 founding year. Stay on the paved route (R resets).',
    medals: ['Rotunda Loop', 'Grounds Cruiser', 'Jefferson\'s Pace', 'Stroller'],
    kind: 'distance-trial', match: /\brotunda\b/i, fallback: [0, 35]
  },
  {
    id: 'fourth-year-5k', cat: 'race', num: '03', name: 'The Fourth-Year 5K',
    location: '135 Hospital Drive (4Y5K)', mode: 'foot', party: false,
    desc: 'Community of Care 5K route finishing up the Lawn toward the Rotunda. Water stations refill stamina. Unlocks 4Y5K Bib.',
    medals: ['Gold Finisher', 'Silver Finisher', 'Bronze Finisher', 'Finisher'],
    kind: 'checkpoint-race', rewardCosmetic: '4Y5K Finisher Bib',
    match: /hospital|university medical/i, fallback: [195, 360]
  },
  // 7.2 Arena, Action & Stealth
  {
    id: 'dining-wars', cat: 'arena', num: '04', name: 'Dining Wars: O\'Hill vs. Runk vs. Newcomb',
    location: 'Newcomb / O\'Hill / Runk', mode: 'foot', party: true,
    desc: 'Team foam-food showdown! Press F or Click to toss foam snacks, hold capture zones to refill & score. Grants Victory Snack buff.',
    medals: ['Head Chef', 'Sous Chef', 'Line Cook', 'Tasted'],
    kind: 'arcade-action', buff: { name: 'Victory Snack', mult: 1.15, secs: 90 },
    match: /newcomb|o'?hill|observatory hill dining|runk/i, fallback: [-190, 95]
  },
  {
    id: 'scott-field-goals', cat: 'arena', num: '05', name: 'Field Goals at Scott Stadium',
    location: 'Scott Stadium (20-yd line)', mode: 'foot', party: false,
    desc: 'Aim for wind and hold Space to release in the sweet spot. Chain consecutive kicks toward Brian Delaney\'s 15-straight UVA record.',
    medals: ['Record Breaker (15)', 'All-Conference (10)', 'Varsity (5)', 'Rookie'],
    kind: 'meter-streak', target: 15,
    match: /scott stadium/i, fallback: [SCOTT_STADIUM.cx, SCOTT_STADIUM.cz]
  },
  {
    id: 'hoops-shootout', cat: 'arena', num: '06', name: 'Hoops at AFC / Slaughter Courts',
    location: 'Aquatic & Fitness Center / Slaughter', mode: 'foot', party: true,
    desc: 'Classic 5-spot shooting gallery: Free Throw, Left Wing, Top of Arc, Right Wing, Half Court. Release Space in green.',
    medals: ['Sharpshooter (5/5)', 'Hot Hand (4/5)', 'On the Board (2/5)', 'Warmup'],
    kind: 'meter-streak', target: 5,
    match: /aquatic|afc|slaughter|memorial gym/i, fallback: [-440, 260]
  },
  {
    id: 'paint-beta-bridge', cat: 'arena', num: '07', name: 'Paint Beta Bridge',
    location: 'Beta Bridge / Rugby Rd', mode: 'foot', party: true,
    desc: 'Collect 3 paint cans under night cover, dodge sweeping searchlights, and publish a custom 24-letter message onto Beta Bridge.',
    medals: ['Master Muralist', 'Night Painter', 'Brush Hand', 'Spotted'],
    kind: 'stealth-bridge',
    match: /beta bridge|rugby road/i, fallback: [-80, -340]
  },
  {
    id: 'last-hoo-standing', cat: 'arena', num: '08', name: 'Last Hoo Standing',
    location: 'Grounds Overlook Balloon Pad', mode: 'foot', party: true,
    desc: 'Paintball battle royale with a shrinking safe ring across Grounds. Press F/Click to tag, R to reload.',
    medals: ['Champion', 'Finalist', 'Top 5', 'Participant'],
    kind: 'arcade-action',
    match: /madison bowl|mad bowl/i, fallback: [-40, -180]
  },
  // 7.3 Vehicles, Parades & Precision Driving
  {
    id: 'obs-hill-sled', cat: 'vehicle', num: '09', name: 'Snow-Day Sled Race',
    location: 'Observatory Hill Summit', mode: 'sled', party: false,
    desc: '3 timed slalom runs down Observatory Hill with snow overlay. Hold Shift/Space to tuck for speed—don\'t wobble off course!',
    medals: ['Gold Sledder', 'Silver Sledder', 'Bronze Sledder', 'Snow Angel'],
    kind: 'sled-race',
    match: /observatory|mccormick observatory/i, fallback: [-560, 120]
  },
  {
    id: 'team-autocross', cat: 'vehicle', num: '10', name: 'Team Vehicle Autocross',
    location: 'JPJ West / Emmet Parking Lot', mode: 'drive', party: false,
    desc: 'Precision cone-course time trial in student engineering vehicles (Solar Cruiser, Formula Electric, Baja Buggy).',
    medals: ['Gold Lap', 'Silver Lap', 'Bronze Lap', 'Clean Run'],
    kind: 'autocross',
    match: /john paul jones|jpj/i, fallback: [-420, -490]
  },
  {
    id: 'cavalier-ride-in', cat: 'vehicle', num: '11', name: 'The Cavalier\'s Ride-In',
    location: 'Scott Stadium Tunnel', mode: 'ride', party: false,
    desc: 'Lead the ride-in out of the tunnel! Hit cheer spots, keep the gap tight, and press H to sound the bugle horn.',
    medals: ['Crowd Favorite', 'Clean Lead', 'Good Spirit', 'Finisher'],
    kind: 'parade',
    match: /scott stadium/i, fallback: [SCOTT_STADIUM.cx + 15, SCOTT_STADIUM.cz - 45]
  },
  // 7.4 Rivalry Sports Arcade (generic Orange & Blue vs. Maroon & Orange, zero trademarks)
  {
    id: 'rivalry-football', cat: 'rivalry', num: '12', name: 'Rivalry Arcade: Football',
    location: 'Scott Stadium (O&B vs M&O)', mode: 'arcade', party: false,
    desc: 'Orange & Blue vs. Maroon & Orange! 4-drive arcade shootout: nail timing kicks and quick passes to claim the win.',
    medals: ['Blowout Win', 'Clutch Win', 'Close Game', 'Played'],
    kind: 'rivalry-match', sport: 'Football',
    match: /scott stadium/i, fallback: [SCOTT_STADIUM.cx, SCOTT_STADIUM.cz + 10]
  },
  {
    id: 'rivalry-basketball', cat: 'rivalry', num: '13', name: 'Rivalry Arcade: Basketball',
    location: 'JPJ Arena (O&B vs M&O)', mode: 'arcade', party: false,
    desc: '30-second Orange & Blue vs. Maroon & Orange shot-clock battle. Release Space in the green window to drain buckets.',
    medals: ['MVP', 'Winner', 'Overtime', 'Played'],
    kind: 'rivalry-match', sport: 'Basketball',
    match: /john paul jones|jpj/i, fallback: [-370, -460]
  },
  {
    id: 'rivalry-baseball', cat: 'rivalry', num: '14', name: 'Rivalry Arcade: Baseball',
    location: 'Disharoon Park (O&B vs M&O)', mode: 'arcade', party: false,
    desc: 'Bottom of the 9th showdown! Time Space swings cleanly against Maroon & Orange pitches to bring the runners home.',
    medals: ['Walk-Off HR', 'Victory', 'Tie Game', 'Played'],
    kind: 'rivalry-match', sport: 'Baseball',
    match: /disharoon|davenport|baseball/i, fallback: [-350, -560]
  },
  // 7.5 Quick Traditions & Seasonal Events
  {
    id: 'raven-for-poe', cat: 'tradition', num: '15', name: 'A Raven for Poe',
    location: 'Room 13, West Range', mode: 'foot', party: false,
    desc: 'Visit Edgar Allan Poe\'s historic room on West Range to earn a 90 s golden/violet lantern glint buff.',
    medals: ['Nevermore', 'Poet', 'Visitor', 'Explorer'],
    kind: 'tradition-quick', buff: { name: 'Raven Glint', mult: 1.0, secs: 90, glint: true },
    match: /west range|poe|pavill?ion\s*vi/i, fallback: [-85, 130]
  },
  {
    id: 'gus-burger', cat: 'tradition', num: '16', name: 'A Gus Burger at the White Spot',
    location: '1407 University Ave (The Corner)', mode: 'foot', party: false,
    desc: 'Order a classic cheeseburger with fried egg at the Corner landmark. Triggers a 30 s +20% speed burst (2 min cooldown).',
    medals: ['Late-Night Regular', 'Burger Fan', 'First Bite', 'Visitor'],
    kind: 'tradition-quick', buff: { name: 'Gus Burger Boost', mult: 1.2, secs: 30 }, cooldown: 120,
    match: /white spot/i, fallback: [340, 58]
  },
  {
    id: 'lighting-of-the-lawn', cat: 'tradition', num: '17', name: 'Lighting of the Lawn',
    location: 'The Lawn & Rotunda', mode: 'event', party: false,
    desc: 'Toggle warm string lights down the Lawn colonnades with a synthesized chime progression (auto-on in December).',
    medals: ['Illuminated', 'Chime Listener', 'Attendee', 'Guest'],
    kind: 'event-toggle',
    match: /the lawn|\brotunda\b/i, fallback: [0, 95]
  },
  {
    id: 'honor-pledge', cat: 'tradition', num: '18', name: 'Sign the Honor Pledge',
    location: 'The Rotunda', mode: 'tradition', party: false,
    desc: 'Record a permanent dated entry in your Logbook acknowledging the community of trust tradition.',
    medals: ['Signed', 'Signed', 'Signed', 'Signed'],
    kind: 'pledge',
    match: /\brotunda\b/i, fallback: [0, 18]
  }
];

function defaultLogbook() {
  return {
    records: {},          // id -> { medal, best, plays, lastDate }
    cosmetics: [],        // unlocked strings
    honorSigned: null,    // ISO date string
    bridgeMsg: 'WAHOO WA',
    lawnLightsOn: new Date().getMonth() === 11
  };
}

export class MinigameManager {
  constructor(scene, W, app) {
    this.scene = scene;
    this.W = W;
    this.app = app;
    this.logbook = Object.assign(defaultLogbook(), store.get('minigames', {}));
    this.active = null;
    this.buff = null;          // { name, mult, endsAt, glint }
    this.gusCooldownUntil = 0;
    this.stamina = 100;
    this.bridgeTex = null;
    this.bridgeMesh = null;
    this.pins = [];
    this.pinGroup = new THREE.Group();
    this.pinGroup.name = 'minigame-pins';
    this.lightsGroup = new THREE.Group();
    this.lightsGroup.name = 'lighting-of-the-lawn';
    this.snowGroup = null;
    this.snowGeo = null;
    this.meterVal = 0;
    this.meterDir = 1;
    this.meterHolding = false;
    this.actionCooldown = 0;
    this.oobTimer = 0;
    this.glintMesh = null;
    this.hornCooldown = 0;
    this._hudKey = '';

    this._resolveLocations();
    this._buildPins();
    this._buildLawnLights();
    this._buildBetaBridgeSign();
    this._buildGlint();
    this._buildGtFx();
    scene.add(this.pinGroup);
    scene.add(this.lightsGroup);
    this.lightsGroup.visible = !!this.logbook.lawnLightsOn;
  }

  _buildGtFx() {
    // 1. Floating 3D directional chevron arrow hovering ahead of the player
    this.arrowGroup = new THREE.Group();
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a, side: THREE.DoubleSide });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 1.05), arrowMat);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.82, 4), arrowMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.88;
    const outline = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.05, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x232d4b, transparent: true, opacity: 0.7 })
    );
    outline.rotation.x = Math.PI / 2;
    this.arrowGroup.add(shaft, tip, outline);
    this.arrowGroup.visible = false;
    this.scene.add(this.arrowGroup);

    // 2. Glowing 3D checkpoint gate arch (pillars + crossbar + pulsing ground ring)
    this.gateGroup = new THREE.Group();
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1b2744, roughness: 0.5 });
    const glowOrange = new THREE.MeshBasicMaterial({ color: 0xe57200 });
    const postGeo = new THREE.BoxGeometry(0.55, 8.2, 0.55);
    const pL = new THREE.Mesh(postGeo, navyMat); pL.position.set(-4.6, 4.1, 0);
    const pR = new THREE.Mesh(postGeo, navyMat); pR.position.set(4.6, 4.1, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.85, 0.68), glowOrange); bar.position.set(0, 8.0, 0);
    const gRingGeo = new THREE.TorusGeometry(4.6, 0.22, 8, 32); gRingGeo.rotateX(Math.PI / 2);
    this.gateRing = new THREE.Mesh(gRingGeo, new THREE.MeshBasicMaterial({ color: 0xffa033, transparent: true, opacity: 0.85 }));
    this.gateRing.position.y = 0.25;
    this.gateGroup.add(pL, pR, bar, this.gateRing);
    this.gateGroup.visible = false;
    this.scene.add(this.gateGroup);

    // 3. Pool of 8 flying 3D foam/paintball projectiles (F key)
    this.projectiles = [];
    const projGeo = new THREE.SphereGeometry(0.28, 8, 6);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(projGeo, new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xe57200 : 0x38bdf8 }));
      m.visible = false;
      this.scene.add(m);
      this.projectiles.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    // 4. Arcing 3D sports ball (Space key in Field Goals / Hoops / Rivalry)
    this.arcBall = {
      mesh: new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe57200, roughness: 0.4 })),
      active: false, vx: 0, vy: 0, vz: 0, life: 0
    };
    this.arcBall.mesh.visible = false;
    this.scene.add(this.arcBall.mesh);

    // 5. 6 slalom/cone gates for Snow-Day Sled Race & Autocross
    this.slalomGroup = new THREE.Group();
    this.slalomGates = [];
    const coneGeo = new THREE.ConeGeometry(0.45, 1.5, 8);
    const cMatO = new THREE.MeshBasicMaterial({ color: 0xe57200 });
    const cMatW = new THREE.MeshBasicMaterial({ color: 0xf8f8f6 });
    for (let i = 0; i < 6; i++) {
      const gg = new THREE.Group();
      const lC = new THREE.Mesh(coneGeo, i % 2 === 0 ? cMatO : cMatW); lC.position.set(-4.2, 0.75, 0);
      const rC = new THREE.Mesh(coneGeo, i % 2 === 0 ? cMatW : cMatO); rC.position.set(4.2, 0.75, 0);
      gg.add(lC, rC);
      this.slalomGroup.add(gg);
      this.slalomGates.push(gg);
    }
    this.slalomGroup.visible = false;
    this.scene.add(this.slalomGroup);

    // 6. Paint Beta Bridge: 3 floating paint cans + 2 sweeping searchlight cones
    this.bridgeFx = new THREE.Group();
    this.paintCans = [];
    const canGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.95, 12);
    const canColors = [0xe57200, 0x38bdf8, 0xfacc15];
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(canGeo, new THREE.MeshBasicMaterial({ color: canColors[i] }));
      this.bridgeFx.add(c);
      this.paintCans.push({ mesh: c, x: 0, z: 0, taken: false });
    }
    const beamGeo = new THREE.ConeGeometry(5.5, 22, 16, 1, true);
    beamGeo.translate(0, -11, 0);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    this.searchL = new THREE.Mesh(beamGeo, beamMat);
    this.searchR = new THREE.Mesh(beamGeo, beamMat);
    this.bridgeFx.add(this.searchL, this.searchR);
    this.bridgeFx.visible = false;
    this.scene.add(this.bridgeFx);
  }

  _launchProjectile(colorHex = 0xe57200, speed = 28) {
    const p = this.projectiles.find(x => !x.active) || this.projectiles[0];
    const P = this.app.player;
    const yaw = P.yaw;
    p.mesh.material.color.setHex(colorHex);
    p.mesh.position.set(P.pos.x + Math.sin(yaw) * 0.9, P.pos.y + 1.45, P.pos.z + Math.cos(yaw) * 0.9);
    p.vx = Math.sin(yaw) * speed;
    p.vy = 5.2;
    p.vz = Math.cos(yaw) * speed;
    p.life = 1.6;
    p.active = true;
    p.mesh.visible = true;
  }

  _launchArcBall(made) {
    const P = this.app.player;
    const b = this.arcBall;
    const yaw = P.yaw + (made ? 0 : 0.22);
    b.mesh.position.set(P.pos.x, P.pos.y + 1.35, P.pos.z);
    b.vx = Math.sin(yaw) * 18;
    b.vy = made ? 13.5 : 10.5;
    b.vz = Math.cos(yaw) * 18;
    b.life = 1.9;
    b.active = true;
    b.mesh.visible = true;
  }

  save() { store.set('minigames', this.logbook); }

  _resolveLocations() {
    const lms = this.W.landmarks || [];
    const AV = this.W.AV;
    for (let i = 0; i < MINIGAME_DEFS.length; i++) {
      const def = MINIGAME_DEFS[i];
      if (def.id === 'dash-the-lawn' && AV?.rot) {
        def.x = AV.rot.x + AV.ax * 30;
        def.z = AV.rot.z + AV.az * 30;
      } else {
        const hit = lms.find(l => l.name && def.match.test(l.name));
        def.x = hit ? hit.x : def.fallback[0];
        def.z = hit ? hit.z : def.fallback[1];
      }
      def.y = this.W.terrain.heightAt(def.x, def.z);
    }
    // Locate Homer Statue on the Lawn for Dash the Lawn turnaround
    const pts = this.W.world?.points || [];
    const homer = pts.find(p => p.n && /homer/i.test(p.n));
    if (homer) {
      this.homerPos = { name: 'Homer Statue', x: homer.x, z: homer.z };
    } else if (AV?.rot) {
      this.homerPos = { name: 'Homer Statue', x: AV.rot.x + AV.ax * 215, z: AV.rot.z + AV.az * 215 };
    } else {
      this.homerPos = { name: 'South Lawn', x: 0, z: 215 };
    }
  }

  _buildPins() {
    const ringGeo = new THREE.TorusGeometry(2.1, 0.14, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.16, 0.42, 16, 10, 1, true);
    beamGeo.translate(0, 8, 0);

    for (let i = 0; i < MINIGAME_DEFS.length; i++) {
      const def = MINIGAME_DEFS[i];
      const hex = def.cat === 'race' ? 0xe57200 : def.cat === 'arena' ? 0xef4444 : def.cat === 'vehicle' ? 0x38bdf8 : def.cat === 'rivalry' ? 0xa855f7 : 0xfacc15;
      const g = new THREE.Group();
      g.position.set(def.x, def.y + 0.18, def.z);
      const ringMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.85 });
      const beamMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      g.add(ring, beam);
      this.pinGroup.add(g);
      this.pins.push({ def, group: g, ring, beam });
    }
  }

  _buildLawnLights() {
    const AV = this.W.AV;
    if (!AV || !AV.rot) return;
    const rx = AV.rot.x, rz = AV.rot.z, ax = AV.ax, az = AV.az, lx = -az, lz = ax;
    const bulbGeo = new THREE.SphereGeometry(0.18, 6, 5);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd782 });
    const count = 88;
    const mesh = new THREE.InstancedMesh(bulbGeo, bulbMat, count);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let side of [-1, 1]) {
      for (let i = 0; i < 40 && idx < count; i++) {
        const along = 36 + i * 4.8;
        const px = rx + ax * along + lx * (side * 24.5);
        const pz = rz + az * along + lz * (side * 24.5);
        const py = this.W.terrain.heightAt(px, pz) + 4.4 + (i % 2 === 0 ? 0.35 : 0);
        dummy.position.set(px, py, pz);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    for (let i = 0; i < 8 && idx < count; i++) {
      const lat = -16 + i * 4.5;
      const px = rx + ax * 26 + lx * lat;
      const pz = rz + az * 26 + lz * lat;
      dummy.position.set(px, this.W.terrain.heightAt(px, pz) + 5.8, pz);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx++, dummy.matrix);
    }
    mesh.count = idx;
    mesh.instanceMatrix.needsUpdate = true;
    this.lightsGroup.add(mesh);
  }

  _buildBetaBridgeSign() {
    const def = MINIGAME_DEFS.find(d => d.id === 'paint-beta-bridge');
    if (!def) return;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    this.bridgeCanvas = c;
    this.bridgeTex = new THREE.CanvasTexture(c);
    this.bridgeTex.colorSpace = THREE.SRGBColorSpace;
    this._renderBridgeText(this.logbook.bridgeMsg || 'WAHOO WA');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 2.6),
      new THREE.MeshBasicMaterial({ map: this.bridgeTex, side: THREE.DoubleSide })
    );
    sign.position.set(def.x, def.y + 4.8, def.z);
    this.scene.add(sign);
    this.bridgeMesh = sign;
  }

  _renderBridgeText(txt) {
    const ctx = this.bridgeCanvas.getContext('2d');
    ctx.fillStyle = '#1b2436';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = '#e57200';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 504, 88);
    ctx.fillStyle = '#f8f5ef';
    ctx.font = '800 38px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 256, 48);
    this.bridgeTex.needsUpdate = true;
  }

  _buildGlint() {
    const g = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.85 })
    );
    g.visible = false;
    this.scene.add(g);
    this.glintMesh = g;
  }

  _ensureSnow(on) {
    if (!on) {
      if (this.snowGroup) this.snowGroup.visible = false;
      return;
    }
    if (!this.snowGroup) {
      const n = 420;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 90;
        pos[i * 3 + 1] = Math.random() * 40;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, transparent: true, opacity: 0.85 }));
      this.snowGeo = geo;
      this.snowGroup = pts;
      this.scene.add(pts);
    }
    this.snowGroup.visible = true;
  }

  getSpeedMultiplier() {
    if (this.buff && performance.now() < this.buff.endsAt) return this.buff.mult || 1.0;
    return 1.0;
  }

  getActiveBuffLabel() {
    if (!this.buff) return '';
    const rem = Math.ceil((this.buff.endsAt - performance.now()) / 1000);
    if (rem <= 0) { this.buff = null; return ''; }
    return `${this.buff.name} (${rem}s)`;
  }

  nearestPin(x, z, maxDist = 11) {
    let best = null, bestD = maxDist;
    for (let i = 0; i < this.pins.length; i++) {
      const d = Math.hypot(this.pins[i].def.x - x, this.pins[i].def.z - z);
      if (d < bestD) { bestD = d; best = this.pins[i].def; }
    }
    return best;
  }

  recordResult(id, medal, scoreVal, labelText) {
    const prev = this.logbook.records[id] || { medal: 'none', best: null, plays: 0 };
    prev.plays += 1;
    prev.lastDate = new Date().toISOString().slice(0, 10);
    if (MEDAL_ORDER[medal] > MEDAL_ORDER[prev.medal || 'none']) prev.medal = medal;
    if (scoreVal !== null && scoreVal !== undefined) prev.best = scoreVal;
    this.logbook.records[id] = prev;
    const def = MINIGAME_DEFS.find(d => d.id === id);
    if (def?.rewardCosmetic && !this.logbook.cosmetics.includes(def.rewardCosmetic)) {
      this.logbook.cosmetics.push(def.rewardCosmetic);
    }
    this.save();
    this.app.toast(`${def ? def.name : id} · ${MEDAL_LABEL[medal] || medal}${labelText ? ' · ' + labelText : ''}`, 4200);
  }

  _playChimes(notes = [523.25, 659.25, 783.99, 1046.5]) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.app.audio?.ctx || new AC();
      const now = ctx.currentTime;
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.22);
        gain.gain.setValueAtTime(0.0001, now + i * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.22 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + 0.85);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now + i * 0.22); osc.stop(now + i * 0.22 + 0.9);
      });
    } catch (e) {}
  }

  toggleLawnLights() {
    this.logbook.lawnLightsOn = !this.logbook.lawnLightsOn;
    this.lightsGroup.visible = this.logbook.lawnLightsOn;
    this.save();
    if (this.logbook.lawnLightsOn) {
      this._playChimes([523.25, 659.25, 783.99, 987.77, 1046.5]);
      this.recordResult('lighting-of-the-lawn', 'gold', 'ON', 'Lights & chimes active!');
    } else {
      this.app.toast('Lighting of the Lawn turned off.');
    }
  }

  signHonorPledge() {
    const today = new Date().toISOString().slice(0, 10);
    this.logbook.honorSigned = today;
    this.recordResult('honor-pledge', 'gold', today, 'Signed in Logbook');
  }

  openLobby(def, openModal, closeModal, startGameFn, setTravelModeFn) {
    if (typeof def === 'string') def = MINIGAME_DEFS.find(d => d.id === def);
    if (!def) return;
    const rec = this.logbook.records[def.id];
    const bestText = rec ? `${MEDAL_LABEL[rec.medal]} · Plays: ${rec.plays}${rec.best !== null ? ' · Best: ' + rec.best : ''}` : 'Not played yet';
    const isPledge = def.kind === 'pledge';
    const isEvent = def.kind === 'event-toggle';
    const isBridge = def.kind === 'stealth-bridge';

    openModal(`<div class="hd"><div><div class="lab"><b></b>MINIGAME ${def.num} · ${def.location.toUpperCase()}</div><h2>${def.name}</h2></div><button class="x" data-close>CLOSE</button></div>
      <div class="sec"><p>${def.desc}</p><p class="note">Personal Best: <b>${bestText}</b>${def.party ? ' · Party mode supported (Solo active)' : ''}</p>
      ${isPledge && this.logbook.honorSigned ? `<p class="note" style="color:#ffb25a">Signed permanently on ${this.logbook.honorSigned}.</p>` : ''}
      ${isBridge ? `<div style="margin-top:10px"><div class="lab">CUSTOM BETA BRIDGE MESSAGE (LETTERS ONLY, MAX 24)</div><input id="mg-bridge-in" type="text" maxlength="24" value="${this.logbook.bridgeMsg || 'WAHOO WA'}"><div class="note" id="mg-bridge-msg">Current message shown on Beta Bridge in 3D.</div></div>` : ''}
      </div>
      <div class="ft">
        <button class="ghost" id="mg-tp">GO TO PIN</button>
        <button class="go" id="mg-start">${isEvent ? (this.logbook.lawnLightsOn ? 'TURN LIGHTS OFF' : 'LIGHT THE LAWN') : isPledge ? (this.logbook.honorSigned ? 'VIEW SIGNED DATE' : 'SIGN PLEDGE') : 'START SOLO'}</button>
      </div>`, root => {
      root.querySelector('#mg-tp').onclick = () => {
        closeModal();
        if (this.app.mode !== 'play') startGameFn('lawn');
        this.app.player.place(def.x, def.z, 0);
        this.app.toast(`At ${def.location}`);
      };
      root.querySelector('#mg-start').onclick = () => {
        if (isEvent) { this.toggleLawnLights(); closeModal(); return; }
        if (isPledge) { this.signHonorPledge(); closeModal(); return; }
        if (isBridge) {
          const val = root.querySelector('#mg-bridge-in')?.value;
          const res = sanitizeBridgeMessage(val);
          if (!res.ok) { root.querySelector('#mg-bridge-msg').textContent = res.reason; return; }
          this.logbook.bridgeMsg = res.text;
          this._renderBridgeText(res.text);
          this.save();
        }
        closeModal();
        if (this.app.mode !== 'play') startGameFn('lawn');
        this.start(def, setTravelModeFn);
      };
    });
  }

  start(def, setTravelModeFn) {
    this.stop(true);
    setTravelModeFn?.('walk');
    const P = this.app.player;
    this.stamina = 100;
    this.meterVal = 0; this.meterDir = 1; this.meterHolding = false;
    this.oobTimer = 0;
    const base = {
      def,
      started: performance.now(),
      score: 0,
      target: def.target || 5,
      streak: 0,
      attempts: 0,
      checkpoints: [],
      cpIndex: 0,
      startX: def.x, startZ: def.z,
      lastX: def.x, lastZ: def.z,
      dist: 0,
      ammo: 10,
      cans: 0,
      run: 1,
      timeLeft: def.id === 'founders-run' ? 182 : def.id === 'dining-wars' ? 60 : def.id === 'rivalry-basketball' ? 30 : def.id === 'last-hoo-standing' ? 75 : 90,
      hudText: ''
    };

    if (def.kind === 'tradition-quick') {
      if (def.id === 'gus-burger' && performance.now() < this.gusCooldownUntil) {
        const wait = Math.ceil((this.gusCooldownUntil - performance.now()) / 1000);
        this.app.toast(`Gus Burger cooldown: ${wait}s remaining.`);
        return;
      }
      P.place(def.x, def.z, 0);
      if (def.buff) {
        this.buff = { name: def.buff.name, mult: def.buff.mult, endsAt: performance.now() + def.buff.secs * 1000, glint: !!def.buff.glint };
      }
      if (def.cooldown) this.gusCooldownUntil = performance.now() + def.cooldown * 1000;
      this.recordResult(def.id, 'gold', 'ACTIVE', def.buff ? `${def.buff.name} for ${def.buff.secs}s` : '');
      return;
    }

    if (def.kind === 'lawn-dash') {
      const AV = this.W.AV;
      const rotX = AV?.rot ? AV.rot.x + AV.ax * 30 : def.x;
      const rotZ = AV?.rot ? AV.rot.z + AV.az * 30 : def.z;
      const startYaw = Math.atan2(this.homerPos.x - rotX, this.homerPos.z - rotZ);
      base.checkpoints = [
        { name: this.homerPos.name, x: this.homerPos.x, z: this.homerPos.z },
        { name: 'Rotunda South Portico', x: rotX, z: rotZ }
      ];
      this.app.setTempLook?.({ bottom: 'Shorts', bottomName: 'Navy', topName: 'White', hat: 'none' });
      P.place(rotX, rotZ, startYaw);
    } else if (def.kind === 'checkpoint-race') {
      const pool = (this.W.landmarks || []).filter(l => l.name && /hall|library|rotunda|chapel|memorial|pavilion/i.test(l.name));
      const picks = [];
      for (let i = 0; i < Math.min(4, pool.length); i++) {
        picks.push(pool[(i * 7 + Math.floor(Math.random() * 5)) % pool.length]);
      }
      if (!picks.length) picks.push({ name: 'The Rotunda', x: 0, z: 20 });
      base.checkpoints = picks.map(p => ({ name: p.name, x: p.x, z: p.z }));
      P.place(def.x, def.z, 0);
    } else if (def.kind === 'sled-race' || def.kind === 'autocross') {
      if (def.kind === 'sled-race') this._ensureSnow(true);
      this.slalomGroup.visible = true;
      for (let i = 0; i < this.slalomGates.length; i++) {
        const sx = def.x + (i % 2 === 0 ? 5.5 : -5.5);
        const sz = def.z + (i + 1) * 18;
        this.slalomGates[i].position.set(sx, this.W.terrain.heightAt(sx, sz), sz);
      }
      P.place(def.x, def.z, 0);
    } else if (def.kind === 'stealth-bridge') {
      this.bridgeFx.visible = true;
      for (let i = 0; i < this.paintCans.length; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.5;
        const cx = def.x + Math.cos(ang) * 26;
        const cz = def.z + Math.sin(ang) * 26;
        this.paintCans[i].x = cx; this.paintCans[i].z = cz; this.paintCans[i].taken = false;
        this.paintCans[i].mesh.visible = true;
        this.paintCans[i].mesh.position.set(cx, this.W.terrain.heightAt(cx, cz) + 1.3, cz);
      }
      this.searchL.position.set(def.x - 10, def.y + 18, def.z);
      this.searchR.position.set(def.x + 10, def.y + 18, def.z);
      P.place(def.x, def.z, 0);
    } else {
      P.place(def.x, def.z, 0);
    }

    this.active = base;
    this.app.toast(`Started: ${def.name} · R resets · Esc exits`);
    this._syncHud(true);
  }

  stop(silent = false) {
    if (!this.active) return;
    const wasDash = this.active.def.kind === 'lawn-dash';
    const name = this.active.def.name;
    this.active = null;
    if (wasDash) this.app.setTempLook?.(null);
    this._ensureSnow(false);
    this.arrowGroup.visible = false;
    this.gateGroup.visible = false;
    this.slalomGroup.visible = false;
    this.bridgeFx.visible = false;
    const el = document.getElementById('mg-hud');
    if (el) el.classList.add('hide');
    if (!silent) this.app.toast(`Exited ${name}.`);
  }

  handleResetKey() {
    if (!this.active) return false;
    const P = this.app.player;
    P.place(this.active.lastX, this.active.lastZ, 0);
    this.oobTimer = 0;
    this.app.toast('Reset to last valid checkpoint.');
    return true;
  }

  handleAction(code) {
    if (!this.active) return false;
    const A = this.active, def = A.def;
    if (code === 'KeyH' && def.id === 'cavalier-ride-in') {
      if (this.hornCooldown <= 0) {
        this._playChimes([392, 523.25, 659.25]);
        A.score += 10;
        this.hornCooldown = 1.5;
        this.app.toast('Bugle horn! Crowd cheers +10');
      }
      return true;
    }
    if (code === 'KeyR' && def.id === 'last-hoo-standing') {
      A.ammo = 10;
      this.app.toast('Paintball marker reloaded!');
      return true;
    }
    if (code === 'KeyF' && (def.id === 'dining-wars' || def.id === 'last-hoo-standing')) {
      if (A.ammo <= 0) { this.app.toast('Out of ammo! Press R or stand in a zone.'); return true; }
      A.ammo -= 1;
      A.score += 1;
      this._launchProjectile(def.id === 'dining-wars' ? 0xfacc15 : 0x38bdf8, 28);
      const quips = def.id === 'dining-wars'
        ? ['Waffled. Syrup everywhere.', 'Pancaked!', 'Tater-totted.']
        : ['Tagged! Nice shot.', 'Splatted!'];
      this.app.toast(quips[A.score % quips.length]);
      if (A.ammo === 0 && def.id === 'dining-wars') A.ammo = 6;
      return true;
    }
    if (code === 'Space' && (def.kind === 'meter-streak' || def.kind === 'rivalry-match')) {
      this._triggerMeterShot();
      return true;
    }
    return false;
  }

  _triggerMeterShot() {
    const A = this.active, def = A.def;
    if (!A) return;
    const v = this.meterVal;
    A.attempts += 1;
    const hit = v >= 0.42 && v <= 0.64;
    this._launchArcBall(hit);
    if (hit) {
      A.streak += 1;
      A.score += def.sport === 'Basketball' ? 2 : def.sport === 'Football' ? 3 : 1;
      this._playChimes([659.25, 880]);
      this.app.toast(def.id === 'scott-field-goals' ? `GOOD! Streak: ${A.streak}/${A.target}` : `SCORE! ${A.score}`);
    } else {
      A.streak = 0;
      this.app.toast(def.id === 'scott-field-goals' ? 'Wide! Streak reset.' : 'Missed! Try the green sweet spot.');
    }
    if (def.kind === 'meter-streak' && A.attempts >= (def.id === 'scott-field-goals' ? 15 : 5)) {
      const m = A.score >= def.target ? 'gold' : A.score >= Math.ceil(def.target * 0.6) ? 'silver' : A.score >= 1 ? 'bronze' : 'participation';
      this.recordResult(def.id, m, A.score, `${A.score} made`);
      this.stop(true);
    } else if (def.kind === 'rivalry-match' && A.attempts >= 5 && def.sport !== 'Basketball') {
      const opp = 3;
      const m = A.score > opp ? 'gold' : A.score === opp ? 'silver' : 'bronze';
      this.recordResult(def.id, m, `${A.score}-${opp}`, `O&B ${A.score} - M&O ${opp}`);
      this.stop(true);
    }
  }

  update(dt, tAll, keys, camera) {
    if (this.hornCooldown > 0) this.hornCooldown -= dt;

    // Update flying projectiles & arcing sports ball (zero allocations)
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) continue;
      pr.life -= dt;
      pr.vy -= 14 * dt;
      pr.mesh.position.x += pr.vx * dt;
      pr.mesh.position.y += pr.vy * dt;
      pr.mesh.position.z += pr.vz * dt;
      if (pr.life <= 0) { pr.active = false; pr.mesh.visible = false; }
    }
    if (this.arcBall.active) {
      const b = this.arcBall;
      b.life -= dt;
      b.vy -= 16 * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      b.mesh.rotation.x += dt * 10;
      if (b.life <= 0) { b.active = false; b.mesh.visible = false; }
    }

    // Subtle floating pulse on start pins (zero allocations)
    for (let i = 0; i < this.pins.length; i++) {
      const p = this.pins[i];
      p.ring.rotation.z = tAll * 0.6 + i * 0.4;
      p.beam.visible = !this.active;
    }

    // Raven for Poe golden/violet glint buff
    const hasGlint = this.buff && this.buff.glint && performance.now() < this.buff.endsAt;
    this.glintMesh.visible = !!hasGlint;
    if (hasGlint) {
      const P = this.app.player.pos;
      this.glintMesh.position.set(P.x + Math.cos(tAll * 2.5) * 0.95, P.y + 2.15 + Math.sin(tAll * 3.8) * 0.16, P.z + Math.sin(tAll * 2.5) * 0.95);
      this.glintMesh.rotation.y = tAll * 4;
    }

    // Snow overlay follows player during Snow-Day Sled Race
    if (this.snowGroup && this.snowGroup.visible) {
      const P = this.app.player.pos;
      this.snowGroup.position.set(P.x, P.y - 5, P.z);
    }

    const A = this.active;
    if (!A) {
      this.arrowGroup.visible = false;
      this.gateGroup.visible = false;
      return;
    }
    const def = A.def;
    const P = this.app.player.pos;
    const elapsed = (performance.now() - A.started) / 1000;

    // Stamina drain/recover during footraces
    const sprinting = !!(keys.ShiftLeft || keys.ShiftRight);
    if (sprinting && this.app.player.speed > 1.5) this.stamina = Math.max(0, this.stamina - dt * 16);
    else this.stamina = Math.min(100, this.stamina + dt * 12);

    // Distance tracking
    const stepD = Math.hypot(P.x - A.lastX, P.z - A.lastZ);
    if (stepD < 30 && stepD > 0.05) { A.dist += stepD; A.lastX = P.x; A.lastZ = P.z; }

    // Determine active 3D target for GT-style chevron arrow & glowing checkpoint gate arch
    let targetX = null, targetZ = null;
    if (def.kind === 'checkpoint-race' || def.kind === 'lawn-dash') {
      const cp = A.checkpoints[A.cpIndex];
      if (cp) { targetX = cp.x; targetZ = cp.z; }
    } else if (def.kind === 'stealth-bridge') {
      const nextCan = this.paintCans.find(c => !c.taken);
      if (nextCan) { targetX = nextCan.x; targetZ = nextCan.z; }
      else { targetX = def.x; targetZ = def.z; }
    } else if (def.kind === 'sled-race' || def.kind === 'autocross') {
      targetX = def.x; targetZ = def.z + 108;
    }

    if (targetX !== null && targetZ !== null) {
      const dTarget = Math.hypot(targetX - P.x, targetZ - P.z);
      A.targetDist = dTarget;
      const yawTo = Math.atan2(targetX - P.x, targetZ - P.z);
      this.arrowGroup.visible = dTarget > 3;
      this.arrowGroup.position.set(P.x + Math.sin(yawTo) * 2.1, P.y + 3.05 + Math.sin(tAll * 5) * 0.16, P.z + Math.cos(yawTo) * 2.1);
      this.arrowGroup.rotation.set(0, yawTo, 0);

      this.gateGroup.visible = true;
      this.gateGroup.position.set(targetX, this.W.terrain.heightAt(targetX, targetZ), targetZ);
      this.gateGroup.rotation.y = yawTo;
      const pulse = 1 + Math.sin(tAll * 4.5) * 0.06;
      this.gateRing.scale.set(pulse, pulse, 1);
    } else {
      A.targetDist = null;
      this.arrowGroup.visible = false;
      this.gateGroup.visible = false;
    }

    // Sweeping shot meter for timing minigames
    if (def.kind === 'meter-streak' || def.kind === 'rivalry-match') {
      this.meterVal += this.meterDir * dt * 1.15;
      if (this.meterVal >= 1) { this.meterVal = 1; this.meterDir = -1; }
      else if (this.meterVal <= 0) { this.meterVal = 0; this.meterDir = 1; }
    }

    // Checkpoint race & Dash the Lawn progression
    if (def.kind === 'checkpoint-race' || def.kind === 'lawn-dash') {
      const cp = A.checkpoints[A.cpIndex];
      if (cp && Math.hypot(P.x - cp.x, P.z - cp.z) < 20) {
        A.cpIndex += 1;
        if (def.kind === 'lawn-dash' && A.cpIndex === 1) {
          this._playChimes([523.25, 659.25, 783.99]);
          this.app.toast('Homer tapped! Sprint back to the Rotunda!');
        } else {
          this._playChimes([587.33, 880]);
          this.app.toast(`Reached ${cp.name}!`);
        }
        if (A.cpIndex >= A.checkpoints.length) {
          const m = def.kind === 'lawn-dash'
            ? (elapsed < 55 ? 'gold' : elapsed < 80 ? 'silver' : elapsed < 110 ? 'bronze' : 'participation')
            : (elapsed < 65 ? 'gold' : elapsed < 110 ? 'silver' : 'bronze');
          if (def.kind === 'lawn-dash') this._playChimes([523.25, 659.25, 783.99, 1046.5]);
          this.recordResult(def.id, m, `${elapsed.toFixed(1)}s`, `${elapsed.toFixed(1)}s`);
          this.stop(true);
          return;
        }
      }
    }

    // Stealth Beta Bridge: floating cans + sweeping searchlight cones
    if (def.kind === 'stealth-bridge') {
      this.searchL.rotation.z = Math.sin(tAll * 0.85) * 0.45;
      this.searchR.rotation.z = Math.cos(tAll * 0.72) * 0.45;
      for (let i = 0; i < this.paintCans.length; i++) {
        const c = this.paintCans[i];
        if (c.taken) continue;
        c.mesh.rotation.y = tAll * 2.4;
        c.mesh.position.y = this.W.terrain.heightAt(c.x, c.z) + 1.3 + Math.sin(tAll * 3.5 + i) * 0.25;
        if (Math.hypot(P.x - c.x, P.z - c.z) < 7.5 || elapsed > (A.cans + 1) * 7) {
          c.taken = true; c.mesh.visible = false; A.cans += 1;
          this._playChimes([523.25, 659.25]);
          this.app.toast(`Paint can ${A.cans}/3 collected!`);
        }
      }
      if (A.cans >= 3 && Math.hypot(P.x - def.x, P.z - def.z) < 28) {
        this._renderBridgeText(this.logbook.bridgeMsg || 'WAHOO WA');
        this.recordResult(def.id, 'gold', this.logbook.bridgeMsg, `Painted: ${this.logbook.bridgeMsg}`);
        this.stop(true);
        return;
      }
    }

    // Timed modes countdown
    if (def.kind === 'distance-trial' || def.kind === 'arcade-action' || def.kind === 'sled-race' || def.kind === 'autocross' || def.kind === 'parade' || (def.kind === 'rivalry-match' && def.sport === 'Basketball')) {
      A.timeLeft -= dt;
      if (A.timeLeft <= 0) {
        if (def.buff) {
          this.buff = { name: def.buff.name, mult: def.buff.mult, endsAt: performance.now() + def.buff.secs * 1000 };
        }
        const m = A.score >= 5 || A.dist >= 250 ? 'gold' : A.score >= 2 || A.dist >= 100 ? 'silver' : 'bronze';
        this.recordResult(def.id, m, def.kind === 'distance-trial' ? `${Math.round(A.dist)}m` : A.score, null);
        this.stop(true);
        return;
      }
    }

    this._syncHud(false, elapsed);
  }

  _syncHud(force = false, elapsed = 0) {
    const el = document.getElementById('mg-hud');
    if (!el || !this.active) return;
    const A = this.active, def = A.def;
    let obj = '', hint = '';
    if (def.kind === 'lawn-dash') {
      const cp = A.checkpoints[A.cpIndex];
      obj = A.cpIndex === 0 ? `LEG 1/2: TAP ${cp ? cp.name.toUpperCase() : 'HOMER STATUE'}` : 'LEG 2/2: SPRINT BACK TO THE ROTUNDA!';
      hint = '<span class="k">SHIFT</span>SPRINT';
    } else if (def.kind === 'checkpoint-race') {
      const cp = A.checkpoints[A.cpIndex];
      obj = cp ? `STOP ${A.cpIndex + 1}/${A.checkpoints.length}: ${cp.name}` : 'FINISH!';
      hint = '<span class="k">SHIFT</span>SPRINT';
    } else if (def.kind === 'distance-trial') {
      obj = `${Math.round(A.dist)} m · ${Math.ceil(A.timeLeft)}s left`;
      hint = '<span class="k">SHIFT</span>SPRINT';
    } else if (def.kind === 'stealth-bridge') {
      obj = A.cans < 3 ? `COLLECT PAINT CANS (${A.cans}/3)` : 'HEAD TO BETA BRIDGE TO PAINT!';
      hint = '<span class="k">SHIFT</span>WEAVE';
    } else if (def.kind === 'meter-streak' || def.kind === 'rivalry-match') {
      obj = `SCORE ${A.score} · SHOT ${A.attempts} · HIT THE GREEN BAR`;
      hint = '<span class="k">SPACE</span>SHOOT';
    } else if (def.id === 'dining-wars' || def.id === 'last-hoo-standing') {
      obj = `SCORE ${A.score} · AMMO ${A.ammo} · ${Math.ceil(A.timeLeft)}s`;
      hint = '<span class="k">F</span>FIRE';
    } else if (def.id === 'cavalier-ride-in') {
      obj = `CHEER ${A.score} · ${Math.ceil(A.timeLeft)}s`;
      hint = '<span class="k">H</span>BUGLE HORN';
    } else {
      obj = `SCORE ${A.score} · ${Math.ceil(A.timeLeft)}s`;
      hint = '<span class="k">SHIFT</span>BOOST';
    }
    const distStr = A.targetDist !== null && A.targetDist !== undefined ? `${Math.round(A.targetDist)} m` : '';
    const key = `${def.id}|${obj}|${distStr}|${Math.round(this.stamina / 5)}|${Math.round(this.meterVal * 100)}`;
    if (!force && key === this._hudKey) return;
    this._hudKey = key;
    el.classList.remove('hide');
    document.getElementById('mg-title').textContent = `${def.num} · ${def.name.toUpperCase()}`;
    const distEl = document.getElementById('mg-dist');
    if (distEl) { distEl.textContent = distStr; distEl.classList.toggle('hide', !distStr); }
    document.getElementById('mg-obj').textContent = obj;
    document.getElementById('mg-time').textContent = `${elapsed.toFixed(1)}s`;
    const hintEl = document.getElementById('mg-action-hint');
    if (hintEl) hintEl.innerHTML = hint;
    const stam = document.getElementById('mg-stam');
    if (stam) stam.style.width = `${Math.round(this.stamina)}%`;
    const meterWrap = document.getElementById('mg-meter-wrap');
    const meterBar = document.getElementById('mg-meter-dot');
    const showMeter = def.kind === 'meter-streak' || def.kind === 'rivalry-match';
    if (meterWrap) meterWrap.classList.toggle('hide', !showMeter);
    if (meterBar && showMeter) meterBar.style.left = `${Math.round(this.meterVal * 100)}%`;
  }
}
