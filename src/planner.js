// "My Classes" route planner UI & RouteClient (Web Worker with main-thread fallback).
import { ALIASES } from './places.js';
import { createRouter } from './route-core.js';
import { store, openModal, closeModal } from './ui.js';

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
const WEEKDAY_MAP = { Mon: 'MON', Tue: 'TUE', Wed: 'WED', Thu: 'THU', Fri: 'FRI' };
const MIN_TIME = 7 * 60;  // 7:00 AM
const MAX_TIME = 22 * 60; // 10:00 PM
const BUS_SPEED_MPS = 7.2; // average UTS bus speed (~16 mph)
const BUS_WAIT_SEC = 240;  // ~4 min average wait
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function todayKey() {
  try {
    const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(new Date());
    return WEEKDAY_MAP[wd] || 'MON';
  } catch (e) {
    const d = new Date().getDay();
    return DAYS[d >= 1 && d <= 5 ? d - 1 : 0];
  }
}

function isWeekend() {
  try {
    const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(new Date());
    return !WEEKDAY_MAP[wd];
  } catch (e) {
    const d = new Date().getDay();
    return d === 0 || d === 6;
  }
}

export function fmtClock(mins) {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${mm} ${ampm}`;
}

function fmtDur(sec) {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

function timeOptionsHtml(selected) {
  let html = '';
  for (let m = MIN_TIME; m <= MAX_TIME; m += 5) {
    html += `<option value="${m}"${m === selected ? ' selected' : ''}>${fmtClock(m)}</option>`;
  }
  return html;
}

// ---------------- RouteClient (Worker + fallback) ----------------
class RouteClient {
  constructor(wg) {
    this.wg = wg;
    this.worker = null;
    this.fallback = null;
    this.ready = null;
    this.seq = 0;
    this.pending = new Map();
  }
  init() {
    if (this.ready) return this.ready;
    this.ready = new Promise(resolve => {
      try {
        const w = new Worker(new URL('./route-worker.js', import.meta.url), { type: 'module' });
        const timer = setTimeout(() => {
          if (!this.worker) { this.fallback = createRouter(this.wg); resolve('fallback'); }
        }, 2500);
        w.onmessage = e => {
          const msg = e.data;
          if (msg.type === 'ready') {
            clearTimeout(timer);
            this.worker = w;
            resolve('worker');
          } else if (msg.type === 'error') {
            clearTimeout(timer);
            w.terminate();
            this.fallback = createRouter(this.wg);
            resolve('fallback');
          } else if (msg.type === 'route') {
            const cb = this.pending.get(msg.id);
            if (cb) { this.pending.delete(msg.id); cb(msg.result); }
          }
        };
        w.onerror = () => {
          clearTimeout(timer);
          try { w.terminate(); } catch (_) { }
          if (!this.fallback) this.fallback = createRouter(this.wg);
          resolve('fallback');
        };
        w.postMessage({ type: 'init', walkgraph: this.wg });
      } catch (e) {
        this.fallback = createRouter(this.wg);
        resolve('fallback');
      }
    });
    return this.ready;
  }
  async route(req) {
    await this.init();
    if (this.fallback) return this.fallback.route(req);
    return new Promise(resolve => {
      const id = ++this.seq;
      this.pending.set(id, resolve);
      this.worker.postMessage({ type: 'route', id, req });
    });
  }
}

let routeClient = null;
export function getRouteClient(wg) {
  if (!wg) return null;
  if (!routeClient || routeClient.wg !== wg) routeClient = new RouteClient(wg);
  return routeClient;
}

// ---------------- Building directory & fuzzy search ----------------
let cachedDir = null;
let cachedWorld = null;
function getBuildingDirectory(world, wg) {
  if (cachedDir && cachedWorld === world) return cachedDir;
  const byName = new Map();
  const doors = wg?.buildingDoors || {};
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (!b.n || !doors[i]) continue;
    const area = b.a || 1;
    const key = b.n.toLowerCase().trim();
    const prev = byName.get(key);
    if (!prev || area > prev.area) {
      let sx = 0, sz = 0, n = 0;
      const p = b.p || [];
      for (let j = 0; j < p.length; j += 2) { sx += p[j] / 10; sz += p[j + 1] / 10; n++; }
      byName.set(key, {
        bi: i,
        name: b.n,
        area,
        x: n ? sx / n : 0,
        z: n ? sz / n : 0,
        lower: key,
      });
    }
  }
  cachedDir = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  cachedWorld = world;
  return cachedDir;
}

export function searchBuildings(query, dir, limit = 8) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];
  const aliasTargets = [];
  for (let i = 0; i < ALIASES.length; i++) {
    const [pat, target] = ALIASES[i];
    if (pat.test(q)) aliasTargets.push(target);
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = [];
  for (let i = 0; i < dir.length; i++) {
    const b = dir[i];
    let score = 0;
    if (b.lower === q) score = 1000;
    else if (aliasTargets.some(re => re.test(b.name))) score = 900;
    else if (b.lower.startsWith(q)) score = 700;
    else if (b.lower.includes(q)) score = 500;
    else if (tokens.every(t => b.lower.includes(t))) score = 350;
    else continue;
    score += Math.min(80, Math.sqrt(b.area) * 0.5);
    scored.push({ b, score });
  }
  scored.sort((a, b) => b.score - a.score || a.b.name.localeCompare(b.b.name));
  return scored.slice(0, limit).map(s => s.b);
}

// ---------------- Paste-a-schedule parser ----------------
function parseTimeToken(raw) {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(a|am|p|pm)?$/i);
  if (!m) return null;
  let h = +m[1];
  const min = +(m[2] || 0);
  const ap = (m[3] || '').toLowerCase();
  if (min < 0 || min > 59 || h < 0 || h > 23) return null;
  if (ap.startsWith('p') && h < 12) h += 12;
  else if (ap.startsWith('a') && h === 12) h = 0;
  return h * 60 + min;
}

function parseDaysToken(raw) {
  const found = [];
  const add = d => { if (!found.includes(d)) found.push(d); };
  // Normalize separators like M/W/F or Mo,We,Fr
  const s = raw.replace(/[/,\s]+/g, '');
  let i = 0;
  while (i < s.length) {
    const two = s.slice(i, i + 2).toLowerCase();
    if (two === 'th') { add('THU'); i += 2; continue; }
    if (two === 'mo') { add('MON'); i += 2; continue; }
    if (two === 'tu') { add('TUE'); i += 2; continue; }
    if (two === 'we') { add('WED'); i += 2; continue; }
    if (two === 'fr') { add('FRI'); i += 2; continue; }
    const ch = s[i].toUpperCase();
    if (ch === 'M') add('MON');
    else if (ch === 'T') add('TUE');
    else if (ch === 'W') add('WED');
    else if (ch === 'R') add('THU');
    else if (ch === 'F') add('FRI');
    else return [];
    i++;
  }
  return found;
}

function parseScheduleText(text, dir) {
  const rows = [];
  const lines = String(text || '').split(/\r?\n/);
  const timeRangeRe = /(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?)\s*[-–—]\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?)/i;
  const daysRe = /\b((?:Mo|Tu|We|Th|Fr|[MTWRF])(?:[/,\s]*(?:Mo|Tu|We|Th|Fr|[MTWRF]))*)\b/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const tm = line.match(timeRangeRe);
    if (!tm) {
      rows.push({ raw: line, ok: false, error: 'No time range found' });
      continue;
    }
    let start = parseTimeToken(tm[1]);
    let end = parseTimeToken(tm[2]);
    if (start == null || end == null) {
      rows.push({ raw: line, ok: false, error: 'Invalid time' });
      continue;
    }
    // If start lacked AM/PM and end had PM (e.g. 9:30-10:45AM or 1:00-2:15PM)
    if (!/[ap]/i.test(tm[1]) && /[ap]/i.test(tm[2]) && end >= 12 * 60 && start < 12 * 60) {
      const startPm = start + 12 * 60;
      if (startPm < end) start = startPm;
    }
    // Heuristic: if neither had AM/PM and start < 7:00, treat as PM (e.g. 1:00-2:15 -> 13:00-14:15)
    if (!/[ap]/i.test(tm[1]) && !/[ap]/i.test(tm[2])) {
      if (start < 7 * 60) start += 12 * 60;
      if (end < 7 * 60 || end <= start) end += 12 * 60;
    }
    if (end <= start || start < MIN_TIME || end > MAX_TIME) {
      rows.push({ raw: line, ok: false, error: 'Time out of 7:00 AM–10:00 PM range' });
      continue;
    }
    // Round to nearest 5 minutes
    start = Math.round(start / 5) * 5;
    end = Math.round(end / 5) * 5;

    const before = line.slice(0, tm.index).trim();
    const after = line.slice(tm.index + tm[0].length).trim();

    // Find days token in `before` (preferred) or `after`
    let days = [];
    let course = before;
    const dmBefore = before.match(daysRe);
    if (dmBefore) {
      days = parseDaysToken(dmBefore[1]);
      course = before.slice(0, dmBefore.index).trim();
    } else {
      const dmAfter = after.match(daysRe);
      if (dmAfter) days = parseDaysToken(dmAfter[1]);
    }
    if (!days.length) {
      rows.push({ raw: line, ok: false, error: 'No weekday codes (M/T/W/R/Th/F)' });
      continue;
    }

    // Parse building and optional trailing room number from `after`
    let loc = after.replace(/^\s*[,·|]\s*/, '').trim();
    let room = '';
    const rmMatch = loc.match(/^(.*?)\s+(?:rm\.?\s*|room\s*)?([A-Za-z]?\d+[A-Za-z]?)$/i);
    if (rmMatch && rmMatch[1].trim().length >= 2) {
      loc = rmMatch[1].trim();
      room = rmMatch[2].trim();
    }
    const hits = loc ? searchBuildings(loc, dir, 1) : [];
    const bldg = hits[0] || null;
    rows.push({
      raw: line,
      ok: true,
      course: course.replace(/[\s,·|]+$/, '').slice(0, 24) || 'Class',
      days,
      start,
      end,
      bldgText: loc,
      bldg,
      room: room.slice(0, 16),
    });
  }
  return rows;
}

// ---------------- Share link encoding (#day=...) ----------------
function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function encodeDayShare(day, dayObj, opts) {
  const payload = {
    d: day,
    m: opts.mode || 'walk',
    a: opts.accessible ? 1 : 0,
    b: opts.bufferMin ?? 3,
    s: dayObj.start?.kind === 'building'
      ? { k: 'b', bi: dayObj.start.bi, n: dayObj.start.name }
      : (dayObj.start?.kind === 'player' ? { k: 'p', x: Math.round(dayObj.start.x), z: Math.round(dayObj.start.z) } : null),
    c: (dayObj.classes || []).map(c => ({
      t: c.course || '',
      bi: c.buildingBi,
      r: c.room || '',
      s: c.start,
      e: c.end,
    })),
  };
  return b64urlEncode(JSON.stringify(payload));
}

export function checkSharedDay(app) {
  const h = location.hash || '';
  const m = h.match(/#day=([A-Za-z0-9\-_]+)/);
  if (!m) return;
  const W = window.__W?.();
  if (!W?.world || !W?.walkgraph) return;
  let data;
  try {
    data = JSON.parse(b64urlDecode(m[1]));
  } catch (e) { return; }
  if (!data || !DAYS.includes(data.d) || !Array.isArray(data.c)) return;
  const dir = getBuildingDirectory(W.world, W.walkgraph);
  const byBi = new Map(dir.map(b => [b.bi, b]));

  const importedClasses = [];
  for (const item of data.c) {
    const b = byBi.get(item.bi);
    if (!b || !Number.isFinite(item.s) || !Number.isFinite(item.e)) continue;
    importedClasses.push({
      course: String(item.t || '').slice(0, 24),
      buildingBi: b.bi,
      buildingName: b.name,
      x: b.x,
      z: b.z,
      room: String(item.r || '').slice(0, 16),
      start: Math.max(MIN_TIME, Math.min(MAX_TIME, Math.round(item.s))),
      end: Math.max(MIN_TIME, Math.min(MAX_TIME, Math.round(item.e))),
    });
  }
  if (!importedClasses.length) return;

  let startObj = null;
  if (data.s?.k === 'b' && byBi.has(data.s.bi)) {
    const b = byBi.get(data.s.bi);
    startObj = { kind: 'building', bi: b.bi, name: b.name, x: b.x, z: b.z };
  } else if (data.s?.k === 'p' && Number.isFinite(data.s.x) && Number.isFinite(data.s.z)) {
    startObj = { kind: 'player', x: data.s.x, z: data.s.z, name: 'Shared start pin' };
  }

  const listHtml = importedClasses.map((c, i) => `<div class="pl-row"><div class="pl-row-num">${i + 1}</div><div class="pl-row-info"><b>${esc(c.course || 'Class')}</b><div>${esc(c.buildingName)}${c.room ? ` · Rm ${esc(c.room)}` : ''}</div><small>${fmtClock(c.start)} – ${fmtClock(c.end)}</small></div></div>`).join('');
  openModal(`<div class="hd"><div><div class="lab"><b></b>SHARED SCHEDULE · ${esc(data.d)}</div><h2>Import ${importedClasses.length} classes?</h2></div><button class="x" data-close>CLOSE</button></div>
    <p class="note">Opening this link will replace your saved ${esc(data.d)} classes with the schedule below.</p>
    <div class="pl-list" style="margin:10px 0">${listHtml}</div>
    <div class="ft"><button type="button" class="ghost" data-close>CANCEL</button><button type="button" class="go" id="sh-import">IMPORT ${esc(data.d)}</button></div>`, root => {
    root.querySelector('#sh-import').onclick = () => {
      const sched = loadSchedule();
      sched.days[data.d] = { start: startObj, classes: importedClasses };
      if (['walk', 'bike', 'bus'].includes(data.m)) sched.mode = data.m;
      if (typeof data.a === 'number') sched.accessible = !!data.a;
      if (Number.isFinite(data.b)) sched.bufferMin = Math.max(0, Math.min(15, data.b));
      saveSchedule(sched);
      history.replaceState(null, '', location.pathname + location.search);
      closeModal();
      app.toast?.(`Imported ${importedClasses.length} shared classes for ${data.d}.`);
      openPlanner(app, data.d);
    };
  });
}

// ---------------- Schedule store ----------------
function emptyDay() { return { start: null, classes: [] }; }
function loadSchedule() {
  const saved = store.get('schedule.v1', null);
  const base = {
    days: { MON: emptyDay(), TUE: emptyDay(), WED: emptyDay(), THU: emptyDay(), FRI: emptyDay() },
    bufferMin: 3,
    accessible: false,
    mode: 'walk',
  };
  if (!saved || typeof saved !== 'object') return base;
  for (const d of DAYS) {
    if (saved.days?.[d]) {
      base.days[d] = {
        start: saved.days[d].start || null,
        classes: Array.isArray(saved.days[d].classes) ? saved.days[d].classes : [],
      };
    }
  }
  if (Number.isFinite(saved.bufferMin)) base.bufferMin = Math.max(0, Math.min(15, saved.bufferMin));
  base.accessible = !!saved.accessible;
  if (['walk', 'bike', 'bus'].includes(saved.mode)) base.mode = saved.mode;
  return base;
}

function saveSchedule(sched) {
  store.set('schedule.v1', sched);
}

function sortAndFlagOverlaps(classes) {
  classes.sort((a, b) => a.start - b.start || a.end - b.end);
  const overlaps = new Set();
  for (let i = 1; i < classes.length; i++) {
    if (classes[i].start < classes[i - 1].end) {
      overlaps.add(i - 1);
      overlaps.add(i);
    }
  }
  return overlaps;
}

function nearestStop(x, z, stops) {
  let best = null, bestD = Infinity;
  for (let i = 0; i < stops.length; i++) {
    const d = Math.hypot(stops[i].x - x, stops[i].z - z);
    if (d < bestD) { bestD = d; best = stops[i]; }
  }
  return best ? { stop: best, dist: bestD } : null;
}

// ---------------- Planner Modal UI ----------------
export function openPlanner(app, initialDay = null) {
  const W = window.__W?.();
  if (!W?.walkgraph || !W?.world) {
    openModal(`<div class="hd"><div><div class="lab"><b></b>MY CLASSES</div><h2>Walk network unavailable</h2></div><button class="x" data-close>CLOSE</button></div><p>The walking network (<code>data/walkgraph.json</code>) did not load. Reload the page to try again.</p>`);
    return;
  }

  const dir = getBuildingDirectory(W.world, W.walkgraph);
  const client = getRouteClient(W.walkgraph);
  const sched = loadSchedule();
  let activeDay = (initialDay && DAYS.includes(initialDay)) ? initialDay : todayKey();
  let activeTab = initialDay ? activeDay : activeDay;
  let planResult = app.dayPlan?.day === activeDay ? app.dayPlan : null;
  let planning = false;
  let addDraft = { course: '', bldgText: '', bldg: null, room: '', start: 10 * 60, end: 10 * 60 + 50 };
  let startText = '';
  let pasteOpen = false;
  let pasteText = '';
  let pasteRows = null;

  const modalBox = document.querySelector('#modal .box');
  modalBox?.classList.add('planner-box');
  const cleanup = () => { modalBox?.classList.remove('planner-box'); window.removeEventListener('modalclosed', cleanup); };
  window.addEventListener('modalclosed', cleanup);

  function getDayObj() {
    return sched.days[activeDay] || (sched.days[activeDay] = emptyDay());
  }

  function formatStartLabel(s) {
    if (!s) return 'Not set';
    if (s.kind === 'player') return 'Where I am standing in the game';
    return s.name || 'Building';
  }

  function renderPlanHtml() {
    if (planning) {
      return `<div class="pl-status">Calculating routes on Grounds…</div>`;
    }
    if (!planResult) return '';
    if (planResult.error) {
      return `<div class="pl-status pl-err">${esc(planResult.error)}</div>`;
    }
    const { legs, leaveBy, totalDist, totalClimb, totalSteps, totalTime, mode } = planResult;
    const modeLabel = mode === 'bike' ? 'ON BIKE' : mode === 'bus' ? 'DOOR TO DOOR' : 'ON FOOT';
    const legsHtml = legs.map((leg, i) => {
      const cls = leg.status === 'Easy' ? 'pl-easy' : leg.status === 'Tight' ? 'pl-tight' : 'pl-late';
      const walkMin = Math.ceil(leg.route.time / 60);
      const gapText = leg.gapMin != null ? `${leg.gapMin} min gap` : 'first class';
      const slackText = leg.slackMin != null
        ? (leg.slackMin >= 0 ? `${leg.slackMin} min slack` : `${Math.abs(leg.slackMin)} min short`)
        : `${fmtClock(leg.toClass.start)} start`;
      const altText = leg.altHint ? `<div class="pl-alt">${esc(leg.altHint)}</div>` : '';
      const busText = leg.busInfo
        ? `<div class="pl-alt">UTS: walk ${fmtDur(leg.busInfo.walkToStopSec)} to ${esc(leg.busInfo.stopA.name)}, ~${fmtDur(leg.busInfo.busTime)} bus/wait to ${esc(leg.busInfo.stopB.name)}, walk ${fmtDur(leg.busInfo.walkFromStopSec)} (direct walk: ${fmtDur(leg.busInfo.directWalkSec)})</div>`
        : '';
      const accNote = (leg.route.fallbackFrom || leg.route.fallbackTo) ? `<div class="pl-alt">Uses nearest step-free entrance.</div>` : '';
      return `<div class="pl-leg pl-leg-click ${cls}" data-leg="${i}" title="Click to follow this leg in 3D">
        <div class="pl-leg-hd">
          <span><b>${i + 1}.</b> ${esc(leg.fromLabel)} → ${esc(leg.toLabel)}</span>
          <span class="pl-badge ${cls}">${esc(leg.status.toUpperCase())}</span>
        </div>
        <div class="pl-leg-meta">
          <span>${fmtDur(leg.route.time)} (${walkMin} min)</span>
          <span>${Math.round(leg.route.dist)} m</span>
          <span>+${leg.route.climbUp.toFixed(1)} m</span>
          <span>${gapText} · ${slackText}</span>
        </div>
        ${busText}${altText}${accNote}
        <div class="pl-leg-btns">
          <button type="button" class="ghost" data-walk-leg="${i}">WALK IT</button>
          <button type="button" class="ghost" data-preview-leg="${i}">PREVIEW</button>
        </div>
      </div>`;
    }).join('');

    const mi = (totalDist / 1609.344).toFixed(2);
    return `<div class="pl-plan">
      <div class="pl-summary">
        <div class="pl-leave"><small>LEAVE BY</small><b>${leaveBy != null ? fmtClock(leaveBy) : '—'}</b><span>arrive ${sched.bufferMin} min early</span></div>
        <div class="pl-totals">
          <div><small>DISTANCE</small><b>${Math.round(totalDist)} m</b><span>${mi} mi</span></div>
          <div><small>CLIMB</small><b>+${totalClimb.toFixed(1)} m</b></div>
          <div><small>STEPS</small><b>~${totalSteps.toLocaleString()}</b></div>
          <div><small>${modeLabel}</small><b>${fmtDur(totalTime)}</b></div>
        </div>
      </div>
      <div class="pl-actions">
        <button type="button" class="go" id="pl-follow-3d">FOLLOW IN 3D</button>
        <button type="button" class="ghost" id="pl-show-map">SHOW ON MAP (M)</button>
        <button type="button" class="ghost" id="pl-race-btn">RACE MY SCHEDULE</button>
        <button type="button" class="ghost" id="pl-share-btn">SHARE LINK</button>
      </div>
      <div class="pl-legs">${legsHtml}</div>
      <p class="note">Times are estimates based on real OpenStreetMap paths and elevation${sched.accessible ? ' (step-free mode on)' : ''}${mode === 'bus' ? ' plus approximate UTS bus speed & wait' : ''}. Click any leg to follow it.</p>
    </div>`;
  }

  function renderPasteHtml() {
    if (!pasteOpen) return '';
    let preview = '';
    if (pasteRows) {
      const validCount = pasteRows.filter(r => r.ok && r.bldg).length;
      const body = pasteRows.map(r => {
        if (!r.ok) {
          return `<tr class="pl-unmatched"><td colspan="4">${esc(r.raw)} <small>(${esc(r.error)})</small></td></tr>`;
        }
        const cls = r.bldg ? '' : ' class="pl-unmatched"';
        return `<tr${cls}>
          <td>${esc(r.course)}</td>
          <td>${esc(r.days.join('/'))}</td>
          <td>${fmtClock(r.start)}–${fmtClock(r.end)}</td>
          <td>${r.bldg ? esc(r.bldg.name) : `${esc(r.bldgText || '(missing)')} <b>unmatched</b>`}${r.room ? ` <small>Rm ${esc(r.room)}</small>` : ''}</td>
        </tr>`;
      }).join('');
      preview = `<table class="pl-preview-table"><thead><tr><th>Course</th><th>Days</th><th>Time</th><th>Building</th></tr></thead><tbody>${body}</tbody></table>
        <div class="pl-add-ft"><span class="note">${validCount} matched row${validCount === 1 ? '' : 's'} ready to import.</span>
        <button type="button" class="go" id="pl-paste-import"${validCount ? '' : ' disabled'}>IMPORT MATCHED</button></div>`;
    }
    return `<div class="pl-paste">
      <textarea id="pl-paste-in" rows="4" placeholder="Paste lines like:&#10;BIOL 3010  MWF 10:00-10:50  Gilmer Hall 130&#10;CHEM 1410 TR 9:30AM–10:45AM Chemistry Bldg 402">${esc(pasteText)}</textarea>
      <div class="pl-add-ft">
        <span class="note">Accepts M/T/W/R(Th)/F, 12h or 24h times.</span>
        <button type="button" class="ghost" id="pl-paste-parse">PARSE</button>
      </div>
      ${preview}
    </div>`;
  }

  function render() {
    const dayObj = getDayObj();
    const overlaps = sortAndFlagOverlaps(dayObj.classes);
    const tabsHtml = [
      `<button type="button" data-tab="TODAY" class="${activeTab === 'TODAY' ? 'on' : ''}">TODAY (${todayKey()})</button>`,
      ...DAYS.map(d => `<button type="button" data-tab="${d}" class="${activeTab === d ? 'on' : ''}">${d}</button>`),
    ].join('');

    const classRowsHtml = dayObj.classes.length
      ? dayObj.classes.map((c, i) => {
          const ov = overlaps.has(i);
          return `<div class="pl-row${ov ? ' pl-overlap' : ''}">
            <div class="pl-row-num">${i + 1}</div>
            <div class="pl-row-info">
              <b>${esc(c.course || 'Class')}${c.room ? ` <small>Rm ${esc(c.room)}</small>` : ''}</b>
              <div>${esc(c.buildingName)}</div>
              <small>${fmtClock(c.start)} – ${fmtClock(c.end)}${ov ? ' · <span class="pl-warn">OVERLAP</span>' : ''}</small>
            </div>
            <button type="button" class="ghost pl-del" data-del="${i}" aria-label="Remove class">×</button>
          </div>`;
        }).join('')
      : `<div class="pl-empty">No classes added for ${activeDay} yet.</div>`;

    const weekendNote = activeTab === 'TODAY' && isWeekend() ? `<div class="note">It's the weekend in Charlottesville — showing Monday.</div>` : '';

    openModal(`
      <div class="hd">
        <div><div class="lab"><b></b>ROUTE PLANNER · ${activeDay}</div><h2>My Classes</h2></div>
        <button class="x" data-close>CLOSE</button>
      </div>
      <nav class="book-tabs pl-tabs">${tabsHtml}</nav>
      ${weekendNote}
      <div class="sec">
        <div class="lab">WHERE DO YOU START THE DAY?</div>
        <div class="pl-start-row">
          <div class="pl-ac-wrap">
            <input type="text" id="pl-start-in" placeholder="Search starting building (e.g. O'Hill, Rotunda, dorm)…" value="${esc(startText || (dayObj.start?.kind === 'building' ? dayObj.start.name : ''))}" autocomplete="off">
            <div class="pl-ac hide" id="pl-start-ac"></div>
          </div>
          <button type="button" class="ghost" id="pl-start-me">USE MY SPOT</button>
        </div>
        <div class="note">Current start: <b>${esc(formatStartLabel(dayObj.start))}</b></div>
      </div>

      <div class="sec">
        <div class="pl-sec-hd">
          <div class="lab">YOUR ${activeDay} CLASSES (${dayObj.classes.length})</div>
          <button type="button" class="ghost pl-sm" id="pl-paste-toggle">${pasteOpen ? 'HIDE PASTE' : 'PASTE SCHEDULE'}</button>
        </div>
        ${renderPasteHtml()}
        <div class="pl-list">${classRowsHtml}</div>
      </div>

      <div class="sec">
        <div class="lab">ADD A CLASS</div>
        <div class="pl-add-grid">
          <input type="text" id="pl-course" placeholder="Course (e.g. CHEM 1410)" value="${esc(addDraft.course)}" maxlength="24">
          <input type="text" id="pl-room" placeholder="Room (optional)" value="${esc(addDraft.room)}" maxlength="16">
          <div class="pl-ac-wrap pl-span2">
            <input type="text" id="pl-bldg-in" placeholder="Building (e.g. Chemistry Bldg, Gilmer, Monroe)…" value="${esc(addDraft.bldgText)}" autocomplete="off">
            <div class="pl-ac hide" id="pl-bldg-ac"></div>
          </div>
          <label class="pl-time">START <select id="pl-tstart">${timeOptionsHtml(addDraft.start)}</select></label>
          <label class="pl-time">END <select id="pl-tend">${timeOptionsHtml(addDraft.end)}</select></label>
        </div>
        <div class="pl-add-ft">
          <span class="note" id="pl-add-msg">${addDraft.bldg ? `Matched: ${esc(addDraft.bldg.name)}` : 'Pick a building from the dropdown.'}</span>
          <button type="button" class="ghost" id="pl-add-btn">+ ADD CLASS</button>
        </div>
      </div>

      <div class="sec pl-opts">
        <div class="seg" id="pl-mode-seg">
          <button type="button" data-mode="walk" class="${sched.mode === 'walk' ? 'on' : ''}">WALK</button>
          <button type="button" data-mode="bike" class="${sched.mode === 'bike' ? 'on' : ''}">BIKE</button>
          <button type="button" data-mode="bus" class="${sched.mode === 'bus' ? 'on' : ''}">UTS BUS</button>
        </div>
        <label class="note"><input type="checkbox" id="pl-acc" ${sched.accessible ? 'checked' : ''}> Step-free</label>
        <label class="pl-buf">Early: <select id="pl-buf">${[0, 1, 2, 3, 5, 7, 10, 15].map(v => `<option value="${v}"${v === sched.bufferMin ? ' selected' : ''}>${v} min</option>`).join('')}</select></label>
        <button type="button" class="go" id="pl-map-btn">MAP MY DAY</button>
      </div>

      ${renderPlanHtml()}
    `, root => bind(root));
  }

  function wireAutocomplete(input, box, onPick, onClear) {
    if (!input || !box) return;
    const show = () => {
      const q = input.value.trim();
      if (!q) { box.classList.add('hide'); box.innerHTML = ''; return; }
      const hits = searchBuildings(q, dir, 8);
      if (!hits.length) {
        box.innerHTML = `<div class="pl-ac-empty">No matching building found.</div>`;
        box.classList.remove('hide');
        return;
      }
      box.innerHTML = hits.map((b, i) => `<button type="button" data-i="${i}">${esc(b.name)}</button>`).join('');
      box.classList.remove('hide');
      box.querySelectorAll('button').forEach((btn, i) => {
        btn.onmousedown = e => {
          e.preventDefault();
          onPick(hits[i]);
          box.classList.add('hide');
        };
      });
    };
    input.oninput = () => { onClear && onClear(); show(); };
    input.onfocus = show;
    input.onblur = () => setTimeout(() => box.classList.add('hide'), 150);
  }

  function bind(root) {
    root.querySelectorAll('[data-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        activeDay = activeTab === 'TODAY' ? todayKey() : activeTab;
        startText = '';
        planResult = app.dayPlan?.day === activeDay ? app.dayPlan : null;
        render();
      };
    });

    const dayObj = getDayObj();
    const startIn = root.querySelector('#pl-start-in');
    const startAc = root.querySelector('#pl-start-ac');
    wireAutocomplete(startIn, startAc, b => {
      dayObj.start = { kind: 'building', bi: b.bi, name: b.name, x: b.x, z: b.z };
      startText = b.name;
      saveSchedule(sched);
      planResult = null;
      render();
    }, () => { startText = startIn.value; });

    root.querySelector('#pl-start-me').onclick = () => {
      const px = app.player?.pos?.x ?? 0;
      const pz = app.player?.pos?.z ?? 0;
      dayObj.start = { kind: 'player', x: px, z: pz, name: 'Where I am standing' };
      startText = '';
      saveSchedule(sched);
      planResult = null;
      render();
    };

    root.querySelector('#pl-paste-toggle').onclick = () => {
      pasteOpen = !pasteOpen;
      render();
    };
    const pasteIn = root.querySelector('#pl-paste-in');
    if (pasteIn) pasteIn.oninput = () => { pasteText = pasteIn.value; };
    root.querySelector('#pl-paste-parse')?.addEventListener('click', () => {
      pasteRows = parseScheduleText(pasteText, dir);
      render();
    });
    root.querySelector('#pl-paste-import')?.addEventListener('click', () => {
      if (!pasteRows) return;
      let count = 0;
      for (const r of pasteRows) {
        if (!r.ok || !r.bldg) continue;
        for (const d of r.days) {
          sched.days[d].classes.push({
            course: r.course,
            buildingBi: r.bldg.bi,
            buildingName: r.bldg.name,
            x: r.bldg.x,
            z: r.bldg.z,
            room: r.room,
            start: r.start,
            end: r.end,
          });
          sortAndFlagOverlaps(sched.days[d].classes);
          count++;
        }
      }
      saveSchedule(sched);
      pasteOpen = false;
      pasteRows = null;
      planResult = null;
      app.toast?.(`Imported ${count} class slot${count === 1 ? '' : 's'}.`);
      render();
    });

    root.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        const idx = +btn.dataset.del;
        dayObj.classes.splice(idx, 1);
        saveSchedule(sched);
        planResult = null;
        render();
      };
    });

    const courseIn = root.querySelector('#pl-course');
    const roomIn = root.querySelector('#pl-room');
    const bldgIn = root.querySelector('#pl-bldg-in');
    const bldgAc = root.querySelector('#pl-bldg-ac');
    const tStart = root.querySelector('#pl-tstart');
    const tEnd = root.querySelector('#pl-tend');
    const addMsg = root.querySelector('#pl-add-msg');

    courseIn.oninput = () => { addDraft.course = courseIn.value; };
    roomIn.oninput = () => { addDraft.room = roomIn.value; };
    tStart.onchange = () => {
      addDraft.start = +tStart.value;
      if (addDraft.end <= addDraft.start) {
        addDraft.end = Math.min(MAX_TIME, addDraft.start + 50);
        tEnd.value = String(addDraft.end);
      }
    };
    tEnd.onchange = () => { addDraft.end = +tEnd.value; };

    wireAutocomplete(bldgIn, bldgAc, b => {
      addDraft.bldg = b;
      addDraft.bldgText = b.name;
      bldgIn.value = b.name;
      addMsg.textContent = `Matched: ${b.name}`;
    }, () => {
      addDraft.bldg = null;
      addDraft.bldgText = bldgIn.value;
      addMsg.textContent = 'Pick a building from the dropdown.';
    });

    root.querySelector('#pl-add-btn').onclick = () => {
      if (!addDraft.bldg) {
        const hits = searchBuildings(bldgIn.value, dir, 1);
        if (hits.length) addDraft.bldg = hits[0];
      }
      if (!addDraft.bldg) {
        addMsg.textContent = 'Choose a valid building first.';
        bldgIn.focus();
        return;
      }
      if (addDraft.end <= addDraft.start) {
        addMsg.textContent = 'End time must be after start time.';
        return;
      }
      dayObj.classes.push({
        course: addDraft.course.trim(),
        buildingBi: addDraft.bldg.bi,
        buildingName: addDraft.bldg.name,
        x: addDraft.bldg.x,
        z: addDraft.bldg.z,
        room: addDraft.room.trim(),
        start: addDraft.start,
        end: addDraft.end,
      });
      sortAndFlagOverlaps(dayObj.classes);
      saveSchedule(sched);
      const nextStart = Math.min(MAX_TIME - 50, addDraft.end + 15);
      addDraft = { course: '', bldgText: '', bldg: null, room: '', start: nextStart, end: nextStart + 50 };
      planResult = null;
      render();
    };

    root.querySelectorAll('#pl-mode-seg button').forEach(btn => {
      btn.onclick = () => {
        sched.mode = btn.dataset.mode;
        saveSchedule(sched);
        planResult = null;
        render();
      };
    });

    root.querySelector('#pl-follow-3d')?.addEventListener('click', () => {
      closeModal();
      app.setActiveLeg?.(0, { openFullMap: false });
    });
    root.querySelector('#pl-show-map')?.addEventListener('click', () => {
      closeModal();
      app.setActiveLeg?.(0, { openFullMap: true, zoom: true });
    });
    root.querySelector('#pl-race-btn')?.addEventListener('click', () => {
      closeModal();
      app.raceSchedule?.();
    });
    root.querySelector('#pl-share-btn')?.addEventListener('click', async () => {
      const code = encodeDayShare(activeDay, dayObj, sched);
      const url = `${location.origin}${location.pathname}${location.search}#day=${code}`;
      try { history.replaceState(null, '', `#day=${code}`); } catch (_) { }
      try {
        await navigator.clipboard.writeText(url);
        app.toast?.(`${activeDay} share link copied.`);
      } catch (_) {
        app.toast?.(`Share link updated in address bar.`);
      }
    });
    root.querySelectorAll('[data-walk-leg]').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        closeModal();
        app.walkLeg?.(+btn.dataset.walkLeg);
      };
    });
    root.querySelectorAll('[data-preview-leg]').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        closeModal();
        app.previewLeg?.(+btn.dataset.previewLeg);
      };
    });
    root.querySelectorAll('[data-leg]').forEach(el => {
      el.onclick = () => {
        const idx = +el.dataset.leg;
        closeModal();
        app.setActiveLeg?.(idx, { openFullMap: false });
      };
    });

    root.querySelector('#pl-acc').onchange = e => {
      sched.accessible = e.target.checked;
      saveSchedule(sched);
      planResult = null;
      render();
    };
    root.querySelector('#pl-buf').onchange = e => {
      sched.bufferMin = +e.target.value;
      saveSchedule(sched);
      planResult = null;
      render();
    };

    root.querySelector('#pl-map-btn').onclick = async () => {
      if (!dayObj.classes.length) {
        planResult = { error: 'Add at least one class to map your day.' };
        render();
        return;
      }
      planning = true;
      render();
      try {
        const stops = W.ambient?.getStops?.() || [];
        const legs = [];
        let totalDist = 0, totalClimb = 0, totalTime = 0;
        let leaveBy = null;
        for (let i = 0; i < dayObj.classes.length; i++) {
          const toClass = dayObj.classes[i];
          const fromEndpoint = i === 0
            ? (dayObj.start?.kind === 'building'
                ? { building: dayObj.start.bi }
                : (dayObj.start?.kind === 'player'
                    ? { x: dayObj.start.x, z: dayObj.start.z }
                    : { x: app.player?.pos?.x ?? 0, z: app.player?.pos?.z ?? 0 }))
            : { building: dayObj.classes[i - 1].buildingBi };
          const fromCoord = i === 0
            ? (dayObj.start?.kind === 'building' || dayObj.start?.kind === 'player'
                ? { x: dayObj.start.x, z: dayObj.start.z }
                : { x: app.player?.pos?.x ?? 0, z: app.player?.pos?.z ?? 0 })
            : { x: dayObj.classes[i - 1].x, z: dayObj.classes[i - 1].z };
          const fromLabel = i === 0 ? formatStartLabel(dayObj.start || { kind: 'player' }) : (dayObj.classes[i - 1].course || dayObj.classes[i - 1].buildingName);
          const toLabel = toClass.course || toClass.buildingName;

          let r, busInfo = null;
          if (sched.mode === 'bus' && stops.length >= 2) {
            const direct = await client.route({ from: fromEndpoint, to: { building: toClass.buildingBi }, mode: 'walk', accessible: sched.accessible });
            const nsA = nearestStop(fromCoord.x, fromCoord.z, stops);
            const nsB = nearestStop(toClass.x, toClass.z, stops);
            if (direct.ok && nsA && nsB && nsA.stop !== nsB.stop) {
              const busDist = Math.hypot(nsB.stop.x - nsA.stop.x, nsB.stop.z - nsA.stop.z);
              if (busDist > 120) {
                const w1 = await client.route({ from: fromEndpoint, to: { x: nsA.stop.x, z: nsA.stop.z }, mode: 'walk', accessible: sched.accessible });
                const w2 = await client.route({ from: { x: nsB.stop.x, z: nsB.stop.z }, to: { building: toClass.buildingBi }, mode: 'walk', accessible: sched.accessible });
                if (w1.ok && w2.ok) {
                  const busTime = BUS_WAIT_SEC + busDist / BUS_SPEED_MPS;
                  const totalBusSec = w1.time + busTime + w2.time;
                  busInfo = {
                    stopA: nsA.stop,
                    stopB: nsB.stop,
                    busDist,
                    busTime,
                    walkToStopSec: w1.time,
                    walkFromStopSec: w2.time,
                    directWalkSec: direct.time,
                  };
                  r = {
                    ok: true,
                    mode: 'bus',
                    time: totalBusSec,
                    dist: w1.dist + busDist + w2.dist,
                    climbUp: w1.climbUp + w2.climbUp,
                    climbDown: w1.climbDown + w2.climbDown,
                    points: [...w1.points, nsA.stop.x, nsA.stop.z, nsB.stop.x, nsB.stop.z, ...w2.points],
                    instructions: [
                      { text: `Walk to ${nsA.stop.name}`, x: nsA.stop.x, z: nsA.stop.z },
                      { text: `Take UTS bus to ${nsB.stop.name}`, x: nsB.stop.x, z: nsB.stop.z },
                      ...(w2.instructions || []),
                    ],
                  };
                }
              }
            }
            if (!r) r = direct;
          } else {
            r = await client.route({
              from: fromEndpoint,
              to: { building: toClass.buildingBi },
              mode: sched.mode === 'bike' ? 'bike' : 'walk',
              accessible: sched.accessible,
            });
          }

          if (!r.ok) {
            planResult = { error: `Could not route ${fromLabel} → ${toLabel}: ${r.reason}` };
            planning = false;
            render();
            return;
          }
          const legMin = Math.ceil(r.time / 60);
          let gapMin = null, slackMin = null, status = 'Easy', altHint = '';
          if (i === 0) {
            leaveBy = toClass.start - legMin - sched.bufferMin;
            status = 'Easy';
          } else {
            const prev = dayObj.classes[i - 1];
            gapMin = toClass.start - prev.end;
            slackMin = gapMin - legMin;
            if (slackMin >= 5) status = 'Easy';
            else if (slackMin >= 0) status = 'Tight';
            else {
              status = "Won't make it";
              if (sched.mode !== 'bike') {
                const br = await client.route({ from: fromEndpoint, to: { building: toClass.buildingBi }, mode: 'bike' });
                if (br.ok) {
                  const bMin = Math.ceil(br.time / 60);
                  if (bMin <= gapMin) altHint = `By bike: ${bMin} min (makes it).`;
                  else altHint = `Leave ${prev.course || 'previous class'} ${Math.abs(slackMin)} min early.`;
                } else {
                  altHint = `Leave ${prev.course || 'previous class'} ${Math.abs(slackMin)} min early.`;
                }
              } else {
                altHint = `Leave ${prev.course || 'previous class'} ${Math.abs(slackMin)} min early.`;
              }
            }
          }
          totalDist += r.dist;
          totalClimb += r.climbUp;
          totalTime += r.time;
          legs.push({ fromLabel, toLabel, toClass, route: r, gapMin, slackMin, status, altHint, busInfo });
        }
        planResult = {
          day: activeDay,
          mode: sched.mode,
          legs,
          leaveBy,
          totalDist,
          totalClimb,
          totalSteps: Math.round(totalDist / 0.762),
          totalTime,
        };
        app.dayPlan = planResult;
        app.toast?.(`${activeDay} route planned · ${Math.round(totalDist)} m`);
      } catch (err) {
        console.error(err);
        planResult = { error: 'Something went wrong while routing.' };
      }
      planning = false;
      render();
    };
  }

  render();
}
