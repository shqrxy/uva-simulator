// Realistic, shop-specific 3D storefronts along UVA's The Corner (University Ave,
// Elliewood Ave, 14th St NW, and West Main St), plus custom 3D hero storefronts
// for Bodo's Bagels, Trinity Irish Pub, and The Virginian.
import * as THREE from 'three';
import { Acc, inside, distToSeg, hash } from './geom.js';

export const BUSINESS = /restaurant|cafe|fast_food|pub|bar|books|clothes|chemist|convenience|beauty|hairdresser|bank|shoes|shoe|pastry|bakery|deli|ice_cream|supermarket|florist|gift|jewelry|optician|laundry|mobile_phone|variety_store|market|alcohol|bicycle|outdoor|cosmetics|police/;
export const inCorner = (x, z) => x > 130 && x < 620 && z > -90 && z < 310;

const TYPE_NAME = {
  restaurant: 'Restaurant', cafe: 'Cafe', fast_food: 'Quick Bite', pub: 'Pub', bar: 'Bar',
  books: 'Bookshop', clothes: 'Apparel', chemist: 'Pharmacy', convenience: 'Market',
  beauty: 'Salon', hairdresser: 'Barber & Salon', bank: 'Bank', shoes: 'Footwear',
  shoe: 'Footwear', pastry: 'Bakery', bakery: 'Bakery', deli: 'Deli', ice_cream: 'Ice Cream',
  supermarket: 'Grocery', florist: 'Florist', gift: 'Gift Shop', jewelry: 'Jeweler',
  optician: 'Optical', laundry: 'Cleaners', mobile_phone: 'Tech & Mobile',
  variety_store: 'Corner Shop', market: 'Market', alcohol: 'Bottle Shop',
  bicycle: 'Bike Shop', outdoor: 'Running & Outdoor', cosmetics: 'Beauty', police: 'Safety Substation'
};

