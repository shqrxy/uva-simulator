# UVA Simulator

UVA at 1:1 in the browser. Explore the Grounds in a detailed 3D fan project built from OpenStreetMap and elevation data. Not affiliated with the University of Virginia.

```bash
npm install
npm run bake   # raw/uva-map-data.json -> data/
npm run dev    # local development server
```

If the raw map snapshot is absent, run `npm run fetch` when internet access is available. Controls: WASD to move or steer, Shift to run/boost, Space to jump or rise in flight, X to descend, E for the travel garage, Q to explore nearby places, M for the map, J for the Field Book, and hold R to return to the Lawn. The Field Book stores visits and personal bests in this browser.

The Corner has OSM-sourced shop, restaurant, cafe and service names, with procedural storefront signs and map/Field Book waypoints. Ground grades come from the baked 5 m elevation grid; building foundations meet the grade while floors remain level.

Map data © OpenStreetMap contributors (ODbL). Elevation uses AWS Terrain Tiles derived from USGS 3DEP data (public domain). See `AGENTS.md`, `PROGRESS.md`, `docs/BUILD_PROMPT.md` and `docs/HANDOFF.md` for project details and build notes.
