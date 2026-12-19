import * as THREE from 'three';
import { createBoot } from './boot.js';
import { buildWorld } from './world.js';
import { Player, LOOK } from './player.js';
import { Sky } from './sky.js';
import { MapRender, drawPlayerArrow } from './map.js';
import { Audio } from './audio.js';
import { factFor, typeLabel } from './facts.js';
import { dm, inside } from './geom.js';
import { store, openModal, closeModal, modalOpen, howToPlay, settingsPanel, customize, controls, credits, whatsNew, contribute, pauseMenu, fmtHour } from './ui.js';
import { MinigameManager, MINIGAME_DEFS, CATEGORIES } from './minigames.js';
import { openPlanner, checkSharedDay } from './planner.js';
import { createRouteView, legColor } from './route-view.js';

const $ = id => document.getElementById(id);
const boot = createBoot();
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------- app state ----------------
const app = {
  settings: Object.assign({ name: 'Hoo ' + (1000 + Math.floor(Math.random() * 9000)), quality: 'auto', sharp: 'auto', density: 'normal', tspeed: 20, sens: 1, invert: false, vol: 0.8, keys: true, showFps: false,
    look: { skin: 1, hair: 1, hairStyle: 'short', topName: 'Navy', bottom: 'Shorts', bottomName: 'Khaki', hat: 'none' } }, store.get('settings', {})),
  hour: 16 + 40 / 60, fps: 60, mode: 'menu', quality: 'medium', autoQuality: 'medium', audio: new Audio(), travelMode: 'walk', insideDome: false, ridingTransit: null,
  saveSettings() { store.set('settings', this.settings); },
  applyDensity() { W?.ambient?.setDensity?.(this.settings.density || 'normal'); },
};
app.autoQuality = isTouch ? 'low' : (devicePixelRatio > 1.5 ? 'medium' : 'high');
app.quality = app.settings.quality !== 'auto' ? app.settings.quality : app.autoQuality;
const lookOf = L => ({ skinC: LOOK.skin[L.skin] || LOOK.skin[1], hairC: LOOK.hair[L.hair] || LOOK.hair[1], hairStyle: L.hairStyle, topC: LOOK.top[L.topName] || LOOK.top.Navy, topName: L.topName, bottomC: LOOK.bottom[L.bottomName] || LOOK.bottom.Khaki, bottom: L.bottom, hat: L.hat });

// ---------------- renderer ----------------
const canvas = $('gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: app.quality !== 'low', powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('webgl2');
} catch (e) { boot.fail('UVA Simulator needs WebGL 2. Try a recent Chrome, Edge, Firefox or Safari.'); throw e; }
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = app.quality !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
app.applySharpness = () => { const s = app.settings.sharp === 'auto' ? Math.min(devicePixelRatio, app.quality === 'high' ? 1.5 : app.quality === 'medium' ? 1.25 : 1) : Math.min(devicePixelRatio, 1.75) * +app.settings.sharp; renderer.setPixelRatio(s); renderer.setSize(innerWidth, innerHeight, false); };
app.applySharpness();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 9000);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); app.applySharpness(); });

