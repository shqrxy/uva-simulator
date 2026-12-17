// Procedural canvas textures. Every texture here is drawn in code, so there are no image files to license.
import * as THREE from 'three';

const cache = {};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function tex(c, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function noise(g, w, h, amt, alpha = 0.08) {
  for (let i = 0; i < w * h * amt; i++) { const v = rnd() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${alpha * rnd()})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
}
function bricks(g, w, h, base = [150, 68, 46], bh = 6, bw = 22) {
  g.fillStyle = '#a89c8f'; g.fillRect(0, 0, w, h); // recessed warm mortar
  for (let y = 0, r = 0; y < h; y += bh, r++) for (let x = -((r % 2) * bw / 2); x < w; x += bw) {
    const k = (rnd() - .5) * 30, dk = rnd() < .07 ? -25 : 0;
    const c = [base[0] + k + dk, base[1] + k * .62 + dk, base[2] + k * .48 + dk];
    const grad = g.createLinearGradient(0, y + 1, 0, y + bh - 1);
    grad.addColorStop(0, `rgb(${c[0]+12},${c[1]+10},${c[2]+8})`);
    grad.addColorStop(.18, `rgb(${c[0]+4},${c[1]+3},${c[2]+2})`);
    grad.addColorStop(1, `rgb(${c[0]-12},${c[1]-9},${c[2]-7})`);
    g.fillStyle = grad; g.fillRect(x + 1.15, y + 1.15, bw - 2.3, bh - 2.3);
    g.fillStyle = 'rgba(255,225,196,.2)'; g.fillRect(x + 1.7, y + 1.3, bw - 3.6, .45);
    g.fillStyle = 'rgba(35,22,18,.25)'; g.fillRect(x + 1.6, y + bh - 1.8, bw - 3.2, .55);
    for (let p = 0; p < 4; p++) {
      const px = x + 2 + rnd() * (bw - 5), py = y + 2 + rnd() * Math.max(1, bh - 4), rad = .25 + rnd() * .55;
      g.fillStyle = rnd() < .55 ? 'rgba(50,28,21,.19)' : 'rgba(255,224,192,.2)';
      g.beginPath(); g.arc(px, py, rad, 0, Math.PI * 2); g.fill();
    }
  }
  noise(g, w, h, .75, .075);
}

// One facade tile = 2 bays x 2 floors. u spans 2 bays (6.8 m), v spans 2 floors (7.2 m).
export const FACADE = { bayW: 3.4, floorH: 3.6 };
const STYLES = {
  jeff: { wall: 'brick', base: [158, 70, 46], trim: '#f3efe6', glass: '#2a3546', shutters: true, arch: false },
  brick: { wall: 'brick', base: [138, 66, 48], trim: '#e8e2d6', glass: '#26313f', shutters: false },
  brickdark: { wall: 'brick', base: [112, 52, 40], trim: '#d8d0c2', glass: '#222b38', shutters: false },
  stucco: { wall: 'flat', color: '#ece6d8', trim: '#ffffff', glass: '#2a3546', shutters: true },
  limestone: { wall: 'flat', color: '#d9cdb4', trim: '#efe7d6', glass: '#2b3747', shutters: false },
  concrete: { wall: 'flat', color: '#b9b6ae', trim: '#9d9a92', glass: '#2c3a4c', shutters: false, band: true },
  glass: { wall: 'glass' },
  house: { wall: 'flat', color: '#e6dccb', trim: '#ffffff', glass: '#2a3546', shutters: true, siding: true },
  housebrick: { wall: 'brick', base: [150, 76, 52], trim: '#f5f1e8', glass: '#2a3546', shutters: true },
  garage: { wall: 'flat', color: '#a9a69e', trim: '#8c8a83', glass: '#141820', shutters: false, open: true },
  shannon: { wall: 'brick', base: [151, 68, 47], trim: '#e9e4d9', glass: '#273748', shutters: false, arch: true, library: true },
  storefront: { wall: 'brick', base: [144, 67, 49], trim: '#e9dfcb', glass: '#202f3b', shutters: false, storefront: true },
  gothicStone: { wall: 'stone', base: [112, 114, 118], trim: '#cfc9be', glass: '#253244', gothic: true },
  modernGlassBrick: { wall: 'brick', base: [152, 70, 48], trim: '#d9dde2', glass: '#3f5f7d', curtain: true },
  midcenturyBrick: { wall: 'brick', base: [142, 72, 50], trim: '#d7d1c5', glass: '#243242', ribbon: true },
  memorialBrick: { wall: 'brick', base: [154, 68, 46], trim: '#ebe4d6', glass: '#253445', arch: true, palladian: true },
  victorianBrick: { wall: 'brick', base: [146, 62, 44], trim: '#e5d9bf', glass: '#222d3a', arch: true, band: true },
  stuccoGold: { wall: 'flat', color: '#d7d082', trim: '#efe7d6', glass: '#2a3546', shutters: false },
  stuccoCoral: { wall: 'flat', color: '#c96f56', trim: '#f3e3d4', glass: '#2a3546', shutters: false },
  stuccoBlue: { wall: 'flat', color: '#315f79', trim: '#ebe5d9', glass: '#172c3d', shutters: false },
};
function ashlar(g, w, h, base = [112, 114, 118]) {
  g.fillStyle = '#8b8a85'; g.fillRect(0, 0, w, h);
  for (let y = 0, r = 0; y < h; y += 16, r++) for (let x = -((r % 2) * 18); x < w; x += 36) {
    const k = (rnd() - 0.5) * 28;
    g.fillStyle = `rgb(${base[0] + k},${base[1] + k},${base[2] + k})`;
    g.fillRect(x + 1.5, y + 1.5, 33, 13);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 2, y + 2, 32, 2);
  }
  noise(g, w, h, .6, .08);
}
export function facade(style) {
  const key = 'f_' + style; if (cache[key]) return cache[key];
  const s = STYLES[style] || STYLES.brick; seed = 11 + style.length * 31;
  const S = 256, [c, g] = canvas(512, 512), [ce, ge] = canvas(512, 512);
  g.scale(2, 2); ge.scale(2, 2);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
  if (s.wall === 'glass') {
    const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#5d7896'); gr.addColorStop(.5, '#8fb0cc'); gr.addColorStop(1, '#46627f');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.fillStyle = '#d4dde6';
    for (let x = 0; x <= S; x += S / 4) g.fillRect(x - 2, 0, 4, S);
    for (let y = 0; y <= S; y += S / 2) g.fillRect(0, y - 4, S, 8);
    for (let i = 0; i < 8; i++) { const lit = rnd() < .55; ge.fillStyle = lit ? `rgb(255,${225 + rnd() * 25},${170 + rnd() * 40})` : '#000'; ge.fillRect((i % 4) * S / 4 + 3, Math.floor(i / 4) * S / 2 + 5, S / 4 - 6, S / 2 - 10); }
  } else {
    if (s.wall === 'brick') bricks(g, S, S, s.base, 4.5, 16);
    else if (s.wall === 'stone') ashlar(g, S, S, s.base);
    else { g.fillStyle = s.color; g.fillRect(0, 0, S, S); noise(g, S, S, .5, .05); if (s.siding) { g.strokeStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < S; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); } } }
    if (s.band) { g.fillStyle = s.trim || 'rgba(0,0,0,.12)'; g.fillRect(0, S / 2 - 7, S, 10); g.fillRect(0, S - 7, S, 7); }
    if (s.curtain) {
      for (let fy = 0; fy < 2; fy++) {
        const y0 = fy * S / 2;
        g.fillStyle = '#c8cfd6'; g.fillRect(16, y0 + 10, S - 32, S / 2 - 18);
        const gr = g.createLinearGradient(18, y0 + 12, S - 18, y0 + S / 2 - 10);
        gr.addColorStop(0, '#365672'); gr.addColorStop(.5, '#769bb8'); gr.addColorStop(1, '#2c465e');
        g.fillStyle = gr; g.fillRect(20, y0 + 14, S - 40, S / 2 - 26);
        g.fillStyle = '#d5dce3';
        for (let x = 20; x <= S - 20; x += (S - 40) / 4) g.fillRect(x - 1.5, y0 + 14, 3, S / 2 - 26);
        g.fillRect(20, y0 + S / 4, S - 40, 3);
        ge.fillStyle = rnd() < .65 ? 'rgb(255,228,175)' : 'rgb(28,32,40)';
        ge.fillRect(22, y0 + 16, S - 44, S / 2 - 30);
      }
      return (cache[key] = { map: tex(c), emissive: tex(ce) });
    }
    if (s.ribbon) {
      for (let fy = 0; fy < 2; fy++) {
        const y0 = fy * S / 2;
        g.fillStyle = s.trim; g.fillRect(0, y0 + 14, S, 10); g.fillRect(0, y0 + 96, S, 10);
        g.fillStyle = s.glass; g.fillRect(8, y0 + 24, S - 16, 72);
        g.fillStyle = '#8b949c';
        for (let x = 8; x <= S - 8; x += (S - 16) / 6) g.fillRect(x - 1.5, y0 + 24, 3, 72);
        ge.fillStyle = rnd() < .55 ? 'rgb(255,218,155)' : 'rgb(14,16,22)';
        ge.fillRect(10, y0 + 26, S - 20, 68);
      }
      return (cache[key] = { map: tex(c), emissive: tex(ce) });
    }
    for (let fy = 0; fy < 2; fy++) for (let bx = 0; bx < 2; bx++) {
      const x0 = bx * S / 2, y0 = fy * S / 2, ww = s.open ? 96 : s.palladian ? 56 : 44, wh = s.open ? 40 : s.palladian ? 82 : 72;
      if (s.gothic) {
        const wx = x0 + 38, wy = y0 + 26, gw = 52, gh = 84;
        g.fillStyle = s.trim;
        g.beginPath(); g.moveTo(wx - 5, wy + gh); g.lineTo(wx - 5, wy + 28); g.quadraticCurveTo(wx - 5, wy - 4, wx + gw / 2, wy - 14); g.quadraticCurveTo(wx + gw + 5, wy - 4, wx + gw + 5, wy + 28); g.lineTo(wx + gw + 5, wy + gh); g.closePath(); g.fill();
        const sg = g.createLinearGradient(wx, wy, wx + gw, wy + gh); sg.addColorStop(0, '#3a4b78'); sg.addColorStop(.5, '#8c4e5a'); sg.addColorStop(1, '#31586a');
        g.fillStyle = sg;
        g.beginPath(); g.moveTo(wx, wy + gh - 3); g.lineTo(wx, wy + 28); g.quadraticCurveTo(wx, wy + 2, wx + gw / 2, wy - 8); g.quadraticCurveTo(wx + gw, wy + 2, wx + gw, wy + 28); g.lineTo(wx + gw, wy + gh - 3); g.closePath(); g.fill();
        ge.fillStyle = 'rgb(255,198,125)'; ge.fillRect(wx + 4, wy + 10, gw - 8, gh - 16);
        continue;
      }
      if (s.storefront && fy === 0) {
        const wx = x0 + 7, wy = y0 + 27, sw = S / 2 - 14, sh = 86;
        g.fillStyle = '#3d3029'; g.fillRect(x0, y0 + 4, S / 2, 14);
        g.fillStyle = s.trim; g.fillRect(wx - 4, wy - 4, sw + 8, sh + 8);
        const gl = g.createLinearGradient(wx, wy, wx + sw, wy + sh); gl.addColorStop(0, '#283b49'); gl.addColorStop(.55, '#536875'); gl.addColorStop(1, '#253541');
        g.fillStyle = gl; g.fillRect(wx, wy, sw, sh); g.fillStyle = 'rgba(233,223,203,.9)'; g.fillRect(wx + sw * .66, wy, 3, sh); g.fillRect(wx + sw * .66, wy + sh * .57, sw * .34, 3);
        g.fillStyle = 'rgba(236,183,103,.12)'; g.fillRect(wx + 3, wy + 3, sw * .62 - 6, sh - 6); continue;
      }
      if (s.library && fy === 0) {
        const wx = x0 + 33, wy = y0 + 15, sw = 62, sh = 96;
        g.fillStyle = s.trim; g.fillRect(wx - 8, wy - 8, sw + 16, sh + 16);
        g.fillStyle = s.glass; g.fillRect(wx, wy, sw, sh); g.fillStyle = '#8292a0'; g.fillRect(wx + 6, wy + 6, 3, sh - 12); g.fillRect(wx + sw - 9, wy + 6, 3, sh - 12);
        g.fillStyle = s.trim; g.fillRect(x0 + 7, y0 + 117, S / 2 - 14, 5);
        g.strokeStyle = s.trim; g.lineWidth = 5; g.beginPath(); g.arc(x0 + S / 4, wy + 2, sw / 2, Math.PI, Math.PI * 2); g.stroke(); continue;
      }
      const wx = x0 + (S / 2 - ww) / 2, wy = y0 + (s.open ? 50 : 26);
      if (s.open) { g.fillStyle = s.glass; g.fillRect(x0 + 8, wy, S / 2 - 16, wh); continue; }
      if (s.shutters) { g.fillStyle = '#1f2a22'; g.fillRect(wx - 16, wy, 13, wh); g.fillRect(wx + ww + 3, wy, 13, wh); g.fillStyle = 'rgba(255,255,255,.08)'; for (let k = 0; k < wh; k += 5) { g.fillRect(wx - 16, wy + k, 13, 1); g.fillRect(wx + ww + 3, wy + k, 13, 1); } }
      g.fillStyle = s.trim; g.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      if (s.wall === 'brick') { g.fillStyle = s.trim; g.fillRect(wx - 7, wy - 10, ww + 14, 7); g.fillRect(wx - 6, wy + wh + 3, ww + 12, 5); }
      const gr = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gr.addColorStop(0, s.glass); gr.addColorStop(.55, '#6f8296'); gr.addColorStop(1, s.glass);
      g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = s.trim; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); for (let k = 1; k < 3; k++) g.fillRect(wx, wy + wh * k / 3 - 1, ww, 2);
      if (s.arch) { g.strokeStyle = s.trim; g.lineWidth = 5; g.beginPath(); g.arc(wx + ww / 2, wy + 2, ww / 2, Math.PI, Math.PI * 2); g.stroke(); }
      const lit = rnd() < .5; ge.fillStyle = lit ? `rgb(255,${210 + rnd() * 30},${140 + rnd() * 50})` : 'rgb(10,10,14)'; ge.fillRect(wx, wy, ww, wh);
    }
  }
  return (cache[key] = { map: tex(c), emissive: tex(ce) });
}

