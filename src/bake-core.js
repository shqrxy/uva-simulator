// Shared baker: raw OSM + Terrarium mosaic -> { world, terrain } for the game.
// Used by tools/bake.mjs (Node) and by the in-browser loader when someone drops uva-map-data.json on the page.
function b64ToBytes(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function bytesToB64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }

export function bake(raw) {
const osm = raw.osm, T = raw.terrain;
  // ---------- origin: the Rotunda ----------
  let lat0 = 38.03566, lon0 = -78.50345;
  for (const w of osm.w) {
    if (w[1].building && /^the rotunda$|^rotunda$/i.test(w[1].name || '')) {
      const g = w[2]; let la = 0, lo = 0, n = g.length / 2;
      for (let i = 0; i < g.length; i += 2) { la += g[i]; lo += g[i + 1]; }
      lat0 = la / n; lon0 = lo / n; break;
    }
  }
  const kx = Math.cos(lat0 * Math.PI / 180) * 111320, kz = 110574;
  const P = (lat, lon) => [(lon - lon0) * kx, (lat0 - lat) * kz];
  const D = v => Math.round(v * 10); // decimeters
  const ring = g => { const o = []; for (let i = 0; i < g.length; i += 2) { const [x, z] = P(g[i], g[i + 1]); o.push(D(x), D(z)); } return o; };

  // ---------- terrain ----------
  const bin = b64ToBytes(T.b64);
  const H = new Int16Array(bin.buffer, bin.byteOffset, bin.length / 2);
  const W2 = T.tw * 256, H2 = T.th * 256, n2 = 2 ** T.z;
  function elev(lat, lon) {
    const fx = ((lon + 180) / 360 * n2 - T.x0) * 256 - 0.5;
    const r = lat * Math.PI / 180;
    const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n2 - T.y0) * 256 - 0.5;
    const ix = Math.max(0, Math.min(W2 - 2, Math.floor(fx))), iy = Math.max(0, Math.min(H2 - 2, Math.floor(fy)));
    const ax = Math.min(1, Math.max(0, fx - ix)), ay = Math.min(1, Math.max(0, fy - iy));
    const h = (i, j) => H[j * W2 + i] / 10;
    return (h(ix, iy) * (1 - ax) + h(ix + 1, iy) * ax) * (1 - ay) + (h(ix, iy + 1) * (1 - ax) + h(ix + 1, iy + 1) * ax) * ay;
  }
  const [S, Wb, N, E] = osm.bbox;
  const STEP = 5;
  const x0 = Math.ceil(P(0, Wb)[0] / STEP) * STEP + STEP, x1 = Math.floor(P(0, E)[0] / STEP) * STEP - STEP;
  const z0 = Math.ceil(P(N, 0)[1] / STEP) * STEP + STEP, z1 = Math.floor(P(S, 0)[1] / STEP) * STEP - STEP;
  const gw = (x1 - x0) / STEP + 1, gh = (z1 - z0) / STEP + 1;
  const G = new Int16Array(gw * gh);
  let hmin = 1e9;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = x0 + i * STEP, z = z0 + j * STEP;
    const h = elev(lat0 - z / kz, lon0 + x / kx);
    G[j * gw + i] = Math.round(h * 10); hmin = Math.min(hmin, h);
  }
  // light 3x3 smoothing to remove Terrarium stair-steps
  const G2 = new Int16Array(G.length);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    let s = 0, c = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= gw || b >= gh) continue;
      const wgt = (di === 0 && dj === 0) ? 4 : (di === 0 || dj === 0) ? 2 : 1;
      s += G[b * gw + a] * wgt; c += wgt;
    }
    G2[j * gw + i] = Math.round(s / c);
  }
  const originElev = elev(lat0, lon0);
  const terrainOut = {
    x0, z0, w: gw, h: gh, step: STEP, unit: 'decimeters', originElev: Math.round(originElev * 10) / 10,
    b64: bytesToB64(new Uint8Array(G2.buffer))
  };

  // ---------- helpers ----------
  function joinRings(parts) { // join open ways into closed rings
    const rings = []; let open = parts.map(p => p.slice());
    while (open.length) {
      let cur = open.shift(); let changed = true;
      while (changed && !(cur[0] === cur[cur.length - 2] && cur[1] === cur[cur.length - 1])) {
        changed = false;
        for (let k = 0; k < open.length; k++) {
          const o = open[k], ex = cur[cur.length - 2], ez = cur[cur.length - 1];
          const rev = a => { const r = []; for (let i = a.length - 2; i >= 0; i -= 2) r.push(a[i], a[i + 1]); return r; };
          if (o[0] === ex && o[1] === ez) { cur = cur.concat(o.slice(2)); }
          else if (o[o.length - 2] === ex && o[o.length - 1] === ez) { cur = cur.concat(rev(o).slice(2)); }
          else continue;
          open.splice(k, 1); changed = true; break;
        }
      }
      if (cur.length >= 8) rings.push(cur);
    }
    return rings;
  }
  const closed = g => g.length >= 8 && g[0] === g[g.length - 2] && g[1] === g[g.length - 1];
  const strip = r => closed(r) ? r.slice(0, -2) : r; // drop repeated last point
  function area(r) { let a = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return a / 200; } // m^2 (decimeters^2 /100 /2)
  function centroid(r) { let x = 0, z = 0, n = r.length / 2; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return [x / n / 10, z / n / 10]; }
  function inside(px, pz, r) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i] / 10, zi = r[i + 1] / 10, xj = r[j] / 10, zj = r[j + 1] / 10; if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) c = !c; } return c; }
  const num = v => { if (v == null) return undefined; const m = String(v).match(/-?[\d.]+/); if (!m) return undefined; let n = parseFloat(m[0]); if (/ft|'/.test(v)) n *= 0.3048; return isFinite(n) ? Math.round(n * 10) / 10 : undefined; };
  const pick = (t, keys) => { const o = {}; for (const [k, nk] of keys) if (t[k] != null) o[nk] = t[k]; return o; };

  // ---------- buildings ----------
  const buildings = [], parts = [];
  function addBuilding(tags, outer, holes, isPart, osmRef) {
    const p = strip(outer); if (p.length < 6) return;
    const b = {
      p, osm: osmRef, ...(holes && holes.length ? { holes: holes.map(strip) } : {}),
      ...pick(tags, [['name', 'n'], ['roof:shape', 'roof'], ['roof:colour', 'rc'], ['building:colour', 'col'], ['colour', 'col'], ['building:material', 'mat'], ['amenity', 'am'], ['addr:street', 'st']]),
      t: isPart ? (tags['building:part'] || 'part') : tags.building,
    };
    const h = num(tags.height), mh = num(tags.min_height), lv = num(tags['building:levels']), ml = num(tags['building:min_level']), rh = num(tags['roof:height']);
    if (h != null) b.h = h; if (mh != null) b.mh = mh; if (lv != null) b.lv = lv; if (ml != null) b.ml = ml; if (rh != null) b.rh = rh;
    if (tags.layer && +tags.layer < 0) return; // underground
    b.a = Math.round(Math.abs(area(p)));
    (isPart ? parts : buildings).push(b);
  }

  // ---------- everything else ----------
  const roads = [], areas = [], walls = [], rails = [], trees = [], lamps = [], benches = [], pois = [];
  const ROAD = { motorway: 'major', trunk: 'major', primary: 'major', secondary: 'major', tertiary: 'minor', unclassified: 'minor', residential: 'minor', living_street: 'minor', motorway_link: 'major', trunk_link: 'major', primary_link: 'major', secondary_link: 'major', tertiary_link: 'minor', service: 'service', track: 'service', footway: 'foot', path: 'foot', pedestrian: 'plaza', cycleway: 'foot', steps: 'steps', bridleway: 'foot' };
  const AREA = t => {
    if (t.leisure === 'pitch' || t.leisure === 'track') return t.leisure === 'track' ? 'track' : 'pitch';
    if (t.leisure === 'stadium') return null;
    if (t.amenity === 'parking' && t.parking !== 'multi-storey' && t.parking !== 'underground') return 'parking';
    if (t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'basin' || t.water) return 'water';
    if (t.natural === 'wood' || t.landuse === 'forest') return 'wood';
    if (t.leisure === 'garden') return 'garden';
    if (t.natural === 'scrub' || t.natural === 'heath') return 'scrub';
    if (t.leisure === 'park' || t.landuse === 'grass' || t.landuse === 'recreation_ground' || t.landuse === 'village_green' || t.leisure === 'common' || t.natural === 'grassland' || t.landuse === 'meadow' || t.leisure === 'golf_course' || t.landuse === 'cemetery' || t.amenity === 'grave_yard') return t.landuse === 'cemetery' || t.amenity === 'grave_yard' ? 'cemetery' : 'grass';
    if (t['area:highway'] || (t.highway === 'pedestrian' && t.area === 'yes') || t.place === 'square' || t.amenity === 'marketplace') return 'plazaArea';
    if (t.landuse === 'railway') return 'rail';
    if (t.natural === 'bare_rock' || t.natural === 'sand') return 'bare';
    if (t.landuse === 'construction') return 'construction';
    return null;
  };

  for (const [id, t, g] of osm.w) {
    const r = ring(g);
    if (t.building) { if (closed(r)) addBuilding(t, r, null, false, `way/${id}`); continue; }
    if (t['building:part']) { if (closed(r)) addBuilding(t, r, null, true, `way/${id}`); continue; }
    const ak = closed(r) ? AREA(t) : null;
    if (ak) { areas.push({ k: ak, p: strip(r), ...(t.sport ? { s: t.sport } : {}), ...(t.name ? { n: t.name } : {}) }); if (!t.highway) continue; }
    if (t.highway && ROAD[t.highway] && t.area !== 'yes') {
      let k = ROAD[t.highway];
      if (t.highway === 'footway' && t.footway === 'sidewalk') k = 'sidewalk';
      if (k === 'foot' && t.surface && /asphalt|concrete/.test(t.surface)) k = 'footc';
      if (k === 'foot' && t.surface && /brick|paving_stones|sett|cobblestone/.test(t.surface)) k = 'footb';
      const o = { k, h: t.highway, p: r };
      if (t.name) o.n = t.name;
      const w = num(t.width); if (w) o.w = w;
      if (t.lanes) o.ln = +t.lanes || undefined;
      if (t.bridge && t.bridge !== 'no') o.br = 1;
      if (t.tunnel && t.tunnel !== 'no') o.tu = 1;
      if (t.layer) o.ly = +t.layer || 0;
      if (t.oneway === 'yes') o.ow = 1;
      if (t.service) o.sv = t.service;
      roads.push(o); continue;
    }
    if (t.barrier && /wall|retaining_wall|fence|hedge|guard_rail/.test(t.barrier)) {
      walls.push({ k: t.barrier, p: r, ...(t.wall ? { w: t.wall } : {}), ...(num(t.height) ? { h: num(t.height) } : {}), ...(t.name ? { n: t.name } : {}) });
      continue;
    }
    if (t.railway && /rail|light_rail|tram/.test(t.railway) && !t.tunnel) { rails.push({ p: r, ...(t.bridge ? { br: 1 } : {}) }); continue; }
  }
  for (const [id, t, members] of osm.r) {
    const outers = joinRings(members.filter(m => m[0] !== 'inner').map(m => ring(m[1])));
    const inners = joinRings(members.filter(m => m[0] === 'inner').map(m => ring(m[1])));
    for (const o of outers) {
      if (t.building) addBuilding(t, o, inners.filter(h => inside(centroid(h)[0], centroid(h)[1], o)), false, `relation/${id}`);
      else if (t['building:part']) addBuilding(t, o, inners, true, `relation/${id}`);
      else { const ak = AREA(t); if (ak) areas.push({ k: ak, p: strip(o), holes: inners.map(strip), ...(t.name ? { n: t.name } : {}) }); }
    }
  }
  for (const [lat, lon, t] of osm.n) {
    const [x, z] = P(lat, lon); const q = [D(x), D(z)];
    if (t.natural === 'tree') { trees.push(...q, num(t.height) ? Math.round(num(t.height)) : 0); continue; }
    if (t.highway === 'street_lamp') { lamps.push(...q); continue; }
    if (t.amenity === 'bench') { benches.push(...q); continue; }
    if (t.name || t.amenity || t.tourism || t.historic || t.shop) {
      const k = t.amenity || t.tourism || t.historic || t.shop || t.leisure || t.highway || 'poi';
      if (/waste_basket|bicycle_parking|vending|post_box|drinking_water|recycling|parking_entrance|charging_station|atm|telephone|clock|waste_disposal|motorcycle_parking|fire_hydrant/.test(k) && !t.name) continue;
      pois.push({ x: q[0], z: q[1], k, ...(t.name ? { n: t.name } : {}), ...(t['addr:housenumber'] ? { addr: t['addr:housenumber'] } : {}), ...(t['addr:street'] ? { street: t['addr:street'] } : {}), ...(t.cuisine ? { cuisine: t.cuisine } : {}), ...(t.artwork_type ? { art: t.artwork_type } : {}), ...(t.highway === 'bus_stop' ? { bus: 1 } : {}) });
    }
  }

  // parts: mark buildings that have parts inside (render parts instead of the outline, Simple 3D Buildings style)
  for (const b of buildings) {
    for (const pt of parts) {
      const [cx, cz] = centroid(pt.p);
      if (inside(cx, cz, b.p)) { b.hasParts = 1; break; }
    }
  }

  const worldOut = {
    v: 1, source: '© OpenStreetMap contributors (ODbL); elevation: AWS Terrain Tiles / USGS 3DEP',
    osmTimestamp: osm.ts, origin: { lat: lat0, lon: lon0, elev: Math.round(originElev * 10) / 10 }, kx, kz,
    bounds: { x0, x1, z0, z1 },
    buildings, parts, roads, areas, walls, rails, trees, lamps, benches, pois
  };

  return { world: worldOut, terrain: terrainOut, stats: { buildings: buildings.length, parts: parts.length, roads: roads.length, areas: areas.length, walls: walls.length, trees: trees.length / 3, lat0, lon0, originElev } };
}