// Authentic today's-view color palettes, awning styles, typography, and patio flags for Corner shops.
const SHOP_THEMES = [
  [/virginian/i,        { bg: '#1e3c92', fg: '#ffffff', acc: '#dbe6ff', aw1: '#1e3c92', aw2: '#1e3c92', striped: false, font: 'serif', patio: false, umb: 0x1e3c92, sub: 'RESTAURANT · ESTABLISHED 1923' }],
  [/boylan/i,           { bg: '#1a2842', fg: '#f8f5ee', acc: '#e66e24', aw1: '#1a2842', aw2: '#233554', striped: false, font: 'bold',  patio: true,  umb: 0x1a2842, sub: 'BURGERS · BAR · 14TH ST' }],
  [/white\s*spot|the\s*spot/i, { bg: '#b82022', fg: '#ffffff', acc: '#f7d86c', aw1: '#b82022', aw2: '#f6f3ee', striped: true, font: 'bold', patio: false, sub: 'GUS BURGERS · SINCE 1953' }],
  [/mincer/i,           { bg: '#182747', fg: '#ffffff', acc: '#ea6a20', aw1: '#182747', aw2: '#ea6a20', striped: true,  font: 'serif', patio: false, sub: 'UVA APPAREL · EST. 1948' }],
  [/trinity/i,          { bg: '#181c24', fg: '#e5c16a', acc: '#d4ab4e', aw1: '#181c24', aw2: '#181c24', striped: false, font: 'serif', patio: true,  umb: 0x1b2b48, sub: 'ON THE CORNER' }],
  [/raising\s*cane/i,   { bg: '#c91c22', fg: '#ffffff', acc: '#ffd24c', aw1: '#c91c22', aw2: '#ffffff', striped: true,  font: 'bold',  patio: false, sub: 'CHICKEN FINGERS' }],
  [/chipotle/i,         { bg: '#a82222', fg: '#ffffff', acc: '#f5ece4', aw1: '#23201e', aw2: '#23201e', striped: false, font: 'bold',  patio: false, sub: 'MEXICAN GRILL' }],
  [/starbucks/i,        { bg: '#0b533b', fg: '#ffffff', acc: '#d4e8dc', aw1: '#0b533b', aw2: '#0b533b', striped: false, font: 'sans',  patio: true,  umb: 0x0b533b, sub: 'COFFEEHOUSE' }],
  [/corner\s*juice/i,   { bg: '#faf9f5', fg: '#1e2422', acc: '#2d6b52', aw1: '#232629', aw2: '#232629', striped: false, font: 'sans',  patio: true,  umb: 0x1d2b45, sub: 'COLD-PRESSED · SMOOTHIES' }],
  [/christian'?s/i,     { bg: '#a8221e', fg: '#fdf6e7', acc: '#348249', aw1: '#a8221e', aw2: '#f7eed9', striped: true,  font: 'serif', patio: false, sub: 'NEW YORK STYLE PIZZA' }],
  [/roots\s*natural/i,  { bg: '#f4f1ea', fg: '#1f2622', acc: '#457a55', aw1: '#35483c', aw2: '#35483c', striped: false, font: 'sans',  patio: true,  umb: 0x457a55, sub: 'NATURAL KITCHEN' }],
  [/mellow\s*mushroom/i,{ bg: '#3e1e48', fg: '#fff6e0', acc: '#f0b63a', aw1: '#3e1e48', aw2: '#b83d2e', striped: true,  font: 'bold',  patio: true,  umb: 0xc24928, sub: 'STONE BAKED PIZZA' }],
  [/insomnia/i,         { bg: '#2d1a4b', fg: '#ffffff', acc: '#f5c44e', aw1: '#2d1a4b', aw2: '#44286e', striped: false, font: 'bold',  patio: false, sub: 'WARM COOKIES · LATE NIGHT' }],
  [/cvs/i,              { bg: '#cc1b22', fg: '#ffffff', acc: '#ffd6d6', aw1: '#cc1b22', aw2: '#cc1b22', striped: false, font: 'bold',  patio: false, sub: 'PHARMACY · 1417 UNIV AVE' }],
  [/chase/i,            { bg: '#1054a6', fg: '#ffffff', acc: '#99c4f5', aw1: '#1054a6', aw2: '#1054a6', striped: false, font: 'sans',  patio: false, sub: 'BANKING & ATM' }],
  [/7\s*day/i,          { bg: '#1d4c3e', fg: '#faf5e8', acc: '#ebb248', aw1: '#1d4c3e', aw2: '#c94c2c', striped: true,  font: 'bold',  patio: false, sub: 'CORNER MARKET & DELI' }],
  [/take\s*it\s*away/i, { bg: '#6e2124', fg: '#fbf2e0', acc: '#e2b964', aw1: '#6e2124', aw2: '#f2e6cf', striped: true,  font: 'serif', patio: false, sub: 'HOUSE DRESSING SANDWICHES' }],
  [/marco.*luca/i,      { bg: '#a6261f', fg: '#fff8ec', acc: '#f2c14e', aw1: '#a6261f', aw2: '#8a1e18', striped: false, font: 'sans',  patio: false, sub: 'DUMPLINGS & NOODLES' }],
  [/gingko/i,           { bg: '#374d33', fg: '#f6eedb', acc: '#e5be58', aw1: '#374d33', aw2: '#4b6646', striped: false, font: 'serif', patio: false, sub: 'INDEPENDENT BOOKSHOP' }],
  [/ragged\s*mountain/i,{ bg: '#1b3a66', fg: '#ffffff', acc: '#e36c24', aw1: '#1b3a66', aw2: '#f2eee6', striped: true,  font: 'bold',  patio: false, sub: 'RUNNING SHOP · ELLIEWOOD' }],
  [/ellie'?s/i,         { bg: '#1c4d39', fg: '#faf2e6', acc: '#eb9e8c', aw1: '#1c4d39', aw2: '#f4ebe0', striped: true,  font: 'serif', patio: true,  umb: 0x1c4d39, sub: 'ELLIEWOOD AVE' }],
  [/kuma/i,             { bg: '#1d2026', fg: '#f7f4ee', acc: '#d43a2c', aw1: '#1d2026', aw2: '#2d313a', striped: false, font: 'sans',  patio: true,  umb: 0x2a2e36, sub: 'SUSHI · NOODLES · BAR' }],
  [/got\s*dumplings/i,  { bg: '#9e2420', fg: '#faf3e6', acc: '#f0bd52', aw1: '#24262b', aw2: '#24262b', striped: false, font: 'bold',  patio: false, sub: 'STEAMED & FRIED DUMPLINGS' }],
  [/fig\s*bistro/i,     { bg: '#47213a', fg: '#f7efe3', acc: '#e4c382', aw1: '#47213a', aw2: '#5c2d4c', striped: false, font: 'serif', patio: true,  umb: 0x47213a, sub: 'BISTRO & BAR' }],
  [/asado/i,            { bg: '#8a2b1a', fg: '#fdf4e4', acc: '#e8b343', aw1: '#8a2b1a', aw2: '#d97a2b', striped: true,  font: 'bold',  patio: true,  umb: 0x9c3620, sub: 'WING & TACO CO.' }],
  [/sk\s*coffee|grit/i, { bg: '#27211e', fg: '#f4ede2', acc: '#d6a468', aw1: '#27211e', aw2: '#3b332f', striped: false, font: 'sans',  patio: true,  umb: 0x3b332f, sub: 'CRAFT COFFEE' }],
  [/farm\s*bell/i,      { bg: '#283a4d', fg: '#f8f2e4', acc: '#dfb96b', aw1: '#283a4d', aw2: '#f0e8d6', striped: true,  font: 'serif', patio: true,  umb: 0x283a4d, sub: 'SOUTHERN KITCHEN' }],
  [/dinsmore/i,         { bg: '#242e3b', fg: '#f7f1e3', acc: '#d9b86c', aw1: '#242e3b', aw2: '#242e3b', striped: false, font: 'serif', patio: false, sub: 'HISTORIC INN' }],
  [/chaps/i,            { bg: '#236b78', fg: '#fff8ec', acc: '#f2a6b3', aw1: '#236b78', aw2: '#f7eef0', striped: true,  font: 'serif', patio: true,  umb: 0x236b78, sub: 'HOMEMADE ICE CREAM' }],
  [/lemongrass/i,       { bg: '#3e5c2c', fg: '#f8f4e6', acc: '#e8bf4f', aw1: '#3e5c2c', aw2: '#2e4520', striped: false, font: 'serif', patio: false, sub: 'THAI & VIETNAMESE' }],
  [/moge\s*tee/i,       { bg: '#f3ede2', fg: '#2b2420', acc: '#c96f4b', aw1: '#2b2420', aw2: '#2b2420', striped: false, font: 'sans',  patio: false, sub: 'CHEESE FOAM TEA' }],
  [/poke\s*sushi/i,     { bg: '#1e4d5e', fg: '#f7f9fa', acc: '#f08754', aw1: '#1e4d5e', aw2: '#2c687d', striped: false, font: 'sans',  patio: false, sub: 'POKE & SUSHI BOWLS' }],
  [/finch/i,            { bg: '#f8f6f2', fg: '#222022', acc: '#e82e82', aw1: '#e82e82', aw2: '#e82e82', striped: false, font: 'serif', patio: false, sub: 'BOUTIQUE · UNIVERSITY AVE' }],
  [/roots\s*rock/i,     { bg: '#1f422b', fg: '#f7e052', acc: '#cf3428', aw1: '#1f422b', aw2: '#cf3428', striped: true,  font: 'bold',  patio: false, sub: 'CORNER SHOP' }],
  [/public\s*safety/i,  { bg: '#1b2b4a', fg: '#ffffff', acc: '#e57200', aw1: '#1b2b4a', aw2: '#1b2b4a', striped: false, font: 'bold',  patio: false, sub: 'UVA SAFETY SUBSTATION' }],
];

const FALLBACK_PALETTES = {
  restaurant:  { bg: '#263348', fg: '#f6f1e6', acc: '#e4ae5c', aw1: '#263348', aw2: '#f0e8d8', striped: true,  font: 'serif', patio: true,  umb: 0x263348 },
  cafe:        { bg: '#24473c', fg: '#f7f3ea', acc: '#e0b468', aw1: '#24473c', aw2: '#f2ece0', striped: true,  font: 'sans',  patio: true,  umb: 0x24473c },
  fast_food:   { bg: '#452b22', fg: '#faf3e8', acc: '#eba349', aw1: '#6e2c22', aw2: '#f5ece0', striped: true,  font: 'bold',  patio: false },
  pub:         { bg: '#3d281f', fg: '#f5ebd6', acc: '#dfb35c', aw1: '#233b2d', aw2: '#233b2d', striped: false, font: 'serif', patio: true,  umb: 0x233b2d },
  bar:         { bg: '#2b2436', fg: '#f5efe6', acc: '#e8a84a', aw1: '#2b2436', aw2: '#2b2436', striped: false, font: 'bold',  patio: true,  umb: 0x2b2436 },
  clothes:     { bg: '#453932', fg: '#f7f2eb', acc: '#d4b896', aw1: '#453932', aw2: '#f2ece4', striped: true,  font: 'serif', patio: false },
  beauty:      { bg: '#573d47', fg: '#faf2f5', acc: '#e8bcc9', aw1: '#573d47', aw2: '#f5e8ec', striped: true,  font: 'serif', patio: false },
  hairdresser: { bg: '#2d2d34', fg: '#f5f5f7', acc: '#d9534f', aw1: '#2d2d34', aw2: '#d9534f', striped: true,  font: 'bold',  patio: false },
  convenience: { bg: '#284539', fg: '#f7f4ec', acc: '#e6b14a', aw1: '#284539', aw2: '#e6b14a', striped: true,  font: 'bold',  patio: false },
  ice_cream:   { bg: '#2d6370', fg: '#fff8f0', acc: '#f2a4b6', aw1: '#2d6370', aw2: '#f7ebf0', striped: true,  font: 'serif', patio: true,  umb: 0x2d6370 },
};

function themeForShop(label, cat) {
  for (const [re, t] of SHOP_THEMES) if (re.test(label)) return t;
  return FALLBACK_PALETTES[cat] || { bg: '#2f3a36', fg: '#f4efe6', acc: '#e2aa58', aw1: '#2f3a36', aw2: '#e8e0d0', striped: false, font: 'serif', patio: false };
}

export function cornerBusinessPoints(world) {
  return world.pois.filter(p => p.n && BUSINESS.test(p.k || '') && inCorner(p.x / 10, p.z / 10));
}

export function buildCorner(world, terrain, records) {
  const pois = cornerBusinessPoints(world);
  const group = new THREE.Group();
  group.name = 'corner-storefronts';
  const shops = [];
  const colliders = []; // circle colliders
  const segments = [];  // segment colliders
  const heroGlassMats = [];
  const heroSignMats = [];
  if (!pois.length) return { group, shops, colliders, segments, setNight() {} };

  const signEntries = [];
  const usedSpots = [];
  const kx = world.kx || (111320 * Math.cos(world.origin.lat * Math.PI / 180));
  const kz = world.kz || 110574;

  for (const poi of pois) {
    const x = poi.x / 10, z = poi.z / 10;
    let target = null;
    for (const r of records) {
      if ((r.part && r.area > 1400) || r.area > 6500) continue;
      const [a, b, c, d] = r.bb;
      if (x < a - 2 || x > c + 2 || z < b - 2 || z > d + 2) continue;
      if (inside(x, z, r.p) && (!target || r.area < target.area)) target = r;
    }
    let near = null;
    const candidates = target ? [target] : records;
    for (const r of candidates) {
      if ((r.part && r.area > 1400) || r.area > 6500) continue;
      const [a, b, c, d] = r.bb;
      if (x < a - 14 || x > c + 14 || z < b - 14 || z > d + 14) continue;
      for (let i = 0; i < r.p.length; i += 2) {
        const j = (i + 2) % r.p.length;
        const hit = distToSeg(x, z, r.p[i], r.p[i + 1], r.p[j], r.p[j + 1]);
        if (!near || hit[0] < near.d) {
          near = {
            d: hit[0], x: hit[1], z: hit[2],
            ax: r.p[i], az: r.p[i + 1], bx: r.p[j], bz: r.p[j + 1],
            nx: -(r.p[j + 1] - r.p[i + 1]), nz: r.p[j] - r.p[i],
            len: Math.hypot(r.p[j] - r.p[i], r.p[j + 1] - r.p[i + 1]), r
          };
        }
      }
    }
    if (!near || near.d > 20) continue;
    const nl = Math.hypot(near.nx, near.nz) || 1, nx = near.nx / nl, nz = near.nz / nl;
    let sx = near.x + nx * 0.16, sz = near.z + nz * 0.16;
    const ground = terrain.heightAt(sx, sz);
    const cat = poi.k || 'shop';
    const addr = poi.addr ? `${poi.addr}${poi.street ? ` ${poi.street}` : ''}` : '';
    const label = String(poi.n).trim();
    const rec = {
      name: label, x, z, area: 18, base: ground, top: ground + 3.4, type: cat,
      business: true, address: addr, street: poi.street || '',
      osmUrl: `https://www.openstreetmap.org/#map=19/${world.origin.lat - z / kz}/${world.origin.lon + x / kx}`
    };
    shops.push(rec);

    // Dedicated custom 3D hero storefronts matching real-life Corner reference photos:
    if (/bodo'?s\s+bagels/i.test(label)) {
      const hero = buildBodosBagels(near.x, near.z, nx, nz, terrain);
      group.add(hero.group);
      heroGlassMats.push(...hero.glassMats);
      heroSignMats.push(...hero.signMats);
      colliders.push(...hero.colliders);
      segments.push(...hero.segments);
      usedSpots.push({ x: sx, z: sz, r: 6.5 });
      continue;
    }
    if (/trinity/i.test(label)) {
      const hero = buildTrinityPub(near.x, near.z, nx, nz, terrain);
      group.add(hero.group);
      heroGlassMats.push(...hero.glassMats);
      heroSignMats.push(...hero.signMats);
      colliders.push(...hero.colliders);
      segments.push(...hero.segments);
      usedSpots.push({ x: sx, z: sz, r: 5.5 });
      continue;
    }
    if (/virginian/i.test(label)) {
      const hero = buildTheVirginian(near.x, near.z, nx, nz, terrain);
      group.add(hero.group);
      heroGlassMats.push(...hero.glassMats);
      heroSignMats.push(...hero.signMats);
      colliders.push(...hero.colliders);
      segments.push(...hero.segments);
      usedSpots.push({ x: sx, z: sz, r: 5.0 });
      continue;
    }

    // Clamp nudge along facade segment so neighboring signs stay inside the wall and never overlap
    const ex = nz, ez = -nx;
    const dToA = Math.hypot(near.x - near.ax, near.z - near.az);
    const dToB = Math.hypot(near.x - near.bx, near.z - near.bz);
    let overlapCount = 0;
    for (const u of usedSpots) {
      if (Math.hypot(u.x - sx, u.z - sz) < 3.4) overlapCount++;
    }
    if (overlapCount > 0) {
      const rawShift = (overlapCount % 2 === 1 ? 1 : -1) * Math.ceil(overlapCount / 2) * 3.2;
      const maxShift = Math.max(0, Math.min(dToA, dToB) - 1.8);
      const shift = Math.max(-maxShift, Math.min(maxShift, rawShift));
      sx += ex * shift; sz += ez * shift;
    }
    // Check nearest neighbor after nudge to cap bay width cleanly
    let minNeighbor = 12;
    for (const u of usedSpots) {
      const d = Math.hypot(u.x - sx, u.z - sz);
      if (d < minNeighbor) minNeighbor = d;
    }
    usedSpots.push({ x: sx, z: sz, r: 3.0 });

    const edgeAvail = Math.max(2.6, Math.min(near.len - 0.5, minNeighbor - 0.35));
    const theme = themeForShop(label, cat);
    signEntries.push({
      sx, sz, nx, nz, ground: terrain.heightAt(sx, sz), cat, addr, label, theme,
      maxWidth: Math.max(2.4, Math.min(5.6, edgeAvail))
    });
  }

  let signMat = null, winGlassMat = null, bladeMat = null;

  if (signEntries.length) {
    const N = signEntries.length;
    // Repack all 3 procedural atlases into 2D grids strictly <= 2048px in both dimensions!
    const signCols = 4, signTileW = 512, signTileH = 96;
    const signRows = Math.ceil(N / signCols);
    const signCanvas = document.createElement('canvas');
    signCanvas.width = signCols * signTileW; // 2048px
    signCanvas.height = Math.min(2048, signRows * signTileH);
    const sCtx = signCanvas.getContext('2d');

    const awCols = 8, awTileW = 256, awTileH = 64;
    const awRows = Math.ceil(N / awCols);
    const awCanvas = document.createElement('canvas');
    awCanvas.width = awCols * awTileW; // 2048px
    awCanvas.height = Math.min(2048, awRows * awTileH);
    const aCtx = awCanvas.getContext('2d');

    const blCols = 8, blTileW = 256, blTileH = 96;
    const blRows = Math.ceil(N / blCols);
    const bladeCanvas = document.createElement('canvas');
    bladeCanvas.width = blCols * blTileW; // 2048px
    bladeCanvas.height = Math.min(2048, blRows * blTileH);
    const bCtx = bladeCanvas.getContext('2d');

    const boardAcc = new Acc();
    const bladeAcc = new Acc();
    const awningAcc = new Acc();
    const frameAcc = new Acc();
    const bulkheadAcc = new Acc();
    const glassAcc = new Acc();
    const brassAcc = new Acc();
    const patioLocations = [];

    const addBox = (acc, cx, cy, cz, ex, ez, nx, nz, halfW, halfH, depth) => {
      const hx = ex * halfW, hz = ez * halfW;
      const dx = nx * depth, dz = nz * depth;
      const y0 = cy - halfH, y1 = cy + halfH;
      const f0 = [cx - hx + dx, y0, cz - hz + dz], f1 = [cx + hx + dx, y0, cz + hz + dz];
      const f2 = [cx + hx + dx, y1, cz + hz + dz], f3 = [cx - hx + dx, y1, cz - hz + dz];
      const b0 = [cx - hx, y0, cz - hz],           b1 = [cx + hx, y0, cz + hz];
      const b2 = [cx + hx, y1, cz + hz],           b3 = [cx - hx, y1, cz - hz];
      acc.quad(f0, f1, f2, f3);
      acc.quad(b1, b0, b3, b2);
      acc.quad(f3, f2, b2, b3);
      acc.quad(b0, b1, f1, f0);
      acc.quad(b0, f0, f3, b3);
      acc.quad(f1, b1, b2, b2);
    };

    signEntries.forEach((e, idx) => {
      const T = e.theme;
      const yBase = e.ground;
      const ySign = yBase + 3.45;
      const ex = e.nz, ez = -e.nx;

      // 1. Paint shop-specific fascia signboard into 2D grid atlas
      const sCol = idx % signCols, sRow = Math.floor(idx / signCols);
      const sx0 = sCol * signTileW, sy0 = sRow * signTileH;
      sCtx.fillStyle = T.bg;
      sCtx.fillRect(sx0, sy0, signTileW, signTileH);
      sCtx.fillStyle = T.acc;
      sCtx.fillRect(sx0, sy0, signTileW, 5);
      sCtx.fillRect(sx0, sy0 + signTileH - 5, signTileW, 5);
      sCtx.strokeStyle = 'rgba(255,255,255,0.22)';
      sCtx.lineWidth = 1.5;
      sCtx.strokeRect(sx0 + 7, sy0 + 7, signTileW - 14, signTileH - 14);

      const fontFam = T.font === 'serif' ? 'Georgia, "Times New Roman", serif'
        : T.font === 'bold' ? '"Arial Black", Impact, sans-serif'
        : '"Helvetica Neue", Arial, sans-serif';
      let fs = 32;
      sCtx.font = `700 ${fs}px ${fontFam}`;
      while (sCtx.measureText(e.label).width > signTileW - 44 && fs > 16) {
        fs--; sCtx.font = `700 ${fs}px ${fontFam}`;
      }
      sCtx.textAlign = 'center'; sCtx.textBaseline = 'middle';
      sCtx.fillStyle = 'rgba(0,0,0,0.32)';
      sCtx.fillText(e.label, sx0 + signTileW / 2 + 1.5, sy0 + 40, signTileW - 40);
      sCtx.fillStyle = T.fg;
      sCtx.fillText(e.label, sx0 + signTileW / 2, sy0 + 38, signTileW - 40);

      sCtx.fillStyle = T.acc;
      sCtx.font = '600 13px monospace';
      const detail = T.sub || [TYPE_NAME[e.cat] || 'The Corner', e.addr].filter(Boolean).join(' · ').toUpperCase();
      sCtx.fillText(detail, sx0 + signTileW / 2, sy0 + 74, signTileW - 36);

      // Compute clamped storefront bay width
      sCtx.font = `700 ${fs}px ${fontFam}`;
      const textW = Math.max(2.2, Math.min(e.maxWidth - 0.25, sCtx.measureText(e.label).width / 82));
      const bayW = Math.max(2.6, Math.min(e.maxWidth, textW + 0.65));
      const signH = Math.max(0.56, Math.min(0.82, textW * signTileH / signTileW));

      const halfSign = textW / 2, riseSign = signH / 2;
      addBox(frameAcc, e.sx, ySign, e.sz, ex, ez, e.nx, e.nz, halfSign + 0.06, riseSign + 0.05, 0.14);
      const px = e.sx + e.nx * 0.15, pz = e.sz + e.nz * 0.15;
      const su0 = (sx0 + 1) / signCanvas.width, su1 = (sx0 + signTileW - 1) / signCanvas.width;
      const sv0 = 1 - (sy0 + signTileH - 1) / signCanvas.height, sv1 = 1 - (sy0 + 1) / signCanvas.height;
      boardAcc.quad(
        [px - ex * halfSign, ySign - riseSign, pz - ez * halfSign],
        [px + ex * halfSign, ySign - riseSign, pz + ez * halfSign],
        [px + ex * halfSign, ySign + riseSign, pz + ez * halfSign],
        [px - ex * halfSign, ySign + riseSign, pz - ez * halfSign],
        [su0, sv0], [su1, sv0], [su1, sv1], [su0, sv1]
      );

      // 2. Paint shop-specific awning into 2D grid atlas
      const aCol = idx % awCols, aRow = Math.floor(idx / awCols);
      const ax0 = aCol * awTileW, ay0 = aRow * awTileH;
      if (T.striped) {
        const stripes = 8, sw = awTileW / stripes;
        for (let s = 0; s < stripes; s++) {
          aCtx.fillStyle = s % 2 === 0 ? T.aw1 : T.aw2;
          aCtx.fillRect(ax0 + s * sw, ay0, sw + 1, awTileH);
        }
      } else {
        aCtx.fillStyle = T.aw1;
        aCtx.fillRect(ax0, ay0, awTileW, awTileH);
        aCtx.fillStyle = T.aw2;
        aCtx.fillRect(ax0, ay0 + awTileH - 12, awTileW, 12);
      }
      aCtx.fillStyle = 'rgba(0,0,0,0.16)';
      aCtx.fillRect(ax0, ay0 + awTileH - 4, awTileW, 4);

      const awHalf = Math.min(bayW / 2, 2.8);
      const awTop = ySign - riseSign - 0.12, awBot = awTop - 0.60, proj = 1.12;
      const a0 = [e.sx - ex * awHalf, awTop, e.sz - ez * awHalf];
      const a1 = [e.sx + ex * awHalf, awTop, e.sz + ez * awHalf];
      const b1 = [e.sx + ex * awHalf + e.nx * proj, awBot, e.sz + ez * awHalf + e.nz * proj];
      const b0 = [e.sx - ex * awHalf + e.nx * proj, awBot, e.sz - ez * awHalf + e.nz * proj];
      const au0 = (ax0 + 1) / awCanvas.width, au1 = (ax0 + awTileW - 1) / awCanvas.width;
      const av0 = 1 - (ay0 + awTileH - 1) / awCanvas.height, av1 = 1 - (ay0 + 1) / awCanvas.height;
      awningAcc.quad(b0, b1, a1, a0, [au0, av0], [au1, av0], [au1, av1], [au0, av1]);
      const c0 = [b0[0], awBot - 0.22, b0[2]], c1 = [b1[0], awBot - 0.22, b1[2]];
      awningAcc.quad(c0, c1, b1, b0, [au0, av0], [au1, av0], [au1, av0 + (av1 - av0) * 0.25], [au0, av0 + (av1 - av0) * 0.25]);
      const d0 = [e.sx - ex * awHalf, awBot, e.sz - ez * awHalf];
      const d1 = [e.sx + ex * awHalf, awBot, e.sz + ez * awHalf];
      awningAcc.tri(a0, d0, b0, [au0, av1], [au0, av0], [au0 + (au1 - au0) * 0.2, av0]);
      awningAcc.tri(a1, b1, d1, [au1, av1], [au1 - (au1 - au0) * 0.2, av0], [au1, av0]);

      // 3. Double-sided projecting wrought-iron blade sign in 2D grid atlas
      const bCol = idx % blCols, bRow = Math.floor(idx / blCols);
      const bx0 = bCol * blTileW, by0 = bRow * blTileH;
      bCtx.fillStyle = T.bg;
      bCtx.fillRect(bx0, by0, blTileW, blTileH);
      bCtx.strokeStyle = T.acc;
      bCtx.lineWidth = 6;
      bCtx.strokeRect(bx0 + 5, by0 + 5, blTileW - 10, blTileH - 10);
      bCtx.fillStyle = T.fg;
      bCtx.textAlign = 'center'; bCtx.textBaseline = 'middle';
      const shortName = e.label.length > 15 ? e.label.split(/\s+/).slice(0, 2).join(' ') : e.label;
      let bfs = 26; bCtx.font = `700 ${bfs}px ${fontFam}`;
      while (bCtx.measureText(shortName).width > blTileW - 32 && bfs > 14) { bfs--; bCtx.font = `700 ${bfs}px ${fontFam}`; }
      bCtx.fillText(shortName, bx0 + blTileW / 2, by0 + blTileH / 2, blTileW - 28);

      const blSide = idx % 2 === 0 ? 1 : -1;
      const blX = e.sx + ex * blSide * Math.max(0.5, awHalf - 0.16);
      const blZ = e.sz + ez * blSide * Math.max(0.5, awHalf - 0.16);
      const blY = ySign - 0.05;
      addBox(frameAcc, blX, blY + 0.32, blZ, ex, ez, e.nx, e.nz, 0.04, 0.04, 1.12);
      const bu0 = (bx0 + 1) / bladeCanvas.width, bu1 = (bx0 + blTileW - 1) / bladeCanvas.width;
      const bv0 = 1 - (by0 + blTileH - 1) / bladeCanvas.height, bv1 = 1 - (by0 + 1) / bladeCanvas.height;
      const nA = 0.22, nB = 1.06, bHalfH = 0.24;
      const pA0 = [blX + e.nx * nA, blY - bHalfH, blZ + e.nz * nA];
      const pB0 = [blX + e.nx * nB, blY - bHalfH, blZ + e.nz * nB];
      const pB1 = [blX + e.nx * nB, blY + bHalfH, blZ + e.nz * nB];
      const pA1 = [blX + e.nx * nA, blY + bHalfH, blZ + e.nz * nA];
      const off = 0.025;
      bladeAcc.quad(
        [pA0[0] + ex * off, pA0[1], pA0[2] + ez * off],
        [pB0[0] + ex * off, pB0[1], pB0[2] + ez * off],
        [pB1[0] + ex * off, pB1[1], pB1[2] + ez * off],
        [pA1[0] + ex * off, pA1[1], pA1[2] + ez * off],
        [bu0, bv0], [bu1, bv0], [bu1, bv1], [bu0, bv1]
      );
      bladeAcc.quad(
        [pB0[0] - ex * off, pB0[1], pB0[2] - ez * off],
        [pA0[0] - ex * off, pA0[1], pA0[2] - ez * off],
        [pA1[0] - ex * off, pA1[1], pA1[2] - ez * off],
        [pB1[0] - ex * off, pB1[1], pB1[2] - ez * off],
        [bu0, bv0], [bu1, bv0], [bu1, bv1], [bu0, bv1]
      );

      // 4. 3D Ground-floor Storefront Bay (clamped to bayW so neighboring pilasters never overlap)
      const bayHalf = Math.min(bayW / 2 - 0.08, 2.75);
      const doorOff = -bayHalf + 0.64;
      const winCenter = 0.42, winHalfW = Math.max(0.55, bayHalf - 0.78);

      addBox(frameAcc, e.sx - ex * bayHalf, yBase + 1.45, e.sz - ez * bayHalf, ex, ez, e.nx, e.nz, 0.09, 1.45, 0.22);
      addBox(frameAcc, e.sx + ex * bayHalf, yBase + 1.45, e.sz + ez * bayHalf, ex, ez, e.nx, e.nz, 0.09, 1.45, 0.22);
      addBox(frameAcc, e.sx, yBase + 2.88, e.sz, ex, ez, e.nx, e.nz, bayHalf + 0.10, 0.10, 0.26);

      const dX = e.sx + ex * doorOff, dZ = e.sz + ez * doorOff;
      addBox(frameAcc, dX, yBase + 1.15, dZ, ex, ez, e.nx, e.nz, 0.48, 1.15, 0.16);
      addBox(glassAcc, dX, yBase + 1.28, dZ, ex, ez, e.nx, e.nz, 0.35, 0.82, 0.18);
      addBox(brassAcc, dX + ex * 0.24, yBase + 1.04, dZ + ez * 0.24, ex, ez, e.nx, e.nz, 0.03, 0.18, 0.24);

      const wX = e.sx + ex * winCenter, wZ = e.sz + ez * winCenter;
      addBox(bulkheadAcc, wX, yBase + 0.34, wZ, ex, ez, e.nx, e.nz, winHalfW + 0.04, 0.34, 0.20);
      addBox(frameAcc, wX, yBase + 1.72, wZ, ex, ez, e.nx, e.nz, winHalfW + 0.05, 1.08, 0.15);
      addBox(glassAcc, wX, yBase + 1.72, wZ, ex, ez, e.nx, e.nz, winHalfW - 0.06, 0.96, 0.17);
      if (winHalfW > 1.2) addBox(frameAcc, wX, yBase + 1.72, wZ, ex, ez, e.nx, e.nz, 0.04, 0.98, 0.19);

      if (T.patio) {
        patioLocations.push({
          x: e.sx + e.nx * 2.1, z: e.sz + e.nz * 2.1,
          ex, ez, nx: e.nx, nz: e.nz,
          umb: T.umb || 0x1d3a5c,
          count: bayW > 4.4 ? 2 : 1
        });
      }
    });

    if (!boardAcc.empty) {
      const signTex = new THREE.CanvasTexture(signCanvas);
      signTex.colorSpace = THREE.SRGBColorSpace;
      signTex.anisotropy = 8;
      signMat = new THREE.MeshStandardMaterial({
        map: signTex, roughness: 0.45, metalness: 0.05,
        emissiveMap: signTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.18
      });
      group.add(new THREE.Mesh(boardAcc.geometry(), signMat));
    }

    if (!bladeAcc.empty) {
      const bladeTex = new THREE.CanvasTexture(bladeCanvas);
      bladeTex.colorSpace = THREE.SRGBColorSpace;
      bladeTex.anisotropy = 8;
      bladeMat = new THREE.MeshStandardMaterial({
        map: bladeTex, roughness: 0.5, metalness: 0.08,
        emissiveMap: bladeTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.16
      });
      group.add(new THREE.Mesh(bladeAcc.geometry(), bladeMat));
    }

    if (!awningAcc.empty) {
      const awTex = new THREE.CanvasTexture(awCanvas);
      awTex.colorSpace = THREE.SRGBColorSpace;
      awTex.anisotropy = 4;
      const awMesh = new THREE.Mesh(
        awningAcc.geometry(),
        new THREE.MeshStandardMaterial({ map: awTex, roughness: 0.88, side: THREE.DoubleSide })
      );
      awMesh.castShadow = true; awMesh.receiveShadow = true;
      group.add(awMesh);
    }

    if (!frameAcc.empty) {
      const m = new THREE.Mesh(frameAcc.geometry(), new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.52, metalness: 0.42 }));
      m.castShadow = true; m.receiveShadow = true; group.add(m);
    }
    if (!bulkheadAcc.empty) {
      const m = new THREE.Mesh(bulkheadAcc.geometry(), new THREE.MeshStandardMaterial({ color: 0x7a483a, roughness: 0.88 }));
      m.receiveShadow = true; group.add(m);
    }
    if (!glassAcc.empty) {
      winGlassMat = new THREE.MeshStandardMaterial({
        color: 0x26323c, roughness: 0.14, metalness: 0.45,
        emissive: new THREE.Color(0xffbd6b), emissiveIntensity: 0.25
      });
      group.add(new THREE.Mesh(glassAcc.geometry(), winGlassMat));
    }
    if (!brassAcc.empty) {
      group.add(new THREE.Mesh(brassAcc.geometry(), new THREE.MeshStandardMaterial({ color: 0xd4ae5c, roughness: 0.32, metalness: 0.82 })));
    }

    if (patioLocations.length) {
      buildCornerPatios(group, patioLocations, terrain, colliders);
    }
  }

  return {
    group,
    shops,
    colliders,
    segments,
    setNight(night) {
      if (winGlassMat) winGlassMat.emissiveIntensity = 0.20 + night * 0.95;
      if (signMat) signMat.emissiveIntensity = 0.14 + night * 0.68;
      if (bladeMat) bladeMat.emissiveIntensity = 0.12 + night * 0.58;
      for (const m of heroGlassMats) m.emissiveIntensity = 0.22 + night * 0.95;
      for (const m of heroSignMats) m.emissiveIntensity = 0.15 + night * 0.72;
    }
  };
}

