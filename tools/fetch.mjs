// Downloads the raw map data the baker needs: OpenStreetMap (Overpass API) + AWS Terrarium elevation tiles.
// Writes raw/uva-map-data.json in the same shape the browser snippet produced.
//
//   node tools/fetch.mjs            (needs normal internet access; Node 18+)
//
// Change BBOX to grow the map (e.g. east to the Downtown Mall: E = -78.475).

import fs from 'node:fs';
import { PNG } from 'pngjs';

const BBOX = [38.0230, -78.5340, 38.0570, -78.4900]; // S, W, N, E
const [S, W, N, E] = BBOX;

const query = `[out:json][timeout:240][bbox:${S},${W},${N},${E}];
(
 way["building"]; way["building:part"]; relation["building"]; relation["building:part"];
 way["highway"]; way["railway"]; way["area:highway"];
 way["landuse"]; way["leisure"]; way["natural"]; way["amenity"]; way["man_made"]; way["historic"]; way["tourism"];
 relation["landuse"]; relation["leisure"]; relation["natural"]; relation["amenity"];
 way["barrier"];
 node["natural"="tree"];
 node["highway"~"street_lamp|traffic_signals|bus_stop|crossing|stop"];
 node["amenity"]; node["historic"]; node["tourism"]; node["shop"]; node["leisure"]; node["man_made"]; node["artwork_type"];
 node["public_transport"];
);
out geom;`;

const keep = /^(name|alt_name|old_name|short_name|official_name|building|building:part|building:levels|building:min_level|height|min_height|roof:shape|roof:height|roof:levels|roof:colour|roof:material|roof:direction|roof:orientation|building:colour|building:material|colour|material|amenity|highway|railway|service|footway|lanes|width|surface|oneway|bridge|tunnel|layer|level|landuse|leisure|natural|sport|barrier|man_made|historic|tourism|shop|cuisine|area|area:highway|denotation|leaf_type|leaf_cycle|genus|species|artwork_type|artist_name|start_date|architect|operator|addr:street|addr:housenumber|university|religion|denomination|website|public_transport|bus|route_ref|ref|crossing|tower:type|capacity|parking|location|covered|wall|access|water|place|entrance|steps|incline|step_count|handrail|ramp|lit|description|inscription|memorial|heritage|wikipedia)$/;
const r6 = x => Math.round(x * 1e6) / 1e6;
const tg = t => { const o = {}; for (const k in (t || {})) if (keep.test(k)) o[k] = t[k]; return o; };

console.log('Overpass…');
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: 'data=' + encodeURIComponent(query),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'uva-simulator-bake/1' }
});
if (!res.ok) throw new Error('Overpass ' + res.status);
const j = await res.json();
const osm = { bbox: BBOX, ts: j.osm3s.timestamp_osm_base, n: [], w: [], r: [] };
for (const e of j.elements) {
  if (e.type === 'node') osm.n.push([r6(e.lat), r6(e.lon), tg(e.tags)]);
  else if (e.type === 'way' && e.geometry) osm.w.push([e.id, tg(e.tags), e.geometry.flatMap(p => [r6(p.lat), r6(p.lon)])]);
  else if (e.type === 'relation') osm.r.push([e.id, tg(e.tags), (e.members || []).filter(m => m.geometry).map(m => [m.role, m.geometry.flatMap(p => p ? [r6(p.lat), r6(p.lon)] : [])])]);
}
console.log(`  ${osm.n.length} nodes, ${osm.w.length} ways, ${osm.r.length} relations`);

console.log('Terrain tiles…');
const z = 15, n = 2 ** z;
const lx = lon => Math.floor((lon + 180) / 360 * n);
const ly = lat => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
const x0 = lx(W), x1 = lx(E), y0 = ly(N), y1 = ly(S), tw = x1 - x0 + 1, th = y1 - y0 + 1;
const H = new Int16Array(tw * 256 * th * 256);
for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
  const buf = Buffer.from(await (await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`)).arrayBuffer());
  const png = PNG.sync.read(buf), d = png.data, ox = (tx - x0) * 256, oy = (ty - y0) * 256, W2 = tw * 256;
  for (let p = 0; p < 65536; p++) H[(oy + (p >> 8)) * W2 + ox + (p & 255)] = Math.round(((d[p * 4] * 256 + d[p * 4 + 1] + d[p * 4 + 2] / 256) - 32768) * 10);
}
const terrain = { z, x0, y0, tw, th, enc: 'int16le-decimeters', b64: Buffer.from(H.buffer).toString('base64') };
fs.mkdirSync('raw', { recursive: true });
fs.writeFileSync('raw/uva-map-data.json', JSON.stringify({ osm, terrain }));
console.log('Wrote raw/uva-map-data.json.');

console.log('Overpass (walk graph with node IDs)…');
const walkQuery = `[out:json][timeout:240][bbox:${S},${W},${N},${E}];
(
  way["highway"~"^(footway|path|pedestrian|steps|living_street|residential|service|unclassified|tertiary|tertiary_link|secondary|secondary_link|primary|primary_link|cycleway|track|corridor)$"];
  node["entrance"]; node["door"]; node["highway"="crossing"]; node["crossing"]; node["highway"="traffic_signals"];
);
out body; >; out skel qt;`;
const walkRes = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: 'data=' + encodeURIComponent(walkQuery),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'uva-simulator-bake/1' }
});
if (!walkRes.ok) throw new Error('Overpass walk ' + walkRes.status);
const walkJson = await walkRes.json();
const walkKeep = /^(highway|footway|sidewalk|crossing|crossing:signals|steps|step_count|incline|surface|access|foot|bicycle|indoor|level|tunnel|bridge|layer|name|ramp|wheelchair|area|entrance|door)$/;
const wtg = t => { const o = {}; for (const k in (t || {})) if (walkKeep.test(k)) o[k] = t[k]; return o; };
const walkRaw = { bbox: BBOX, ts: walkJson.osm3s?.timestamp_osm_base || '', nodes: [], ways: [] };
for (const e of walkJson.elements || []) {
  if (e.type === 'node') {
    const tags = wtg(e.tags);
    const hasTags = Object.keys(tags).length > 0;
    walkRaw.nodes.push(hasTags ? [e.id, r6(e.lat), r6(e.lon), tags] : [e.id, r6(e.lat), r6(e.lon)]);
  } else if (e.type === 'way' && e.nodes) {
    walkRaw.ways.push([e.id, e.nodes, wtg(e.tags)]);
  }
}
fs.writeFileSync('raw/uva-walk.json', JSON.stringify(walkRaw));
console.log(`Wrote raw/uva-walk.json (${walkRaw.nodes.length} nodes, ${walkRaw.ways.length} ways). Next: npm run bake`);