// ---------------- load ----------------
async function fetchWithProgress(url, expect, onp) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const total = +r.headers.get('content-length') || expect; const reader = r.body.getReader(); const chunks = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onp(Math.min(1, got / total)); }
  const b = new Uint8Array(got); let o = 0; for (const c of chunks) { b.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(b));
}
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
let W;
// ---- map data: shipped files, else a map the player dropped in earlier (IndexedDB), else ask for the raw file ----
const idb = {
  open() { return new Promise((res, rej) => { const r = indexedDB.open('uvasim', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k) { try { const d = await this.open(); return await new Promise(res => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); } catch (e) { return null; } },
  async set(k, v) { try { const d = await this.open(); await new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = res; }); } catch (e) { } }
};
function askForRawFile() {
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,90vw);padding:22px;text-align:center;z-index:5;border:2px dashed #E57200';
    box.className = 'panel';
    box.innerHTML = `<div class="lab" style="justify-content:center"><b></b>MAP DATA</div><h2 style="margin:8px 0">Drop uva-map-data.json here</h2>
      <p style="color:#cfd7e8;font-size:12px">It's in your Downloads folder. The game builds the real map from it in your browser and remembers it, so you only do this once.</p>
      <label style="display:inline-block;margin-top:8px;background:#E57200;color:#141B2E;padding:10px 18px;font-weight:800;letter-spacing:.1em;cursor:pointer">CHOOSE FILE<input type="file" accept=".json,application/json" style="display:none"></label>
      <p id="dropmsg" style="color:#9AA6C0;font-size:11px;min-height:16px"></p>`;
    $('boot').appendChild(box);
    const take = async f => {
      if (!f) return; const m = box.querySelector('#dropmsg'); m.textContent = 'Reading ' + f.name + '…';
      try {
        const raw = JSON.parse(await f.text()); m.textContent = 'Baking Grounds…'; await frame();
        const { bake } = await import('./bake-core.js'); const out = bake(raw);
        await idb.set('map', out); box.remove(); resolve(out);
      } catch (e) { console.error(e); m.textContent = "That file didn't work. Is it uva-map-data.json?"; }
    };
    box.querySelector('input').onchange = e => take(e.target.files[0]);
    $('boot').addEventListener('dragover', e => e.preventDefault());
    $('boot').addEventListener('drop', e => { e.preventDefault(); take(e.dataTransfer.files[0]); });
  });
}
async function getData() {
  let manifest = null;
  try { const r = await fetch('data/manifest.json', { cache: 'no-cache' }); if (r.ok) manifest = await r.json(); } catch (e) { } // always revalidate: old browsers may hold a stale copy
  if (manifest) {
    const wgBytes = manifest.walkgraph || 760000; // fetch the walk network even if an old manifest omits it
    const totalBytes = manifest.world + manifest.terrain + wgBytes;
    let pw = 0, pt = 0, pg = 0; const upd = () => boot.set(0.05 + 0.45 * (pw * manifest.world + pt * manifest.terrain + pg * wgBytes) / totalBytes);
    const wgPromise = wgBytes ? fetchWithProgress('data/walkgraph.json', wgBytes, p => { pg = p; upd(); }).catch(() => null) : Promise.resolve(null);
    const [world, terrain, walkgraph] = await Promise.all([fetchWithProgress('data/world.json', manifest.world, p => { pw = p; upd(); }), fetchWithProgress('data/terrain.json', manifest.terrain, p => { pt = p; upd(); }), wgPromise]);
    return { world, terrain, walkgraph };
  }
  const saved = await idb.get('map'); if (saved) { boot.set(.5); return saved; }
  boot.cancelSlow(); boot.msg('');
  return askForRawFile();
}
async function load() {
  boot.stage(0);
  boot.stage(1);
  const { world, terrain, walkgraph } = await getData();
  boot.stage(2); boot.set(.52); await frame(); boot.stage(3); boot.set(.55); await frame();
  const marks = { 4: .6, 5: .66, 6: .78, 7: .84, 8: .9 };
  W = await buildWorld(scene, { world, terrain }, app.quality, async (i) => { boot.stage(i); boot.set(marks[i] || .9); await frame(); });
  W.world = world;
  W.walkgraph = walkgraph || null;
  app.applyDensity();
  boot.stage(9); boot.set(.94); await frame();
  app.sky = new Sky(scene, app.quality);
  app.player = new Player(scene, W.terrain, W.fp, lookOf(app.settings.look), W.av?.platforms || []);
  app.player.mesh.visible = false;
  app.map = new MapRender(world, W.terrain, W.landmarks);
  app.mg = new MinigameManager(scene, W, app);
  app.routeView = createRouteView(scene, W.terrain);
  app.activeLegIdx = -1;
  app.setActiveLeg = (idx, opts = {}) => {
    const legs = app.dayPlan?.legs;
    if (!legs?.length) return;
    const clamped = Math.max(0, Math.min(legs.length - 1, idx));
    app.activeLegIdx = clamped;
    const leg = legs[clamped];
    const col = legColor(clamped);
    app.routeView?.setLeg(leg, col);
    if (app.mode === 'menu' && !opts.openFullMap) startGame('lawn');
    if (leg.toClass) setWaypoint({ x: leg.toClass.x, z: leg.toClass.z, name: leg.toLabel });
    $('rh-leg').textContent = `LEG ${clamped + 1}/${legs.length} · ${leg.toLabel.toUpperCase()}`;
    $('rh-cue').textContent = leg.route.instructions?.[0]?.text || 'Follow the orange path';
    $('rh-meta').textContent = `${Math.round(leg.route.dist)} m · ~${Math.max(1, Math.ceil(leg.route.time / 60))} min`;
    $('route-hud')?.classList.remove('hide');
    if (opts.openFullMap) {
      openMap();
      if (opts.zoom && leg.route.points?.length >= 4) {
        const pts = leg.route.points;
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          if (pts[i] < x0) x0 = pts[i]; if (pts[i] > x1) x1 = pts[i];
          if (pts[i + 1] < z0) z0 = pts[i + 1]; if (pts[i + 1] > z1) z1 = pts[i + 1];
        }
        mapView.x = (x0 + x1) * 0.5;
        mapView.z = (z0 + z1) * 0.5;
        const span = Math.max(160, x1 - x0, z1 - z0);
        mapView.s = Math.max(0.25, Math.min(3.0, (Math.min(innerWidth, innerHeight) * 0.65) / span));
        drawMap();
      }
    }
  };
  app.clearDayRoute = () => {
    app.activeLegIdx = -1;
    app.routeView?.clear();
    $('route-hud')?.classList.add('hide');
    if (app.mode === 'map') drawMap();
  };
  $('rh-prev')?.addEventListener('click', () => { if (app.dayPlan?.legs?.length) app.setActiveLeg(app.activeLegIdx - 1); });
  $('rh-next')?.addEventListener('click', () => { if (app.dayPlan?.legs?.length) app.setActiveLeg(app.activeLegIdx + 1); });
  $('rh-hide')?.addEventListener('click', () => app.clearDayRoute());
  app.previewState = null;
  app.stopPreview = () => {
    if (!app.previewState) return;
    app.previewState = null;
    $('preview-hud')?.classList.add('hide');
    if (app.mode === 'play') toast('Preview ended.');
  };
  $('pv-exit')?.addEventListener('click', () => app.stopPreview());
  app.walkLeg = idx => {
    const leg = app.dayPlan?.legs?.[idx];
    const pts = leg?.route?.points;
    if (!leg || !pts || pts.length < 4) return;
    if (app.mode !== 'play') startGame('lawn');
    app.stopPreview();
    const x0 = pts[0], z0 = pts[1], x1 = pts[2], z1 = pts[3];
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    app.setActiveLeg(idx, { openFullMap: false });
    setTravelMode(leg.route.mode === 'bike' ? 'bike' : 'walk');
    app.player.place(x0, z0, yaw);
    app.player.camYaw = Math.atan2(-(x1 - x0), -(z1 - z0));
    const est = Math.max(15, Math.round(leg.route.time));
    const ex = pts[pts.length - 2], ez = pts[pts.length - 1];
    challenge = {
      label: `Walk Leg ${idx + 1}`,
      route: [{ x: ex, z: ez, name: leg.toLabel }],
      index: 0,
      started: performance.now(),
      estSec: est,
      isSchedule: true,
    };
    setWaypoint({ x: ex, z: ez, name: leg.toLabel });
    lastChallengeTime = ''; lastChallengeStage = '';
    $('challenge-hud').classList.remove('hide');
    $('challenge-hud').querySelector('.lab').textContent = `LEG ${idx + 1} · EST ${Math.floor(est / 60)}m ${est % 60}s`;
    toast(`Walk to ${leg.toLabel} · target ${Math.floor(est / 60)}m ${est % 60}s`);
  };
  app.previewLeg = idx => {
    const leg = app.dayPlan?.legs?.[idx];
    const pts = leg?.route?.points;
    if (!leg || !pts || pts.length < 4) return;
    if (app.mode !== 'play') startGame('lawn');
    app.setActiveLeg(idx, { openFullMap: false });
    const cum = [0];
    for (let i = 2; i < pts.length; i += 2) {
      cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    app.previewState = { leg, pts, cum, total: cum[cum.length - 1] || 1, t: 0, dur: 15, reduced };
    const pvLbl = $('pv-label');
    if (pvLbl) pvLbl.textContent = `PREVIEW · LEG ${idx + 1}: ${leg.toLabel.toUpperCase()}${reduced ? ' (STATIC)' : ''}`;
    $('preview-hud')?.classList.remove('hide');
    document.exitPointerLock?.();
  };
  app.raceSchedule = () => {
    const legs = app.dayPlan?.legs;
    if (!legs?.length) return;
    const pts0 = legs[0].route?.points;
    if (!pts0 || pts0.length < 4) return;
    if (app.mode !== 'play') startGame('lawn');
    app.stopPreview();
    setTravelMode('walk');
    app.setActiveLeg(0, { openFullMap: false });
    app.player.place(pts0[0], pts0[1], Math.atan2(pts0[2] - pts0[0], pts0[3] - pts0[1]));
    const stops = legs.map(l => {
      const p = l.route.points;
      return { x: p[p.length - 2], z: p[p.length - 1], name: l.toLabel };
    });
    const totalEst = Math.round(legs.reduce((s, l) => s + l.route.time, 0));
    challenge = {
      label: 'Race My Schedule',
      route: stops,
      index: 0,
      started: performance.now(),
      estSec: totalEst,
      isSchedule: true,
      legs,
    };
    setWaypoint(stops[0]);
    lastChallengeTime = ''; lastChallengeStage = '';
    $('challenge-hud').classList.remove('hide');
    $('challenge-hud').querySelector('.lab').textContent = 'RACE MY SCHEDULE';
    toast(`Race My Schedule · ${legs.length} classes · est ${Math.ceil(totalEst / 60)} min`);
  };
  boot.stage(10); boot.set(.98); await frame();
  setupMenu(); setupHud(); setupInput();
  // warm up shaders with one render before showing the menu
  menuCam(0, 0); app.sky.update(app.hour, camera.position, 0); renderer.compile(scene, camera); renderer.render(scene, camera);
  boot.stage(11); boot.finish();
  if (!store.get('guided', false)) setTimeout(() => howToPlay(app), 900);
  if (/^#day=/.test(location.hash || '')) setTimeout(() => checkSharedDay(app), 350);
  requestAnimationFrame(loop);
}
load().catch(e => { console.error(e); boot.fail('Part of the game did not arrive. Check the connection, then tap here to try again.'); });

// ---------------- helpers ----------------
const toLatLon = (x, z) => [W.world.origin.lat - z / W.world.kz, W.world.origin.lon + x / W.world.kx];
const fmtLL = (x, z, d = 5) => { const [la, lo] = toLatLon(x, z); return `${la.toFixed(d)}° N ${Math.abs(lo).toFixed(d)}° W`; };
function toast(text, ms = 3200) { const d = document.createElement('div'); d.className = 'panel'; d.textContent = text; $('toasts').appendChild(d); setTimeout(() => d.remove(), ms); }
app.toast = toast;
app.applyLook = () => { app.saveSettings(); if (!app.player) return; const p = app.player.pos.clone(), vis = app.player.mesh.visible; app.player.setLook(lookOf(app.settings.look)); app.player.mesh.position.copy(p); app.player.mesh.visible = vis; };
app.setTempLook = (override) => { if (!app.player) return; const p = app.player.pos.clone(), vis = app.player.mesh.visible; const L = override ? Object.assign({}, app.settings.look, override) : app.settings.look; app.player.setLook(lookOf(L)); app.player.mesh.position.copy(p); app.player.mesh.visible = vis; };
function startMainGame() {
  const def = MINIGAME_DEFS.find(d => d.id === 'dash-the-lawn');
  if (!def) return;
  if (app.mode !== 'play') startGame('lawn');
  if (modalOpen()) closeModal();
  app.mg?.start(def, setTravelMode);
}
app.resetProgress = () => {
  visited.clear();
  store.remove('visited');
  store.remove('lawnLoopBest');
  store.remove('pavilionWalkBest');
  toast('Progress reset.');
};

function spawnLawn() {
  const AV = W.AV; if (!AV) return [0, 40, 0];
  // on the upper Lawn terrace, looking back up at the Rotunda
  return [AV.rot.x + AV.ax * 55, AV.rot.z + AV.az * 55, Math.atan2(-AV.ax, -AV.az)]; // facing the Rotunda
}
function spawnRugby() {
  const rr = W.world.roads.filter(r => r.n && /^rugby road$/i.test(r.n));
  const mad = W.world.areas.find(a => a.n && /madison bowl|mad bowl/i.test(a.n));
  if (rr.length) {
    let best = null; const tx = mad ? dm(mad.p)[0] : 0, tz = mad ? dm(mad.p)[1] : 0;
    for (const r of rr) {
      const p = dm(r.p);
      for (let i = 0; i < p.length; i += 2) {
        const d = Math.hypot(p[i] - tx, p[i + 1] - tz);
        if (!best || d < best.d) best = { p, i, x: p[i], z: p[i + 1], d };
      }
    }
    if (best) {
      const p = best.p;
      const i0 = Math.max(0, best.i - 2), i1 = Math.min(p.length - 2, best.i + 2);
      const dx = p[i1] - p[i0], dz = p[i1 + 1] - p[i0 + 1];
      const yaw = (dx * dx + dz * dz) > 0.01 ? Math.atan2(dx, dz) : 0;
      const [x, z] = W.fp.resolve(best.x + 6, best.z, 0.5);
      return [x, z, yaw];
    }
  }
  return spawnLawn();
}

// ---------------- menu ----------------
let orbit = { i: 0, t: 0, dur: 11, list: [] };
const menuWant = new THREE.Vector3();
function setupMenu() {
  orbit.list = W.landmarks.slice(0, 40);
  const items = [['FIND MY CLASSES', 'Plan your day & walk between classes', ''], ['DASH THE LAWN', 'Main game · Rotunda ↔ Homer Statue', ''], ['FIELD BOOK', 'Side games, places & personal bests', ''], ['START ON THE LAWN', 'Free roam at the Rotunda', ''], ['START ON RUGBY ROAD', 'Near the Mad Bowl', ''], ['CUSTOMIZE', '', ''], ['SETTINGS', '', ''], ['HOW TO PLAY', '', ''], ['WHAT IS NEW', '', ''], ['CONTROLS', '', ''], ['CREDITS', '', ''], ['CONTRIBUTE', '', '']];
  const acts = [() => openPlanner(app), () => startMainGame(), () => openFieldBook(), () => startGame('lawn'), () => startGame('rugby'), () => customize(app), () => settingsPanel(app), () => howToPlay(app), () => whatsNew(app), () => controls(), () => credits(W.world), () => contribute()];
  $('mlist').insertAdjacentHTML('beforeend', items.map(([t, s, r], i) => `<button data-i="${i}" class="${i === 0 ? 'on' : ''}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span>${t}${s ? `<small>${s}</small>` : ''}</span>${r ? `<span class="on-r">${r}</span>` : ''}</button>`).join(''));
  const btns = [...$('mlist').querySelectorAll('button')];
  btns.forEach((b, i) => { b.onclick = () => { app.audio.start(); acts[i](); }; b.onmouseenter = () => { btns.forEach(x => x.classList.toggle('on', x === b)); }; });
  addEventListener('keydown', e => {
    if (app.mode !== 'menu' || modalOpen()) return;
    const cur = btns.findIndex(b => b.classList.contains('on'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = (cur + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length; btns.forEach((x, k) => x.classList.toggle('on', k === n)); e.preventDefault(); }
    if (e.key === 'Enter') btns[cur]?.click();
    if (/^[0-9]$/.test(e.key)) btns[(+e.key + 9) % 10]?.click();
  });
  $('menu').classList.remove('hide');
  showOrbit(0);
}
function showOrbit(i) {
  orbit.i = i; orbit.t = 0; const l = orbit.list[i]; if (!l) return;
  $('oIdx').textContent = `ORBIT ${String(i + 1).padStart(2, '0')}/${orbit.list.length}`;
  $('oName').textContent = l.name; $('oXY').textContent = fmtLL(l.x, l.z);
  $('oFact').textContent = factFor(l).lines.slice(0, 2).join(' · ');
}
function menuCam(dt, t) {
  const l = orbit.list[orbit.i] || { x: 0, z: 0, top: 30, area: 1000 };
  orbit.t += dt; if (orbit.t > orbit.dur && orbit.list.length) showOrbit((orbit.i + 1) % orbit.list.length);
  const r = Math.max(70, Math.sqrt(l.area) * 2.6), a = t * 0.08 + orbit.i * 2.1, h = Math.max(40, (l.top || 20) + r * .45);
  menuWant.set(l.x + Math.sin(a) * r, h, l.z + Math.cos(a) * r);
  if (dt === 0 || orbit.t < dt * 1.5) camera.position.copy(menuWant); else camera.position.lerp(menuWant, Math.min(1, dt * 1.5));
  camera.lookAt(l.x, (l.top || 10) * .55, l.z);
  $('oProg').style.width = (orbit.t / orbit.dur * 100) + '%';
  $('oTime').textContent = fmtHour(app.hour) + ' EDT'; $('oDate').textContent = '24 OCT'; $('oAlt').textContent = 'ALT ' + Math.round(camera.position.y + W.world.origin.elev) + ' m';
}
function startGame(where) {
  const [x, z, yaw] = where === 'lawn' ? spawnLawn() : spawnRugby();
  app.ridingTransit = null; app.insideDome = false; W.fp.ignoreRotunda = false; app.travelMode = 'walk'; app.player.setMode('walk'); app.player.place(x, z, yaw); app.player.mesh.visible = true;
  app.mode = 'play'; $('menu').classList.add('hide'); $('hud').classList.remove('hide');
  document.documentElement.style.setProperty('--lobbyTop', ($('pos').getBoundingClientRect().bottom + 8) + 'px');
  if (isTouch) $('touch').classList.remove('hide');
  $('lobby').textContent = 'Single-player · saved in this browser';
  $('pMode').textContent = 'WALK'; $('modelab').textContent = 'WALK';
  camera.position.set(x, app.player.pos.y + 30, z + 30);
  toast(where === 'lawn' ? 'The Lawn · Academical Village' : 'Rugby Road');
}
app.toMenu = () => { app.mode = 'menu'; app.ridingTransit = null; app.insideDome = false; W.fp.ignoreRotunda = false; app.travelMode = 'walk'; app.player.setMode('walk'); $('hud').classList.add('hide'); $('menu').classList.remove('hide'); app.player.mesh.visible = false; document.exitPointerLock?.(); };

// ---------------- HUD (zero per-frame DOM thrashing & allocations) ----------------
let scanUntil = 0, waypoint = null, posTimer = 0, visited = new Set(store.get('visited', []));
let fieldBookQuery = '';
const labelProject = new THREE.Vector3();
const COMPASS_LABELS = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
const CARDINAL_8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

// Pre-allocated HUD pools & scratch state
const COMPASS_POOL_SIZE = 15;
const compassPool = [];
const LABEL_POOL_SIZE = 20;
const labelPool = [];
let wpNode = null, wpNameEl = null, wpDistEl = null;
const labelCand = []; // reused { r, d } slots
const labelOccX = new Float32Array(LABEL_POOL_SIZE);
const labelOccY = new Float32Array(LABEL_POOL_SIZE);
const projOut = [0, 0];
let lastHeadStr = '', lastTimeStr = '', lastElevStr = '', lastPromptStr = '', lastPromptHide = true;
let lastChallengeTime = '', lastChallengeStage = '', lastFpsStr = '';

const SLOTS = [['WALK', '<circle cx="14" cy="5" r="2.5"/><path d="M14 8v8l-4 7M14 16l4 7M9 12l5-3 5 3"/>', true], ['BIKE', '<circle cx="7" cy="19" r="4"/><circle cx="21" cy="19" r="4"/><path d="M7 19l5-9h6l3 9M12 10l-2-3h-3M18 10l-1-3h3"/>', true], ['WAHOO', '<ellipse cx="14" cy="14" rx="8" ry="4"/><path d="M6 14l-4-4v8z M18 12h1"/>', true]];
function setupHud() {
  $('hotbar').innerHTML = SLOTS.map(([n, svg], i) => `<button class="slot panel ${i === 0 ? 'on' : ''}" data-i="${i}" title="${n} · ${i + 1}" aria-label="${n}, key ${i + 1}"><i>${i + 1}</i><svg viewBox="0 0 28 28">${svg}</svg></button>`).join('') + `<button class="side panel" id="garage-open">E · TRAVEL<b>GARAGE</b></button><button class="side panel" id="classes-open" style="border-color:var(--orange);color:#ffb25a">K<b>CLASSES</b></button><button class="side panel" id="games-open">G<b>DASH</b></button><button class="side panel" id="fieldbook-open">J<b>FIELD BOOK</b></button>`;
  $('hotbar').querySelectorAll('.slot').forEach(s => s.onclick = () => pickSlot(+s.dataset.i)); $('garage-open').onclick = openGarage; $('games-open').onclick = () => startMainGame(); $('classes-open').onclick = () => openPlanner(app); $('fieldbook-open').onclick = () => openFieldBook();
  $('interact-prompt').onclick = () => handleInteract();
  $('challenge-cancel').onclick = () => cancelChallenge();
  $('mg-quit')?.addEventListener('click', () => app.mg?.stop());

  // Initialize compass DOM pool once
  const ctape = $('ctape'); ctape.textContent = '';
  for (let i = 0; i < COMPASS_POOL_SIZE; i++) {
    const sp = document.createElement('span');
    sp.style.left = '0px';
    sp.style.display = 'none';
    ctape.appendChild(sp);
    compassPool.push({ el: sp, txt: '', isC: false, vis: false, x: -9999 });
  }

  // Initialize projected label DOM pool once
  const labelsEl = $('labels'); labelsEl.textContent = '';
  for (let i = 0; i < LABEL_POOL_SIZE; i++) {
    const div = document.createElement('div');
    div.className = 'place-tag';
    div.style.left = '0px'; div.style.top = '0px'; div.style.display = 'none';
    const b = document.createElement('b');
    const sm = document.createElement('small');
    div.appendChild(b); div.appendChild(sm);
    labelsEl.appendChild(div);
    labelPool.push({ el: div, b, sm, vis: false, shop: false, title: '', sub: '', x: -9999, y: -9999 });
  }
  wpNode = document.createElement('div');
  wpNode.className = 'wp';
  wpNode.style.left = '0px'; wpNode.style.top = '0px'; wpNode.style.display = 'none';
  wpNameEl = document.createElement('span');
  wpDistEl = document.createElement('small');
  wpNode.appendChild(wpNameEl); wpNode.appendChild(wpDistEl);
  labelsEl.appendChild(wpNode);

  // Pre-allocate candidate slots matching W.named length
  for (let i = 0; i < W.named.length; i++) labelCand.push({ r: W.named[i], d: 0 });

  app.refreshKeys();
}
function pickSlot(i) { setTravelMode(['walk', 'bike', 'wahoo'][i]); }
app.refreshKeys = () => { const keys = app.travelMode === 'wahoo' ? [['WASD', 'steer'], ['Space', 'rise'], ['X', 'descend'], ['Shift', 'fly faster'], ['Q', 'explore'], ['M', 'map'], ['Esc', 'pause']] : app.travelMode === 'bike' ? [['WASD', 'ride'], ['Shift', 'boost'], ['Q', 'explore'], ['M', 'map'], ['E', 'travel'], ['J', 'field book'], ['Esc', 'pause']] : [['WASD', 'move'], ['Shift', 'run'], ['Space', 'jump'], ['Q', 'explore'], ['M', 'map'], ['Tab', 'scan'], ['R', 'hold: Lawn']]; $('keys').innerHTML = app.settings.keys ? keys.map(([k, t]) => `<span><span class="k">${k}</span>${t}</span>`).join('') : ''; };
function syncWaypointUI() { $('mclear')?.classList.toggle('hide', !waypoint); }
app.waypointTo = q => { const l = W.landmarks.find(l => l.name.toLowerCase().includes(q)); if (l) { waypoint = { x: l.x, z: l.z, name: l.name }; syncWaypointUI(); toast('Waypoint: ' + l.name); } };

let nearbyPlace = null, nearbyTransit = null, challenge = null;
const transitCamWant = new THREE.Vector3(), transitCamLook = new THREE.Vector3();
function setWaypoint(place) { waypoint = { x: place.x, z: place.z, name: place.name || 'Marked ground' }; syncWaypointUI(); toast('Waypoint · ' + waypoint.name); }
function clearWaypoint() { waypoint = null; syncWaypointUI(); }
function boardTransit(t) {
  if (!t || challenge) { if (challenge) toast(`${challenge.label} is on foot.`); return; }
  app.ridingTransit = t;
  app.insideDome = false; W.fp.ignoreRotunda = false;
  app.travelMode = 'walk'; app.player.setMode('walk');
  app.player.mesh.visible = false;
  app.player.camYaw = Math.atan2(-t.dirX, -t.dirZ);
  app.player.camPitch = 0.24;
  $('pMode').textContent = t.kind === 'trolley' ? 'TROLLEY' : 'UTS BUS';
  $('modelab').textContent = t.name.toUpperCase();
  toast(`Riding ${t.name} · Press Q to step off.`);
}
function exitTransit(silent = false) {
  const t = app.ridingTransit;
  if (!t) return;
  app.ridingTransit = null;
  const [ex, ez] = W.fp.resolve(t.x - t.dirZ * 3.8, t.z + t.dirX * 3.8, 0.5);
  app.player.place(ex, ez, Math.atan2(t.dirX, t.dirZ));
  app.player.mesh.visible = true;
  $('pMode').textContent = app.travelMode.toUpperCase();
  $('modelab').textContent = app.travelMode === 'wahoo' ? 'WAHOO FLIGHT' : app.travelMode.toUpperCase();
  if (!silent) toast(`Stepped off ${t.name}.`);
}
function setTravelMode(mode) {
  if (!mode || (challenge && mode !== 'walk')) { toast(`${challenge ? challenge.label : 'This challenge'} is on foot.`); return; }
  if (app.ridingTransit) exitTransit(true);
  app.travelMode = mode; app.player.setMode(mode); $('pMode').textContent = mode.toUpperCase(); $('modelab').textContent = mode === 'wahoo' ? 'WAHOO FLIGHT' : mode.toUpperCase();
  $('hotbar').querySelectorAll('.slot').forEach((b, i) => b.classList.toggle('on', ['walk', 'bike', 'wahoo'][i] === mode));
  app.refreshKeys(); if (modalOpen()) closeModal(); toast(mode === 'wahoo' ? 'Take flight. Space rises; X descends.' : mode === 'bike' ? 'Bicycle ready. Shift boosts.' : 'Back on foot.');
}
function openGarage() {
  openModal(`<div class="hd"><div><div class="lab"><b></b>TRAVEL GARAGE</div><h2>Choose your pace.</h2></div><button class="x" data-close>CLOSE</button></div><div class="sec"><p>Every trip begins on foot. Take the bicycle across the Grounds, or ride the wind as a wahoo.</p></div><div class="travel-options">${[['walk','01','ON FOOT','Paths, steps and a steady view.'],['bike','02','BICYCLE','8 m/s · hold Shift to boost.'],['wahoo','03','WAHOO FLIGHT','WASD steer · Space up · X down.']].map(([mode,n,label,desc])=>`<button class="travel-option" data-mode="${mode}"><span class="n">${n}</span><span><b>${label}</b><small>${desc}</small></span><span>SELECT ↗</span></button>`).join('')}</div>`, root => root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setTravelMode(b.dataset.mode)));
}
function handleInteract() {
  if (app.ridingTransit) { exitTransit(); return; }
  if (app.insideDome) { leaveDome(); return; }
  const nearPin = app.mg?.nearestPin(app.player.pos.x, app.player.pos.z, 13);
  if (nearPin && !app.mg.active) { app.mg.openLobby(nearPin, openModal, closeModal, startGame, setTravelMode); return; }
  if (nearbyTransit && nearbyTransit.speed <= 2.2) { boardTransit(nearbyTransit); return; }
  openExplore(nearbyPlace);
}
function openExplore(rec = nearbyPlace) {
  if (app.insideDome) { leaveDome(); return; }
  if (!rec) { toast('Walk closer to a named place to explore it.'); return; }
  const distance = Math.max(0, Math.round(Math.hypot(rec.x - app.player.pos.x, rec.z - app.player.pos.z) - Math.sqrt(rec.area) / 2));
  if (/rotunda/i.test(rec.name) && distance < 16) { enterDome(); return; }
  const f = factFor(rec), factLines = f.lines.map(line => `<li>${esc(line)}</li>`).join(''), links = f.sources.map((s,i) => `<a href="${esc(s)}" target="_blank" rel="noreferrer">SOURCE ${i+1}</a>`).join(' · ');
  const osm = rec.osm ? `https://www.openstreetmap.org/${rec.osm}` : rec.osmUrl || 'https://www.openstreetmap.org/';
  const visitedAlready = visited.has(rec.name);
  openModal(`<div class="hd"><div><div class="lab"><b></b>FIELD NOTE · ${esc(typeLabel(rec.type).toUpperCase())}</div><h2>${esc(rec.name)}</h2></div><button class="x" data-close>CLOSE</button></div><div class="sec place-stats"><span>${distance} M AWAY</span><span>${Math.round(rec.area).toLocaleString()} M² MAPPED</span><span>${fmtLL(rec.x,rec.z)}</span></div><ul class="fact-list">${factLines}</ul><div class="source-row">${links ? `${links} · ` : ''}<a href="${osm}" target="_blank" rel="noreferrer">OPEN OSM RECORD ↗</a></div><div class="ft"><button class="ghost" id="notemark">${visitedAlready?'IN FIELD BOOK':'ADD TO FIELD BOOK'}</button><button class="go" id="notemap">SET WAYPOINT</button></div>`, root => {
    root.querySelector('#notemark').onclick = e => { visited.add(rec.name); store.set('visited', [...visited]); e.currentTarget.textContent = 'ADDED TO FIELD BOOK'; e.currentTarget.disabled = true; toast('Saved in your Field Book.'); };
    root.querySelector('#notemap').onclick = () => { setWaypoint(rec); closeModal(); };
  });
}
function enterDome() { app.insideDome = true; W.fp.ignoreRotunda = true; const r = W.AV.rot; app.player.place(r.x, r.z, Math.PI); app.travelMode = 'walk'; app.player.setMode('walk'); document.exitPointerLock?.(); $('pName').textContent = 'The Rotunda'; toast('Dome Room study · Q returns to the Lawn.'); }
function leaveDome() { app.insideDome = false; W.fp.ignoreRotunda = false; const [x, z, yaw] = spawnLawn(); app.player.place(x, z, yaw); toast('Back on the Lawn.'); }
function openFieldBook(tab = 'places', query = fieldBookQuery) {
  fieldBookQuery = query;
  const qNorm = query.trim().toLowerCase();
  const places = W.landmarks.filter(r => r.name).map(r => {
    const match = !qNorm || r.name.toLowerCase().includes(qNorm) || typeLabel(r.type).toLowerCase().includes(qNorm);
    return `<article class="book-row"${match ? '' : ' hidden'}><div><b>${esc(r.name)}</b><small>${visited.has(r.name)?'VISITED':'ON THE MAP'} · ${typeLabel(r.type).toUpperCase()}</small></div><button class="ghost" data-read="${esc(r.name)}">READ</button><button class="go" data-map="${esc(r.name)}">MAP</button></article>`;
  }).join('');
  const best = store.get('lawnLoopBest', null), walkBest = store.get('pavilionWalkBest', null);
  const buffLabel = app.mg?.getActiveBuffLabel() || '';
  const mgRecs = app.mg?.logbook?.records || {};
  const mgGrid = CATEGORIES.map(cat => {
    const items = MINIGAME_DEFS.filter(d => d.cat === cat.id).map(d => {
      const r = mgRecs[d.id];
      const meta = r ? `${r.medal.toUpperCase()} · ${r.plays}×${r.best !== null ? ' · ' + r.best : ''}` : d.location;
      return `<article class="mg-card"><h4>${d.num} · ${esc(d.name)}</h4><p>${esc(d.desc)}</p><div class="mg-meta">${esc(meta)}</div><button type="button" data-mg="${d.id}">${d.kind === 'event-toggle' ? (app.mg?.logbook?.lawnLightsOn ? 'LIGHTS OFF' : 'LIGHT UP') : d.kind === 'pledge' ? (app.mg?.logbook?.honorSigned ? 'SIGNED' : 'SIGN') : 'OPEN'}</button></article>`;
    }).join('');
    return `<div class="mg-cat">${cat.label}</div>${items}`;
  }).join('');
  openModal(`<div class="hd"><div><div class="lab"><b></b>YOUR GROUNDS, IN YOUR WORDS</div><h2>Field Book</h2><small>${visited.size} PLACES VISITED · ${W.landmarks.length} MAPPED${buffLabel ? ' · BUFF: ' + esc(buffLabel) : ''}${app.mg?.logbook?.honorSigned ? ' · HONOR PLEDGE ' + app.mg.logbook.honorSigned : ''}</small></div><button class="x" data-close>CLOSE</button></div><nav class="book-tabs"><button id="bookplaces" class="${tab==='places'?'on':''}">PLACES</button><button id="bookgames" class="${tab==='games'?'on':''}">MINIGAMES (18)</button></nav>${tab==='places'?`<input id="booksearch" class="book-search" type="search" placeholder="Search mapped places" value="${esc(query)}"><div class="book-list">${places || '<p class="note">No mapped places match that search.</p>'}</div>`:`<div class="challenge-grid"><article class="book-challenge"><div class="lab">CLASSIC · LAWN LOOP · ON FOOT</div><h3>Rotunda and back</h3><p>Run from the Lawn to the Rotunda, then return to your start.</p><b>${best===null?'NO TIME YET':Number(best).toFixed(1)+' S PERSONAL BEST'}</b><button id="startloop" class="go">START LOOP</button></article><article class="book-challenge"><div class="lab">CLASSIC · PAVILION WALK · ON FOOT</div><h3>Follow the Lawn</h3><p>Visit Pavilions I, V and X, then return to your starting point.</p><b>${walkBest===null?'NO TIME YET':Number(walkBest).toFixed(1)+' S PERSONAL BEST'}</b><button id="startwalk" class="go">START WALK</button></article>${mgGrid}</div>`}<div class="source-row">Visit nearby landmarks or glowing start pins (Q) · all-ages Grounds traditions · no official trademarks.</div>`, root => {
    root.querySelector('#bookplaces').onclick = () => openFieldBook('places', fieldBookQuery);
    root.querySelector('#bookgames').onclick = () => openFieldBook('games', fieldBookQuery);
    const search = root.querySelector('#booksearch');
    if (search) {
      search.oninput = () => {
        fieldBookQuery = search.value;
        const q = fieldBookQuery.trim().toLowerCase();
        root.querySelectorAll('.book-row').forEach(row => { row.hidden = q ? !row.textContent.toLowerCase().includes(q) : false; });
      };
    }
    root.querySelectorAll('[data-map]').forEach(b => b.onclick = () => { const r = W.landmarks.find(x => x.name === b.dataset.map); if (r) { setWaypoint(r); closeModal(); } });
    root.querySelectorAll('[data-read]').forEach(b => b.onclick = () => { const r = W.landmarks.find(x => x.name === b.dataset.read); if (r) openExplore(r); });
    root.querySelectorAll('[data-mg]').forEach(b => b.onclick = () => { app.mg?.openLobby(b.dataset.mg, openModal, closeModal, startGame, setTravelMode); });
    const start = root.querySelector('#startloop'); if (start) start.onclick = startLawnLoop;
    const walk = root.querySelector('#startwalk'); if (walk) walk.onclick = startPavilionWalk;
  });
}
function startLawnLoop() { startRouteChallenge([{ x: W.AV.rot.x, z: W.AV.rot.z, name: 'The Rotunda' }], 'Lawn Loop'); }
function startPavilionWalk() {
  const wanted = [1, 5, 10], stops = wanted.map(n => W.AV.pavs.find(p => /pavill?ion\s+/i.test(p.name) && new RegExp(`\\b${['I','II','III','IV','V','VI','VII','VIII','IX','X'][n-1]}$`, 'i').test(p.name)));
  if (stops.some(p => !p)) { toast('This route needs all three mapped pavilions.'); return; }
  startRouteChallenge(stops.map(p => ({ x: p.x, z: p.z, name: p.name.replace(/pavillion/i, 'Pavilion') })), 'Pavilion Walk');
}
function startRouteChallenge(stops, label) {
  if (app.mode !== 'play') { closeModal(); startGame('lawn'); } else closeModal();
  challenge = null;
  setTravelMode('walk');
  const startX = app.player.pos.x, startZ = app.player.pos.z;
  const route = [...stops, { x: startX, z: startZ, name: 'Your starting point' }];
  challenge = { label, route, index: 0, started: performance.now() };
  setWaypoint(route[0]);
  lastChallengeTime = ''; lastChallengeStage = '';
  $('challenge-hud').classList.remove('hide');
  $('challenge-hud').querySelector('.lab').textContent = label.toUpperCase();
}
function cancelChallenge() {
  if (!challenge) return;
  const label = challenge.label;
  challenge = null;
  $('challenge-hud').classList.add('hide');
  clearWaypoint();
  toast(`${label} cancelled.`);
}
function updateChallenge() {
  if (!challenge) return;
  const p = app.player.pos, elapsed = (performance.now() - challenge.started) / 1000, stop = challenge.route[challenge.index], d = Math.hypot(p.x - stop.x, p.z - stop.z);
  if (d < 16) {
    challenge.index++;
    if (challenge.index >= challenge.route.length) {
      const label = challenge.label;
      if (challenge.isSchedule) {
        const diff = Math.round(challenge.estSec - elapsed);
        const note = diff >= 0 ? `${diff}s under est` : `${Math.abs(diff)}s over est`;
        challenge = null; $('challenge-hud').classList.add('hide'); clearWaypoint();
        toast(`${label} · ${elapsed.toFixed(1)}s (${note})`);
        return;
      }
      const key = challenge.label === 'Lawn Loop' ? 'lawnLoopBest' : 'pavilionWalkBest', best = store.get(key, null);
      if (best === null || elapsed < best) store.set(key, elapsed);
      challenge = null; $('challenge-hud').classList.add('hide'); clearWaypoint();
      toast(`${label} · ${elapsed.toFixed(1)} seconds`);
      return;
    }
    if (challenge.isSchedule && challenge.legs) {
      app.setActiveLeg?.(challenge.index, { openFullMap: false });
    }
    setWaypoint(challenge.route[challenge.index]);
    toast(challenge.route[challenge.index - 1].name + ' reached. Next: ' + challenge.route[challenge.index].name + '.');
  }
  if (challenge) {
    const tStr = challenge.estSec ? `${elapsed.toFixed(1)}s / ${challenge.estSec}s EST` : `${elapsed.toFixed(1)} S`;
    const sStr = `STOP ${challenge.index + 1}/${challenge.route.length} · ${stop.name.toUpperCase()}`;
    if (tStr !== lastChallengeTime) { $('challenge-time').textContent = tStr; lastChallengeTime = tStr; }
    if (sStr !== lastChallengeStage) { $('challenge-stage').textContent = sStr; lastChallengeStage = sStr; }
  }
}

const placeOut = ['', '', null];
function placeName(x, z) {
  // Zero-allocation nearest Corner shop scan
  if (W.cornerShops) {
    let bestShop = null, bestD = 18;
    for (let i = 0; i < W.cornerShops.length; i++) {
      const r = W.cornerShops[i], d = Math.hypot(r.x - x, r.z - z);
      if (d < bestD) { bestD = d; bestShop = r; }
    }
    if (bestShop) {
      placeOut[0] = bestShop.name; placeOut[1] = `The Corner · ${typeLabel(bestShop.type)}`; placeOut[2] = bestShop;
      return placeOut;
    }
  }
  const inB = W.fp.insideAny(x, z, 0);
  if (inB && inB.name) { placeOut[0] = inB.name; placeOut[1] = typeLabel(inB.type); placeOut[2] = inB; return placeOut; }
  let best = null, bestD = 30;
  for (let i = 0; i < W.named.length; i++) {
    const r = W.named[i], d = Math.hypot(r.x - x, r.z - z) - Math.sqrt(r.area) / 2;
    if (d < bestD) { bestD = d; best = r; }
  }
  if (best) { placeOut[0] = best.name; placeOut[1] = 'Near · ' + typeLabel(best.type); placeOut[2] = best; return placeOut; }
  // Use pre-decoded area polygons (zero dm() allocations)
  const areas = W.areasDecoded;
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1) continue;
    if (inside(x, z, a.p)) {
      placeOut[0] = a.n; placeOut[1] = a.k === 'pitch' ? 'Field' : a.k === 'parking' ? 'Parking' : 'Grounds'; placeOut[2] = null;
      return placeOut;
    }
  }
  let rdName = null, rdD = 25;
  for (let ri = 0; ri < W.roadsNamed.length; ri++) {
    const r = W.roadsNamed[ri], p = r.p;
    for (let i = 0; i < p.length - 2; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L = dx * dx + dz * dz;
      let t = L ? ((x - p[i]) * dx + (z - p[i + 1]) * dz) / L : 0;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const d = Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t);
      if (d < rdD) { rdD = d; rdName = r.n; }
    }
  }
  if (rdName) { placeOut[0] = rdName; placeOut[1] = 'Street'; placeOut[2] = null; return placeOut; }
  placeOut[0] = 'Grounds'; placeOut[1] = 'University of Virginia'; placeOut[2] = null;
  return placeOut;
}