function buildCornerPatios(group, patios, terrain, colliders) {
  const tablePositions = [];
  for (const p of patios) {
    if (p.count === 2) {
      tablePositions.push({ x: p.x - p.ex * 1.15, z: p.z - p.ez * 1.15, umb: p.umb, hasUmb: true });
      tablePositions.push({ x: p.x + p.ex * 1.15, z: p.z + p.ez * 1.15, umb: p.umb, hasUmb: false });
    } else {
      tablePositions.push({ x: p.x, z: p.z, umb: p.umb, hasUmb: true });
    }
  }
  const n = tablePositions.length;
  if (!n) return;

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222529, roughness: 0.5, metalness: 0.55 });
  const poleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.04, 0.74, 7), ironMat, n);
  const topMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 12), ironMat, n);
  const chairMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 0.44, 0.38), ironMat, n * 2);

  const umbCount = tablePositions.filter(t => t.hasUmb).length;
  const umbPoleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.024, 0.024, 2.3, 6), ironMat, umbCount);
  const umbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, side: THREE.DoubleSide });
  const umbMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1.18, 0.44, 8, 1, true), umbMat, umbCount);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let cIdx = 0, uIdx = 0;

  for (let i = 0; i < n; i++) {
    const t = tablePositions[i];
    const y = terrain.heightAt(t.x, t.z);
    colliders.push({ x: t.x, z: t.z, r: 0.55 });
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);

    dummy.position.set(t.x, y + 0.37, t.z);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, y + 0.75, t.z);
    dummy.updateMatrix();
    topMesh.setMatrixAt(i, dummy.matrix);

    for (let k = 0; k < 2; k++) {
      const ang = hash(i * 13 + k) * Math.PI * 2 + k * Math.PI;
      const cx = t.x + Math.cos(ang) * 0.66, cz = t.z + Math.sin(ang) * 0.66;
      const cy = terrain.heightAt(cx, cz);
      dummy.position.set(cx, cy + 0.24, cz);
      dummy.rotation.set(0, ang, 0);
      dummy.updateMatrix();
      chairMesh.setMatrixAt(cIdx++, dummy.matrix);
    }

    if (t.hasUmb) {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(t.x, y + 1.25, t.z);
      dummy.updateMatrix();
      umbPoleMesh.setMatrixAt(uIdx, dummy.matrix);

      dummy.position.set(t.x, y + 2.28, t.z);
      dummy.updateMatrix();
      umbMesh.setMatrixAt(uIdx, dummy.matrix);
      umbMesh.setColorAt(uIdx, color.setHex(t.umb));
      uIdx++;
    }
  }

  topMesh.castShadow = true;
  umbMesh.castShadow = true;
  if (umbMesh.instanceColor) umbMesh.instanceColor.needsUpdate = true;
  group.add(poleMesh, topMesh, chairMesh, umbPoleMesh, umbMesh);
}

