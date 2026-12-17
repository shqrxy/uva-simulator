// Loading screen: a serpentine brick wall laid course by course, schooling wahoos, real progress.
const $ = id => document.getElementById(id);
const STAGES = ['Downloading Grounds', 'Laying the serpentine', 'Building the UI', 'Building welcome', 'Pouring the ground',
  'Raising the halls', 'Mowing the Lawn', 'Raising the Rotunda', 'Planting the trees', 'Dressing the player', 'Waking the wahoos', 'Grounds ready'];

export function createBoot() {
  const cv = $('bootfx'), g = cv.getContext('2d'), bar = $('bootbar'), bg = bar.getContext('2d');
  let W = 0, H = 0, dpr = 1, progress = 0, shown = 0, stageIdx = 0, done = false, t0 = performance.now();
  const log = [];
  const fish = Array.from({ length: 26 }, (_, i) => ({ a: Math.random() * 6.28, r: 120 + Math.random() * 380, s: (0.12 + Math.random() * 0.22) * (Math.random() < .5 ? -1 : 1), y: Math.random(), z: 0.5 + Math.random() * 0.9, p: Math.random() * 6 }));
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; bar.width = bar.clientWidth * dpr; bar.height = bar.clientHeight * dpr;
  }
  resize(); addEventListener('resize', resize);

  function brick(x, y, w, h, laid, k) {
    if (laid) {
      const gr = g.createLinearGradient(x, y, x, y + h);
      const tone = [[176, 86, 58], [160, 74, 50], [186, 98, 66], [150, 70, 48]][k % 4];
      gr.addColorStop(0, `rgb(${tone[0] + 22},${tone[1] + 14},${tone[2] + 10})`); gr.addColorStop(1, `rgb(${tone[0] - 20},${tone[1] - 14},${tone[2] - 10})`);
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,220,190,.18)'; g.fillRect(x, y, w, 2);
    } else { g.strokeStyle = 'rgba(200,180,160,.16)'; g.lineWidth = 1; g.strokeRect(x + .5, y + .5, w - 1, h - 1); }
  }
  function drawFish(x, y, s, dir, t) {
    g.save(); g.translate(x, y); g.scale(dir * s, s);
    const wag = Math.sin(t * 9) * 0.35;
    g.fillStyle = '#E57200'; g.beginPath(); g.ellipse(0, 0, 14, 5.5, 0, 0, 6.283); g.fill();
    g.fillStyle = '#232D4B'; g.beginPath(); g.ellipse(1, -2.6, 11, 2.2, 0, 0, 6.283); g.fill();
    g.fillStyle = '#E57200'; g.beginPath(); g.moveTo(-12, 0); g.lineTo(-21, -6 + wag * 6); g.lineTo(-19, 0); g.lineTo(-21, 6 + wag * 6); g.closePath(); g.fill();
    g.fillStyle = '#F7F5EF'; g.beginPath(); g.arc(9, -1, 1.4, 0, 6.283); g.fill();
    g.restore();
  }
  function frame(now) {
    if (done) return;
    const t = (now - t0) / 1000;
    shown += (progress - shown) * 0.12;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    // serpentine wall: 13 x 6 bricks, rows follow a sine
    const cx = W / 2, cy = H * 0.36, bw = Math.min(56, W / 15), bh = bw * 0.42, amp = bw * 0.9;
    const laidN = Math.floor(shown * 78);
    let k = 0;
    for (let r = 5; r >= 0; r--) for (let c = 0; c < 13; c++, k++) {
      const x = cx + (c - 6.5) * bw + (r % 2 ? bw / 2 : 0) - bw / 4;
      const y = cy + (r - 3) * (bh + 3) + Math.sin(((x - cx) / (bw * 13)) * Math.PI * 3) * amp;
      brick(x, y, bw - 3, bh, k < laidN, k * 7 + r);
    }
    // title
    const fs = Math.min(110, W / 8.5);
    g.textAlign = 'center'; g.font = `800 ${fs}px "JetBrains Mono",monospace`; g.lineJoin = 'round';
    g.lineWidth = fs / 9; g.strokeStyle = '#141B2E'; g.strokeText('UVA', cx, cy - fs * 0.15); g.fillStyle = '#E57200'; g.fillText('UVA', cx, cy - fs * 0.15);
    g.strokeText('SIMULATOR', cx, cy + fs * 0.82); g.fillStyle = '#F7F5EF'; g.fillText('SIMULATOR', cx, cy + fs * 0.82);
    // wahoos
    for (const f of fish) {
      f.a += f.s * 0.016;
      const x = cx + Math.cos(f.a) * f.r * (W / 1400 + .4), y = H * (0.15 + f.y * 0.75) + Math.sin(f.a * 2 + f.p) * 18;
      drawFish(x, y, f.z, Math.sign(-Math.sin(f.a) * f.s) || 1, t + f.p);
    }
    // bar of tiny bricks
    const bwid = bar.width, bh2 = bar.height, n = 60, cw = bwid / n;
    bg.clearRect(0, 0, bwid, bh2);
    for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) {
      const x = i * cw + (r ? cw / 2 : 0), y = r * bh2 / 2;
      const on = i / n < shown;
      bg.fillStyle = on ? (r ? '#b8603e' : '#E57200') : 'rgba(255,255,255,.08)';
      bg.fillRect(x + 1, y + 1, cw - 2, bh2 / 2 - 2);
    }
    $('bootpct').textContent = Math.round(shown * 100);
    $('cBricks').textContent = `${laidN}/78`;
    $('cHoos').textContent = Math.min(26, Math.round(shown * 26 + 2));
    $('cClock').textContent = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/New_York' });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  let slowTimer = setTimeout(() => msg('Still building. Phones take a little longer.'), 12000);
  function msg(s, onClick) { const m = $('bootmsg'); m.textContent = s; m.onclick = onClick || null; }
  return {
    STAGES,
    set(p) { progress = Math.max(progress, Math.min(1, p)); },
    stage(i) {
      if (i <= stageIdx && log.length) return; stageIdx = i; $('bootstage').textContent = STAGES[i];
      log.push(STAGES[i - 1] || ''); const l = log.filter(Boolean).slice(-3);
      $('bootlog').innerHTML = l.map(s => `<div><em>OK</em>${s}</div>`).join('');
    },
    msg,
    cancelSlow() { clearTimeout(slowTimer); },
    finish() { clearTimeout(slowTimer); progress = 1; setTimeout(() => { $('boot').classList.add('out'); setTimeout(() => { done = true; $('boot').remove(); }, 700); }, 350); },
    fail(text) { clearTimeout(slowTimer); msg(text, () => location.reload()); }
  };
}