export function roofTex(kind) {
  const key = 'r_' + kind; if (cache[key]) return cache[key];
  const S = 256, [c, g] = canvas(512, 512); g.scale(2, 2); seed = 99 + kind.length;
  if (kind === 'slate') {
    g.fillStyle = '#3c4048'; g.fillRect(0, 0, S, S);
    for (let y = 0, r = 0; y < S; y += 8, r++) for (let x = -(r % 2) * 8; x < S; x += 16) { const k = (rnd() - .5) * 22; g.fillStyle = `rgb(${60 + k},${64 + k},${74 + k})`; g.fillRect(x + 0.8, y + 0.8, 14.4, 6.6); }
  } else if (kind === 'tin') {
    g.fillStyle = '#687373'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(255,255,255,.18)'; for (let x = 0; x < S; x += 12) g.fillRect(x, 0, 1.8, S); g.fillStyle = 'rgba(0,0,0,.15)'; for (let x = 2; x < S; x += 12) g.fillRect(x, 0, 1.2, S);
  } else if (kind === 'copper') {
    g.fillStyle = '#5f9c8a'; g.fillRect(0, 0, S, S); noise(g, S, S, 1, .12);
  } else {
    g.fillStyle = '#7a7a78'; g.fillRect(0, 0, S, S); noise(g, S, S, 2, .12);
    g.strokeStyle = 'rgba(0,0,0,.12)'; for (let x = 0; x < S; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
  }
  return (cache[key] = tex(c));
}

export function groundTex(kind) {
  const key = 'g_' + kind; if (cache[key]) return cache[key];
  const S = 256, [c, g] = canvas(S, S); seed = 5 + kind.length * 13;
  switch (kind) {
    case 'grass': {
      g.fillStyle = '#5f8a3e'; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) { const k = rnd(); g.fillStyle = k < .33 ? 'rgba(120,160,70,.5)' : k < .66 ? 'rgba(70,110,45,.45)' : 'rgba(150,150,80,.25)'; g.fillRect(rnd() * S, rnd() * S, 1, 2 + rnd() * 3); }
      for (let i = 0; i < 26; i++) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 40); const x = rnd() * S, y = rnd() * S; g.save(); g.translate(x, y); gr.addColorStop(0, `rgba(${rnd() < .5 ? '40,70,30' : '150,150,70'},.18)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(-40, -40, 80, 80); g.restore(); }
      break;
    }
    case 'lawn': {
      g.fillStyle = '#5e9440'; g.fillRect(0, 0, S, S);
      for (let x = 0; x < S; x += 64) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, 0, 32, S); }
      for (let i = 0; i < 7000; i++) { g.fillStyle = rnd() < .5 ? 'rgba(120,170,70,.35)' : 'rgba(60,100,40,.35)'; g.fillRect(rnd() * S, rnd() * S, 1, 2 + rnd() * 2); }
      break;
    }
    case 'asphalt': g.fillStyle = '#4a4c50'; g.fillRect(0, 0, S, S); noise(g, S, S, 3, .14); break;
    case 'concrete': {
      g.fillStyle = '#b7b3aa'; g.fillRect(0, 0, S, S); noise(g, S, S, 2, .08);
      g.strokeStyle = 'rgba(60,60,60,.35)'; g.lineWidth = 2; for (let y = 0; y < S; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
      break;
    }
    case 'brickpave': {
      g.fillStyle = '#8f6e5f'; g.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 16) for (let x = 0; x < S; x += 16) {
        const k = (rnd() - .5) * 30; g.fillStyle = `rgb(${150 + k},${74 + k * .6},${56 + k * .5})`;
        if (((x + y) / 16) % 2) { g.fillRect(x + 1, y + 1, 30, 6); g.fillRect(x + 1, y + 9, 30, 6); } else { g.fillRect(x + 1, y + 1, 6, 14); g.fillRect(x + 9, y + 1, 6, 14); }
      }
      noise(g, S, S, .6, .08); break;
    }
    case 'gravel': g.fillStyle = '#b5a888'; g.fillRect(0, 0, S, S); for (let i = 0; i < 9000; i++) { const k = rnd() * 60; g.fillStyle = `rgb(${150 + k},${140 + k},${115 + k})`; g.fillRect(rnd() * S, rnd() * S, 2, 2); } break;
    case 'track': g.fillStyle = '#a44a37'; g.fillRect(0, 0, S, S); noise(g, S, S, 2, .1); break;
    case 'pitch': g.fillStyle = '#3f8a3a'; g.fillRect(0, 0, S, S); for (let x = 0; x < S; x += 32) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, 0, 16, S); } break;
    case 'dirt': g.fillStyle = '#7d6a4e'; g.fillRect(0, 0, S, S); noise(g, S, S, 3, .14); break;
    case 'water': g.fillStyle = '#3c6680'; g.fillRect(0, 0, S, S); noise(g, S, S, 1, .1); break;
    case 'mulch': g.fillStyle = '#4d3a2a'; g.fillRect(0, 0, S, S); noise(g, S, S, 3, .2); break;
  }
  return (cache[key] = tex(c));
}

export function roadTex(kind) {
  const key = 'rd_' + kind; if (cache[key]) return cache[key];
  const W = 128, H = 256, [c, g] = canvas(W, H); seed = 77;
  g.fillStyle = '#46484c'; g.fillRect(0, 0, W, H); noise(g, W, H, 4, .14);
  g.strokeStyle = 'rgba(20,20,20,.35)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); let x = rnd() * W, y = rnd() * H; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - .5) * 14; y += rnd() * 12; g.lineTo(x, y); } g.stroke(); }
  if (kind === 'major' || kind === 'minor') {
    g.fillStyle = '#e8e4d8'; g.fillRect(4, 0, 3, H); g.fillRect(W - 7, 0, 3, H);
    g.fillStyle = '#e8b33a';
    if (kind === 'major') { g.fillRect(W / 2 - 4, 0, 2.5, H); g.fillRect(W / 2 + 1.5, 0, 2.5, H); }
    else { g.fillRect(W / 2 - 1.5, 0, 3, H * .45); }
  }
  return (cache[key] = tex(c));
}

export function barkTex() {
  if (cache.bark) return cache.bark; const [c, g] = canvas(64, 128); seed = 3;
  g.fillStyle = '#5a4636'; g.fillRect(0, 0, 64, 128); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * .3})`; g.fillRect(rnd() * 64, rnd() * 128, 2, 6 + rnd() * 18); }
  return (cache.bark = tex(c));
}

export function glowTex() {
  if (cache.glow) return cache.glow; const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,230,180,1)'); gr.addColorStop(.25, 'rgba(255,200,130,.55)'); gr.addColorStop(1, 'rgba(255,180,100,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (cache.glow = tex(c, { repeat: false }));
}

export function labelTex(text, { font = '700 46px Georgia,serif', color = '#3a3a3a', w = 1024, h = 96, bg = null } = {}) {
  const [c, g] = canvas(w, h); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = parseInt(font.match(/(\d+)px/)[1]); while (g.measureText(text).width > w * .94 && fs > 10) { fs -= 2; g.font = font.replace(/\d+px/, fs + 'px'); }
  g.fillText(text, w / 2, h / 2 + 2); return tex(c, { repeat: false });
}

// Unified Virginia red-brick texture shared by landmarks, Rotunda, stadiums, and walls
export function redBrickTex(repeatX = 1, repeatY = 1) {
  if (!cache.redBrickBase) {
    const [c, g] = canvas(256, 256);
    seed = 41;
    bricks(g, 256, 256, [152, 62, 42], 12, 32);
    cache.redBrickBase = c;
  }
  const key = `rb_${repeatX}_${repeatY}`;
  if (cache[key]) return cache[key];
  const t = tex(cache.redBrickBase, { repeat: true, srgb: true, aniso: 8 });
  t.repeat.set(repeatX, repeatY);
  return (cache[key] = t);
}