// Helper to convert hero-storefront local (lx, lz) to world (wx, wz) and ground delta dy
function makeHeroTransform(fx, fz, nx, nz, y0, terrain) {
  const rotY = Math.atan2(nx, nz), c = Math.cos(rotY), s = Math.sin(rotY);
  const toWorld = (lx, lz) => [fx + lx * c + lz * s, fz - lx * s + lz * c];
  const groundDy = (lx, lz) => { const [wx, wz] = toWorld(lx, lz); return terrain.heightAt(wx, wz) - y0; };
  return { rotY, toWorld, groundDy };
}

// Faithful 3D storefront, iconic round wooden pole sign, and brick patio for Bodo's Bagels (1609 University Ave).
function buildBodosBagels(fx, fz, nx, nz, terrain) {
  const g = new THREE.Group(); g.name = 'bodos-bagels';
  const y0 = terrain.heightAt(fx, fz);
  const { rotY, toWorld, groundDy } = makeHeroTransform(fx, fz, nx, nz, y0, terrain);
  g.position.set(fx, y0, fz);
  g.rotation.y = rotY;

  const brickMat = new THREE.MeshStandardMaterial({ color: 0x9c4d3a, roughness: 0.9 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.48, metalness: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x35393e, roughness: 0.52, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1c2730, roughness: 0.18, metalness: 0.4, emissive: 0xffbd6b, emissiveIntensity: 0.25 });
  const bagelHandleMat = new THREE.MeshStandardMaterial({ color: 0x8f3322, roughness: 0.55 });
  const woodTrim = new THREE.MeshStandardMaterial({ color: 0xc98142, roughness: 0.72 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb4aba0, roughness: 0.92 });
  const umbrellaMat = new THREE.MeshStandardMaterial({ color: 0x1248b5, roughness: 0.78, side: THREE.DoubleSide });

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };

  const bayX = 1.8;
  box(0.55, 4.1, 0.7, brickMat, bayX - 1.55, 2.05, 0.32);
  box(0.55, 4.1, 0.7, brickMat, bayX + 1.55, 2.05, 0.32);
  box(3.65, 1.35, 0.7, brickMat, bayX, 3.45, 0.32);

  const gShape = new THREE.Shape();
  gShape.moveTo(-1.95, 0); gShape.lineTo(1.95, 0); gShape.lineTo(0, 1.85); gShape.closePath();
  const gMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(gShape, { depth: 0.65, bevelEnabled: false }), brickMat);
  gMesh.position.set(bayX, 4.08, 0.0); gMesh.castShadow = true; g.add(gMesh);

  const rShape = new THREE.Shape();
  rShape.moveTo(-2.22, -0.08); rShape.lineTo(0, 2.15); rShape.lineTo(2.22, -0.08);
  rShape.lineTo(2.0, -0.25); rShape.lineTo(0, 1.82); rShape.lineTo(-2.0, -0.25); rShape.closePath();
  const rTrim = new THREE.Mesh(new THREE.ExtrudeGeometry(rShape, { depth: 1.05, bevelEnabled: false }), roofMat);
  rTrim.position.set(bayX, 4.05, -0.15); rTrim.castShadow = true; g.add(rTrim);

  const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 2.4), roofMat);
  mainRoof.position.set(-2.6, 4.35, 0.55); mainRoof.rotation.x = 0.56; mainRoof.castShadow = true; g.add(mainRoof);

  box(2.55, 2.75, 0.12, darkMetal, bayX, 1.38, 0.36);
  box(1.12, 2.52, 0.15, glassMat, bayX - 0.62, 1.38, 0.37);
  box(1.12, 2.52, 0.15, glassMat, bayX + 0.62, 1.38, 0.37);
  for (const s of [-0.22, 0.22]) {
    const bagel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 10, 20), bagelHandleMat);
    bagel.position.set(bayX + s, 1.15, 0.49); g.add(bagel);
  }

  box(3.4, 2.7, 0.14, darkMetal, -1.8, 1.45, 0.22);
  box(3.15, 2.45, 0.17, glassMat, -1.8, 1.45, 0.23);

  const signTex = makeBodosSignTex();
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.18 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.1, 10, 28), brickMat);
  ring.position.set(bayX, 4.35, 0.72); g.add(ring);
  const med = new THREE.Mesh(new THREE.CircleGeometry(0.78, 28), signMat);
  med.position.set(bayX, 4.35, 0.76); g.add(med);

  const poleX = -2.8, poleZ = 3.85, pDy = groundDy(poleX, poleZ);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.85, 12), darkMetal);
  pole.position.set(poleX, pDy + 1.92, poleZ); pole.castShadow = true; g.add(pole);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.05, 8, 32), darkMetal);
  hoop.position.set(poleX, pDy + 4.85, poleZ); hoop.castShadow = true; g.add(hoop);
  box(0.55, 0.24, 0.24, darkMetal, poleX, pDy + 3.72, poleZ);
  const discBody = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.14, 32), woodTrim);
  discBody.rotation.x = Math.PI / 2; discBody.position.set(poleX, pDy + 4.85, poleZ); discBody.castShadow = true; g.add(discBody);
  const faceFront = new THREE.Mesh(new THREE.CircleGeometry(1.06, 32), signMat);
  faceFront.position.set(poleX, pDy + 4.85, poleZ + 0.08); g.add(faceFront);
  const faceBack = new THREE.Mesh(new THREE.CircleGeometry(1.06, 32), signMat);
  faceBack.position.set(poleX, pDy + 4.85, poleZ - 0.08); faceBack.rotation.y = Math.PI; g.add(faceBack);

  box(8.8, 0.16, 4.6, concreteMat, 0.0, 0.06, 2.55);
  box(4.6, 0.85, 0.36, brickMat, -2.1, groundDy(-2.1, 4.7) + 0.42, 4.7);
  box(0.36, 0.85, 4.4, brickMat, -4.3, groundDy(-4.3, 2.6) + 0.42, 2.6);

  const colliders = [];
  const segments = [];
  // Pole sign collider + brick patio wall segment colliders
  const [pwx, pwz] = toWorld(poleX, poleZ);
  colliders.push({ x: pwx, z: pwz, r: 0.35 });
  const [bw0x, bw0z] = toWorld(-4.4, 4.7), [bw1x, bw1z] = toWorld(0.2, 4.7), [bw2x, bw2z] = toWorld(-4.3, 0.4);
  segments.push({ x0: bw0x, z0: bw0z, x1: bw1x, z1: bw1z, r: 0.28 });
  segments.push({ x0: bw0x, z0: bw0z, x1: bw2x, z1: bw2z, r: 0.28 });

  const tables = [[-1.3, 2.9, true], [1.4, 3.2, false], [-2.8, 1.9, false]];
  for (const [tx, tz, hasUmbrella] of tables) {
    const ty = Math.max(0.08, groundDy(tx, tz));
    const [twx, twz] = toWorld(tx, tz);
    colliders.push({ x: twx, z: twz, r: 0.65 });
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.74, 8), darkMetal);
    leg.position.set(tx, ty + 0.37, tz); g.add(leg);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 16), darkMetal);
    top.position.set(tx, ty + 0.74, tz); top.castShadow = true; g.add(top);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + 0.4, cx = tx + Math.cos(a) * 0.82, cz = tz + Math.sin(a) * 0.82;
      const cy = Math.max(0.08, groundDy(cx, cz));
      box(0.42, 0.05, 0.42, darkMetal, cx, cy + 0.40, cz);
      box(0.42, 0.44, 0.05, darkMetal, cx + Math.cos(a) * 0.2, cy + 0.64, cz + Math.sin(a) * 0.2);
    }
    if (hasUmbrella) {
      const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.45, 8), darkMetal);
      uPole.position.set(tx, ty + 1.37, tz); g.add(uPole);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.58, 8, 1, true), umbrellaMat);
      canopy.position.set(tx, ty + 2.44, tz); canopy.castShadow = true; g.add(canopy);
    }
  }
  return { group: g, glassMats: [glassMat], signMats: [signMat], colliders, segments };
}

function makeBodosSignTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#c7722d'); grad.addColorStop(0.5, '#d68339'); grad.addColorStop(1, '#b86222');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(72,34,12,.25)'; g.lineWidth = 3;
  for (let y = 40; y < 512; y += 54) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.strokeStyle = '#33241a'; g.lineWidth = 18;
  g.beginPath(); g.arc(256, 256, 244, 0, Math.PI * 2); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 108px "Trebuchet MS", "Arial Black", sans-serif';
  g.fillStyle = 'rgba(42,22,10,.45)';
  g.fillText("Bodo's", 262, 198); g.fillText("Bagels", 262, 314);
  g.fillStyle = '#f8f5ec';
  g.fillText("Bodo's", 256, 192); g.fillText("Bagels", 256, 308);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Procedural chalkboard/menu texture for sidewalk A-frame boards
function makeChalkboardTex(title, lines, bg = '#1b1f22', border = '#d4af56', accent = '#f2deb0') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 384);
  g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(12, 12, 232, 360);
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.strokeRect(22, 22, 212, 340);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = accent; g.font = '700 28px Georgia, serif';
  g.fillText(title, 128, 66, 196);
  g.fillStyle = border; g.fillRect(54, 92, 148, 3);
  g.fillStyle = '#f0eee8'; g.font = '600 18px sans-serif';
  lines.forEach((ln, i) => g.fillText(ln, 128, 134 + i * 44, 196));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Faithful 3D Trinity Irish Pub ("Trin", 1505 University Ave)
