// 2D map of Grounds rendered once from the baked data; used by the round minimap and the full map (M).
export class MapRender {
  constructor(world, terrain, landmarks) {
    this.world = world; this.landmarks = landmarks;
    this.x0 = terrain.x0; this.z0 = terrain.z0; this.W = terrain.x1 - terrain.x0; this.H = terrain.z1 - terrain.z0;
    this.s = 0.62; // px per meter on the base canvas
    const c = document.createElement('canvas'); c.width = Math.ceil(this.W * this.s); c.height = Math.ceil(this.H * this.s);
    this.base = c; this.draw();
  }
  T(x, z) { return [(x - this.x0) * this.s, (z - this.z0) * this.s]; }
  draw() {
    const g = this.base.getContext('2d'), w = this.world, s = this.s;
    g.fillStyle = '#16213a'; g.fillRect(0, 0, this.base.width, this.base.height);
    const poly = (p, holes) => { g.beginPath(); const ring = q => { for (let i = 0; i < q.length; i += 2) { const [x, y] = this.T(q[i] / 10, q[i + 1] / 10); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); }; ring(p); (holes || []).forEach(ring); };
    const AC = { grass: '#24443a', garden: '#24443a', cemetery: '#24443a', scrub: '#22403a', wood: '#1d3a30', pitch: '#2f5d3a', track: '#6a3a32', water: '#2a4f78', parking: '#222b40', plazaArea: '#2b3550', construction: '#3a3530' };
    for (const a of w.areas) { const c = AC[a.k]; if (!c) continue; poly(a.p, a.holes); g.fillStyle = (a.n && /^the lawn$/i.test(a.n)) ? '#356b45' : c; g.fill('evenodd'); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    const RW = { major: 11, minor: 7, service: 4, plaza: 5, foot: 2, footb: 2, footc: 2, sidewalk: 1.4, steps: 2 };
    const RC = { major: '#8a97b4', minor: '#6f7c99', service: '#4f5b76', plaza: '#55617d', foot: '#7c5f52', footb: '#7c5f52', footc: '#58647f', sidewalk: '#3f4a63', steps: '#9a8f7d' };
    for (const pass of [['service', 'foot', 'footb', 'footc', 'sidewalk', 'steps', 'plaza'], ['minor'], ['major']]) for (const r of w.roads) {
      if (!pass.includes(r.k) || r.tu) continue;
      g.strokeStyle = RC[r.k]; g.lineWidth = Math.max(1, RW[r.k] * s);
      g.beginPath(); for (let i = 0; i < r.p.length; i += 2) { const [x, y] = this.T(r.p[i] / 10, r.p[i + 1] / 10); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    }
    g.setLineDash([3, 3]); g.strokeStyle = '#5b5550'; g.lineWidth = 2;
    for (const r of w.rails) { g.beginPath(); for (let i = 0; i < r.p.length; i += 2) { const [x, y] = this.T(r.p[i] / 10, r.p[i + 1] / 10); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    g.setLineDash([]);
    const lmSet = new Set(this.landmarks.map(l => l.name));
    for (const b of w.buildings) {
      poly(b.p, b.holes);
      const t = b.t || '';
      g.fillStyle = lmSet.has(b.n) ? '#d9c28f' : /^(house|detached|residential|semidetached_house|terrace|bungalow)$/.test(t) ? '#7a5f3a' : /parking|garage/.test(t) ? '#3a4258' : '#3d5a8a';
      g.fill('evenodd'); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.stroke();
    }
  }
  // draw a view: center (x,z) meters, scale px/m, rotation (radians, heading-up if != 0), into ctx sized w,h
  view(ctx, w, h, cx, cz, scale, rot = 0) {
    ctx.save(); ctx.fillStyle = '#16213a'; ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2); ctx.rotate(-rot); ctx.scale(scale / this.s, scale / this.s);
    const [bx, by] = this.T(cx, cz); ctx.translate(-bx, -by);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.base, 0, 0);
    ctx.restore();
  }
  toScreen(x, z, w, h, cx, cz, scale, rot = 0) {
    const dx = (x - cx) * scale, dz = (z - cz) * scale, c = Math.cos(-rot), s = Math.sin(-rot);
    return [w / 2 + dx * c - dz * s, h / 2 + dx * s + dz * c];
  }
  // Draw live UTS Bus & Free Trolley markers on either the circular minimap or full map
  drawTransit(ctx, transitList, w, h, cx, cz, scale, rot = 0, showLabels = false, dpr = 1, hoveredId = -1) {
    if (!transitList || !transitList.length) return;
    ctx.save();
    if (showLabels) {
      ctx.font = `700 ${10 * dpr}px "JetBrains Mono",monospace`;
      ctx.textAlign = 'left';
    }
    for (let i = 0; i < transitList.length; i++) {
      const b = transitList[i];
      const [sx, sy] = this.toScreen(b.x, b.z, w, h, cx, cz, scale, rot);
      if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;
      const rad = (b.isTrolley ? 5.8 : 5.2) * dpr;
      ctx.fillStyle = b.color;
      ctx.strokeStyle = b.isTrolley ? '#f2cf72' : '#ffffff';
      ctx.lineWidth = (b.id === hoveredId ? 2.6 : 1.6) * dpr;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, 6.283);
      ctx.fill();
      ctx.stroke();

      // Tiny inner dot when paused at a stop
      if (b.stopped) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, 2 * dpr, 0, 6.283);
        ctx.fill();
      }

      if (showLabels || b.id === hoveredId) {
        const tag = b.id === hoveredId && b.stopped && b.stopName
          ? `${b.name} · ${b.stopName}`
          : b.name;
        ctx.lineWidth = 3 * dpr;
        ctx.strokeStyle = 'rgba(15,22,40,.92)';
        ctx.strokeText(tag, sx + rad + 4 * dpr, sy + 3.5 * dpr);
        ctx.fillStyle = b.isTrolley ? '#f4e6b8' : '#dbe8ff';
        ctx.fillText(tag, sx + rad + 4 * dpr, sy + 3.5 * dpr);
      }
    }
    ctx.restore();
  }
}

export function drawPlayerArrow(ctx, x, y, ang, size = 9) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = '#E57200'; ctx.strokeStyle = '#141B2E'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * .7, size * .8); ctx.lineTo(0, size * .35); ctx.lineTo(-size * .7, size * .8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
