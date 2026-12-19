// Menus and modal panels: main menu, How to play, Settings, Customize, Controls, What is new, Credits, Contribute, Pause.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const store = {
  get(k, d) { try { const v = localStorage.getItem('uvasim.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('uvasim.' + k, JSON.stringify(v)); } catch (e) { } },
  remove(k) { try { localStorage.removeItem('uvasim.' + k); } catch (e) { } }
};

export function openModal(html, onBind) {
  $('mbody').innerHTML = html; $('modal').classList.remove('hide');
  $('mbody').querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  onBind && onBind($('mbody'));
  const first = $('mbody').querySelector('button,input'); first && first.focus({ preventScroll: true });
}
export function closeModal() { $('modal').classList.add('hide'); $('mbody').innerHTML = ''; window.dispatchEvent(new Event('modalclosed')); }
export const modalOpen = () => !$('modal').classList.contains('hide');
const head = (lab, title) => `<div class="hd"><div><div class="lab"><b></b>${lab}</div><h2>${title}</h2></div><button class="x" data-close>CLOSE</button></div>`;
const seg = (id, opts, cur, note) => `<div class="seg" data-seg="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`).join('')}</div>${note ? `<div class="note">${note}</div>` : ''}`;
function bindSeg(root, id, fn) { const s = root.querySelector(`[data-seg="${id}"]`); if (!s) return; s.querySelectorAll('button').forEach(b => b.onclick = () => { s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); }); }

// ---------------- How to play ----------------
export function howToPlay(app, startStep = 0) {
  const steps = [
    () => `<div class="stage"><div style="text-align:center"><div style="display:inline-block;border:1px solid var(--orange);padding:2px 10px;margin-bottom:10px">${esc(app.settings.name)}</div><svg width="60" height="90" viewBox="0 0 60 90"><rect x="20" y="4" width="20" height="20" fill="#e0ac85"/><rect x="18" y="2" width="24" height="7" fill="#3b2618"/><rect x="14" y="26" width="32" height="30" fill="#232D4B"/><rect x="14" y="36" width="32" height="4" fill="#E57200"/><rect x="18" y="56" width="10" height="28" fill="#c8b48c"/><rect x="32" y="56" width="10" height="28" fill="#c8b48c"/></svg></div></div>
      <h2>Your name and look</h2><input type="text" id="nm" maxlength="20" value="${esc(app.settings.name)}"><p>Type your name. It shows above your head. You can change it and your look later, under Customize.</p>`,
    () => `<h2>Walk and look around</h2><div class="keys"><div><span class="k">W</span><span class="k">A</span><span class="k">S</span><span class="k">D</span>Walk or steer</div><div><span class="k">Shift</span>Run or boost</div><div><span class="k">Space</span>Jump or rise</div><div><span class="k">X</span>Descend in flight</div><div><span class="k">E</span>Travel garage</div><div><span class="k">1–3</span>Choose walk, bike or wahoo</div><div><span class="k">Mouse</span>Look</div></div>
      <p>Click the view, then move the mouse to look, or use the arrow keys. Scroll to zoom the camera. Esc pauses and gives the mouse back. Settings and this guide are there too.</p><p>On a phone: drag on the left to walk and on the right to look.</p>`,
    () => `<h2>Find your way around Grounds</h2><div class="keys"><div><span class="k">M</span>Map</div><div><span class="k">Tab</span>Grounds Scan</div><div><span class="k">R</span>Hold: back to the Lawn</div></div>
      <p>M opens the map. Click any place to set a waypoint, then follow the orange chip. Q opens a nearby place note or the Dome Room. J keeps the places you visit and your Lawn Loop best in a Field Book.</p>`,
    () => `<h2>Explore at your own pace</h2><p>Walk the Academical Village, ride a bicycle, or take flight as a wahoo. The single-player Field Book saves discoveries and your Lawn Loop time in this browser.</p><p>The map is a local OpenStreetMap and elevation snapshot. Historical notes have source links; building type and footprint details come from the map.</p>`
  ];
  let i = startStep;
  const render = () => openModal(`${head('HOW TO PLAY', '')}${steps[i]()}<div class="ft"><div class="steps">${steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div>${i ? '<button class="ghost" id="bk">BACK</button> ' : ''}<button class="go" id="nx">${i === steps.length - 1 ? 'START PLAYING' : 'NEXT'}</button></div></div>`, r => {
    const nm = r.querySelector('#nm'); if (nm) nm.oninput = () => { app.settings.name = nm.value.trim() || 'Hoo'; app.saveSettings(); };
    r.querySelector('#nx').onclick = () => { if (i === steps.length - 1) { closeModal(); store.set('guided', true); } else { i++; render(); } };
    const bk = r.querySelector('#bk'); if (bk) bk.onclick = () => { i--; render(); };
  });
  render();
}

// ---------------- Settings ----------------
export function settingsPanel(app) {
  const S = app.settings;
  const resolvedQ = v => (v === 'auto' ? (app.autoQuality || app.quality) : v);
  const needsReload = () => resolvedQ(S.quality) !== app.quality;
  openModal(`${head('SYSTEM', 'Settings')}
    <div class="sec"><div class="lab">GRAPHICS</div><p id="fpsnow">Now: ${S.quality === 'auto' ? 'Auto (' + app.quality + ')' : S.quality}. ${Math.round(app.fps)} frames a second.</p></div>
    <div class="sec"><div class="lab">QUALITY</div><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${seg('quality', [['auto', 'AUTO'], ['low', 'LOW'], ['medium', 'MEDIUM'], ['high', 'HIGH']], S.quality, '')}<button class="go ${needsReload() ? '' : 'hide'}" id="qreload" style="padding:6px 10px;font-size:11px">RELOAD TO APPLY</button></div><div class="note">Auto is best for most. If the game stutters, choose Low. A new quality applies after a reload.</div></div>
    <div class="sec"><div class="lab">SHARPNESS</div>${seg('sharp', [['auto', 'AUTO'], ['1', '100 %'], ['0.75', '75 %'], ['0.5', '50 %']], S.sharp, 'Lower is blurrier but runs smoother, most of all on a big screen.')}</div>
    <div class="sec"><div class="lab">CROWD & TRAFFIC</div>${seg('density', [['low', 'LOW'], ['normal', 'NORMAL'], ['busy', 'BUSY']], S.density || 'normal', 'Controls active cars, pedestrians, and cyclists across Grounds.')}</div>
    <div class="sec"><div class="lab">TIME OF DAY</div><div style="display:flex;gap:12px;align-items:center"><input type="range" id="tod" min="0" max="23.99" step="0.05" value="${app.hour}"><b id="todv" style="width:56px">${fmtHour(app.hour)}</b></div>
      ${seg('tspeed', [['0', 'PAUSED'], ['6', 'SLOW'], ['20', 'NORMAL'], ['120', 'FAST']], S.tspeed, 'Normal: one game hour every three minutes. Saturday 24 October, Eastern Daylight Time.')}</div>
    <div class="sec"><div class="lab">LOOK SENSITIVITY</div><div style="display:flex;gap:12px;align-items:center"><input type="range" id="sens" min="0.3" max="2.5" step="0.05" value="${S.sens}"><b id="sensv">${S.sens.toFixed(2)}X</b></div>
      <label class="note"><input type="checkbox" id="inv" ${S.invert ? 'checked' : ''}> Invert vertical look</label></div>
    <div class="sec"><div class="lab">VOLUME</div><div style="display:flex;gap:12px;align-items:center"><input type="range" id="vol" min="0" max="1" step="0.05" value="${S.vol}"><b id="volv">${Math.round(S.vol * 100)}%</b></div></div>
    <div class="sec"><div class="lab">HUD</div><label class="note"><input type="checkbox" id="keysb" ${S.keys ? 'checked' : ''}> Show the keys at the bottom</label><br><label class="note"><input type="checkbox" id="fpsb" ${S.showFps ? 'checked' : ''}> Show frames a second</label></div>
    <div class="sec"><div class="lab">YOUR NAME</div><input type="text" id="nm" maxlength="20" value="${esc(S.name)}"></div>
    <div class="sec"><div class="lab">SAVED PROGRESS</div><div style="display:flex;gap:10px;align-items:center"><button class="ghost" id="resetprog" style="padding:6px 12px;font-size:11px;color:var(--dim)">RESET PROGRESS</button><span class="note" id="resetmsg" style="margin:0">Clears visited places and challenge bests.</span></div></div>
    <div class="ft"><button class="ghost" id="guide">REPLAY THE FIELD GUIDE</button><button class="go" data-close>DONE</button></div>`, r => {
    const qreload = r.querySelector('#qreload');
    bindSeg(r, 'quality', v => { S.quality = v; app.saveSettings(); qreload.classList.toggle('hide', !needsReload()); });
    qreload.onclick = () => location.reload();
    bindSeg(r, 'sharp', v => { S.sharp = v; app.saveSettings(); app.applySharpness(); });
    bindSeg(r, 'density', v => { S.density = v; app.saveSettings(); app.applyDensity?.(); });
    bindSeg(r, 'tspeed', v => { S.tspeed = +v; app.saveSettings(); });
    const tod = r.querySelector('#tod'); tod.oninput = () => { app.hour = +tod.value; r.querySelector('#todv').textContent = fmtHour(app.hour); };
    const sens = r.querySelector('#sens'); sens.oninput = () => { S.sens = +sens.value; r.querySelector('#sensv').textContent = S.sens.toFixed(2) + 'X'; app.saveSettings(); };
    r.querySelector('#inv').onchange = e => { S.invert = e.target.checked; app.saveSettings(); };
    const vol = r.querySelector('#vol'); vol.oninput = () => { S.vol = +vol.value; r.querySelector('#volv').textContent = Math.round(S.vol * 100) + '%'; app.audio.setVolume(S.vol); app.saveSettings(); };
    r.querySelector('#keysb').onchange = e => { S.keys = e.target.checked; app.saveSettings(); app.refreshKeys(); };
    r.querySelector('#fpsb').onchange = e => { S.showFps = e.target.checked; app.saveSettings(); };
    r.querySelector('#nm').oninput = e => { S.name = e.target.value.trim() || 'Hoo'; app.saveSettings(); };
    let armed = false, armTimer = null;
    const rbtn = r.querySelector('#resetprog'), rmsg = r.querySelector('#resetmsg');
    rbtn.onclick = () => {
      if (!armed) {
        armed = true;
        rbtn.textContent = 'CONFIRM RESET';
        rbtn.style.borderColor = 'var(--orange)';
        rbtn.style.color = 'var(--orange)';
        rmsg.textContent = 'Click again to clear visited places and personal bests.';
        armTimer = setTimeout(() => { armed = false; rbtn.textContent = 'RESET PROGRESS'; rbtn.style.borderColor = ''; rbtn.style.color = 'var(--dim)'; rmsg.textContent = 'Clears visited places and challenge bests.'; }, 5000);
      } else {
        clearTimeout(armTimer); armed = false;
        app.resetProgress?.();
        rbtn.textContent = 'RESET DONE'; rbtn.disabled = true;
        rbtn.style.borderColor = ''; rbtn.style.color = 'var(--dim)';
        rmsg.textContent = 'Visited places and personal bests cleared.';
      }
    };
    r.querySelector('#guide').onclick = () => howToPlay(app);
  });
}
export const fmtHour = h => { const H = Math.floor(h) % 24, M = Math.floor((h % 1) * 60); return String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0'); };

// ---------------- Customize ----------------
export function customize(app) {
  const L = app.settings.look;
  const row = (lab, key, opts) => `<div class="sec"><div class="lab">${lab}</div>${seg(key, opts.map(o => [o, o.toUpperCase()]), L[key])}</div>`;
  openModal(`${head('CHARACTER', 'Customize')}
    <div class="sec"><div class="lab">YOUR NAME</div><input type="text" id="nm" maxlength="20" value="${esc(app.settings.name)}"></div>
    <div class="sec"><div class="lab">SKIN · TONE ${L.skin + 1} OF 6</div>${seg('skin', [0, 1, 2, 3, 4, 5].map(i => [i, String(i + 1)]), L.skin)}</div>
    ${row('HAIR STYLE', 'hairStyle', ['short', 'buzz', 'curly', 'long', 'bun', 'ponytail'])}
    <div class="sec"><div class="lab">HAIR COLOR</div>${seg('hair', ['Black', 'Dark brown', 'Brown', 'Auburn', 'Blonde', 'Gray'].map((n, i) => [i, n.toUpperCase()]), L.hair)}</div>
    ${row('TOP · UVA TEE', 'topName', ['Navy', 'Orange', 'White', 'Gray', 'Black'])}
    ${row('BOTTOM', 'bottom', ['Shorts', 'Pants'])}
    ${row('BOTTOM COLOR', 'bottomName', ['Khaki', 'Navy', 'Denim', 'Gray', 'Black'])}
    ${row('HAT', 'hat', ['none', 'cap', 'bucket'])}
    <div class="ft"><button class="ghost" id="rnd">RANDOMIZE</button><button class="go" data-close>DONE</button></div>`, r => {
    for (const k of ['skin', 'hair', 'hairStyle', 'topName', 'bottom', 'bottomName', 'hat']) bindSeg(r, k, v => { L[k] = /^\d+$/.test(v) ? +v : v; app.applyLook(); });
    r.querySelector('#nm').oninput = e => { app.settings.name = e.target.value.trim() || 'Hoo'; app.saveSettings(); };
    r.querySelector('#rnd').onclick = () => { const pick = a => a[Math.floor(Math.random() * a.length)]; Object.assign(L, { skin: pick([0, 1, 2, 3, 4, 5]), hair: pick([0, 1, 2, 3, 4, 5]), hairStyle: pick(['short', 'buzz', 'curly', 'long', 'bun', 'ponytail']), topName: pick(['Navy', 'Orange', 'White', 'Gray', 'Black']), bottom: pick(['Shorts', 'Pants']), bottomName: pick(['Khaki', 'Navy', 'Denim', 'Gray', 'Black']), hat: pick(['none', 'cap', 'bucket']) }); app.applyLook(); customize(app); };
  });
}

export function controls() {
  const rows = [['EVERYWHERE', [['Look', 'Mouse · Arrows'], ['Zoom the camera', 'Wheel'], ['Grounds map', 'M'], ['Grounds Scan: names the buildings', 'Tab · T'], ['Explore nearby place / Dome Room', 'Q'], ['My Classes route planner', 'K'], ['Field Book', 'J'], ['Travel garage', 'E'], ['Hold: back to the Lawn', 'R'], ['Pause', 'Esc']]], ['ON FOOT', [['Move', 'WASD'], ['Run', 'Shift'], ['Jump', 'Space']]], ['BICYCLE', [['Ride', 'WASD'], ['Boost', 'Shift']]], ['WAHOO FLIGHT', [['Steer', 'WASD'], ['Rise / descend', 'Space · X'], ['Fly faster', 'Shift']]], ['MAP', [['Pan', 'Drag · Arrows'], ['Zoom', 'Wheel · + −'], ['Set a waypoint', 'Click']]], ['TOUCH', [['Move', 'Left thumb, anywhere on the left'], ['Look', 'Drag on the right'], ['Map, scan, pause', 'Top right']]]];
  openModal(`${head('REFERENCE', 'Controls')}${rows.map(([t, r]) => `<div class="sec"><div class="lab">${t}</div><div class="grid2">${r.map(([a, b]) => `<div>${a}</div><div class="r">${b.split(' · ').map(k => `<span class="k">${k}</span>`).join('')}</div>`).join('')}</div></div>`).join('')}
    <p class="note">Click the view to capture the mouse. Esc releases it and pauses. If your browser won't capture the mouse here, drag to look.</p>`);
}
export function credits(meta) {
  openModal(`${head('ABOUT', 'Credits')}<div class="sec">
    <p>UVA Simulator: the University of Virginia at 1:1.</p>
    <p>Inspired by GT Simulator by @anikethcheluva.</p>
    <p>Map data © OpenStreetMap contributors, ODbL. The baked Grounds data is a derivative database under the ODbL. Snapshot: ${esc(meta.osmTimestamp || '')}.</p>
    <p>Elevation: AWS Terrain Tiles (Mapzen Terrarium) from USGS 3DEP / NED, public domain.</p>
    <p>Typeface: JetBrains Mono, SIL Open Font License 1.1. Engine: three.js (MIT). Every texture is drawn and every sound is synthesized in code.</p>
    <p>A fan project. Not affiliated with or endorsed by the University of Virginia.</p></div>`);
}
export function whatsNew(app) {
  openModal(`${head('WHAT IS NEW', 'Grounds at 1:1')}<div class="sec"><p>Every building, road, brick path and tree on Grounds, on real elevation from the Rotunda to Observatory Hill. Built from OpenStreetMap.</p>
    <p>The Rotunda and the Lawn are built by hand: the dome and its oculus, the Corinthian porticos, the Pavilion porticos, the colonnades with their rooftop railings, and the serpentine walls in the gardens.</p>
    <p>The sky follows the real sun over Charlottesville on a Saturday in late October. Stay past six and the lanterns come on.</p></div>
    <div class="ft"><span></span><button class="go" id="wp">WAYPOINT TO THE ROTUNDA</button></div>`, r => { r.querySelector('#wp').onclick = () => { closeModal(); app.waypointTo('rotunda'); }; });
}
export function contribute() {
  openModal(`${head('ABOUT', 'Contribute')}<div class="sec"><p>Found a building that's wrong, a fact that's off, or a place that's missing?</p>
    <p>The map comes from OpenStreetMap. Fixing a building's name, height or levels there (openstreetmap.org) improves the next bake of this game too.</p>
    <p>For facts shown in the game, send a source with the correction. Every caption has to have one.</p></div>`);
}
export function pauseMenu(app) {
  openModal(`${head('PAUSED', 'Grounds')}<div class="sec" style="display:grid;gap:8px">
    <button class="go" data-close>RESUME</button><button class="ghost" id="p1">SETTINGS</button><button class="ghost" id="p2">CUSTOMIZE</button><button class="ghost" id="p3">HOW TO PLAY</button><button class="ghost" id="p4">CONTROLS</button><button class="ghost" id="p5">MAIN MENU</button></div>`, r => {
    r.querySelector('#p1').onclick = () => settingsPanel(app); r.querySelector('#p2').onclick = () => customize(app); r.querySelector('#p3').onclick = () => howToPlay(app); r.querySelector('#p4').onclick = () => controls();
    r.querySelector('#p5').onclick = () => { closeModal(); app.toMenu(); };
  });
}
