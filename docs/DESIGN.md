# Design: Crash 'N' Burn: Redline 2044

This document describes what the game is, how it plays, and how it is built. For the research on the original 1993 game, see [RESEARCH.md](RESEARCH.md). For test results, see [PLAYTEST.md](PLAYTEST.md).

## 1. Goals

- Bring the core loop of Crystal Dynamics' **Crash 'N' Burn** (3DO, 1993) to the browser: arcade racing and vehicle combat in one continuous loop.
- Keep the original's identity: six drivers and cars, 30 tracks in six circuits, four armor zones, limited weapon ammo, an optional pit stop, a shop between events, and a 2044 Deathdrome attitude.
- Modernise what the original did weakly: real collisions, distinct handling per car, results that explain every point and dollar, visible progress, and a readable UI.
- Run on a normal desktop browser with no install. Use only three.js and Vite at runtime; generate all 3D geometry, textures and sound in code. The only image assets are the six driver portraits.

## 2. Modes

### Tournament (main mode)

- 30 events: six circuits of five tracks, in order from Crash Course to Deathdrome.
- Every driver starts with the same stock car (top speed 68 units, 100 armor, stock weapons). Your driver only changes the paint, the car body and your name on the board.
- Each race is **3 laps** against five AI rivals. Finish in the **top three** to advance.
- After a podium you visit **Floyd's Auto Shop** and spend winnings on upgrades, then move to the next event.
- Finish on the podium in event 30 to be crowned **Champion of Redline 2044**. The title screen then shows the reigning champion.
- **Continues:** you start with three. If you finish off the podium or get wrecked, you can spend one Continue to retry the event. Cash, upgrades and points stay. If you have no Continues left, the tournament ends. You can also retire at any time.
- Progress saves after every race, every purchase and every settings change.

### Rally Arcade

- Pick any unlocked circuit, then pick any driver. Each circuit is a session of **five events** with **stock cars** and no upgrades.
- Rally cars use driver-specific stats (see section 3), so each driver drives differently.
- Finish in the top three to advance to the next event in the circuit. Finish off the podium and the session ends; you can retry the event or go back to the circuit board.
- Cleared events stay cleared. A cleared circuit shows as `n/5`.
- Crash Course, Whiplash, Shockwave and Firestorm are open from the start.
- Win the **Firestorm finale (Inferno Loop)** in **1st place** to unlock **Wasteland**.
- Win the **Wasteland finale (Aurora Abyss)** in **1st place** to unlock **Deathdrome**.
- Payouts in Rally are not banked into a tournament. Points and kills still count for the results screen and career stats.

### Event flow

```
Title → Driver select → (Rally: circuit select) → Briefing → Race (3 laps)
      → Results → Tournament: Shop → Briefing (next event) / Champion → Title
                → Rally: next event Briefing / circuit board
```

The Briefing screen shows the track map, circuit and track name, surface conditions, lap record, your grid slot, the Track Champion, the six-car grid and the rules.

## 3. Drivers and cars

| Driver | Car | Strength | Top speed (Rally) | Accel | Handling | Armor | Firepower |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fang | Hammerhead | Firepower | 64.0 | 1.18 | 0.87 | 1.20 | 1.18 |
| Druger | Vortex | Speed | 73.5 | 0.88 | 1.12 | 0.86 | 0.98 |
| Tasman Twix | Caretaker | Balance | 71.0 | 0.97 | 1.03 | 1.08 | 1.02 |
| Max Amillion | Assassin | Speed | 76.0 | 0.84 | 0.98 | 0.80 | 0.95 |
| Klaw | Sniper | Balance | 70.0 | 1.03 | 1.04 | 0.96 | 1.08 |
| Rocker | Flatliner | Firepower | 68.8 | 1.10 | 0.97 | 1.06 | 1.10 |

- Speed on the HUD is track speed × 4.22 km/h, so a stock Tournament car (68 units) shows about 287 km/h.
- Each car has a distinct procedural 3D body: Fang's bull bar and blower, Druger's low canopy and twin tail fins, Tasman's roof lightbar, Max's long wedge and huge wing, Klaw's roof railgun, Rocker's exposed blower and side pipes. All have spinning and steering wheels, underglow, and exhaust flames while accelerating hard or using nitro.
- Car surfaces are baked once per page load in `worldArt.js` (`getVehicleTextures`) and shared by every car and drone. Paint has a metallic-flake tone map with road film, run-off streaks and stone chips, a fine orange-peel normal map and a gloss map (clouds, wipe haze, hairline swirls, dull scuffs) used for both roughness and clearcoat roughness; the scalar values set the overall gloss, so showroom cars are glossier than race cars. Carbon parts use a 2x2 twill weave map. Side glass uses a dark tinted dust and smudge map with water spots; the windshield adds cleaner wiper-swept arcs and a ceramic frit border. Chrome and bare metal have brushed streaks and scratches, the low chassis plate is dusty underbody steel, and exhaust tips carry heat tint and soot. Lamps use detailed lens maps with separate glow maps (twin projector headlamps with a daytime blade and amber corners, a 20-cell LED tail bar and round ring tail lamps) inside dark housings. Tires have a treaded rolling surface and an open-centre sidewall ring with mould ribs, a rim-protector bead, small near-black lettering (`REDLINE 2044`, `RADIAL · TUBELESS`), size and DOT codes, curb scuffs and dust. Alloy twin-spoke wheels blend the car's trim colour with steel and sit over a dark barrel, a drilled brake disc, a caliper, a painted hub cap and five wheel bolts. Textured body parts project UVs from vertex positions so tiling maps keep the same density in metres. Located wear breaks up the paint: dusty rocker sills use the underbody grime map, thin dark strips mark the door shut lines under the side windows, and each driver has a worn, chipped number roundel decal on both doors (`makeDoorRoundel`). Small trim details include a rubber window surround, door mirrors with chrome faces, door handles, a fuel filler cap, dark lamp bezels and chrome tail lamp rings on every car. In the showroom, car materials use a cool/warm softbox environment map (`createCarEnvMap`) so paint, glass and chrome pick up long strip highlights. `disposeModelGroup()` frees a car or drone when a race ends or the featured showroom driver changes, and skips the shared maps.
- In Tournament, a rival's AI top speed is normalised so every driver gets a fair fight: `(63.6 + skill×2.1 + champion×0.85) × (1 + circuit×0.011 + event×0.0012) + track×0.12`. Circuit and event numbers make late events slightly faster.
- Each race has one **Track Champion** (★), chosen from the five rivals. Wrecking the champion pays **$1,000** and **16 points**.
- Grid slots: a new tournament starts with the player in **P4** (slot 4). After a race, your slot equals your previous finishing place minus one, so a win puts you on **pole**.

