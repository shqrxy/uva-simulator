# UVA SIMULATOR: Build Prompt

> **How to use this:** Paste this whole document into an AI coding agent (Claude Code or similar) at the root of an empty repo. It is long on purpose. The agent should build in the phases in §17, keep `PROGRESS.md` up to date, and stop at the end of each phase for a playtest. Anything marked **[VERIFY]** has to be checked against a primary source (UVA, OSM, official sites) before it ships. Do not invent facts.

---

## 0. Role and mission

You are a senior graphics and gameplay engineer. Build **UVA Simulator**: a free browser game that recreates the University of Virginia's Grounds (and Charlottesville around it) at **1:1 scale** in 3D. Players can walk, ride, drive and fly, go inside landmarks, collect things, play minigames tied to real UVA traditions, and share Grounds with other players online.

The reference is **GT Simulator** (https://ramblin-ten.vercel.app), a Georgia Tech game by @anikethcheluva. The meta description is: *"Georgia Tech at 1:1 in the browser. Drive the Wreck, become Buzz, fight for Nav or Willage."* Match its **feel, structure, polish and depth**. Build everything new: all code and assets are your own. Do not copy its source, art or text. Credit it as inspiration in the Credits panel.

**UVA meta description to use:**
`UVA at 1:1 in the browser. Ride with the Cavalier, run the Lawn, fight for O'Hill or Runk.`

**Non-negotiables**
1. It must load in a desktop browser with no install, and on phones. WebGL 2 is required.
2. It is real-scale and geographically accurate: OpenStreetMap footprints plus real elevation. Charlottesville is hilly, and the Lawn steps down in terraces, so terrain matters here more than it did in Atlanta.
3. Every caption, date and number shown to players is true and has a source (§14).
4. It is fast: about 1 MB of baked world data, code split by landmark, and graphics that adjust themselves.
5. Every sound is synthesized in code with WebAudio. No audio files.
6. It is a non-commercial fan project and is not affiliated with UVA. Do not use official UVA logos, including the V-sabre mark. Show "UVA" as plain type. Do not use real photos of people.

---

## 1. What the reference does (reverse-engineered)

These are the things to match, one by one.

### 1.1 Tech fingerprint
- **Static site on Vercel.** One `index.html`, a hashed `js/main-XXXX.js`, about 17 code-split chunks (`js/c-XXXX.js`, 50 KB to 700 KB each, one or more landmark districts per chunk) and a separate `three-XXXX.js` vendor chunk. All are `modulepreload`ed.
- **Baked world data:** `data/world-<hash>.v2.bin.gz` (about 480 KB) and `data/terrain-<hash>.v2.bin.gz` (about 475 KB). Both are preloaded, and the HTML carries an inline JSON manifest of their byte sizes so the loader can show real progress. They are decompressed in the browser with `DecompressionStream('gzip')` and parsed from a custom binary layout.
- **Font:** JetBrains Mono (latin subset, preloaded woff2). It is used everywhere and in some canvas text (`600 13px "RB Mono"`).
- **Engine:** three.js, using InstancedMesh heavily (about 50 uses), cascaded shadow maps, LOD, and per-building `BufferGeometry` with custom vertex attributes.
- **UI:** plain DOM with a short class prefix (`rb-panel`, `rb-btn`, `rb-menu`, `rb-toast`, `rb-hp`, `rb-map-*`, `rb-log-*`, `rb-inv-*`, `rb-gar`, `rb-modal-*`, `rb-tele`, `rb-sheet`). No UI framework. **Use the prefix `hoo-`.**
- **Multiplayer:** a separate Node server on Render. Its URL is in a `<meta name="multiplayer-server">` tag. It has a global lobby with a cap, a personal (solo) lobby, about a 20 Hz tick, binary messages, chat, parties with host migration, ride-along seats and a shared time of day.
- **Persistence:** `localStorage` for name, look, settings, garage, hotbar and logbook. It is wrapped in try/catch, because blocked storage throws.
- **Boot safety:** an inline script handles stale-cache deploys. If the main script fails to load, it reloads once from the server. If the game still hasn't started after 60 s, it says so and offers a retry.
- **Theme color:** `#001a33`. The viewport is `width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no`.

### 1.2 Loading screen ("Waking the hive")
- Full screen, deep navy radial gradient.
- Top left, tiny spaced monospace: `33.7747° N · 84.3973° W · ATLANTA`.
- Center: a large honeycomb of gold hex cells that fill in one by one as data loads. The two-line title `GT` (gold) / `SIMULATOR` (white, thick outline) sits over it.
- Dozens of small animated bees drift and orbit over everything.
- Under the title: a stage label (`POURING THE GROUND`), a large percentage (`78%`), and a progress bar made of tiny hex cells filling left to right.
- A rolling log under the bar: `OK LAYING THE COMB`, `OK BUILDING THE HIVE UI`, `OK BUILDING WELCOME`, and so on, with the latest three or four visible and the older lines fading out.
- Bottom left: three small stat chips, `● CELLS 61/78`, `● SWARM 26` and `● ATL 10:34` (the local clock).
- Bottom center: `made by @handle` in gold.
- Stage names in order: Downloading campus → Laying the comb → Building the hive UI → Building welcome → Pouring the ground → Raising the halls → Planting the quad → Raising the landmarks → Stocking Nav and Willage → Hatching the player → Waking Buzz → Polishing the Wreck → Winding the steam whistle → Hive ready.
- Fallback messages: "Still building. Phones take a little longer." · "Slow on first visit only" · "Part of the game did not arrive. Check the connection, then tap here to try again." · "Nothing arrives. Check the connection, or tap here to start again." · "…this needs WebGL 2. Try a recent Chrome, Edge, Firefox or Safari." · "Tap to go on with simpler graphics." · "Graphics set to Low. You can change this in Settings."

### 1.3 Main menu (over a live 3D flyover)
- The background is the real game world, rendered live. The camera slowly **orbits one landmark after another** (72 of them in GT).
- Top left: a tiny coordinates line with a gold dot, `33.7747° N · 84.3973° W · ATLANTA, GEORGIA`. Below it, the huge two-line title `GT` (gold) / `SIMULATOR` (white). Below that, `—— made by @handle`.
- Left panel (translucent navy, thin light border, three small dots `●○○` above its top-left corner). It lists ten items, each with a hexagonal numbered badge (the active one filled gold):
  `01 GLOBAL LOBBY` (with a live count on the right, e.g. `5 online`) · `02 PERSONAL LOBBY` · `03 START AT TECH GREEN`, subtitle *Instead of Frat Row* · `04 CUSTOMIZE` · `05 SETTINGS` · `06 HOW TO PLAY` · `07 WHAT IS NEW` · `08 CONTROLS` · `09 CREDITS` · `10 CONTRIBUTE`.
- Bottom-right "orbit card": `● ORBIT 02/72`, the landmark name in bold (e.g. *Guggenheim Building*), its precise coordinates, a one- or two-line fact joined by `·`, then a footer row with the game time `16:41 EDT`, the date `10 OCT` and the camera altitude `ALT 389 m`, plus a dotted progress strip showing time until the next landmark.
- Top-right corner: a cluster of gold hex cells as decoration.
- Bottom right: `© OpenStreetMap contributors` (a link).

### 1.4 In-game HUD (desktop)
- **Top-left "Position" panel:** `● POSITION`, then the place name in bold (*Frat Row*) and a subtitle (*39 Greek houses*). Then `TIME · EDT 16:55` beside `MODE ● WALK` (or `BUZZ`, and so on). Then the coordinates, then `ELEV 282 m · 0.0 m/s · NE`.
- Under it, a lobby pill: `● Personal lobby` or `Global lobby`.
- **Top-center compass tape:** heading ticks every 15° with cardinal letters, and a boxed numeric heading under the center (`047°`).
- **Bottom-left minimap:** a hexagon showing a top-down mini version of the map with the player arrow. Under it, `M MAP 280 m` (the zoom radius).
- **Bottom-center hotbar:** slots `1` to `0`. Each slot is a hexagon-cornered square with a line icon (walker, bike, bee, car, trike), and the active one has a gold outline and a dot under it. To the right sit `E · GARAGE 5/17` and `J LOG`. The current mode's name floats above the hotbar (`BUZZ`).
- **Key-hint strip** along the bottom edge. It changes with the mode: `WASD move · Shift run · Space jump · Q use · C chat · E garage · M map`. For Buzz it shows `WASD fly · Space up · X down · Shift fast · C chat · 1 walk · F sting · G swarm`.
- **World-space waypoint chips:** for example `Stinger stop · Techwood … 116 m` with a hex marker, or `Mini 500 228 m`.
- **Toasts** for timed campus events, e.g. `● Steam whistle · 4:55 PM`.
- A `CLICK TO LOOK AROUND` prompt when the pointer isn't locked.
- **Prompts at doors, cars, games and signs:** a gold button, or a `Q` key hint.

### 1.5 Systems inventory
- **Movement modes:** Walk (run, jump, stamina), Rocket bike (boost), Buzz the mascot (free flight, `F` sting, `G` swarm, sparkle and hex particles, perches on things), the Ramblin' Wreck (1930 Ford Model A, drift, horn, "back to its garage"), Trike (stand up for speed for 1.5 s at most, bell), passenger seats in other players' cars.
- **Garage / inventory:** 17 slots in three groups (TRANSPORT 6, SCC TEAM CARS 7, YJSP ROCKETS 4). Locked items show a padlock and tell you where to collect them ("Collect it at the GT Police lot, 10th Street and Hemphill Avenue, first."). Drag items onto the hotbar, or hover one and press a number. Right-click clears a slot. Hint text: *"Drag onto the hotbar, or click to pick up and click to place. Hover and press 1-0 to assign; right-click clears."*
- **Other ways to get around:** campus buses with every real stop and route (Gold/Clough/Stinger), MARTA trains (*"Real trains come every 5 to 6 minutes here, in the game every 2"*), a streetcar, a Cessna 172 at a flying-club hangar, and as a later update the airport (reached only by MARTA, with real flights from live data when it is available).
- **Liquid-fuel rockets:** launch, burn, steer, parachute, a hard-landing message, refuel where they land.
- **Interiors ("GO INSIDE"):** 8 key buildings you can enter.
- **Minigames:** about 20, each with a medal, a best result and a solo or party mode (§7).
- **Logbook (J):** `RECORD / Logbook 2/83`, grouped as COLLECT, GAMES, TRADITIONS, GO INSIDE and CAMPUS LANDMARKS (Visited n/26). Every row has a `MAP` button that sets a waypoint.
- **Tech Scan (Tab or T):** labels the names of buildings in view.
- **Full map (M):** a flat stylized map in navy, sand and gold (§9).
- **Campus life:** traffic on the streets and highways, students walking the paths, a day/night cycle, lit signs at night, ambient sound.
- **Traffic stops:** "A patrol car may wave you to the side of a campus street when you drive far too fast. It costs nothing but a few seconds."
- **Gentle copy everywhere:** short, factual, warm, never shouty. See §15.

---

## 2. UVA identity

| Item | GT original | UVA version |
|---|---|---|
| Title | `GT` / `SIMULATOR` | `UVA` / `SIMULATOR` ("UVA" in orange) |
| Repo / slug | `ramblin` | `wahoowa` |
| Anchor coords | 33.7747° N · 84.3973° W · ATLANTA | **38.0356° N · 78.5034° W · CHARLOTTESVILLE** (the Rotunda) **[VERIFY to 4 dp]** |
| Theme | Tech Navy, Tech Gold, Buzz Gold | **UVA Navy `#232D4B`, UVA Orange `#E57200`, Rotunda White `#F7F5EF`, Jefferson Brick `#9A4A32`** **[VERIFY the brand hex values against UVA's brand site]** |
| Background navy | `#001a33` | `#141B2E` (a deeper UVA navy). Set `theme-color` to it. |
| Motif | Hexagons / honeycomb / bees | **Serpentine brick and the Rotunda circle.** Badges are circles (the oculus) and progress is bricks laid in a serpentine wall. Hexagons should appear nowhere. |
| Swarm critters | Bees | **Tiny stylized wahoos** (the fish, in orange and navy) that drift and school. |
| Clock chip | `ATL 10:34` | `CVILLE 10:34` |
| Default spawn | Frat Row ("Start at Tech Green instead") | **Rugby Road by the Mad Bowl** ("START ON THE LAWN, *instead of Rugby Road*") |
| Game date | 10 October, EDT | **A Saturday in late October, EDT** (football weekend, fall color). Pick the date and show it as `24 OCT`. **[VERIFY that it is a Saturday]** |
| Timed toast | Steam whistle · 4:55 PM | **A real recurring campus sound.** Research the UVA Chapel bell or the University carillon schedule and use whichever is true. **[VERIFY]** If none is reliable, use a sunset toast instead. |

**Fonts:** JetBrains Mono (OFL) for all UI and HUD. Optionally, add one OFL serif (e.g. Libre Caslon Text) used only in the title lockup and on carved building names, to echo the Jeffersonian lettering. Self-host the woff2 files and preload them.

**Voice:** use American spelling, and use it consistently.

---

## 3. Tech stack and architecture

- **Build:** Vite, or esbuild with a small script. ES modules, hashed filenames, manual chunks: `three` as vendor, then one chunk per district or landmark group (Lawn & Range, Central Grounds north, McCormick/Alderman dorms, Corner & Rugby, North Grounds, Emmet-Ivy, UVA Health, Downtown Mall, …). Lazy-load interior and minigame modules when the player first needs them.
- **Language:** TypeScript (strict). There is no UI framework; DOM panels are built by small functions.
- **Renderer:** three.js (pinned version), WebGL 2 only. Use ACES tone mapping, sRGB output and a physically based sky (preetham or a custom gradient) with sun position computed from the game clock and real latitude.
- **Shadows:** cascaded shadow maps with 3 cascades near the player. Modes: FULL / SIMPLE (one cascade, softer, near the player only) / OFF.
- **Geometry strategy:**
  - **Generic buildings:** extrude OSM footprints to `height` → `building:levels × 3.2 m` → a default per building type. Add roof shapes (`roof:shape`: flat, gabled, hipped, pyramidal, dome). Brick, stucco, glass and concrete get procedural materials, with window grids from a shader (by level count) and a lit-window ratio at night. Merge per tile, and pack per-vertex attributes (color, window params, look id) into Float32/Uint8 attributes as GT does.
  - **Landmarks:** hand-built procedural code, one module each (Rotunda, Pavilions I–X, colonnades, Ranges, serpentine walls, and so on; full list in §5). Build them from real dimensions, with carved names as canvas-texture text.
  - **Trees, lamps, benches, bike racks, bollards:** InstancedMesh with 2–3 LODs. Use OSM `natural=tree` where present; otherwise scatter by landuse density with a seeded RNG. The trees are mostly deciduous (oaks, maples, tulip poplars), so give them fall color for the October date, plus magnolias and boxwood near the Lawn.
  - **Terrain:** a heightfield from the baked terrain tile. Roads, paths and building pads are flattened into the terrain at bake time. Add stairs and ramps where the Lawn terraces drop.
- **World data bake (offline Node scripts in `/tools`):**
  1. Pull OSM through the Overpass API for a bounding box **[VERIFY final bbox]**. Phase 1 covers about 38.025–38.045 N and 78.525–78.490 W (Grounds, the Corner, Rugby Road, JPA, North Grounds, Emmet-Ivy and UVA Health). Phase 2 extends east along West Main to the Downtown Mall.
  2. Pull elevation from AWS Terrain Tiles (Mapzen Terrarium encoding; USGS 3DEP / NED, public domain). Resample to about a 2 m grid around Grounds and coarser outside.
  3. Project to local meters with an origin at the Rotunda (equirectangular is fine at this scale).
  4. Serialize into two compact binaries (quantized Int16/Uint16 coordinates, string table, typed sections), gzip them, content-hash the names (`world-<hash>.v2.bin.gz`, `terrain-<hash>.v2.bin.gz`) and write the manifest JSON inline into `index.html`.
  5. Budget: **≤ 600 KB each** gzipped.
- **Runtime loading:** `fetch` with progress, then `DecompressionStream`, then parse in chunks across frames (or in a Worker). Each stage advances the loading screen.
- **Audio:** one AudioContext, created on the first user gesture. Synthesize footsteps by surface (brick, grass, gravel, wood), wind, distant traffic, birds by day, insects at night, engine sounds, bus kneel and doors, a train horn, the bell or chime toast, crowd roar in stadiums, the minigame UI blips and a fanfare for medals. Volume has a master and an ambience slider.
- **Persistence:** all `localStorage` calls go through a `store` module with try/catch and a version key.
- **Performance auto-tuner:** measure frames per second (fps) over a rolling window. "Auto" picks Low/Medium/High and steps down if the game runs under 45 fps for 3 s. Show `Now: High. 52 frames a second.` in Settings.
- **Mobile:** touch controls (§6.3), a DPR cap, smaller shadow maps and fewer pedestrians. Remember "Phones take a little longer."

---

## 4. Screens, panel by panel (with exact UVA copy)

### 4.1 Loading screen ("Laying the serpentine")
Layout as in §1.2, re-themed:
- Top-left line: `38.0356° N · 78.5034° W · CHARLOTTESVILLE`.
- Center: a large **serpentine wall made of brick cells**, laid course by course behind the title (78 bricks to match the stat chip). Laid bricks are orange-brown with a highlight edge; unlaid ones are faint outlines. The title is `UVA` in orange over `SIMULATOR` in Rotunda white with a navy outline.
- **Wahoos** (about 26) school and drift around the wall. They are small low-poly fish in orange with a navy back, drawn in 2D canvas or CSS.
- Progress bar: tiny bricks filling left to right, with the big percentage to the right.
- Stat chips: `● BRICKS 61/78` · `● HOOS 26` · `● CVILLE 10:34`.
- Stage list in order. Write each as one clean line in sentence case; it renders in uppercase:
  1. Downloading Grounds
  2. Laying the serpentine
  3. Building the UI
  4. Building welcome
  5. Pouring the ground
  6. Raising the halls
  7. Mowing the Lawn
  8. Raising the Rotunda
  9. Stocking O'Hill and Runk
  10. Dressing the player
  11. Saddling Sabre
  12. Waking the wahoos
  13. Ringing the bell
  14. Grounds ready
- Keep all the fallback messages from §1.2, word for word in spirit.

### 4.2 Main menu
Same layout as §1.3. The orbit tour cycles through **every landmark in §5** (target 60–75), showing each one's name, coordinates and a sourced fact line. Footer: `16:41 EDT · 24 OCT · ALT 389 m`.

Menu:
```
01  GLOBAL LOBBY            5 online
02  PERSONAL LOBBY
03  START ON THE LAWN
    Instead of Rugby Road
04  CUSTOMIZE
05  SETTINGS
06  HOW TO PLAY
07  WHAT IS NEW
08  CONTROLS
09  CREDITS
10  CONTRIBUTE
```
Keyboard: arrow keys move the highlight, Enter selects and the number keys jump straight to an item.

### 4.3 How to Play (the five-step field guide)
A modal with a step-dots row and BACK / NEXT / DONE buttons. It also runs automatically on the first visit and can be replayed from Settings.
1. **Your name and look.** Live avatar preview on a dark brick-pattern backdrop, a name field (default `Hoo 7653`, a random 4-digit number), and a `CHANGE YOUR LOOK` button. Copy: "Type your name. Others see it above your head and in the chat. Both can be changed later, under Customize."
2. **Walk and look around.** Key caps W A S D (Walk), Shift (Hold to run), Space (Jump), Look. Copy: "Move the mouse to look, or use the arrow keys. Esc pauses and gives the mouse back. Settings and this guide are there too." On touch devices, show the thumb diagram instead.
3. **Get around Grounds.** A mock hotbar 1–5 plus `E · GARAGE 5/17` and the map legend chips (Landmark / Collectible / Minigame / UTS bus / Trolley). Copy: "Press a number for the bike, the wahoo, Sabre or the sled. Collect more for your garage. Press Q at doors, buses and signs. M for the map. Pick a place and follow the waypoint."
4. **Meet people.** A mock chat line (`Alex: race you to the Rotunda`), a player card with Mute / Report, and a `Q Ride with Alex` prompt. Copy: "Online you share Grounds with other players. If it is full you play alone, and the game tells you when there is room."
5. **Games and parties.** Three numbered steps: `1 P Party` → `2 Pick a game / Start a party` → `3 Invite all / Start`. Copy: "Alone: go to a Minigame pin on the map and press Q. Parties work in the global lobby, not in your personal lobby. Join one under Party, or from its invitation by the chat. To stop a game, press Esc, then Quit. Leave a party under Party."

### 4.4 What is new
A paged card news feed. Each card has a title, two or three short paragraphs and an action button that sets a waypoint. Seed it with the first big expansion you ship, e.g. **"The Downtown Mall: ride the free trolley from the Chapel to the Downtown Mall. Walk the brick mall, catch a show at the Paramount. WAYPOINT TO THE CHAPEL TROLLEY STOP."** **[VERIFY the trolley stop name and the Paramount details]**

### 4.5 Controls (REFERENCE / Controls)
A full reference grouped by context. Copy the structure exactly and remap the content:
- **EVERYWHERE:** Look (Mouse/Arrows) · Use doors, buses and signs `Q` · Map `M` · Grounds Scan: names the buildings `Tab`/`T` · Garage `E` · Hotbar `1`–`0` · Logbook `J` · Chat `C`/`Enter` · Party `P` · Hold: back to the Lawn `R` · Pause, also to quit a minigame `Esc`
- **ON FOOT:** Move `WASD` · Run `Shift` · Jump `Space` · Get off `Q`
- **THE WAHOO (flight):** Fly `WASD` · Up `Space` · Down `X` · Fast `Shift` · Land and walk `1` · Splash `F`/Click · School `G`/Right click
- **BIKE:** Ride `WASD` · Boost `Shift` · Get off `1`
- **SABRE (horse):** Ride `WASD` · Gallop `Shift` · Jump `Space` (clears hedges and low walls; never the serpentine walls, which are listed in the code as protected) · Dismount `Q`
- **SLED:** Steer `A/D` · Tuck for speed `Shift` (1.5 s at most) · Brake `S`
- **CARS:** Drive `WASD` · Get out `Q` · Drift `Space` · Horn `H` · Back to its garage `R`
- **PASSENGER:** Get in at another player's car or bus seat, and out again `Q`
- **MINIGAMES:** one row per control, as in GT (football snap/kick/dive/throw/plays, basketball shoot meter/pass/block/switch, baseball aim/swing/pitch keys, food fight throw, sprint, "back on course" `R`)
- **LAST HOO STANDING:** the paintball battle royale controls (§7)
- Notes: "Click the view to capture the mouse. Esc releases it and pauses. In the garage, drag items onto the hotbar, or hover one and press a number."
- **TOUCH:** Move (left thumb, anywhere on the left) · Sprint (push past the ring; far up, RUN stays on) · Look (drag on the right) · Zoom (pinch) · Actions (round buttons, bottom right) · Doors/buses/signs (gold button above them) · Hotbar (bottom) · Get off/land (EXIT) · Garage (by the hotbar) · Map/scan/pause (top right; the small map opens the big one) · Chat/Party (bottom edge)

### 4.6 Settings (SYSTEM / Settings)
Reproduce every row. Each row is a segmented control with a one-line note under it.
- **GRAPHICS:** status line `Now: High. 52 frames a second.`
- **QUALITY:** AUTO / LOW / MEDIUM / HIGH. "Auto is best for most. If the game stutters, choose Low. The rows below follow this one while they are on Auto."
- **SHARPNESS:** AUTO / 100% / 75% / 50%. "Lower is blurrier but runs smoother, most of all on a big screen."
- **SHADOWS:** AUTO / FULL / SIMPLE / OFF. "Simple: softer, and only near you. Off runs smoothest."
- **TREES AND SCENERY:** AUTO / FULL / SIMPLE. "Simple: plainer trees and grass, and fewer details far away. Runs smoother."
- **TRAFFIC:** AUTO / ON / OFF. "Cars on the streets. Off runs smoother. The buses and trolley you can ride stay."
- **PEOPLE:** AUTO / ON / OFF. "Students on the paths. Off runs smoother. Other players, and the students in a game, stay."
- **TIME OF DAY:** a clock readout plus PAUSED / SLOW / NORMAL / FAST. "Normal: one game hour every three minutes. 24 October, Eastern Daylight Time." Online: "Time is shared while you are online. Everyone sees the same sky."
- **LOOK SENSITIVITY:** a slider showing `1.00X`, plus an "Invert vertical look" checkbox.
- **ARROW KEYS:** LOOK / MOVE. "On foot and as the wahoo. Vehicles always steer with them."
- **MOTION:** SYSTEM / REDUCED / FULL. Respect `prefers-reduced-motion`.
- **DRIVING:** a "Traffic stops" checkbox with the GT note adapted ("A University Police car may wave you over…").
- **VOLUME** `80%` and **AMBIENCE** `100%`.
- **HUD SIZE:** AUTO / 100% / 125% / 150%. **HUD DETAIL:** FULL / COMPACT, plus "Show the keys at the bottom".
- **YOUR NAME** field.
- **REPLAY THE FIELD GUIDE** button.

### 4.7 Customize (CHARACTER / Customize)
Each row shows its current value and cycles or lists options, with a live preview, RANDOMIZE and DONE.
- **YOUR NAME**
- **SKIN:** 6 tones ("TONE 2 OF 6")
- **HAIR STYLE:** Short, Buzz, Curly, Long, Bun, Ponytail. **HAIR COLOR:** Black, Dark brown, Brown, Auburn, Blonde, Gray.
- **TOP:** UVA tee, Hoodie, Polo, Jersey, Crewneck, **Button-down and tie**, **Sundress**. (Game-day dress is a UVA tradition. Model it respectfully, as everyday clothes.)
- **TOP COLOR:** Navy, Orange, White, Gray, Black, Rotunda Blue.
- **BOTTOM:** Shorts, Jeans, Joggers, Skirt, Khakis. **BOTTOM COLOR.**
- **SHOES:** White, navy, orange or black sneakers; Boots; Loafers.
- **HAT:** None, UVA cap, Beanie, Orange bucket hat, Straw boater.
- **ACCESSORY** (optional): None, Pearls, Orange-and-blue scarf, Backpack.
- The avatar is a clean low-poly figure. Match GT's style, which is simple faces and blocky but friendly proportions.

### 4.8 Credits (ABOUT / Credits)
```
UVA Simulator: the University of Virginia at 1:1.
Inspired by GT Simulator by @anikethcheluva.
Map data © OpenStreetMap contributors, ODbL. The baked Grounds data is a derivative database under the ODbL.
Elevation: AWS Terrain Tiles (Mapzen Terrarium) from USGS 3DEP / NED, public domain.
Typeface: JetBrains Mono, SIL Open Font License 1.1.
Theme: UVA Navy, UVA Orange, Rotunda White.
Engine: three.js (MIT). Every sound is synthesized in code.
A fan project. Not affiliated with or endorsed by the University of Virginia.
```

### 4.9 Contribute
A short panel with a link to the GitHub repo and an issue template for "a building is wrong", "a fact is wrong (send a source)" and "a place is missing". Add a line inviting UVA students to fix OSM itself, since those fixes flow into the next bake.

---

## 5. The world: what to build (UVA landmark list)

For every landmark, build it as a procedural module and give it:
- an **info card**: name, 3–4 sourced fact lines, coordinates, and the building type badge;
- **carved or signed names** where they really exist;
- a **map pin category**: Landmark / Interior / Minigame / Collectible / Transit;
- a **visit trigger** that counts toward "Grounds landmarks visited n/N".

All facts are **[VERIFY]**. The ones listed are well known, but each still needs a cited source in `facts.json`.

### 5.1 The Academical Village (top priority; build with the most detail)
- **The Rotunda.** Jefferson's design, modeled on the Pantheon at about half scale. Completed 1826, burned 1895, rebuilt by Stanford White, and restored again in a renovation finished in 2016. Build the north portico and the south portico (6 Corinthian columns each, verify count), the dome with its oculus, the terraced wings, and the Ezekiel statue of Jefferson at the north. **Interior:** the Dome Room with its double colonnade and the oculus light shaft. This is the "Tech Tower" of the game: the emotional center, the spawn option and the fast-travel home (`R` held: "Back on the Lawn").
- **The Lawn.** Terraced grass stepping south, with the 10 Pavilions (each with a different classical order; build at least the facade differences), the 54 student Lawn rooms with their rocking chairs and firewood stacks, and the colonnades. Homer statue at the south end. **Old Cabell Hall** (McKim, Mead & White) closes the view, with Cocke, Rouss and Cabell Halls flanking.
- **The Ranges** (East and West) with **Room 13 West Range (Poe's room)**. Visitors can't go in, but you can look through the glass door at the furnished room.
- **The gardens and serpentine walls.** The walls are one brick thick and curved (build them as a sine sweep of instanced bricks). Show the gardens between the Pavilions and the Ranges.
- The **University Chapel** (Gothic Revival) and **Brooks Hall** (names of naturalists carved around the facade).
- **Peabody, Garrett, Madison Hall, Cabell, Bryan and New Cabell**, plus Wilson and the South Lawn complex across Jefferson Park Avenue (the bridge over JPA). **[VERIFY names on OSM]**

### 5.2 Central Grounds north and west
- **Newcomb Hall** (student center; Fresh Food Co. dining), the **Amphitheatre**, **Shannon Library** (the former Alderman Library, renovated and reopened January 2024 and renamed for President Edgar Shannon), **Clemons Library**, Peabody Hall, Monroe Hall, Gilmer Hall, **Chemistry Building**, Physics, **Rice Hall**, **Thornton Hall**, **Olsson**, **Clark Hall** (murals), **Nau and Gibson Halls**, **the Contemplative Commons** **[VERIFY]**, McIntire Amphitheatre, Mem Gym, Lambeth Field and its colonnades, Nameless Field, Madison Bowl ("Mad Bowl") and **Carr's Hill** (the president's house).
- The **Beta Bridge** (Rugby Road over the railroad), covered in thick layered paint. Use a dynamic painted-message texture (see the "Paint Beta Bridge" game).
- **The Corner:** University Avenue storefronts. Candidates to check against current OSM and Google before including: Bodo's Bagels, the White Spot, Mincer's, Take It Away, Crozet Pizza at Buddhist Biker Bar **[VERIFY every business is still open and its name]**. Use name signs only, never logos.
- **Rugby Road** fraternity and sorority houses (use OSM names; the info card is categorical, e.g. "Greek house"), Madison Lane and Elliewood.

### 5.3 First-year area, the hill and athletics
- **McCormick Road "Old Dorms"** and the **Alderman Road dorms**, **Observatory Hill Dining ("O'Hill")**, **Runk Dining** (Hereford), **Hereford College**, **Gooch/Dillard**, and **Brown College at Monroe Hill** **[VERIFY current hall names, since UVA has renamed some buildings]**.
- **McCormick Observatory** on Mount Jefferson / Observatory Hill (1885 dome, refractor telescope).
- The **Aquatic & Fitness Center (AFC)**, the **North Grounds Recreation Center** and **Slaughter**.
- **Scott Stadium** (the Hill seating at the south end; the Cavalier rides in on the horse at football games), **John Paul Jones Arena** (JPJ), **Davenport Field at Disharoon Park** (baseball) and **Klöckner Stadium** (soccer). **[VERIFY all names and capacities]**
- **The University Cemetery.**

### 5.4 North Grounds, Emmet-Ivy and Health
- **UVA School of Law**, **Darden School of Business** and the **Miller Center**.
- **The Emmet-Ivy Corridor:** the **School of Data Science** building (east entrance of the corridor, facing Emmet Street with an amphitheater and pond), the **Virginia Guesthouse** hotel and conference center (2017 Ivy Road, nine stories, opened April 2026), and the **Karsh Institute of Democracy** (a 65,000 sq ft, four-story building meant to echo the Rotunda; it appears to be opening in 2027, so build it as nearly complete or as a construction site with cranes and say so in its card). Also the Emmet/Ivy garage.
- **UVA Health / Medical Center:** the hospital, the Battle Building, Pinn Hall, the medical school and Claude Moore Health Sciences Library. Add the Lee Street parking garage. These are "landmark buildings" on the map. The hospital is not an interior.

### 5.5 Beyond Grounds (phase 2 and later)
- **West Main Street** and **Charlottesville Union Station** (Amtrak).
- **The Downtown Mall:** the pedestrian brick mall, the **Paramount Theater**, the **Jefferson Theater** and the Downtown Transit Station at the east end. **[VERIFY]**
- **Barracks Road Shopping Center.**
- **Monticello** (about 3 miles southeast, on its mountain; World Heritage Site together with the Academical Village) and **Carter Mountain Orchard** (sunset views over Charlottesville). These can be separate "trip" scenes reached by a road trip, like GT's airport.
- The **Blue Ridge** on the western skyline as a distant terrain ring with haze and fall color.

### 5.6 Collectibles (each has a logbook row and a counter)
- **Poe's ravens (12):** stylized ravens hidden around Grounds, the counterpart of GT's 12 Burdell signatures. Each comes with a one-line Poe fact (he attended UVA in 1826; Room 13 West Range; the Raven Society). Finding all 12 unlocks a "Raven Society" badge.
- **Student team vehicles:** research UVA engineering student teams (Formula SAE, solar car, Baja, rocketry, and so on) on the UVA Engineering site. **Include only teams that really exist.** Each vehicle is collected at its team's real shop location.
- **University Police cruiser:** collected at UPD headquarters **[VERIFY address]**.
- **Hidden secret-society marks:** the Seven Society's painted "7" and the Z Society and IMP marks, found on buildings at night. Treat them respectfully, as mysterious flavor, and never as vandalism the player commits.

---

## 6. Movement modes and vehicles

The garage holds 17 slots, mirroring GT. The groups are:
- **TRANSPORT (6):** Walk · Bike · **The Wahoo** (flight) · **Sabre** (horse) · **Sled** · UPD cruiser (locked)
- **TEAM VEHICLES (up to 7):** whatever real UVA student teams have **[VERIFY]**
- **FLYERS (4):** (optional) hot-air balloon, glider, a rocketry-team rocket if UVA has one **[VERIFY]**, and a paper airplane (for a joke achievement)

### 6.1 Mode details
- **Walk:** about 1.4 m/s; run about 4.5 m/s while stamina lasts. Jump. Third-person camera with collision. Footstep sound depends on the surface: Lawn brick paths, grass, gravel, stairs.
- **Bike:** about 8 m/s, with a boost on Shift. It can climb stairs only slowly; push it up Observatory Hill and coast down.
- **The Wahoo (the Buzz counterpart):** a playful flying wahoo fish with fins that work as wings and an orange sparkle-and-bubble trail. Free flight: Space up, X down, Shift fast. `F` "splash" (a harmless water-burst effect). `G` "school" (summons a ring of small wahoos that circle you). It perches on rooftops, and the HUD shows "Perched. SPACE to fly." Landing returns you to walking.
- **Sabre (horse):** a mount you ride as the Cavalier (cape and hat; your own avatar's face). Walk, trot and gallop on Shift. Jump clears low walls and hedges, but not the serpentine walls, the Lawn rooms or people. Hoof sound depends on the surface. In Scott Stadium it takes part in the pregame ride-in game (§7).
- **Sled:** usable only when "snow day" is on (an optional toggle, or a random winter event). Physics run on the terrain slope. The best hills are Observatory Hill, the Mad Bowl and Carr's Hill **[VERIFY that sledding happens at these spots]**.
- **Cars / student vehicles:** arcade physics. A drift on Space, a horn on H, and R sends the car "back to its garage". Messages: "No room to get out here." · "Leave your current vehicle first." · "Collect it at … first."
- **Passenger:** walk up to another player's car or bus and press Q for "Ride with Alex".

### 6.2 Transit you can ride
- **UTS buses**, fare-free, on real routes with every real stop **[VERIFY the current route names, alignments and stop lists against parking.virginia.edu]**:
  - **Gold Line:** Hereford / Whitehead Road / Central Grounds / UVA Bookstore / JPJ / Barracks Road
  - **Green Line:** Madison/Preston / Rugby Road / UVA Bookstore / Whitehead Road / Central Grounds / Hereford
  - **Orange Line:** Madison/Preston / 14th Street / the Corner / UVA Health / Cabell Hall and South Lawn / JPA / Piedmont Housing / Central Grounds
  - **Silver Line:** Central Grounds / Facilities Management / JPJ / Emmet-Ivy Garage / UVA Bookstore
  
  Buses run on a schedule, stop at the real stops, kneel and open their doors. Press Q at a stop to board. The HUD then shows the route color and stop list with "Stop requested" and a "Get off" prompt.
- **CAT Free Trolley (Route 20):** between the Downtown Transit Station and the UVA Chapel by way of West Main Street and University Avenue. Use the green trolley-style bus. This is the ride to the Downtown Mall.
- Add a note in the style of GT's MARTA caption: "Real buses come every 15 to 30 minutes here, in the game every 4." **[VERIFY the real headways]**

### 6.3 Touch controls
- A left virtual stick that is "anywhere on the left", with a ring: pushing past it sprints, and pushing far up locks RUN on.
- Drag on the right to look and pinch to zoom.
- Round action buttons bottom right (JUMP, USE, EXIT, plus mode-specific buttons like SPLASH and GALLOP).
- The gold context button floats above doors, buses and signs.
- The hotbar stays at the bottom; MAP, SCAN and II (pause) sit at the top right.

---

## 7. Minigames (the heart of the game)

Each game needs: a start pin on the map, a check-in spot ("On foot at …"), a solo mode, a party mode where it makes sense, a medal or best score saved in the logbook, a HUD timer or score strip, clean fail states ("Off the route", "You left the course."), `R` back on course where it applies, and `Esc → Quit`.

Map the GT games to UVA traditions like this:

| GT game | UVA game | Design |
|---|---|---|
| **Late for Class** | **Late for Class** | Start on foot at a dorm. A schedule card lists 3–5 real classrooms, e.g. Cabell, Rice, Chemistry, Monroe, Nau **[VERIFY]**. Be at each door before the bell. Shift sprints and drains stamina. Medals: Perfect attendance / Dean's List / Front row / Slept in. "On foot only. No shortcuts." |
| **Pi Mile (how far in 3:14)** | **1819: how far in 18:19?** or another UVA number **[pick one with a fact behind it]** | A distance run around Grounds. |
| **Freshman Cake Race** | **The Fourth-Year 5K** **[VERIFY the tradition's details]** | On foot, with a real route through Grounds and up the Lawn. Finisher reward cosmetic. |
| **Dining Wars** (Nav vs Willage) | **Dining Wars: O'Hill vs Runk vs Newcomb** | A food fight with capture zones. Join at the dining hall doors. Throw food with `F`/Click. "Out of food: stand in a zone." Flavor lines per hall come from real, sourced facts (e.g. O'Hill was rebuilt in 2005 with big windows and hill views; Runk sits at Hereford). The reward is a "Victory snack: +15% speed for 90 s." Keep the hit lines silly and harmless ("Waffled. Syrup everywhere."). |
| **Eighteen Straight** (field goals) | **Field goals at Scott Stadium** | Aim, then kick. Use a real UVA kicking record for the target streak **[VERIFY; do not invent]**. |
| **Rooftop hoops** | **Hoops at the AFC or Slaughter courts** | Hold Space and let go on green. Five spots: free throw, left wing, top of the arc, right wing, half court. |
| **Steal the T** (Buzz heist) | **Paint Beta Bridge** | At night, as the wahoo or on foot: collect 3 paint cans from photo stops, then paint the bridge before dawn while UPD flashlight searchlights sweep. Walls hide you. "Spotted! Weave, or get behind a wall." Party mode: one player carries the paint, and others wave (`F`) to draw the lights away. The result is a player-designed message on the bridge texture that **everyone online sees** until the next round. Filter the text (profanity list, max 24 characters, letters only). |
| **Mini 500** (trike race) | **Snow-day Sled Race** on Observatory Hill | 3 runs, gates, tuck for speed (1.5 s at most), wipeout on hard turns. |
| **SCC autocross / Baja course** | **Team vehicle autocross** at a real lot or test track **[VERIFY a plausible site]** | One leaderboard per vehicle. Medals for all team cars give "gold lettering for the whole team row." |
| **Ramblin' Wreck Parade** | **The Cavalier's ride-in** | Ride Sabre from the tunnel and lead the team onto the field at Scott Stadium. Hit cheer spots (+50) and keep a good gap ("slow down / move up / good gap"). Horn on `H` becomes a bugle sound. "The ride-in stopped: you left the saddle." |
| **Football vs Georgia** | **UVA vs Virginia Tech** at Scott Stadium | An arcade football game with the same controls as GT (snap, kick, dive, throw to a player, play cards, switch player). Use generic uniforms in team colors with **no official logos**. |
| **Basketball** | **UVA vs Virginia Tech at JPJ** | Arcade basketball with a shot meter, pass, block and switch player. |
| **Baseball** | **UVA vs Virginia Tech at Disharoon Park** | Arcade baseball with pitch cards and swing timing. |
| **Last Jacket Standing** (paintball battle royale) | **Last Hoo Standing** | A paintball battle royale across Grounds. Glide in from a hot-air balloon. Two markers, a pouch of items, reload, aim down sights, and "rinse" splatted squadmates. A shrinking ring centered on a random landmark. Results screen at the end. |
| (traditions) Penny for Sideways | **A raven for Poe** | Leave a token at Room 13 West Range. "Lucky for 90 s: the ravens' trail glints." |
| (traditions) Late-night taco | **A Gus burger at the White Spot** **[VERIFY that it's open and the item]** | "Grab a Gus." Gives a short speed boost. If you're already boosted: "Still full. Walk it off first." |
| (traditions, new) | **Lighting of the Lawn** (December event mode) | Thousands of lights on the Lawn facades, synced to a synthesized chime show. Time it to the real tradition's season. |
| (traditions, new) | **Sign the Honor pledge** | A quiet interaction at the Rotunda. It adds a logbook entry and explains the Honor system in one sourced line. |

**Do not build:** streaking, drinking games (including "Fourth-Year Fifth"), or anything that mocks real people or Greek organizations. Keep the whole game safe for all ages.

---

## 8. Interiors ("GO INSIDE", 8 of them)
**The Rotunda Dome Room** · **Shannon Library** (main reading rooms) · **Clemons Library** · **Newcomb Hall** (Fresh Food Co. dining) · **Rice Hall** · **Old Cabell Hall** auditorium · **JPJ Arena** · **the AFC** (pool).

Each one is entered with Q at its real door ("Enter the Rotunda"), loads its module lazily, has 1–3 points of interest with fact cards, and counts in the logbook.

---

## 9. The map (M)

- A full-screen 2D canvas render from the baked data. Colors: navy streets on a darker navy ground, **sand/tan landmark buildings**, mid-blue for other UVA buildings, brown-gold for Greek houses, green for fields and parks, a dashed gold campus boundary, colored UTS route lines, and the trolley line.
- Header bar: `● GROUNDS MAP` with the cursor coordinates, then `+`, `−`, `ME` and `CLOSE`.
- Legend panel (bottom left): Landmark · Collectible · Minigame · UTS bus · Trolley · Player · Landmark building · Greek house · UVA building · Grounds boundary.
- Labels: landmark names, district labels in caps (THE LAWN, THE CORNER, RUGBY ROAD, NORTH GROUNDS, EMMET-IVY), and minigame pins with names ("Late for Class", "Dining Wars", "Paint Beta Bridge").
- Footer: a scale bar and the hint `Drag or arrows to pan · wheel or + - to zoom · click a place`.
- Click a place to set a waypoint. Once it's set, a world-space chip points to it with its distance. The "Visit once to travel here" fast travel works only for places you have already visited.
- The minimap is a **circle** (the Rotunda motif), north-up or heading-up.

---

## 10. HUD (UVA version)
Same as §1.4, with these UVA changes: circle badges instead of hexagons; the position subtitle comes from district data (e.g. "The Lawn · 54 student rooms" **[VERIFY]**); `MODE` reads WALK / BIKE / WAHOO / SABRE / SLED / DRIVE / BUS; and toasts come from real campus rhythms (the bell or sunset, game day crowds, "Last trolley soon").

---

## 11. Multiplayer
- **Server:** Node 20 with `ws`, deployed on Render (or Fly.io). Expose `/health` and `/count` for the menu's "N online". Free-tier Render sleeps, so the client pings `/health` during loading.
- **Lobbies:** one **Global lobby** with a hard cap of about 60. Over the cap, the player lands in their personal lobby with the message "The global lobby is full right now. You play in your personal lobby." and is told when there is room. The **Personal lobby** is fully offline-capable; all solo games work there.
- **Netcode:** a 20 Hz server tick with binary snapshots (position quantized to 1 cm, yaw to 16 bits, mode id, vehicle id, animation state), client interpolation with about 100 ms of buffer, and interest management by distance. Version-check on connect: "The game was updated. Refresh the page to play with others."
- **Identity:** the display name and look only. There are no accounts and no personal data.
- **Chat:** Global lobby only ("You are in your personal lobby. Chat works in the global lobby."). Rate limited, with a profanity filter. Click a name to Mute or Report. Reports go to a server log with a 24-hour rolling buffer.
- **Parties:** P opens a list ("No parties yet. Pick a game, then invite everyone."), Start a party, Invite all, Play together / Not now. The host runs the game state; if the host leaves, migrate ("You are the host now. Keep this tab open.").
- **Seats:** players can ride in other players' cars and on buses. Messages: "That seat is taken." · "The driver left."
- **Shared world state:** the time of day and the Beta Bridge message.
- **Every failure message from GT**, adapted: "No connection. Try again in a moment." · "Connection lost. You play on alone." · "Multiplayer connection failed: …"

---

## 12. Day, night and atmosphere
- One game hour passes every 3 real minutes (Normal). The sun and moon follow the real astronomy for 38.03° N.
- At night: the Lawn lanterns and the lit Rotunda, the lit windows of Clemons late, Corner signs, the stadium lights on game nights, and stars over Observatory Hill.
- Fall palette for the October date: oaks, maples and tulip poplars turning, and leaves blowing across the Lawn.
- Optional live weather (later): pull current Charlottesville conditions from Open-Meteo (free, no key) for rain and fog. Let the player turn it off.

---

## 13. Ambient life
- **Pedestrians:** students walk real paths between buildings in waves timed to class changes (on the hour and half hour), crowd the Corner at night and fill Scott Stadium on game day. Instanced, low-poly, with simple walk cycles.
- **Traffic:** cars on Emmet, University Ave, JPA, Main St, Alderman and Route 29/250. Stop lights at the real signalized intersections; pull them from OSM `highway=traffic_signals`.
- **Animals:** squirrels on the Lawn and birds on the colonnade roofs.

---

## 14. Fact integrity system
- Every caption, card line and loading-screen fact lives in `data/facts.json` as `{ id, text, sources: [url], checked: "YYYY-MM-DD" }`. The build fails if any `text` has no `sources`.
- Captions are short (under about 90 characters) and specific. Use numbers and years instead of adjectives: "Opened 2006. Seats about 14,500." **[VERIFY]**
- When a place has changed recently (renamed, rebuilt, closed or opened), the card says so: "Renamed Shannon Library in 2024."
- No living people are named except as building namesakes, artists, architects or public officials in their official role.
- Businesses on the Corner and Downtown get their names only, from current listings, and are re-checked each release.

---

## 15. Copy and tone guide
- Short, declarative and kind. One idea per line. No exclamation spam: at most one exclamation mark per screen, kept for real wins ("The parade made it" becomes "The ride-in made it").
- Instructions name the key: "Hold Space, let go on green." "Press Q at doors."
- Failure is gentle and specific: "You left the course." "Hard landing. It refuels where it landed."
- Humor is dry and campus-specific, and it never punches down.
- Avoid the word "campus" when you mean Grounds. UVA says **Grounds**, **first-years** (not freshmen) and **the Lawn**. Use them.

---

## 16. Accessibility and quality bar
- Every panel works with the keyboard; focus is visible, Esc goes back, and the UI keeps a navy-and-orange contrast of at least 4.5:1.
- The reduced-motion setting turns off camera bob, the loading swarm and screen shake.
- Subtitles or toasts for important sounds (the bell, the bus arriving).
- Targets: 60 fps on a 2020 MacBook Air (Medium), 30+ fps on an iPhone 12 (Low), first load under 8 s on 50 Mbps, repeat load under 2 s (HTTP cache plus a service worker for the data files).
- No console errors. Show a crash overlay with a "copy debug info" button.

---

## 17. Build phases (stop after each for a playtest)

**Phase 0: Skeleton (one sitting)**
Repo, Vite/TS, the three.js scene, the `store` module, the boot-retry script, the loading screen with real progress, and an empty main menu over a placeholder flyover.
*Done when:* the loading screen runs through its stages to "Grounds ready" and the menu works with the keyboard.

**Phase 1: Grounds at 1:1**
The bake pipeline (OSM + terrain), generic buildings, roads and paths, trees, sky with sun, the walk controller with collision, the Position HUD, compass, minimap, the full map with waypoints, and Grounds Scan.
*Done when:* you can walk from the Rotunda to Scott Stadium on real terrain and every building is labeled correctly.

**Phase 2: The Academical Village**
The Rotunda, the Lawn, the Pavilions, the colonnades, the Ranges, the serpentine walls, Old Cabell, the Chapel, Brooks, the Dome Room interior, the orbit tour, and the fact cards with sources.
*Done when:* a UVA student says, "Yes, that's the Lawn."

**Phase 3: Getting around**
The hotbar, garage, bike, wahoo flight, Sabre, cars, UTS buses on real routes, and the trolley.

**Phase 4: Logbook and the first games**
Late for Class, Dining Wars, field goals, hoops, Poe's ravens, and the logbook.

**Phase 5: Multiplayer**
The server, both lobbies, chat, parties, seats, and the shared time and bridge.

**Phase 6: The big games**
Paint Beta Bridge, the ride-in, football/basketball/baseball vs VT, the sled race, and Last Hoo Standing.

**Phase 7: Beyond Grounds**
West Main, the Downtown Mall, Union Station, Barracks Road, and Monticello/Carter Mountain as trip scenes. Each one ships as a "What is new" card.

Every phase ends with: a performance pass (fps on Low/Medium/High), a fact audit (every new caption sourced), mobile testing and an updated `PROGRESS.md`.

---

## 18. Deliverables
- `/src` (game), `/server` (multiplayer), `/tools` (bake scripts), `/data` (baked binaries, `facts.json`), `/public` (fonts, favicon: a small orange circle-in-navy Rotunda mark you draw yourself).
- `README.md`: how to bake, run, deploy (Vercel + Render) and contribute.
- `LICENSES.md`: OSM ODbL notice, the terrain notice, the font OFL and three.js MIT.
- `PROGRESS.md`: phase checklist, known issues, fact audit log.

**Ask before guessing** whenever a UVA fact, name or route can't be verified. Leave a visible `TODO(verify)` in the code and list it in `PROGRESS.md` instead of making something up.