function projScreen(x, y, z) {
  labelProject.set(x, y, z).project(camera);
  if (labelProject.z > 1 || labelProject.z < -1 || Math.abs(labelProject.x) > 0.94 || Math.abs(labelProject.y) > 0.92) return false;
  projOut[0] = (labelProject.x + 1) * 0.5 * innerWidth;
  projOut[1] = (1 - labelProject.y) * 0.5 * innerHeight;
  return true;
}

let miniAcc = 1;
function hudUpdate(dt) {
  const P = app.player;
  posTimer -= dt;
  if (posTimer <= 0) {
    posTimer = 0.35;
    const res = placeName(P.pos.x, P.pos.z);
    $('pName').textContent = res[0]; $('pSub').textContent = res[1];
    const rec = res[2];
    if (rec && rec.name && !visited.has(rec.name) && W.landmarks.includes(rec)) { visited.add(rec.name); store.set('visited', [...visited]); toast('Visited · ' + rec.name); }
    $('pXY').textContent = fmtLL(P.pos.x, P.pos.z);
  }
  const rotDist = W.AV ? Math.hypot(P.pos.x - W.AV.rot.x, P.pos.z - W.AV.rot.z) : Infinity;
  nearbyPlace = null; let nearest = Infinity;
  for (let i = 0; i < W.landmarks.length; i++) {
    const r = W.landmarks[i];
    const d = Math.max(0, Math.hypot(r.x - P.pos.x, r.z - P.pos.z) - Math.sqrt(r.area) / 2);
    if (d < nearest) { nearest = d; nearbyPlace = r; }
  }
  const nearPin = (!app.ridingTransit && !app.insideDome && app.mg && !app.mg.active) ? app.mg.nearestPin?.(P.pos.x, P.pos.z, 13) : null;
  nearbyTransit = (!app.ridingTransit && !app.insideDome && app.travelMode !== 'wahoo') ? (W.ambient?.nearestTransit?.(P.pos.x, P.pos.z, 8.5) || null) : null;
  const prompt = $('interact-prompt');
  let pStr = '', pHide = true;
  if (app.ridingTransit) {
    const st = app.ridingTransit.stopped && app.ridingTransit.stopName ? ` · AT ${app.ridingTransit.stopName.toUpperCase()}` : '';
    pStr = `Q · STEP OFF ${app.ridingTransit.name.toUpperCase()}${st}`; pHide = false;
  } else if (app.insideDome) { pStr = 'Q · RETURN TO THE LAWN'; pHide = false; }
  else if (nearPin) { pStr = `Q · PLAY ${nearPin.name.toUpperCase()}`; pHide = false; }
  else if (nearbyTransit && nearbyTransit.speed <= 2.2) { pStr = `Q · RIDE ${nearbyTransit.name.toUpperCase()}`; pHide = false; }
  else if (rotDist < 58) { pStr = rotDist < 24 ? 'Q · ENTER THE DOME ROOM' : 'Q · ROTUNDA FIELD NOTE'; pHide = false; }
  else if (nearbyPlace && nearest < 12) { pStr = `Q · EXPLORE ${nearbyPlace.name.toUpperCase()}`; pHide = false; }
  if (pStr !== lastPromptStr) { prompt.textContent = pStr; lastPromptStr = pStr; }
  if (pHide !== lastPromptHide) { prompt.classList.toggle('hide', pHide); lastPromptHide = pHide; }

  const timeStr = fmtHour(app.hour);
  if (timeStr !== lastTimeStr) { $('pTime').textContent = timeStr; lastTimeStr = timeStr; }
  const head = ((-P.camYaw * 180 / Math.PI) % 360 + 360) % 360;
  const elevStr = `ELEV ${Math.round(P.pos.y + W.world.origin.elev)} m · ${P.speed.toFixed(1)} m/s · ${CARDINAL_8[Math.round(head / 45) % 8]}`;
  if (elevStr !== lastElevStr) { $('pElev').textContent = elevStr; lastElevStr = elevStr; }

  // Compass tape (DOM-pooled, zero innerHTML)
  const tw = $('compass').clientWidth, pxPer = tw / 180;
  let ci = 0;
  for (let d = Math.ceil((head - 90) / 15) * 15; d <= head + 90 && ci < COMPASS_POOL_SIZE; d += 15, ci++) {
    const dd = ((d % 360) + 360) % 360;
    const x = Math.round((tw * 0.5 + (d - head) * pxPer) * 2) * 0.5;
    const lab = COMPASS_LABELS[dd];
    const txt = lab || String(dd);
    const isC = !!lab;
    const slot = compassPool[ci];
    if (!slot.vis) { slot.el.style.display = ''; slot.vis = true; }
    if (slot.txt !== txt) { slot.el.textContent = txt; slot.txt = txt; }
    if (slot.isC !== isC) { slot.el.className = isC ? 'c' : ''; slot.isC = isC; }
    if (slot.x !== x) { slot.el.style.transform = `translate3d(${x}px,0,0) translateX(-50%)`; slot.x = x; }
  }
  for (; ci < COMPASS_POOL_SIZE; ci++) {
    const slot = compassPool[ci];
    if (slot.vis) { slot.el.style.display = 'none'; slot.vis = false; }
  }
  const headStr = String(Math.round(head) % 360).padStart(3, '0') + '°';
  if (headStr !== lastHeadStr) { $('chead').textContent = headStr; lastHeadStr = headStr; }

  // Minimap (heading-up, throttled to ~12 Hz for smoother frame times)
  miniAcc += dt;
  if (miniAcc >= 0.08) {
    miniAcc = 0;
    const mc = $('mini'), g = mc.getContext('2d'), R = 250, sc = mc.width / (2 * R), rot = -P.camYaw;
    app.map.view(g, mc.width, mc.height, P.pos.x, P.pos.z, sc, rot);
    if (W.ambient?.getTransitState) {
      app.map.drawTransit(g, W.ambient.getTransitState(), mc.width, mc.height, P.pos.x, P.pos.z, sc, rot, false, 1, null);
    }
    const activeLeg = app.dayPlan?.legs?.[app.activeLegIdx];
    if (activeLeg?.route?.points?.length >= 4) {
      const pts = activeLeg.route.points;
      g.save();
      g.strokeStyle = legColor(app.activeLegIdx);
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      if (app.activeLegIdx === 0) g.setLineDash([7, 5]);
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const sp = app.map.toScreen(pts[i], pts[i + 1], mc.width, mc.height, P.pos.x, P.pos.z, sc, rot);
        if (i === 0) g.moveTo(sp[0], sp[1]); else g.lineTo(sp[0], sp[1]);
      }
      g.stroke();
      g.restore();
    }
    if (waypoint) {
      const wp = app.map.toScreen(waypoint.x, waypoint.z, mc.width, mc.height, P.pos.x, P.pos.z, sc, rot);
      const cx = mc.width / 2, cy = mc.height / 2;
      let dx = wp[0] - cx, dy = wp[1] - cy;
      const L = Math.hypot(dx, dy), m = mc.width / 2 - 12;
      if (L > m) { dx *= m / L; dy *= m / L; }
      g.fillStyle = '#E57200'; g.beginPath(); g.arc(cx + dx, cy + dy, 7, 0, 6.283); g.fill();
    }
    const sYaw = Math.sin(P.yaw), cYaw = Math.cos(P.yaw), cRot = Math.cos(-rot), sRot = Math.sin(-rot);
    drawPlayerArrow(g, mc.width / 2, mc.height / 2, Math.atan2(sYaw * cRot - cYaw * sRot, -(sYaw * sRot + cYaw * cRot)), 14);
  }

  // Projected nearby labels (DOM-pooled, zero innerHTML, zero per-frame array allocations)
  const scanning = performance.now() < scanUntil;
  const range = scanning ? 1250 : app.travelMode === 'wahoo' ? 900 : app.travelMode === 'bike' ? 360 : 185;
  const cap = Math.min(LABEL_POOL_SIZE, scanning ? 18 : app.travelMode === 'wahoo' ? 10 : 8);
  const maxInspect = scanning ? 60 : 32;
  let nCand = 0;
  for (let i = 0; i < W.named.length; i++) {
    const r = W.named[i];
    const d = Math.hypot(r.x - P.pos.x, r.z - P.pos.z);
    if (d < range) {
      const slot = labelCand[nCand++];
      slot.r = r; slot.d = d;
    }
  }
  // Partial selection sort for top maxInspect nearest candidates (zero allocations)
  const limit = Math.min(nCand, maxInspect);
  for (let i = 0; i < limit; i++) {
    let minI = i;
    for (let j = i + 1; j < nCand; j++) if (labelCand[j].d < labelCand[minI].d) minI = j;
    if (minI !== i) {
      const tr = labelCand[i].r, td = labelCand[i].d;
      labelCand[i].r = labelCand[minI].r; labelCand[i].d = labelCand[minI].d;
      labelCand[minI].r = tr; labelCand[minI].d = td;
    }
  }
  let used = 0;
  for (let i = 0; i < limit && used < cap; i++) {
    const r = labelCand[i].r, d = labelCand[i].d;
    if (!projScreen(r.x, (r.top || r.base || 0) + 2.2, r.z)) continue;
    const qx = projOut[0], qy = projOut[1];
    const minGap = r.business ? 78 : 92;
    let crowded = false;
    for (let k = 0; k < used; k++) {
      if (Math.hypot(qx - labelOccX[k], qy - labelOccY[k]) < minGap) { crowded = true; break; }
    }
    if (crowded) continue;
    labelOccX[used] = qx; labelOccY[used] = qy;
    const node = labelPool[used++];
    const isShop = !!r.business;
    const sub = `${isShop ? 'THE CORNER' : typeLabel(r.type || r.k || '')} · ${Math.round(d)} m`;
    const rx = Math.round(qx), ry = Math.round(qy);
    if (!node.vis) { node.el.style.display = ''; node.vis = true; }
    if (node.shop !== isShop) { node.el.className = isShop ? 'place-tag shop-tag' : 'place-tag'; node.shop = isShop; }
    if (node.title !== r.name) { node.b.textContent = r.name; node.title = r.name; }
    if (node.sub !== sub) { node.sm.textContent = sub; node.sub = sub; }
    if (node.x !== rx || node.y !== ry) { node.el.style.transform = `translate3d(${rx}px,${ry}px,0) translate(-50%,-100%)`; node.x = rx; node.y = ry; }
  }
  for (let i = used; i < LABEL_POOL_SIZE; i++) {
    const node = labelPool[i];
    if (node.vis) { node.el.style.display = 'none'; node.vis = false; }
  }

  // Waypoint label
  let wpVis = false;
  if (waypoint) {
    const d = Math.hypot(waypoint.x - P.pos.x, waypoint.z - P.pos.z);
    if (d < 18) { toast('You\'re here · ' + waypoint.name); clearWaypoint(); }
    else if (projScreen(waypoint.x, W.terrain.heightAt(waypoint.x, waypoint.z) + 14, waypoint.z)) {
      const rx = Math.round(Math.max(80, Math.min(innerWidth - 80, projOut[0])));
      const ry = Math.round(Math.max(70, projOut[1]));
      wpNameEl.textContent = waypoint.name;
      wpDistEl.textContent = `${Math.round(d)} m`;
      wpNode.style.transform = `translate3d(${rx}px,${ry}px,0) translate(-50%,-100%)`;
      wpVis = true;
    }
  }
  wpNode.style.display = wpVis ? '' : 'none';

  updateChallenge();
  $('lookhint').classList.toggle('hide', locked || isTouch || dragging || lookHintDone);
  const fpsStr = app.settings.showFps ? Math.round(app.fps) + ' fps' : '';
  if (fpsStr !== lastFpsStr) { $('fps').textContent = fpsStr; lastFpsStr = fpsStr; }
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------- full map ----------------
let mapView = { x: 0, z: 0, s: 1 }, mapHoverTransit = null, mapRedrawAcc = 0;
function openMap() {
  app.mode = 'map'; $('map').classList.remove('hide'); document.exitPointerLock?.();
  syncWaypointUI();
  mapHoverTransit = null;
  mapView = { x: app.player.pos.x, z: app.player.pos.z, s: 0.9 }; drawMap();
}
function closeMap() { $('map').classList.add('hide'); app.mode = 'play'; mapHoverTransit = null; }
function drawMap() {
  const c = $('mapc'), dpr = Math.min(2, devicePixelRatio); c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
  app.map.view(g, c.width, c.height, mapView.x, mapView.z, mapView.s * dpr, 0);
  g.font = `600 ${11 * dpr}px "JetBrains Mono",monospace`; g.textAlign = 'left';
  const mapPlaces = W.landmarks.filter(l => !l.business).slice(0, mapView.s > 1.4 ? 70 : mapView.s > .7 ? 40 : 18);
  const mapItems = mapView.s > 1.2 ? [...mapPlaces, ...W.cornerShops] : mapPlaces;
  for (const l of mapItems) {
    const [x, y] = app.map.toScreen(l.x, l.z, c.width, c.height, mapView.x, mapView.z, mapView.s * dpr);
    g.fillStyle = '#E57200'; g.beginPath(); g.arc(x, y, 4 * dpr, 0, 6.283); g.fill();
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(15,22,40,.9)'; g.strokeText(l.name, x + 7 * dpr, y + 4 * dpr); g.fillStyle = '#F7F5EF'; g.fillText(l.name, x + 7 * dpr, y + 4 * dpr);
  }
  if (W.ambient?.getTransitState) {
    app.map.drawTransit(g, W.ambient.getTransitState(), c.width, c.height, mapView.x, mapView.z, mapView.s * dpr, 0, mapView.s > 0.75, dpr, mapHoverTransit);
  }
  const mapLegs = app.dayPlan?.legs;
  const mr = $('map-route');
  if (mapLegs?.length) {
    for (let li = 0; li < mapLegs.length; li++) {
      const leg = mapLegs[li], pts = leg.route?.points;
      if (!pts || pts.length < 4) continue;
      const col = legColor(li);
      const isAct = li === app.activeLegIdx;
      g.save();
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = 'rgba(10,14,24,0.85)';
      g.lineWidth = (isAct ? 8 : 6) * dpr;
      if (li === 0) g.setLineDash([9 * dpr, 7 * dpr]);
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const [x, y] = app.map.toScreen(pts[i], pts[i + 1], c.width, c.height, mapView.x, mapView.z, mapView.s * dpr);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      g.strokeStyle = col;
      g.lineWidth = (isAct ? 5 : 3.5) * dpr;
      g.stroke();
      g.setLineDash([]);
      // Directional arrows spaced along the leg
      let lastAx = -9999, lastAy = -9999;
      for (let i = 0; i < pts.length - 2; i += 2) {
        const [x0, y0] = app.map.toScreen(pts[i], pts[i + 1], c.width, c.height, mapView.x, mapView.z, mapView.s * dpr);
        const [x1, y1] = app.map.toScreen(pts[i + 2], pts[i + 3], c.width, c.height, mapView.x, mapView.z, mapView.s * dpr);
        const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
        if (Math.hypot(x1 - x0, y1 - y0) < 18 * dpr || Math.hypot(mx - lastAx, my - lastAy) < 76 * dpr) continue;
        lastAx = mx; lastAy = my;
        const ang = Math.atan2(y1 - y0, x1 - x0);
        g.save(); g.translate(mx, my); g.rotate(ang);
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(5 * dpr, 0); g.lineTo(-4 * dpr, -3.5 * dpr); g.lineTo(-4 * dpr, 3.5 * dpr); g.closePath(); g.fill();
        g.restore();
      }
      g.restore();
    }
    // Numbered pins at each class destination
    for (let li = 0; li < mapLegs.length; li++) {
      const leg = mapLegs[li], pts = leg.route?.points;
      if (!pts || pts.length < 2) continue;
      const ex = pts[pts.length - 2], ez = pts[pts.length - 1];
      const [px2, py2] = app.map.toScreen(ex, ez, c.width, c.height, mapView.x, mapView.z, mapView.s * dpr);
      const col = legColor(li);
      const rPin = (li === app.activeLegIdx ? 12 : 10) * dpr;
      g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = (li === app.activeLegIdx ? 3 : 2) * dpr;
      g.beginPath(); g.arc(px2, py2, rPin, 0, 6.283); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = `800 ${11 * dpr}px "JetBrains Mono",monospace`; g.textAlign = 'center';
      g.fillText(String(li + 1), px2, py2 + 4 * dpr);
    }
    g.textAlign = 'left';
    if (mr) {
      mr.classList.remove('hide');
      mr.innerHTML = `<div class="mr-hd"><span>${esc(app.dayPlan.day)} ROUTE</span><button type="button" id="mr-clear" style="color:var(--orange);font-size:9px;font-weight:700">CLEAR</button></div>` +
        mapLegs.map((leg, li) => `<button type="button" class="mr-leg${li === app.activeLegIdx ? ' on' : ''}" data-mr="${li}"><span class="mr-sw" style="background:${legColor(li)}"></span><span><b>${li + 1}. ${esc(leg.toLabel)}</b><small>${Math.round(leg.route.dist)} m · ${Math.max(1, Math.ceil(leg.route.time / 60))} min</small></span></button>`).join('');
      mr.querySelector('#mr-clear').onclick = () => app.clearDayRoute?.();
      mr.querySelectorAll('[data-mr]').forEach(b => b.onclick = () => app.setActiveLeg?.(+b.dataset.mr, { openFullMap: true, zoom: true }));
    }
  } else if (mr) {
    mr.classList.add('hide');
  }
  if (waypoint) { const [x, y] = app.map.toScreen(waypoint.x, waypoint.z, c.width, c.height, mapView.x, mapView.z, mapView.s * dpr); g.strokeStyle = '#E57200'; g.lineWidth = 3 * dpr; g.beginPath(); g.arc(x, y, 10 * dpr, 0, 6.283); g.stroke(); }
  const P = app.player, [px, py] = app.map.toScreen(P.pos.x, P.pos.z, c.width, c.height, mapView.x, mapView.z, mapView.s * dpr);
  drawPlayerArrow(g, px, py, Math.atan2(Math.sin(P.yaw), -Math.cos(P.yaw)), 10 * dpr);
  g.fillStyle = '#F7F5EF'; g.fillText('YOU', px + 12 * dpr, py + 4 * dpr);
  // scale bar
  const m100 = 100 * mapView.s * dpr; g.fillStyle = '#9AA6C0'; g.fillRect(c.width - m100 - 24 * dpr, c.height - 50 * dpr, m100, 2 * dpr); g.fillText('100 m', c.width - m100 - 24 * dpr, c.height - 56 * dpr);
}
function setupMapInput() {
  const c = $('mapc'); let drag = null, moved = 0;
  c.onpointerdown = e => { drag = [e.clientX, e.clientY]; moved = 0; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; };
  c.onpointermove = e => {
    const dx = e.clientX - (drag ? drag[0] : e.clientX), dy = e.clientY - (drag ? drag[1] : e.clientY);
    const wx = mapView.x + (e.clientX - innerWidth / 2) / mapView.s, wz = mapView.z + (e.clientY - innerHeight / 2) / mapView.s;
    let hovered = null;
    if (W.ambient?.getTransitState) {
      const list = W.ambient.getTransitState(), hitR = 16 / mapView.s;
      for (let i = 0; i < list.length; i++) {
        if (Math.hypot(list[i].x - wx, list[i].z - wz) < hitR) { hovered = list[i]; break; }
      }
    }
    const prevHover = mapHoverTransit;
    mapHoverTransit = hovered ? hovered.id : null;
    if (hovered) {
      $('mapxy').textContent = `${hovered.name}${hovered.stopped && hovered.stopName ? ' · Stopped at ' + hovered.stopName : ''}`;
    } else {
      $('mapxy').textContent = fmtLL(wx, wz);
    }
    if (!drag) { if (prevHover !== mapHoverTransit) drawMap(); return; }
    moved += Math.abs(dx) + Math.abs(dy); mapView.x -= dx / mapView.s; mapView.z -= dy / mapView.s; drag = [e.clientX, e.clientY]; drawMap();
  };
  c.onpointerup = e => {
    c.style.cursor = 'grab';
    if (drag && moved < 6) { // click: waypoint to the nearest landmark, or to the spot
      const wx = mapView.x + (e.clientX - innerWidth / 2) / mapView.s, wz = mapView.z + (e.clientY - innerHeight / 2) / mapView.s;
      const near = W.named.map(r => [r, Math.hypot(r.x - wx, r.z - wz)]).sort((a, b) => a[1] - b[1])[0];
      waypoint = near && near[1] < 20 / mapView.s + Math.sqrt(near[0].area) / 2 ? { x: near[0].x, z: near[0].z, name: near[0].name } : { x: wx, z: wz, name: 'Waypoint' };
      syncWaypointUI(); toast('Waypoint · ' + waypoint.name); drawMap();
    }
    drag = null;
  };
  c.onwheel = e => { mapView.s = Math.max(0.15, Math.min(6, mapView.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); drawMap(); e.preventDefault(); };
  $('mclear').onclick = () => { clearWaypoint(); toast('Waypoint cleared.'); drawMap(); };
  $('mz1').onclick = () => { mapView.s = Math.min(6, mapView.s * 1.3); drawMap(); }; $('mz2').onclick = () => { mapView.s = Math.max(.15, mapView.s / 1.3); drawMap(); };
  $('mme').onclick = () => { mapView.x = app.player.pos.x; mapView.z = app.player.pos.z; drawMap(); }; $('mx').onclick = closeMap;
  addEventListener('resize', () => { if (app.mode === 'map') drawMap(); });
}

// ---------------- input ----------------
const keys = {}; let locked = false, dragging = false, lookHintDone = false, holdR = 0;
const touch = { f: 0, s: 0, run: false, jump: false };
const inputState = { f: 0, s: 0, run: false, jump: false, up: false, down: false };
const emptyInput = { f: 0, s: 0, run: false, jump: false, up: false, down: false };
function setupInput() {
  setupMapInput();
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Tab') e.preventDefault();
    keys[e.code] = true; app.audio.start();
    if (app.mode === 'map') { if (e.code === 'KeyM' || e.code === 'Escape') closeMap(); const st = 60 / mapView.s; if (e.code === 'ArrowLeft') mapView.x -= st; if (e.code === 'ArrowRight') mapView.x += st; if (e.code === 'ArrowUp') mapView.z -= st; if (e.code === 'ArrowDown') mapView.z += st; if (e.key === '+' || e.key === '=') mapView.s *= 1.2; if (e.key === '-') mapView.s /= 1.2; if (/Arrow|Equal|Minus/.test(e.code)) drawMap(); return; }
    if (app.mode !== 'play') { if (e.code === 'Escape' && modalOpen()) closeModal(); return; }
    if (modalOpen()) { if (e.code === 'Escape') closeModal(); return; }
    if (e.code === 'Escape') { if (app.previewState) { app.stopPreview(); return; } if (app.mg?.active) { app.mg.stop(); return; } pauseMenu(app); }
    if (e.code === 'KeyM') openMap();
    if (e.code === 'KeyE') openGarage();
    if (e.code === 'KeyG') startMainGame();
    if (e.code === 'KeyK') openPlanner(app);
    if (e.code === 'KeyJ') openFieldBook();
    if (e.code === 'KeyQ') handleInteract();
    if (app.mg?.active) {
      if (e.code === 'KeyR' && app.mg.active.def.id !== 'last-hoo-standing') { app.mg.handleResetKey(); return; }
      if (app.mg.handleAction(e.code)) return;
    }
    if (e.code === 'Tab' || e.code === 'KeyT') scanUntil = performance.now() + 6000;
    if (/^Digit[1-3]$/.test(e.code)) pickSlot(+e.code.slice(5) - 1);
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  canvas.addEventListener('click', () => {
    if (app.mode !== 'play' || modalOpen()) return; app.audio.start(); lookHintDone = true;
    try { const p = canvas.requestPointerLock?.(); p && p.catch && p.catch(() => { }); } catch (e) { }
  });
  // Esc releases pointer lock before our keydown fires, so a lost lock during play means "pause"
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked && app.mode === 'play' && !modalOpen()) pauseMenu(app); });
  addEventListener('mousemove', e => {
    if (app.mode !== 'play' || modalOpen()) return;
    if (locked || dragging) { const k = 0.0024 * app.settings.sens; app.player.camYaw -= e.movementX * k; app.player.camPitch = Math.max(-0.35, Math.min(1.25, app.player.camPitch + e.movementY * k * (app.settings.invert ? -1 : 1))); }
  });
  canvas.addEventListener('mousedown', () => { if (!locked && app.mode === 'play') dragging = true; });
  addEventListener('mouseup', () => dragging = false);
  addEventListener('wheel', e => { if (app.mode === 'play' && !modalOpen()) app.player.camDist = Math.max(2.5, Math.min(18, app.player.camDist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: true });
  $('mini').onclick = () => app.mode === 'play' && openMap();
  window.addEventListener('modalclosed', () => { });
  // touch: left half = stick, right half = look
  const T = $('touch'), stick = T.querySelector('.stick'), knob = stick.querySelector('i'); let sid = null, lid = null, s0 = null, l0 = null;
  T.addEventListener('pointerdown', e => {
    if (e.target.tagName === 'BUTTON') return; app.audio.start();
    if (e.clientX < innerWidth / 2 && sid == null) { sid = e.pointerId; s0 = [e.clientX, e.clientY]; stick.style.display = 'block'; stick.style.left = (e.clientX - 55) + 'px'; stick.style.top = (e.clientY - 55) + 'px'; }
    else if (lid == null) { lid = e.pointerId; l0 = [e.clientX, e.clientY]; }
  });
  T.addEventListener('pointermove', e => {
    if (e.pointerId === sid) { let dx = e.clientX - s0[0], dy = e.clientY - s0[1]; const L = Math.hypot(dx, dy), m = 50; touch.run = L > 62 || touch.runLock; if (L > m) { dx *= m / L; dy *= m / L; } knob.style.transform = `translate(${dx}px,${dy}px)`; touch.f = -dy / m; touch.s = dx / m; }
    if (e.pointerId === lid) { const dx = e.clientX - l0[0], dy = e.clientY - l0[1]; l0 = [e.clientX, e.clientY]; app.player.camYaw -= dx * 0.006 * app.settings.sens; app.player.camPitch = Math.max(-0.35, Math.min(1.25, app.player.camPitch + dy * 0.005)); }
  });
  const end = e => { if (e.pointerId === sid) { sid = null; stick.style.display = 'none'; knob.style.transform = ''; touch.f = touch.s = 0; touch.run = !!touch.runLock; } if (e.pointerId === lid) lid = null; };
  T.addEventListener('pointerup', end); T.addEventListener('pointercancel', end);
  T.querySelectorAll('button').forEach(b => b.onclick = () => {
    const t = b.dataset.t; if (t === 'jump') { touch.jump = true; setTimeout(() => touch.jump = false, 120); }
    if (t === 'run') { touch.runLock = !touch.runLock; touch.run = touch.runLock; b.style.background = touch.runLock ? 'rgba(229,114,0,.5)' : ''; }
    if (t === 'map') openMap(); if (t === 'scan') scanUntil = performance.now() + 6000; if (t === 'pause') pauseMenu(app);
  });
}

// ---------------- main loop (zero per-frame heap allocations) ----------------
let last = performance.now(), fpsAcc = 0, fpsN = 0, stepT = 0, tAll = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; tAll += dt;
  fpsAcc += dt; fpsN++; if (fpsAcc > 1) { app.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  if (!modalOpen() || app.mode === 'menu') app.hour = (app.hour + dt * app.settings.tspeed / 3600) % 24;
  let focus;
  if (app.mode === 'menu') { menuCam(dt, tAll); focus = camera.position; }
  else {
    const P = app.player;
    if (app.mode === 'play' && !modalOpen()) {
      const ak = app.settings.invert ? -1 : 1;
      if (keys.ArrowLeft) P.camYaw += dt * 2 * app.settings.sens; if (keys.ArrowRight) P.camYaw -= dt * 2 * app.settings.sens;
      if (keys.ArrowUp) P.camPitch = Math.max(-.35, P.camPitch - dt * ak); if (keys.ArrowDown) P.camPitch = Math.min(1.25, P.camPitch + dt * ak);
      if (app.previewState) {
        const pv = app.previewState;
        pv.t += dt;
        const pts = pv.pts, cum = pv.cum;
        if (pv.reduced) {
          const mx = (pts[0] + pts[pts.length - 2]) * 0.5, mz = (pts[1] + pts[pts.length - 1]) * 0.5;
          const span = Math.max(80, pv.total * 0.65);
          const my = W.terrain.heightAt(mx, mz);
          camera.position.set(mx, my + Math.min(180, span * 0.75), mz + Math.min(180, span * 0.65));
          camera.lookAt(mx, my + 2, mz);
        } else {
          const u = Math.min(1, pv.t / pv.dur);
          const dist = u * pv.total;
          let seg = 0;
          while (seg < cum.length - 2 && cum[seg + 1] < dist) seg++;
          const segLen = Math.max(1e-3, cum[seg + 1] - cum[seg]);
          const f = Math.max(0, Math.min(1, (dist - cum[seg]) / segLen));
          const px = pts[seg * 2] + (pts[seg * 2 + 2] - pts[seg * 2]) * f;
          const pz = pts[seg * 2 + 1] + (pts[seg * 2 + 3] - pts[seg * 2 + 1]) * f;
          const ld = Math.min(pv.total, dist + 28);
          let lseg = seg;
          while (lseg < cum.length - 2 && cum[lseg + 1] < ld) lseg++;
          const lLen = Math.max(1e-3, cum[lseg + 1] - cum[lseg]);
          const lf = Math.max(0, Math.min(1, (ld - cum[lseg]) / lLen));
          const lx = pts[lseg * 2] + (pts[lseg * 2 + 2] - pts[lseg * 2]) * lf;
          const lz = pts[lseg * 2 + 1] + (pts[lseg * 2 + 3] - pts[lseg * 2 + 1]) * lf;
          const py = W.terrain.heightAt(px, pz), ly = W.terrain.heightAt(lx, lz);
          transitCamWant.set(px, py + 18, pz);
          camera.position.lerp(transitCamWant, Math.min(1, dt * 6 + 0.15));
          transitCamLook.set(lx, ly + 2.5, lz);
          camera.lookAt(transitCamLook);
          if (u >= 1) app.stopPreview();
        }
      } else if (app.ridingTransit) {
        const t = app.ridingTransit;
        const ty = W.terrain.heightAt(t.x, t.z);
        P.pos.set(t.x, ty + 1.2, t.z);
        P.yaw = Math.atan2(t.dirX, t.dirZ);
        P.speed = t.speed;
        const d = Math.max(9.5, P.camDist + 4.5);
        const ch = Math.cos(P.camPitch) * d, cv = Math.sin(P.camPitch) * d;
        transitCamWant.set(t.x + Math.sin(P.camYaw) * ch, ty + 3.6 + cv, t.z + Math.cos(P.camYaw) * ch);
        const gy = W.terrain.heightAt(transitCamWant.x, transitCamWant.z) + 1.1;
        if (transitCamWant.y < gy) transitCamWant.y = gy;
        camera.position.lerp(transitCamWant, Math.min(1, dt * 8));
        transitCamLook.set(t.x + t.dirX * 3.0, ty + 2.4, t.z + t.dirZ * 3.0);
        camera.lookAt(transitCamLook);
      } else {
        inputState.f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + touch.f;
        inputState.s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + touch.s;
        inputState.run = !!(keys.ShiftLeft || keys.ShiftRight || touch.run);
        inputState.jump = !!(keys.Space || touch.jump);
        inputState.up = inputState.jump;
        inputState.down = !!keys.KeyX;
        P.update(dt, inputState, camera);
        // footsteps
        stepT -= dt * P.speed; if (app.travelMode === 'walk' && P.onGround && P.speed > .5 && stepT <= 0) { stepT = 1.3; app.audio.step('brick', P.speed > 3); }
      }
      if (keys.KeyR) { holdR += dt; if (holdR > 0.8) { holdR = -99; if (app.ridingTransit) exitTransit(true); app.insideDome = false; W.fp.ignoreRotunda = false; const [x, z, yaw] = spawnLawn(); P.place(x, z, yaw); toast('Back on the Lawn'); } } else holdR = 0;
    } else if (app.mode === 'play' && !app.ridingTransit) P.update(0, emptyInput, camera);
    focus = P.pos;
  }
  app.sky.update(app.hour, focus, tAll);
  const night = app.sky.night;
  for (let i = 0; i < W.facadeMats.length; i++) W.facadeMats[i].emissiveIntensity = night * 0.85;
  W.flora.lanternMat.emissiveIntensity = night * 2.5; W.flora.glow.material.opacity = night * 0.9;
  const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0;
  if (Math.hypot(fx, fz) < 350) W.av?.update?.(tAll);
  W.corner?.setNight?.(night);
  W.ambient?.update(dt, app.hour, night, tAll, focus, app.mode === 'play' && !app.ridingTransit ? app.player.pos : null);
  if (Math.hypot(fx + 468, fz - 452) < 450) W.verve?.update(tAll, night);
  if (app.mode === 'play') app.mg?.update(dt, tAll, keys, camera);
  if (app.mode === 'play' && app.routeView?.activeLeg) {
    const info = app.routeView.update(tAll, app.player.pos);
    if (info) {
      const cueTxt = info.arrived ? 'You have arrived!' : info.text;
      const metaTxt = info.arrived ? 'Click › for your next leg.' : `Next turn in ${info.distToCue} m · ${info.distRem} m left`;
      const cueEl = $('rh-cue'), metaEl = $('rh-meta');
      if (cueEl && cueEl.textContent !== cueTxt) cueEl.textContent = cueTxt;
      if (metaEl && metaEl.textContent !== metaTxt) metaEl.textContent = metaTxt;
    }
  }
  app.audio.update(dt, night, app.mode === 'play' ? (W.ambient?.trafficProx || 0) : 0);
  if (app.mode === 'play' || app.mode === 'map') hudUpdate(dt);
  if (app.mode === 'map') { mapRedrawAcc += dt; if (mapRedrawAcc > 0.12) { mapRedrawAcc = 0; drawMap(); } }
  if (app.mode !== 'map') renderer.render(scene, camera);
  // auto quality: drop resolution if we're struggling
  if (app.settings.quality === 'auto' && app.settings.sharp === 'auto' && app.fps < 32 && tAll > 8 && renderer.getPixelRatio() > 0.75) { renderer.setPixelRatio(Math.max(0.75, renderer.getPixelRatio() - 0.25)); renderer.setSize(innerWidth, innerHeight, false); tAll = 0; }
}
window.__app = app; window.__scene = scene; window.__camera = camera; window.__renderer = renderer; window.__W = () => W;