## 4. Circuits and tracks

| # | Circuit | Subtitle | Surfaces | Width | Bank gain | Hill range | Rally unlock |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Crash Course | Sunset Scrapyard | oil, water | 12.6 | 40 | 6.5 | open |
| 2 | Whiplash | Red Mesa Quarry | mud, oil | 12.1 | 44 | 10 | open |
| 3 | Shockwave | Drowned Breakwater | water, mud | 12.3 | 42 | 8.5 | open |
| 4 | Firestorm | Volcanic Foundry | oil, steel | 11.7 | 46 | 12 | open |
| 5 | Wasteland | Frozen Toxic Badlands | ice, water | 11.3 | 44 | 10 | 1st in Firestorm finale |
| 6 | Deathdrome | Orbital Championship Arena | glass, ice | 10.9 | 50 | 13 | 1st in Wasteland finale |

Each circuit has five named tracks (30 in total), for example Crash Course has Rust Belt Run, Neon Overpass, Scrapyard Sprint, Dockyard Detour and Skyline Shakedown; Deathdrome ends with The Last Burn.

### Track generation (`src/track.js`)

- A track is a closed Catmull-Rom loop generated from a seed built from the track ID, so every track is identical on every load.
- The loop is sampled into 560 evenly spaced frames. Each frame stores position (`pos`), tangent, banked right and up vectors, curvature and surface type. `right` is the driver's right (`tangent × up`), so the road, the right-hand pit lane and the walls all line up with the screen. Because `(right, up, tangent)` is left-handed, oriented models use the basis `(left, up, tangent)` from the shared `frameBasis()` helper, which puts model `+X` on the driver's left.
- Hills use layered sine waves with a circuit-specific amplitude. Banked turns are driven by curvature and the circuit bank gain. Width comes from the circuit.
- **Surface zones** (two per track from the circuit's pool) replace the road surface for a stretch of the lap: grip, top speed and drag change, and the road material and HUD warning follow.
- A **pit lane** runs on the right side before the start/finish straight. The HUD shows a pit hint when you approach it.
- `getTrack()` caches built tracks, so restarting an event or returning to it is fast.
- Racing happens in **track space**: `s` is distance along the loop and `d` is lateral offset. The car is always on the road, like the original guided racer. Steering turns the car's heading, the tires pull its sideways speed toward that heading, and the gap between the two is slip. Curvature adds an outward slide that grows on low-grip surfaces, so slick zones push you wide and let the car drift. Drones loop the circuit with their `s` wrapped to one lap; all gaps to a drone are measured along the loop (`_trackGap` / `_shortGap`), never by subtracting raw `s` values.

### World generation (`src/world.js`, `src/worldArt.js`)

- Each circuit has a theme: dusk city, red canyon, storm-lashed coast, volcanic foundry, frozen badlands and neon orbit.
- A theme sets the procedural sky shader (sun disc, glow, clouds, stars, aurora), fog, exposure, hemisphere light, key light, rim light, ground material, scenery, ambient particles and environment intensity.
- Scenery is built from the track's frames: walls and barriers, lamp posts, gantries, billboards, terrain, city blocks, rock spires, ocean, lava craters, ice, orbital structures, and themed particle effects (dust, rain with lightning, embers, snow).
- The race scene uses a `RoomEnvironment` PMREM map for reflections.
- World surfaces are baked from tileable noise fields in `worldArt.js`. Each road surface (asphalt 1024, water, mud, ice, oil, steel, glass), ground theme (1024), and barrier wall (1024 x 160) produces three maps: a colour map, a tangent-space normal map from a height field, and a roughness map (wet puddles, rubbered tire tracks, rust, frost, snow). Normal and roughness maps are linear `DataTexture`s. `surfaceMaterial()` in `world.js` wires a baked set into a material: it sets `roughness = 1` when a roughness map exists and applies the normal scale. Scrolling surfaces scroll all three maps together. `addRoad` bakes only asphalt plus the circuit's two surface zones.
- Lane paint is a worn strip canvas with chipped alpha. Building windows use a facade colour map plus a separate glow map for `emissiveMap`; the distant skyline reuses that facade with its own tiled map. Shipping containers on the dock and on storm cargo ships have a corrugated side texture. Rocks, mesas, cliffs and mountain rings use a layered strata rock texture (`makeRockTexture`), with a snow cap on frozen themes. `disposeScene` disposes `map`, `emissiveMap`, `alphaMap`, `normalMap`, `roughnessMap`, `metalnessMap` and `bumpMap`.
- Race cars use a softer paint response (`tame`) than showroom cars: higher roughness, clearcoat roughness and specular scalars on the same maps. The race sun is strong; this keeps clearcoat highlights from blowing out under bloom.
- The showroom stage is baked in `createShowroomTextures()`: a polished epoxy grid floor with worn lines, seams and dust patches, a brushed circular turntable deck, a bolted eight-panel base drum with grime, and panelled light pillars. Switching drivers frees the old car through `disposeModelGroup()` in `carModel.js`; it skips textures marked `userData.shared`, so the showroom never disposes the shared car maps.

## 5. Race rules

### Racing model

- Frame-time simulation in `Race.update`: each frame's delta is capped at 0.05 s, so a slow frame cannot jump the simulation far ahead.
- **Throttle / brake:** acceleration falls with speed; braking is strong. Off-road is impossible; barriers stop you.
- **Steering and tires:** `A` or `←` steers left, `D` or `→` steers right; positive `d` is the right-hand side of the road. Steering turns the car's heading first (more lock at low speed, less at high speed), and the nose only turns while the car rolls: at a standstill the car cannot move sideways. Tire grip then pulls the sideways speed toward the heading. On asphalt the grip is high, so the car feels planted; on ice, oil and water the sideways speed lags behind the nose, so the car keeps sliding after it has turned (drift) and gets pushed wide. Steering and sliding tires scrub speed through a corner. The front wheels, body lean, nose drift angle and cockpit wheel follow the input, and lateral speed and steering response come from the handling stat and the surface. A hard late swerve can juke a homing missile.
- **Walls:** hitting a barrier at speed, or grinding along it with the wheel turned into it, takes armor damage from that side, costs speed and starts a short impact cooldown. Continuous grinding is a real penalty.
- **Nitro:** needs throttle and nitro fuel. It boosts top speed by 26–45% depending on upgrades, changes the camera FOV and flames, and drains fuel. Fuel refills in the pit.
- **Slipstream:** none. Catching a rival means faster lines, nitro or weapons.
- **AI rivals:** drive a racing line at a per-driver pace, change lanes to avoid crowding, fire guns and lasers in range, launch missiles on a lock, drop mines behind, and pit when heavily damaged. A mild rubber-band adjusts an AI's pace by about ±5% depending on its gap to the player. A wrecked rival is out of the race. Rivals' armor is scaled by circuit, track and skill, with a bonus for the Track Champion.
- **Drones:** small armored rollers that patrol the road and loop the circuit, so the racers lap them. They can be scrapped for $100 and 1 point. They are not racers and do not count toward finishing order. A drone ahead, in weapon range and within the road width is a lock target for the player and the AI, scored beside the rivals (with a small penalty, so an equally close rival is preferred).

### Armor and wrecks

- Every car has four armor zones: **front, rear, left, right**. The HUD shows each zone as a number and a bar; colors move from green to amber to red, and a critical zone warns the player.
- Any zone at zero destroys the car and credits the attacker (or marks it as a wall wreck if no attacker). The wreck stays on the track where it exploded, upright and still for the rest of the race: it does not slide, hop or spin. Its flames and underglow go out and it smokes for a few seconds. A wrecked rival is out of the race; other cars drive through wrecks.
- A wrecked player sees the wreck camera orbit the wreck, a WRECKED banner and the results screen with a continue or retry option.
- Destroyed cars are classified below finishers, in elimination order: the first car out is placed highest among the wrecks (if a car dies while two rivals are still running, it finishes 3rd), as in the original.
- Damage directions: bullets and mines hit the rear when fired from behind, the front when you drive into a mine or get shot from the front; missiles hit the rear; wall hits damage the side you touch; explosion splash can hit nearby zones.

### Weapons

| # | Weapon | Stock ammo | Behaviour |
| --- | --- | --- | --- |
| 1 | Vulcan MG | 140 rounds | Rapid tracer fire, short range, deep belt. Hold FIRE. |
| 2 | Pulse Laser | 22 cells | Instant beam, slower rhythm, strong at medium range. |
| 3 | Odin Missile | 4 rockets | Needs a lock on the car or drone ahead. Homes in and hits the rear zone. A hard swerve can juke it. |
| 4 | HEAV Mine | 4 mines | Drops behind you. Punishes tailgaters. You are immune to your own mine. |

- Weapons have separate ammo pools. When the selected weapon is empty, firing switches to the next weapon that still has ammo.
- Ammo is finite. The pit lane reloads every weapon.
- The lock reticle shows the target name (with ★ for the Track Champion), range in meters, and lock state. The HUD weapon slots show ammo and the selected weapon.
- Keys: `Q`/`E` cycle, `1`–`4` select, `Space` fires, or click a weapon slot.

### Pit stops

- The pit lane is on the right in the pit zone before the start/finish line. The HUD shows `PIT AHEAD ▸ KEEP RIGHT TO SERVICE` on approach.
- Keep right to enter. In the pit lane the car's speed is held to the pit limit while service runs.
- **Lift off the throttle** to let repairs and rearming finish (about three seconds). **Hold throttle** to leave early; you keep whatever percentage was completed.
- Service restores all four armor zones, refills all weapons and refills nitro.
- Pit time counts against your race time. Rivals can and do pit when hurt.

## 6. Scoring and economy

| Result | Points | Money (before circuit multiplier) |
| --- | --- | --- |
| 1st | 10 | $2,000 |
| 2nd | 8 | $750 |
| 3rd | 5 | $500 |
| 4th | 3 | $0 |
| 5th | 2 | $0 |
| 6th | 1 | $0 |

The tables above match `POSITION_POINTS = [10, 8, 5, 3, 2, 1]` and `POSITION_MONEY = [2000, 750, 500, 0, 0, 0]` in `src/data.js`.

- **Kills:** rival $500 / 8 points; Track Champion $1,000 / 16 points; drone $100 / 1 point.
- **New lap record:** $2,000. A race record is the fastest single lap. Records are stored per track and replace the default target record.
- **Circuit multiplier:** prize and kill money are multiplied by `1 + 0.35 × circuitIndex` (×1.00 in Crash Course up to ×2.75 in Deathdrome). Points are not multiplied.
- Tournament standings track points, kills and wins for all six drivers across the 30 events.
- The results screen itemises position money, kill money, record bonus, circuit multiplier, points earned, points earned by rivals, continues left, lap times, best lap, kills, and the full classification.

### Floyd's Auto Shop

Six categories, four tiers each (tier 0 is stock, included with the car). Upgrades only apply in Tournament.

| Category | Tiers and prices | Effect |
| --- | --- | --- |
| Guns | Vulcan Minigun $700 · Hellfire Rotogun $1,600 · 120mm Gauss Gun $3,000 | Damage ×1.30 / 1.65 / 2.05, ammo 175 / 215 / 260 and faster fire |
| Energy | Twin Laser $700 · Photon Gun $1,600 · Plasma Sun Gun $3,000 | Damage ×1.35 / 1.70 / 2.15, cells 28 / 36 / 46 and faster recharge |
| Missiles | Odin's Eye $700 · Wild Devil IR $1,600 · Doomsday Missile $3,000 | Damage ×1.35 / 1.72 / 2.15, rockets 6 / 8 / 10 and stronger homing |
| Hazards | Penetrator Mine $700 · M.A.G. Mine $1,600 · Vortex Mine $3,000 | Mine damage ×1.40 / 1.85 / 2.35, mines 6 / 8 / 11 |
| Armor | Kevlar Weave $800 · Reactive Plating $1,800 · Regenerative Mesh $3,400 | Armor 125% / 152% / 185% and slow in-race repair (+0.12 / 0.24 / 0.42 per second per zone) |
| Special | Nitro Boost $650 · Combat Tires $1,500 · Afterburner Rig $2,800 | Nitro tank 3.4 / 4.0 / 4.8 s, boost 32% / 38% / 45%, up to +4.5% top speed and +10% grip |

Maxing all six categories costs $26,850. The shop lists all four tiers for each category with their stats, prices and OWNED / NEXT / LOCKED badges, highlights the next tier and the cash left after buying it, shows the car's current build stats in the side panel, and shows a "fully upgraded" state at tier 3. You cannot buy what you cannot afford or a tier without the one before it.

## 7. Presentation

### Screens

- **Title:** live 3D showroom (turntable with the featured driver's car, synthwave sun and ring floor), main menu, featured-driver card, career record line, reigning champion panel, and a Continue Tournament button when a run is active.
- **Driver select:** all six drivers with portraits, specialties, bios and Rally stats; mode toggle for Tournament / Rally Arcade.
- **Rally circuit board:** six circuit cards with a minimap, the circuit's song name and style (for example "Slag Hammer" — Thrash metal), cleared count, surface chips, lock state and unlock condition.
- **Briefing:** track map, start corner, record, grid slot, Track Champion, rival grid, field notes and Start Race.
- **Race HUD:** position, lap, time, best lap, live standings with gaps, minimap with car dots, surface warning, four-zone armor panel, speed, gear, speed bar, nitro bar, four weapon slots, countdown/GO/FINISH banners, lock reticle, ticker, pit hint, pit service overlay, pause button, and a controls hint strip for the first 14 seconds of each race.
- **Cockpit view:** steering wheel, pillars and dash overlay, with the same HUD.
- **Results:** headline, subline, badges (record, unlock, wrecks, champion), action buttons, stat cards and a compact classification table.
- **Shop:** tabs per category, tier cards, stat preview, cash chip, "NEXT EVENT" button.
- **Modals:** How to Play & Settings (controls, rules, weapons, music/SFX toggles, default camera, graphics quality, reset progress) and Pause (resume, restart event, quit to title).

### Rendering

- One WebGL renderer (`index.html` canvas `#gl`). A single animation loop in `main.js` renders either the showroom (menus) or the active race. Rendering helpers live in `src/gfx/`.
- **High quality:** the scene renders into its own HDR target (colour + depth). The post pipeline then runs in this order: SSAO composite (depth-based ambient occlusion at half resolution, blurred and multiplied into the scene; fades with distance) → screen-space sun shafts (only when the sky sun is in view) → `UnrealBloomPass` (strength 0.26, radius 0.4, threshold 1.12, race and results only) → depth-reprojected camera motion blur (grows with speed and nitro; resets on camera cuts) → `OutputPass` (ACES tone map + sRGB) → `ColorGradePass` (FXAA, lift/gain, contrast, saturation, split toning, vignette, film grain and lens chromatic aberration, with one preset per theme and one for the showroom). The internal pixel ratio is capped at 1.25. The scene target is not a composer buffer, so passes can sample its depth without framebuffer feedback loops.
- **Performance:** direct render with no post pipeline, no planar reflection pass (the mirror shader terms are switched off by a shared uniform, so wet surfaces keep their normal look), pixel ratio 1, smaller soft-shadow maps and slightly higher exposure. Both modes use the same world, HDRI race environment, sky shader, lights, normal/roughness maps and soft shadows.
- **Procedural noise and PBR maps:** `src/gfx/noise.js` holds the shared GLSL noise (hash, value noise, fBm, Worley, ridged) and a 256² RGBA noise texture. Baked road, ground, barrier and showroom surfaces carry normal and roughness maps (`worldArt.js`). The shaders read them for wetness, gloss and micro detail.
- **HDRI sky:** `src/gfx/skyEnv.js` bakes a floating-point equirectangular HDR sky per circuit from the theme palette (the sun disc is brighter than 1.0), filters it with `PMREMGenerator` and caches it per circuit. The map lights the race scene (cars, road, props) as an environment/IBL map; the showroom keeps its own room environment and softbox car environment.
- **Soft shadows:** the renderer uses three's `VSMShadowMap`. The race sun casts soft shadows from a tight frustum that follows the camera (1024² map in high quality, 512² in performance, 8 blur samples, radius 3). The showroom key and top lights cast soft shadows in both modes (1024² in high quality, 512² in performance). Shadow maps and their blur targets are freed when a race is disposed and recreated at the new size on a quality switch.
- **Planar reflections:** `src/gfx/reflection.js` renders a mirror camera with an oblique near plane into a half-resolution HDR target with mipmaps. The race plane sits on the road under the player; the showroom plane sits on the floor. Asphalt, water, mud, ice, oil, steel, glass and the showroom floor are patched through composable `onBeforeCompile` hooks (`src/gfx/materials.js`). Reflection strength follows the roughness map (wet film plus procedural puddles, faded with distance) and Fresnel.
- **Subsurface scattering:** the same hooks add a wrapped, view-dependent back-lit translucent term to water, ice and glass, driven by the theme sun colour and animated noise.
- **Volumetric light:** additive procedural-noise light-shaft cones (`makeVolumetricShaft` in `world.js`) hang from the start gantry bulbs and pit canopies, and a cone follows the driver accent in the showroom. When the sky sun is on screen, `SunRaysPass` adds masked screen-space shafts.
- **Particles:** GPU point particles with angular streak breakup (sparks, flames, explosions) plus a soft normal-blended particle system for wheel spray (water, ice, mud, oil) and tire smoke, emitted by player speed, surface, nitro and hard steering.
- **World batching on a trim sheet:** `src/gfx/worldBatch.js` runs after the race scene is built. Every plain prop (gantries, pit bays, cranes, ships, radar towers, foundry stacks, sign frames, ...) is rewritten into one mesh per world chunk (84-unit XZ grid) and material bucket: `trim-steel` and `trim-paint` (MeshStandardMaterial on a shared 1024² 4×4 trim sheet, `src/gfx/trimSheet.js`: flat, brushed, panels, concrete, paint, rubber, hazard, grate and tinted cells) and `trim-neon` (unlit). The prop's own colour rides in the vertex colour. Every face's 0..1 UVs are remapped into its trim cell or atlas tile by `remapUVToRect`, which clamps (never wraps, so an exact 1.0 stays on the far edge) and insets by a half texel to keep bilinear filtering off neighbouring cells. Canvas signs and billboards are packed into one 2048² atlas (`packSignAtlas`) and share one `sign-atlas` material. Build stats are exposed as `world.stats` (`window.__cnb.state.race.world.stats`); the Rust Belt Run start has 135 source props batched into 49 chunks, with 16 signs in one 2048 px atlas.
- **Frustum and occlusion culling:** batch chunks are world-space meshes with tight bounding spheres, so three.js frustum culling (main, shadow and mirror passes) drops chunks outside the view. Instanced scenery (city blocks, mesas, containers, crystals, ...) computes its own `InstancedMesh` bounding sphere instead of disabling culling. `src/gfx/occlusion.js` adds CPU occlusion culling (WebGL2 has no occlusion queries): 186 large static AABB proxies (buildings, mesas, ships, towers) are projected and rasterised each frame into a 64×36 view-space depth grid; a chunk whose bounding sphere sits entirely behind the covered tiles is skipped for that frame. The test is conservative: a tile is marked only when all four of its corners lie inside the projected convex hull of the proxy's eight corners (a rotated box is not treated as its screen-aligned rectangle), the proxy contributes its farthest corner depth, proxies that cross the near plane are skipped, and there is a 2-unit depth margin and a 42-unit near cutoff. Per-frame counters live in `world.state.culling` (`tested`, `occluded`, `occluders`).
- **Light baking:** `bakeVertexAO` in `worldBatch.js` bakes sky visibility into the vertex colours of every standard-material batch at build time: 8 cosine-weighted hemisphere rays per vertex march a 6-unit voxel grid built from the large occluder proxies and are blocked by the ground plane, giving contact darkening near bases and walls (AO 0.55–1.0). It is a static ambient bake; the sun shadow stays dynamic (VSM).
- **Mesh quantization:** `quantizeGeometry` in `src/gfx/batches.js` compresses every merged batch: normals become normalised `Int8`, UVs normalised `Uint16`, vertex colours normalised `Uint8`, and indices shrink to `Uint16` when the chunk fits. Batched geometry drops from 130 KB to 69 KB at the start of event 1 and from 246 KB to 132 KB on Firestorm. Positions stay `Float32`, so depth/shadow passes need no de-quantise shader patch.
- **Vehicle LOD, batching and billboard impostors:** `mergeRigidParts` (batches.js) compiles each car at build time: the rigid body collapses from ~75 parts to 16 meshes (one per finish) and each wheel merges its tyre, rim and brake parts by material (56 → 32 across the four wheels); drones get the same pass. `setCarLOD` switches between tiers in `Race._updateCarLod`: high detail within 46 units (the player is always high), a low proxy (same extruded hull, canopy, wing, four 10-sided wheels; 7 meshes, ~600 triangles) up to 128 units, and a billboard impostor beyond. `src/gfx/impostors.js` bakes the six car proxies into a 1024×256 atlas once at race start; each impostor is one camera-facing quad sampling its tile. Drones switch high/low at 40 / 96 units.
- **Object pooling:** `src/effects.js` pre-allocates fixed buffers (particles, tracers, beams, rings, flashes, soft particles). In `src/race.js`, spent missiles and mines return to `missilePool` / `minePool` (caps 16 / 24) and are re-coloured and reused instead of allocated; `race.poolStats` reports `missileCreated`, `missileReused`, `mineCreated`, `mineReused`.
- **Shader combination:** the planar reflection and subsurface patches in `src/gfx/materials.js` take every per-surface parameter (strength, wetness band, fresnel, distortion, ripple, puddle, gloss scale, tint, SSS colour/power/wrap/scale) as uniforms, so their program cache keys are fixed (`cnb-refl`, `cnb-refl|cnb-sss`) and independent of parameter values. Patches compose into one forward PBR program per material instead of separate passes, and two materials with the same feature set share a compiled program. On the shipped circuits the road surfaces still split into 2–3 reflection programs because their three.js feature sets differ (standard vs clearcoat water, emissive maps, paint classes), so the effect is at the material level: parameter tuning never triggers a recompile. The new trim, sign and impostor materials add a few programs (total 67–69 → 73–85).
- **Tree shaking:** Vite 8 / rolldown builds one ES-module bundle. `package.json` declares `sideEffects: ["**/*.css"]`, so JS modules are side-effect-free for the bundler while stylesheets stay; unused exports and unused three.js classes (for example `AnimationMixer`, `AudioListener`) stay out of the bundle. Dead exports and one unused import were removed. Bundle size changed by about 0.1 kB (1,010.3 → 1,010.4 kB), so the gain here is a clear rule for new modules, not a measured size drop.
- **Frame stats:** `renderer.info.autoReset` is off and `info.reset()` runs at the top of each animation frame, so `renderer.info` (`window.__cnb.gfx().stats`) reports whole-frame totals across the shadow, mirror, scene and post passes. Measured on the same machine (Apple M1 Pro, headless Chrome, 1440×900, high quality): title showroom 586 → 266 draw calls; race at the grid 2,996 → 1,111 (598k triangles, 474 geometries); mid-race while rivals are spread out 435 draw calls and 141k triangles (baseline 2,317 calls and 494k triangles), rising to about 1,170 calls when all six full-detail cars are in view; geometries 1,184 → 474–544.
- The race world also has fog, a sky dome with sun, procedural scenery and a moving sun/light setup per theme.
- Responsive layout for desktop and smaller windows; the UI scales typography and columns.

### Rendering technique coverage

| Technique | Where | Notes |
| --- | --- | --- |
| Frustum culling | `world.js` `addInstances` (`InstancedMesh.computeBoundingSphere`), `worldBatch.js` chunks | three.js frustum test on tight-bounded chunks and instanced scenery |
| Occlusion culling | `src/gfx/occlusion.js` (`SoftwareOccluder`) | 64×36 CPU depth grid from big static AABB proxies; convex-hull tile coverage, farthest-corner depth |
| Draw call batching | `src/gfx/worldBatch.js`, `mergeRigidParts` in `src/gfx/batches.js` | static world chunks, car bodies, wheels, drone parts |
| LOD (level of detail) | `setCarLOD`, `buildCarLowLod`, `buildDroneLowLod` in `src/carModel.js`; `Race._updateCarLod` | high / low proxy / impostor tiers |
| Billboard impostors | `src/gfx/impostors.js` | baked 1024×256 atlas, one camera-facing quad per distant rival |
| Light baking | `bakeVertexAO` in `src/gfx/worldBatch.js` | sky-visibility AO into vertex colours (hemisphere rays, voxel occluders, ground) |
| Object pooling | `src/effects.js` fixed pools; `Race` missile/mine pools | no per-shot allocation |
| Mesh quantization | `quantizeGeometry` in `src/gfx/batches.js` | Int8 normals, Uint16 UVs, Uint8 colours, Uint16 indices |
| Trim sheets | `src/gfx/trimSheet.js` | 4×4 prop trim sheet; 2048² sign/billboard atlas |
| Tree shaking | Vite / rolldown ES build, `sideEffects` in `package.json` | unused exports and three.js classes dropped from the bundle |
| Audio synthesis | `src/audio.js`, `src/soundtrack.js`, `src/songs.js`, `src/songs-metal.js` | Web Audio synthesis, no audio files (see Sound) |
| Procedural generation | `src/track.js`, `src/worldArt.js`, `src/gfx/skyEnv.js`, `src/world.js` | seeded tracks, baked noise textures, HDR sky bake, theme scenery |
| Shader combination | `src/gfx/materials.js` | composable uniform-driven patches, fixed program keys |

### Sound (`src/audio.js`, `src/soundtrack.js`, `src/songs.js`, `src/songs-metal.js`)

- Fully synthesised with the Web Audio API. No audio files.
- Seven original songs: four rock 'n' roll and three heavy metal, the title theme and one per circuit. **Rock 'n' roll** (`src/songs.js`): Redline Boogie (title, D, 126 BPM, shuffled rockabilly boogie with honky-tonk piano and a clean guitar), Rust Belt Rocker (Firestorm, D, 152), Red Mesa Stomp (Whiplash, E minor, 140) and Tidal Fury (Shockwave, D minor, 132, heavy hard rock). **Heavy metal** (`src/songs-metal.js`): Slag Hammer (Crash Course, E minor, 184, thrash / speed metal with galloped palm-muted chugs, double kick, Phrygian F and a B7 harmonic-minor cadence, shredding 16th-note solo), Winterfang (Wasteland, F# minor, 100, doom-flavoured heavy metal built on a syncopated 3+3+2 stomp with a wide-open chorus and long bends) and The Last Burn (Deathdrome, A minor, 172, power metal anthem with double-kick drive, a twin-guitar harmony bridge in diatonic thirds, a lower harmony guitar under the final chorus and a heroic lead hook). The 1993 Crash 'N' Burn score set the mood; every riff and melody is original.
- The band engine (`RockBand` in `src/soundtrack.js`) plays double-tracked distorted rhythm guitars through a synthetic speaker-cabinet impulse, a clean rockabilly guitar with slapback echo, a lead guitar with bends and vibrato, bass, drums (kick, snare, hats, ride, crash, toms, clap), honky-tonk piano and a rock organ, all through a music compressor and a synthetic room reverb. The heavy metal songs add two engine sounds: a tight palm-muted power-chord chug (guitar tokens `P`/`p`, heavy gain with a short 1.15-step gate and a dark low-pass sweep) and a tight double-kick drum hit (kick tokens `T`/`t`, a short 115 ms thump) for 16th-note double bass and gallop kicks.
- Each song is a song-book entry (`src/songs.js`) of chord bars, 16-step patterns and note lists. A timer schedules each sixteenth-note step ahead on the audio clock. Songs with swing push the off-beat eighth of each beat later, for a shuffle feel.
- The compiler checks every pattern's length and tokens, chord names and note durations when a song loads. If a song fails to load, the game warns and keeps the title song instead of stopping the race.
- Menus play the title song. Each race plays its circuit song: Crash Course, open from the start in both modes, plays Slag Hammer (heavy metal), so the first race is metal. Each Rally circuit card shows its circuit song's name and style. The race plays the song at full level, and the song drops to a lower level on the results screen (music bus 0.31 against 0.50 in the race). The music setting turns the soundtrack on or off.
- Synthesised engine loop tied to throttle and speed, weapon fire, laser, missile lock and launch, explosions, hits, armor warnings, pit service, countdown beeps, finish sting, and UI clicks.
- Music and SFX have independent settings. Audio starts after the first user gesture, as browsers require.
- Audio recovers by itself instead of going silent until a page refresh. It resumes a suspended or interrupted context on the next gesture, tab visibility, window focus or page show, and a watch loop (twice a second) retries the resume, restarts a stalled music scheduler, watches the audio clock and checks the master output through an analyser: if the clock freezes (or crawls below a tenth of wall time) while the context still reports "running", or if music is scheduled but output samples are silent or non-finite, it rebuilds the audio graph (and, if that just happened, the whole AudioContext, which is what a refresh does). A frozen clock is the case where the music runs out and no sound effect ever starts, because every sound is timed against that clock. While the tab is hidden, the scheduler looks 1.6 s ahead instead of 0.16 s, so once-a-second background timers cannot starve the song, and a waking context keeps the notes that are already scheduled. Every sound call is guarded, so a bad value or failed effect never stops the race loop.

### Save data

- Saved in `localStorage` under `cnb_redline_save_v1`.
- Contains: settings (music, sfx, quality, default camera, last driver), per-track lap records, rally progress (`unlocked[6]`, `completed[]`), active tournament (driver, event index, cash, points, standings, kills, wins, continues, upgrades, last finish), champion, and career stats.
- `mergeSave` sanitises loaded data: unknown drivers, bad upgrade levels, invalid settings, malformed tournament data, broken record entries (a null or non-numeric lap is dropped) and bad career stats are repaired or dropped instead of crashing. Unreadable JSON is discarded and a fresh save is used.

## 8. Architecture

| File | Role |
| --- | --- |
| `index.html` | All screens, HUD elements, modals, loading overlay; loads `/src/main.js` |
| `src/main.js` | App shell: renderer, post pipeline and planar reflection passes, HDRI environment cache, showroom, save system, menu screens, driver select, rally board, briefing, race lifecycle, results/progression, shop, help/settings, pause, global keys, main loop, `window.__cnb` debug hook |
| `src/data.js` | Drivers, circuits, tracks names, weapons, upgrades, scoring, surfaces, stats formulas, formatters |
| `src/track.js` | Seeded procedural track generation, frames, surfaces, pit lane, caching |
| `src/world.js` | Race scene builder: sky shader, lights, terrain, road mesh, barriers, pit lane visuals, gantries, billboards, theme scenery, particles; runs the static batching pass and per-frame occlusion test |
| `src/worldArt.js` | Canvas textures and scenery builders (sky, buildings, sprites, signs, clouds, etc.) |
| `src/carModel.js` | Procedural car models, wheels, flames, underglow, drone model; rigid-part merging, low LOD proxies, LOD tier switch; race paint variant |
| `src/showroom.js` | Title-screen 3D showroom scene (reflective floor, soft spotlight shadows, volumetric shaft) |
| `src/gfx/noise.js` | Shared GLSL and CPU procedural noise plus the 256² noise texture |
| `src/gfx/skyEnv.js` | Per-circuit HDR equirectangular sky bake and PMREM environment cache |
| `src/gfx/reflection.js` | Planar reflection: mirror camera with oblique near-plane clipping into an HDR target |
| `src/gfx/materials.js` | Composable, uniform-driven material shader patches for planar reflection and subsurface scattering |
| `src/gfx/batches.js` | Geometry merge, rigid-part merge and mesh quantization helpers |
| `src/gfx/trimSheet.js` | Shared 4×4 prop trim sheet, sign atlas packer, UV remap |
| `src/gfx/worldBatch.js` | Static world batching pass: chunks, trim/sign atlas, vertex AO bake, occluder proxies |
| `src/gfx/occlusion.js` | Software occlusion culling (CPU depth grid over AABB occluder proxies) |
| `src/gfx/impostors.js` | Baked billboard impostor atlas for distant rivals |
| `src/gfx/post.js` | High-quality post pipeline: SSAO, sun shafts, bloom, motion blur, FXAA, colour grade and per-theme grade presets |
| `src/race.js` | Race engine: physics, weapons, missiles, mines, drones, AI, damage, pit lane, camera, HUD updates, banners/tickers, results payload, input, disposal |
| `src/effects.js` | Particles, explosions, sparks, beams, trails, shockwaves |
| `src/audio.js` | Web Audio sound effects, engine loop and music scheduler |
| `src/soundtrack.js` | Live rock and heavy metal band engine: guitar, bass, drums, piano, organ, reverb |
| `src/songs.js` | Rock song book: four rock 'n' roll songs plus the `SONGS` map |
| `src/songs-metal.js` | Heavy metal song book: Slag Hammer, Winterfang, The Last Burn |
| `src/styles.css` | Complete UI styling, HUD, screens, modals, responsive rules |
| `scripts/playtest.mjs` | Headless end-to-end playtest with a real-input bot and screenshots |

### Key design points

- **Track-space simulation:** all racing state is in `(s, d)`; the renderer places models on the track's frame. This guarantees cars stay on the road and makes AI, weapons, missiles, mines and drones simple to reason about in the same coordinates.
- **Race lifecycle:** `main.js` creates one `Race` per event and disposes it when leaving the race/results screens. Geometry, materials and textures are disposed to avoid leaks across events.
- **Single HUD:** HUD updates are throttled to a fast path (`_updateHudFast`) and only touch DOM nodes that changed. The standings and ticker use curated updates, not full re-renders.
- **Banners and tickers:** banners are queued by priority; tickers dedupe and cap the queue so messages stay readable.
- **Data-driven content:** adding a driver, upgrade tier, track name or circuit only needs `src/data.js`; world themes and track shapes pick up the circuit values automatically.

## 9. Controls and settings

| Key | Action |
| --- | --- |
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake |
| `A` `D` / `←` `→` | Steer left / right |
| `Space` | Fire the selected weapon (hold for guns) |
| `Shift` | Nitro boost (needs throttle) |
| `Q` `E` / `1`–`4` | Cycle / select weapon (or click a slot) |
| `C` | Toggle chase / cockpit camera |
| `P` / `Esc` | Pause |

Settings: music on/off, SFX on/off, default camera (chase/cockpit), graphics quality (high/performance), reset progress. Pause menu: resume, restart event, quit to title.

## 10. Deliberate additions and limits

Additions over the original are listed in [RESEARCH.md](RESEARCH.md#deliberate-improvements-over-the-original). Known limits of this build:

- Single player only, offline, no gamepad or touch driving controls.
- Browser `localStorage` is the only save store; clearing site data erases progress.
- Procedural tracks are built from seeded loops, so they share a family look within a circuit.
- All AI use the same driving model with different pace and aggression values.
- The championship crown is awarded for clearing event 30 on the podium; standings points are tracked and shown throughout, but they do not decide the crown.