function buildTrinityPub(fx, fz, nx, nz, terrain) {
  const g = new THREE.Group(); g.name = 'trinity-irish-pub';
  const y0 = terrain.heightAt(fx, fz);
  const { rotY, toWorld, groundDy } = makeHeroTransform(fx, fz, nx, nz, y0, terrain);
  g.position.set(fx, y0, fz);
  g.rotation.y = rotY;

  const creamMat = new THREE.MeshStandardMaterial({ color: 0xeee9dc, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.45, metalness: 0.68 });
  const meshRailMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x18222b, roughness: 0.16, metalness: 0.45, emissive: 0xffbd6b, emissiveIntensity: 0.28 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.9, emissive: 0x996528, emissiveIntensity: 0.30 });
  const umbMat = new THREE.MeshStandardMaterial({ color: 0x1b2b4a, roughness: 0.78, side: THREE.DoubleSide });

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };

  box(6.4, 3.65, 0.24, creamMat, 0, 1.82, 0.12);
  box(4.6, 2.35, 0.22, interiorMat, 0.3, 1.18, 0.16);
  box(5.4, 0.68, 0.16, steelMat, 0.15, 2.95, 0.24);
  for (let k = -2; k <= 2; k++) box(0.86, 0.48, 0.18, glassMat, 0.15 + k * 1.02, 2.95, 0.26);
  for (const side of [-1, 1]) {
    const door = new THREE.Group();
    door.position.set(0.3 + side * 2.15, 1.18, 0.28);
    door.rotation.y = side * -1.15;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.28, 0.08), steelMat); fr.position.x = -side * 0.46; door.add(fr);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.02, 0.10), glassMat); gl.position.x = -side * 0.46; door.add(gl);
    g.add(door);
  }

  // 2nd-story cantilevered black steel balcony
  box(6.8, 0.24, 2.35, steelMat, 0, 3.72, 1.18);
  for (const sx of [-2.8, 0, 2.8]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.9), steelMat);
    strut.position.set(sx, 3.35, 0.85); strut.rotation.x = 0.42; g.add(strut);
  }
  box(6.8, 0.08, 0.08, steelMat, 0, 4.82, 2.32);
  box(0.08, 0.08, 2.35, steelMat, -3.36, 4.82, 1.18);
  box(0.08, 0.08, 2.35, steelMat, 3.36, 4.82, 1.18);
  for (let k = -3; k <= 3; k++) box(0.07, 1.05, 0.07, steelMat, k * 1.12, 4.3, 2.32);
  const frontMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.7, 0.96), meshRailMat);
  frontMesh.position.set(0, 4.3, 2.30); g.add(frontMesh);
  for (const cx of [-1.6, 1.2]) {
    box(0.46, 0.46, 0.46, steelMat, cx, 4.05, 1.35);
    box(0.46, 0.56, 0.06, steelMat, cx, 4.48, 1.14);
  }

  const signTex = makeTrinitySignTex();
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.20 });
  const sx = -1.75, sy = 2.92, sz = 1.95;
  for (const hz of [-0.36, 0.36]) box(0.04, 0.42, 0.04, steelMat, sx, sy + 0.62, sz + hz);
  const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.98, 1.04), [signMat, signMat, steelMat, steelMat, steelMat, steelMat]);
  signBox.position.set(sx, sy, sz); signBox.castShadow = true; g.add(signBox);

  // Black wrought-iron fenced sidewalk patio (ground-snapped) + colliders
  const pW = 6.2, pZ = 3.35, fDy = groundDy(0, pZ);
  box(pW, 0.06, 0.06, steelMat, 0, fDy + 0.94, pZ);
  box(pW, 0.04, 0.04, steelMat, 0, fDy + 0.16, pZ);
  for (let k = -3; k <= 3; k++) {
    const px = k * 1.02;
    box(0.06, 0.96, 0.06, steelMat, px, groundDy(px, pZ) + 0.48, pZ);
  }
  for (const side of [-1, 1]) {
    const sx2 = side * pW / 2;
    box(0.06, 0.06, 2.6, steelMat, sx2, groundDy(sx2, 2.05) + 0.94, 2.05);
    box(0.06, 0.96, 0.06, steelMat, sx2, groundDy(sx2, 0.78) + 0.48, 0.78);
  }

  const colliders = [];
  const segments = [];
  const [f0x, f0z] = toWorld(-pW / 2, pZ), [f1x, f1z] = toWorld(pW / 2, pZ);
  const [flx, flz] = toWorld(-pW / 2, 0.75), [frx, frz] = toWorld(pW / 2, 0.75);
  segments.push({ x0: f0x, z0: f0z, x1: f1x, z1: f1z, r: 0.16 });
  segments.push({ x0: flx, z0: flz, x1: f0x, z1: f0z, r: 0.16 });
  segments.push({ x0: frx, z0: frz, x1: f1x, z1: f1z, r: 0.16 });

  for (const [tx, tz, hasUmb] of [[-1.6, 2.25, true], [0.5, 2.25, false], [2.2, 2.25, false]]) {
    const ty = groundDy(tx, tz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.74, 8), steelMat); leg.position.set(tx, ty + 0.37, tz); g.add(leg);
    box(0.86, 0.04, 0.86, steelMat, tx, ty + 0.76, tz);
    for (const cx of [-0.62, 0.62]) {
      const cy = groundDy(tx + cx, tz);
      box(0.4, 0.04, 0.4, steelMat, tx + cx, cy + 0.44, tz);
      box(0.05, 0.44, 0.4, steelMat, tx + cx * 1.25, cy + 0.66, tz);
    }
    if (hasUmb) {
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.35, 8), steelMat); up.position.set(tx, ty + 1.32, tz); g.add(up);
      const uc = new THREE.Mesh(new THREE.ConeGeometry(1.32, 0.48, 8, 1, true), umbMat); uc.position.set(tx, ty + 2.38, tz); uc.castShadow = true; g.add(uc);
    }
  }

  // Chalkboard A-frame with crisp procedural menu texture
  const afX = -3.55, afZ = 2.80, afDy = groundDy(afX, afZ);
  const chalkMat = new THREE.MeshStandardMaterial({
    map: makeChalkboardTex('TRINITY', ['IRISH PUB & GRILL', 'FISH & CHIPS', 'CRAFT DRAFTS', 'ROOFTOP PATIO', 'OPEN LATE'], '#181c20', '#d4af56', '#f2deb0'),
    roughness: 0.85
  });
  const afMats = [steelMat, steelMat, steelMat, steelMat, chalkMat, chalkMat];
  const af1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.04), afMats); af1.position.set(afX, afDy + 0.44, afZ - 0.15); af1.rotation.x = -0.18; g.add(af1);
  const af2 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.04), afMats); af2.position.set(afX, afDy + 0.44, afZ + 0.15); af2.rotation.x = 0.18; g.add(af2);
  const [awx, awz] = toWorld(afX, afZ);
  colliders.push({ x: awx, z: awz, r: 0.42 });

  return { group: g, glassMats: [glassMat, interiorMat], signMats: [signMat], colliders, segments };
}

function makeTrinitySignTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#151b26'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#d4af56'; g.lineWidth = 8; g.strokeRect(10, 10, 236, 236);
  g.fillStyle = '#d9b45c';
  g.beginPath(); g.arc(128, 82, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#151b26'; g.beginPath(); g.arc(128, 82, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d9b45c'; g.fillRect(122, 46, 12, 72); g.fillRect(92, 76, 72, 12);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f2deb0'; g.font = '700 38px Georgia, serif';
  g.fillText('TRINITY', 128, 158);
  g.fillStyle = '#d4af56'; g.font = '600 16px monospace';
  g.fillText('★ ON THE CORNER ★', 128, 198);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Faithful 3D The Virginian (1521 University Ave)
function buildTheVirginian(fx, fz, nx, nz, terrain) {
  const g = new THREE.Group(); g.name = 'the-virginian';
  const y0 = terrain.heightAt(fx, fz);
  const { rotY, toWorld, groundDy } = makeHeroTransform(fx, fz, nx, nz, y0, terrain);
  g.position.set(fx, y0, fz);
  g.rotation.y = rotY;

  const whiteBrick = new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.88 });
  const royalBlue = new THREE.MeshStandardMaterial({ color: 0x1e3c96, roughness: 0.78, side: THREE.DoubleSide });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.5, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1d2934, roughness: 0.16, metalness: 0.42, emissive: 0xffbd6b, emissiveIntensity: 0.28 });

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };

  box(6.0, 4.4, 0.24, whiteBrick, 0, 2.2, 0.12);
  box(6.2, 0.28, 0.36, whiteBrick, 0, 4.35, 0.18);
  box(1.35, 2.35, 0.26, darkMetal, -1.85, 1.18, 0.18);
  box(1.05, 2.0, 0.28, glassMat, -1.85, 1.24, 0.19);
  box(3.3, 0.68, 0.26, whiteBrick, 0.85, 0.34, 0.18);
  box(3.25, 1.82, 0.22, darkMetal, 0.85, 1.56, 0.18);
  box(3.0, 1.62, 0.24, glassMat, 0.85, 1.56, 0.19);
  for (const mx of [0.1, 1.6]) box(0.08, 1.68, 0.26, whiteBrick, mx, 1.56, 0.20);

  const aw = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.08, 1.65), royalBlue);
  aw.position.set(0, 3.05, 0.88); aw.rotation.x = 0.42; aw.castShadow = true; g.add(aw);
  const val = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.26, 0.05), royalBlue);
  val.position.set(0, 2.58, 1.62); g.add(val);

  const vTex = makeVirginianSignTex();
  const vMat = new THREE.MeshStandardMaterial({ map: vTex, roughness: 0.42, emissiveMap: vTex, emissive: 0xffffff, emissiveIntensity: 0.20 });
  box(0.06, 0.06, 1.35, darkMetal, 0.2, 4.78, 0.72);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.96, 1.18), [vMat, vMat, darkMetal, darkMetal, darkMetal, darkMetal]);
  sign.position.set(0.2, 4.22, 0.92); sign.castShadow = true; g.add(sign);

  // Navy A-frame sidewalk menu board with crisp procedural menu texture & collider
  const afX = 0.9, afZ = 2.0, afDy = groundDy(afX, afZ);
  const menuMat = new THREE.MeshStandardMaterial({
    map: makeChalkboardTex('THE VIRGINIAN', ['EST. 1923', 'MAC & CHEESE', 'CRAB CAKE SANDWICH', 'BRUNCH DAILY', '1521 UNIV AVE'], '#192f6b', '#ffffff', '#dbe6ff'),
    roughness: 0.82
  });
  const afMats = [royalBlue, royalBlue, royalBlue, royalBlue, menuMat, menuMat];
  const af1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.94, 0.04), afMats); af1.position.set(afX, afDy + 0.47, afZ - 0.15); af1.rotation.x = -0.18; g.add(af1);
  const af2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.94, 0.04), afMats); af2.position.set(afX, afDy + 0.47, afZ + 0.15); af2.rotation.x = 0.18; g.add(af2);

  const [awx, awz] = toWorld(afX, afZ);
  const colliders = [{ x: awx, z: awz, r: 0.44 }];
  const [f0x, f0z] = toWorld(-3.0, 0.24), [f1x, f1z] = toWorld(3.0, 0.24);
  const segments = [{ x0: f0x, z0: f0z, x1: f1x, z1: f1z, r: 0.2 }];

  return { group: g, glassMats: [glassMat], signMats: [vMat], colliders, segments };
}

function makeVirginianSignTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 224;
  const g = c.getContext('2d');
  g.fillStyle = '#1e3c96'; g.fillRect(0, 0, 256, 224);
  g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(10, 10, 236, 204);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = 'italic 700 28px Georgia, serif';
  g.fillText('The', 128, 52);
  g.font = '700 40px Georgia, serif';
  g.fillText('VIRGINIAN', 128, 104);
  g.font = '600 18px sans-serif';
  g.fillText('RESTAURANT', 128, 146);
  g.fillStyle = '#dbe6ff'; g.font = 'italic 15px Georgia, serif';
  g.fillText('Established 1923', 128, 180);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
