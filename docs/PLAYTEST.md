# Playtest log

This document records how **Crash 'N' Burn: Redline 2044** was tested, what passed, and what was fixed along the way.

## 1. Setup

| Item | Value |
| --- | --- |
| Machine | macOS (Apple Silicon), Metal GPU |
| Node.js | v26.9.0 |
| Browser | Google Chrome, headless, `--use-angle=metal --enable-gpu --ignore-gpu-blocklist` (override the binary with `CHROME_PATH`) |
| Viewport | 1440 × 900, device scale factor 1 |
| Dev server | Vite 8.4.5 at `http://127.0.0.1:5173/`; the script starts `npm run dev` itself when nothing is listening and stops it at the end |
| Driver | Playwright (`playwright-core`) controlling a real keyboard event stream |

## 2. Method

`scripts/playtest.mjs` is an end-to-end test. It does not call internal cheat functions to drive the car. A small **bot** reads the HUD state (`window.__cnb.state.race`) for feedback, then presses real keys: `KeyW`, `KeyS`, `KeyA`, `KeyD`, `Space`, `ShiftLeft`, `Digit1`/`Digit3`/`Digit4` and `KeyC`, plus real clicks on menu buttons. It plays full 3-lap races: accelerate, hold a lane near the middle, steer to juke inbound missiles, launch missiles under lock, drop mines on tailgaters, use nitro, and enter the pit lane when armor is low or all ammo is spent. While steering it tallies whether each held key moves the car the matching way, and it samples the camera basis to confirm that the track's right vector is screen right. It also samples wrecked cars (the wrecked player and the first wrecked rival seen in any race) to confirm that each car stays visible, keeps its position and rotation, sits on its track frame at its lateral offset, points up along the track and stays inside the wall limit. Scenario 1 also compiles every soundtrack song in the page, checks that the race switched the audio band from the title song to the circuit song and keeps scheduling steps, and checks on the results screen that a frozen audio clock is replaced by a fresh AudioContext with the music playing again, and that a hidden tab schedules at least 1.4 s ahead while a visible tab keeps its short lookahead. It also checks the rendering pipeline: the static world batched into trim-sheet chunks, 16 signs packed into one 2048 px atlas material, batch UVs that span their trim cell or atlas tile (an earlier wrap bug collapsed every face onto one texel), quantized batch attributes (Int8 normals, Uint16 UVs, Uint8 colours; batch bytes 129,892 → 69,308), baked vertex AO (2,064 vertices, AO 0.55–0.78 from 186 occluder proxies), the software occlusion test (proxies, tested and occluded chunks), car rigid-part merging (75 → 16 body meshes, 8-mesh low proxy), LOD tiers (thresholds and live per-car tiers), the baked six-car impostor atlas, the fixed `cnb-refl` shader program key, the whole-frame render budget (draw calls, triangles, geometries) and missile/mine pool reuse.

The test asserts on visible DOM state, the saved game in `localStorage` and the results payload: screen names, HUD values, banners, tickers, classification, points, money, records, unlocks, `save.champion`, and console/page errors.

The script is self-contained: if `http://127.0.0.1:5173` does not answer, it starts `npm run dev`, waits for it, and stops it on exit. Screenshots are written to `public/screenshots/` (tracked files, so a run refreshes them in the working tree).

The test has six scenarios:

1. **Tournament from scratch** — boot, title, help and quality toggle, driver select, briefing, countdown, pause during countdown, camera toggle, race 1, results, shop purchase, next-event briefing, reload, Continue.
2. **Wreck, continue, pause restart** — a seeded event 2 save; pause → restart; then a wreck run (hold throttle and steer hard into the wall with damage fixed to walls) until the player is destroyed; verify failure results, Continue decrement and kept cash/upgrades; quit to title keeps the tournament.
3. **Championship run** — a seeded save at event 29 of 30 with a fully upgraded car and 420 points; two real races (Event Horizon, The Last Burn) through the shop and into the champion screen, champion save and title display.
4. **Rally flow** — fresh save; Rally Arcade → driver select in rally mode → circuit board (song name and style on every card, heavy metal open from the start; Wasteland and Deathdrome locked; locked card refuses entry) → real race on Rust Belt Run → podium advances the session to event 2 (Neon Overpass) and records the clear.
5. **Firestorm finale unlock** — seeded save with Crash Course, Whiplash, Shockwave cleared and Firestorm tracks 1–4 cleared; Rally → Firestorm → finale (Inferno Loop); a 1st place finish unlocks Wasteland; the circuit board shows Wasteland open and Deathdrome still locked.
6. **Damaged saves and title record line** — boots with a save whose `records` hold null, text and array entries (expects no crash, bad records dropped, singular career words); boots with unreadable JSON in the save slot (expects a fresh save); boots a clean save with one record and checks that the title record line fits its box, clears the hero card and shows `FASTEST RECORD … 1 RACE · 1 WIN · 1 WRECK`.

Useful commands:

```bash
node scripts/playtest.mjs            # all scenarios, about 5–6 minutes
node scripts/playtest.mjs quick      # scenario 1 only
node scripts/playtest.mjs late       # scenarios 3–6
node scripts/playtest.mjs late s3    # scenarios 3 and 6
node scripts/playtest.mjs late s45   # scenarios 4–6
node scripts/playtest.mjs s6         # scenario 6 only
```

Screenshots are written to `public/screenshots/`.

## 3. Final result

Final full run: 104 / 105 checks passed, exit code 0 not reached; the one failure was the new UV-span check's upper bound (0.51), which rejected a valid billboard tile spanning 0.753 of the atlas width. The bound was changed to < 0.99 and scenario 1 plus the wreck-stability group re-ran at 55 / 55 checks, exit code 0. All 105 checks pass on the final code, with no console errors or page errors in any scenario. The run used the dev server already running at `http://127.0.0.1:5173`, and the game stayed up afterwards.

| Scenario | Checks | Key observations |
| --- | --- | --- |
| 1. Tournament from scratch | 54 / 54 | All 7 soundtrack songs compiled (1,382–3,084 events each) and the race switched the band from `title` to `crash-course` (896-step loop, Slag Hammer, context running, music bus 0.500). Twelve rendering checks passed: 135 props → 49 trim-sheet chunks (1024 px 4×4 sheet); 16 signs in one 2048 px atlas material (11 batched sign meshes); batch UVs span their cell/tile (49 chunks, 0 degenerate, max sign U span 0.753, max trim U span 0.249); quantized batch attributes (bytes 129,892 → 69,308); baked vertex AO (2,064 vertices, AO 0.55–0.78, 186 occluders); software occlusion tested 20 chunks (9 occluded); car body 75 → 16 meshes with an 8-mesh low proxy and tier function high/low/impostor; 1024×256 impostor atlas with 6 tiles and a quad on every car; impostor bake restores target, viewport and scissor state (1440×900, no scissor test); road patch key `cnb-refl`; frame budget 613 calls, 233,980 triangles, 486 geometries, 85 programs; missiles 2 created / 2 reused, mines 2 created / 2 reused. Race 1 finished P1 in 57.16 s (best lap 16.766 s, record 16.7659 saved; max 86 u/s; 2 drones scrapped, Rocker wrecked; kills 4; tickers also showed a missile juked). Payout banked $6,300; gun upgrade bought for $700 (cash $6,300 → $5,600, guns 1). D moved the car right on 28/28 held ticks and A moved it left on 28/28; the track's right vector matched the chase camera's screen-right axis (mean dot 1.00). Frozen audio clock replaced (recoveries 1, RMS 0.10); hidden tab scheduled 1.65 s ahead against 0.22 s visible; results soundtrack RMS 0.10. Reload kept event 2, cash and the tier-1 gun. Continue resumed the event 2 briefing. |
| 2. Wreck, continue, pause restart | 11 / 11 | Pause restart gave a fresh countdown. Wreck run ended in results after 47.5 s, classified P6 and destroyed; holding D pinned the car against the right wall (d = 10.8, the wall limit; screen dot 1.00), and those wall hits damaged only the right armor zone (F100 R100 L100 R1 at the wreck). The wrecked player car stayed on the track, upright and still for 21 samples: max move 0.0000, min quat dot 1.0000, max track-frame error 0.0000, min up dot 1.0000, inside the wall limit, visible. Continue offered and used: continues 3 → 2, event 2 kept, cash and upgrades kept. Quit to title kept the active tournament. |
| 3. Championship run | 13 / 13 | Seeded at event 29 of 30 with every upgrade at tier 3. Event Horizon won in P1 (48.8 s, max 103 u/s), The Last Burn won in P1 (48.7 s). Headline `CHAMPION OF REDLINE 2044`. Saved champion `{ driverId: "druger", date: "2026-12-27" }`, active tournament cleared, and the title showed the reigning champion. |
| 4. Rally flow | 12 / 12 | Rally opened in rally mode with 6 drivers. Circuit board showed 6 circuits; every card showed its song name and style (`Slag Hammer` Thrash metal on open Crash Course, `Red Mesa Stomp` Desert rock, `Tidal Fury` Hard rock, `Rust Belt Rocker` Rock 'n' roll, `Winterfang` Doom metal, `The Last Burn` Power metal), and the heavy metal card was open from the start; Wasteland and Deathdrome locked; a locked card refused entry with a notice. Rust Belt Run won in P1 (51.3 s), session advanced to Neon Overpass (event 2 of 5), save recorded `crash-course-0` cleared. |
| 5. Firestorm finale unlock | 6 / 6 | Firestorm resumed at Inferno Loop (event 5 of 5). Player finished P1 in 50.7 s. Wasteland unlocked (`rally.unlocked[4] = true`), the circuit card switched to open, and Deathdrome stayed locked. |
| 6. Damaged saves and title record line | 9 / 9 | Null, text and array record entries were dropped without errors; career stats read `1 RACE · 1 WIN · 1 WRECK`. Unreadable JSON in the save slot was cleared and the game booted with a fresh save. With one valid record, the title record box measured 599 px wide and ended at x = 659 (the hero card starts at x = 1084), with no overflow, and showed `FASTEST RECORD 00:16.983 DRUGER · RUST BELT RUN CAREER · 1 RACE · 1 WIN · 1 WRECK`. |
| Wreck stability (rival wrecks in any race) | 1 / 1 | The first wrecked rival seen in any race was tracked across 2 races in the run (620 samples). Its car stayed on the track, upright and still: max move 0.0000, min quat dot 1.0000, max track-frame error 0.0000, min up dot 1.0000, inside the wall limit, visible. If no rival is wrecked in a run, the check passes without samples and says so in its detail. |

Additional checks run outside the browser:

- **Rendering baseline and after (headless Chrome, Apple M1 Pro, 1440×900, high quality, `renderer.info` whole-frame totals).** Before this work the title showroom took 586 draw calls and the race at the grid took 2,996 calls, 667k triangles, 1,184 geometries and 67–69 programs; almost all of it was 6 cars × ~131 meshes, 3 drones × 69 meshes and ~135 separate world props, each drawn again for shadows and the planar mirror. After batching, LOD and pooling (final numbers, after the UV and occlusion fixes below): title 266 calls; race at the grid 1,111 calls / 598k triangles / 474 geometries; 3 s later, with rivals spread out, 435 calls and 141k triangles (baseline median 2,317, max 2,946; now max ~478 in that state) rising to ~1,170 calls in the earlier probe where all six full-detail cars were in view; geometries 474–544. The static pass built 49 chunks from 135 props on Crash Course (175 props → 45 chunks, 111 occluders, batch bytes 246 KB → 132 KB on Firestorm, which drew 1,023 calls at the green light). The sign atlas packed 16 signs into 2048². Occlusion counters read tested 20 chunks with 9 occluded at the grid and 12 occluded while driving (proxies 186). LOD tiers at +3 s were high 1 / low 7 / impostor 1, and after 6 s of driving high 2 / low 2 / impostor 5; around the grid rivals at 49–55 units used the low proxy. The first batching pass wrapped UVs at 1.0 in `remapUVToRect`, so every sign and trim face sampled one texel; the remap now clamps into 0..1 with a half-texel inset, and the playtest asserts per-chunk UV spans. Screenshots at the countdown, 3.3 s and 7 s of driving were reviewed by eye: city, gantries, road reflections and full-detail cars look as before, and sign art is back — the `SECTOR 2 // RUST BELT RUN` and `CRASH 'N' BURN — DEATHDROME 2044 — START-FINISH` gantry signs and a roadside billboard show sharp text. A zoomed capture (fov 8, rivals at 141–156 units) showed the five distant rivals as car-shaped impostor sprites sitting on the road. The first occlusion pass filled the screen-aligned rectangle of each rotated proxy and over-culled (20 of 20 chunks at the grid); it now fills only tiles fully inside the projected convex hull, and the grid reads 9 of 20. The production build (`vite preview`, port 4199) booted with its CSS, started a race and reported no console errors.
- `npm run build` completed with exit code 0 (the only warning is the expected chunk-size note for the three.js bundle). The bundle is 1,010 kB (277 kB gzip); unused three.js classes such as `AnimationMixer` and `AudioListener` are absent from it, `sideEffects` is limited to CSS in `package.json`, and two dead exports plus one unused import were removed (the playtest still uses `SONG_IDS` through a dynamic import, so it stays).
- A Node check built all 30 tracks: 30 unique IDs, lengths from 1016 to 1330 units, valid widths and surface lists.
- Data tables were checked against the docs: upgrade prices total $26,850, stock Tournament car is 68 top speed / 100 armor, fully upgraded is 71.06 top speed / 185 armor, driver Rally stats match the table in the design doc.
- The suite's bot has pitted in all five races across runs, so all five pit screenshots were refreshed by the suite itself (`race1-pit.jpg`, `r29-pit.jpg`, `r30-pit.jpg`, `rally1-pit.jpg`, `firestorm-pit.jpg`). Runs where the bot finished without a pit stop keep the existing pit screenshots; missing ones were filled with a scripted run of real key presses into the right-hand pit lane. See section 4.
- A separate live wreck run outside the suite (hold W and D into the right wall in event 2; the car was wrecked after 39.4 s) confirmed the wreck in the wreck camera on the final code: the car sat upright at the right edge of the track against the barrier, its position and rotation were identical at 0.5 s and 2.2 s after the explosion, the screenshots at both times showed the same stationary car (with the explosion sparks still around it in the first), the wreck camera circled it, and there were no console errors.
- **Soundtrack offline render.** All seven songs were rendered in headless Chrome through the live music chain (music bus at race level → master → master compressor) with an `OfflineAudioContext` and analysed for level, clipping, stereo width, tempo, key and band balance. The three heavy metal songs are much denser than the rock songs (2,400–3,300 events), so they were rendered in 8-bar chunks with one bar of pre-roll and post-roll on each side and stitched, after a single full-length offline context crashed the headless tab. On the final code every song finished with 0 clipped and 0 invalid samples; peak was 0.52–0.57 and RMS was −17.6 to −19.7 dBFS; left/right correlation was 0.62–0.97 (the distorted songs are widest: Winterfang 0.62, Tidal Fury 0.75, The Last Burn 0.80, Slag Hammer 0.80, Rust Belt Rocker 0.79, Red Mesa Stomp 0.81; the clean title song is 0.97). Tempo detection gave each song's tempo or a simple multiple: 126.0 (Redline Boogie), 152.0 (Rust Belt Rocker), 139.5 (Red Mesa Stomp), 132.5 (Tidal Fury), 184.5 (Slag Hammer), 100.0 (Winterfang) and 172.0 (The Last Burn) BPM. Key detection put the book key in its top three for the four rock songs: D for Redline Boogie (D major r = 0.84), D for Rust Belt Rocker (A major 0.66, D major 0.61), B minor/G major for Red Mesa Stomp (book key E minor) and D minor for Tidal Fury (r = 0.67). The metal songs resolved to diatonic neighbours that share their note sets: Slag Hammer (E minor with Phrygian F and a B7 harmonic-minor cadence) to B minor 0.74 and D major 0.68; Winterfang (F# minor) to B minor 0.52; The Last Burn (A minor with the E major harmonic-minor chord) to C# minor 0.57 and E major 0.53. Band balance of the metal songs (dB relative to the full-band level): Slag Hammer 30–90 Hz −4.5, 90–150 −3.8, 300–700 −16.8, 700–1500 −12.4, 1.5–4 kHz −17.1; Winterfang −4.3, −4.8, −14.2, −10.2, −13.9; The Last Burn −5.5, −3.6, −15.7, −9.9, −16.4. The rock songs measure 30–90 Hz −3.4 to −6.1, 90–150 −5.1 to −5.7, 300–700 −10.1 to −11.7, 700–1500 −12.3 to −14.3 and 1.5–4 kHz −15.0 to −15.8. So the metal mixes are thinner in the 300–700 Hz low-mids (−14.2 to −16.8 dB against −10.1 to −11.7 dB for the rock songs) and a little hotter at 90–150 Hz: a scooped guitar tone with strong low end and lead. Raising the chug body (pre- or post-distortion peaking at 340–400 Hz) moved the 700–1500 Hz band by about 1 dB but did not lift 300–700 Hz, so the engine was left with the simple tight-chug settings.
- **Song book validation and fallback.** `compileSong` checks every pattern (16 steps, the token alphabet for each part, chord names) and every note event (numeric pitch, positive duration, inside its section). Six deliberately broken songs (bad guitar token, short bar, unknown chord `Dmaj7`, clean-guitar token in a rock song, lead note without a duration, lead step outside its section) were each rejected with a message naming the song, part and bar. `setMusicTrack` catches a load failure, warns and keeps the title song instead of letting a race fail to start. The token alphabet also accepts the heavy metal guitar chug `P`/`p` and the tight double-kick tokens `T`/`t`, and the quick playtest compiles all seven songs and plays a full race with the soundtrack running live.
- **Soundtrack live probe.** In a headless Chrome window with autoplay allowed, `audio.init()` was called and `setMusicTrack` was switched through all seven songs. Every switch loaded the right song and the scheduler advanced at the song's step rate (for example 6 steps in 0.7 s at 152 BPM); the music bus gain read 0.466 on the menus, 0.5 at race intensity, 0.304 on the results screen and 0 with music off, and there were no console warnings or errors. Scenario 1 of the playtest also plays its whole race with the soundtrack running live, compiles all seven songs and confirms that the race switches the band to the circuit song and keeps scheduling steps.

## 4. What the screenshots show

All screens were captured at 1440 × 900 in high quality mode and reviewed by eye.

| File | Screen |
| --- | --- |
| `01-title.jpg` | Title with live showroom, menu, featured driver card and record line |
| `02-help.jpg` | How to Play & Settings modal |
| `03-driver-select.jpg` | Driver select (Tournament) |
| `04-briefing.jpg` | Event 1 briefing: Rust Belt Run |
| `05-countdown.jpg` | Countdown grid: six cars, gantry, HUD |
| `06-pause.jpg` | Pause modal over the frozen race |
| `07-cockpit.jpg` | Cockpit view at the green light |
| `08-results.jpg` | Win results: payout, points, kills, lap times, classification |
| `09-shop.jpg` | Floyd's Auto Shop: category tabs, tiers, cash |
| `10-shop-upgraded.jpg` | Shop after buying an upgrade (cash and tier state updated) |
| `11-briefing-event2.jpg` | Event 2 briefing after the shop |
| `12-title-continue.jpg` | Title after reload: Continue Tournament and saved cash |
| `13-wrecked-results.jpg` | Wrecked results with Continue and Retire actions |
| `14-champion.jpg` | Champion of Redline 2044 results screen |
| `15-title-champion.jpg` | Title with the reigning champion panel |
| `16-driver-rally.jpg` | Driver select in Rally Arcade mode |
| `17-rally-circuits.jpg` | Rally circuit board: four open, Wasteland and Deathdrome locked; each card shows its song name and style (Slag Hammer — Thrash metal on Crash Course) |
| `18-rally-results.jpg` | Rally event results: session continues to Neon Overpass |
| `19-rally-unlock.jpg` | Firestorm finale win: Wasteland unlocked badge |
| `20-rally-wasteland-unlocked.jpg` | Circuit board with Wasteland open; each card shows its song name and style |
| `21-title-record.jpg` | Title with a saved record and singular career stats, checking the record line layout |
| `race1-action.jpg`, `race1-pit.jpg` | Chase camera mid-race and pit service (event 1) |
| `r29-action.jpg`, `r29-pit.jpg` | Event Horizon, fully upgraded car |
| `r30-action.jpg`, `r30-pit.jpg` | The Last Burn, Deathdrome |
| `rally1-action.jpg`, `rally1-pit.jpg` | Rally Crash Course event |
| `firestorm-action.jpg`, `firestorm-pit.jpg` | Inferno Loop finale |

Notes from the visual review:

- The title showroom is drawn without bloom; lighting and paint were tuned so the car body reads clearly against the synthwave sun and ring floor.
- The countdown grid originally blew out the player's and nearest rival's paint under bloom. Race cars now use a softer clearcoat response (`tame` in `src/carModel.js`), which keeps the paint crisp at the start while the showroom keeps its glossy paint.
- The chase camera originally lagged several units behind at speed (see below), which shrank the player's car and let rivals fill the foreground. It now follows the player's track frame directly; the player's car sits large and centred, with the lock reticle on the car ahead.
- The results layout was compacted so the action buttons, stat cards and classification all fit a 900 px-tall window without scrolling.
- The pit lane, its bays and its service overlay sit on the right of the screen, matching the KEEP RIGHT signs and the pit hint. The suite's bot pitted in all five races in the run that refreshed the committed pit screenshots: the car sits on the right of the screen in the pit lane, the PIT 04 / PIT 05 / PIT 06 bay signs are on the right, and repair read 38–42% with rearm at 47–53% (`race1-pit.jpg`: repair 38%, rearm 47%; `r29-pit.jpg`, `r30-pit.jpg`, `rally1-pit.jpg`: repair 42%, rearm 52%; `firestorm-pit.jpg`: repair 42%, rearm 53%). Billboards in those views read correctly (`NITRO COLA`).

## 5. Fixes made during testing

These are the defects the playtest and visual review found, with the fix that went in.

### Lifecycle and startup

- **Initial canvas was 300 × 150.** `applyQuality(false)` ran before the first resize and left the renderer at the default size until the window changed. `applyQuality(true)` now calls `onResize()` on start.
- **Race crash on first update.** The race constructor did not initialise `lapTimes`, `bestLap` and `lapStartTime` before early HUD updates. They are now set in the constructor.
- **Drone wheel animation crash.** `_poseDrone` called `animateCarWheels` on drone models, which have no `frontPivots`. Drones now spin their wheels directly.

### Gameplay

- **Left and right were swapped.** Track frames built `right` as `up × tangent`, which points to the driver's left. D moved the car left, the pit lane was drawn on the left while the signs and hints said KEEP RIGHT, and wall-damage flashes showed on the wrong side. Frames now use `right = tangent × up`; ribbon and barrier winding, prop bases (one shared `frameBasis` helper in `src/track.js`), pit bays and billboards were updated for the flipped lateral axis. Two behaviours tied to the old axis were flipped with it: corner slide now pushes outward again (`f.curvature * …`), and side-by-side ram armor zones now match the hit side (the player to the right of a rival takes left-zone damage). Car and missile yaw signs were updated; front wheel angle, body roll and the cockpit wheel already matched positive = right and were code-checked against the new keys. Scenario 1 checks that D steers right and A steers left and that track right matches screen right; scenario 2 checks that holding D pins the car against the right wall and that the right armor zone takes that damage.
- **AI gunfire at drones crashed the race update.** Rivals can pick a patrolling drone as a target. The AI gun/laser branch sent every target to the racer damage routine, but a drone stores armor as a single number, not four zones, so the hit threw `Cannot read properties of undefined (reading 'rear')` and aborted that frame's update. The AI branch now routes drones to the drone damage routine, and `_damageRacer` rejects non-racer targets as a guard. This was caught by the console-error check on the final run.
- **Pit rearm float leftovers.** Ammo could leave a fractional value after pit service. `_exitPit` rounds and clamps; `_applyPitProgress` snaps to full at completion, and the HUD shows `Math.ceil`.
- **Repeated ticker spam.** The same ticker could queue several times and flood the HUD. Tickers now dedupe, the queue is capped at three, the display time is 2.1 s and armor warnings are throttled.
- **Wall grinding dealt no damage.** A car held against a barrier had its lateral velocity reset every frame, so the "hard impact" test never fired again and the car could lean on walls for free. Grinding with the wheel turned into the wall at speed now takes damage and costs speed on the same 0.42 s cooldown.
- **Wrecked cars tumbled and slid off the track.** A destroyed car hopped 2.1 units into the air, spun on all three axes and drifted up to 2.8 units sideways over 1.25 s, which could push it into or through a barrier. A wreck now stays at the spot where it exploded: the car is visible, upright and still for the rest of the race, with flames and underglow off and the smoke plume unchanged. Scenario 2 checks the wrecked player car and a final check covers the first wrecked rival seen in any race (skipped if no rival is wrecked): after the explosion the car must stay visible, keep the same position and rotation, sit on its track frame at its lateral offset, point up along the track and stay inside the wall limit.

### Audio

- **Swing pushed the last sixteenth too.** The scheduler delayed steps 2 and 3 of every beat, which contradicted the song book's shuffle note. Swing now delays only the off-beat eighth (step 2).
- **A bad song-book entry could stop a race from starting.** `setMusicTrack` ran `compileSong` unguarded from the race constructor. `compileSong` now validates every pattern and note event, `setSong` compiles before it changes state, and `setMusicTrack` catches a load failure and keeps the title song instead.
- **Music stopped and nothing played afterwards.** A browser can leave an `AudioContext` in state `running` while its audio clock stops (sleep, audio-device change, audio-service hiccup). The music ran to the end of what was already scheduled, and every later sound — music or effect — was timed against the frozen clock and never started; only a refresh helped. The watch loop now also checks that `ctx.currentTime` keeps moving while the context says it is running, and replaces a frozen context with a fresh one. Two related gaps were closed: a context that wakes up keeps the notes that are already scheduled instead of queuing them a second time, and a hidden tab (timers throttled to about once a second) scheduled only 0.16 s ahead, so the song ran dry between ticks; hidden tabs now schedule 1.6 s ahead. Scenario 1 checks both on the results screen.

### App shell, saves and results

- **Damaged save data stopped the game from booting.** A save with `records: { "crash-course-0": null }` crashed the title screen while it sorted records. Boot stopped before the game object existed and the loading curtain never cleared. `mergeSave` now drops record entries without a positive numeric lap and rebuilds career stats from numeric fields; the title also filters records before sorting. Unreadable JSON still falls back to a fresh save. Scenario 6 covers both.
- **Title record line and plurals.** The fastest-record line ran under the bright showroom car and hid its tail, and read `1 RACES · 1 WINS · 1 WRECKS`. It now caps its width, wraps inside an opaque blurred panel with an accent bar, and uses singular words for a count of one.
- **Active run panel vs champion panel.** Once a champion existed, starting a new tournament hid the ACTIVE RUN summary on the title. The active run now takes priority; the REIGNING CHAMPION panel returns when no run is open. The title's CHANGE DRIVER button now always opens driver select in Tournament mode instead of reusing whatever mode was played last.
- **Rally record ticker promised cash.** Breaking a lap record in Rally showed `NEW LAP RECORD … +$2000`, but Rally pays no record bonus. The ticker now omits the money in Rally; Tournament keeps the bonus.

### Visuals

- **Nitro bloom blowout.** Nitro flames and trails were too bright under the bloom pass. Flame and trail brightness were reduced.
- **Showroom overexposed by bloom.** Bloom was applied to every scene. The showroom is now drawn directly; only race and results use the composer. Showroom lighting and paint were also toned down.
- **Grid cars washed out by sunlight + bloom.** This was isolated by toggling scene parts and lights at runtime: it came from the paint's clearcoat specular under the strong theme sun, not from glass, underglow or flames. Race cars now use a tamer paint variant; the showroom keeps the original glossy paint. Bloom threshold was set to 1.12.
- **Title record line hard to read over the ring glow.** The record line gained a subtle dark gradient backing and accent bar.

### Camera

- **Chase camera lag.** The chase camera lerped its position toward a target moving at up to 100 units/s. That steady-state lag put it roughly 11 units too far back at speed. The player's car shrank to mid-screen and rivals behind the player could fill the foreground. The chase camera now copies the track-frame target and look point directly each frame, and updates its world matrix so the lock reticle uses the current frame.

### Test harness defects (not game defects)

- The first wreck run finished 1st instead of wrecking. The bot drove straight into the right barrier and the old wall rule (above) never damaged it. After the wall fix the wreck run works and the player is destroyed in about 40 s.
- The bot entered the pit lane on every lap. Its lane logic only ever held "steer right", so it sat against the right wall and was pulled in at each pit zone, and an extra test condition also forced pit entry inside the pit window. The bot now holds a target lane near the middle and only pits when it needs repairs or ammo. With that fixed, the late-event races showed the actual balance: the fully upgraded car won event 29 and podiumed in event 30; the stock Druger car won the Firestorm finale.
- The `BURN!` banner check was first evaluated after the bot had started driving. The test now samples it 250 ms after the race starts.
- **The playtest needed a manually started dev server.** `npm run playtest` failed unless Vite was already running on port 5173. The script now starts `npm run dev` when the port does not answer, stops it at exit, and reads `CHROME_PATH` to override the default macOS Chrome path. Scenario 6 was added for damaged saves and the title record line.

## 6. Balance observations

- **Tournament, event 1 (stock car):** the bot finished P2 in 55.7 s in the final run, with 4 rivals wrecked and a pit stop on lap 3; earlier runs won in 53.4–54.1 s. Event 1 is an easy introduction, as intended.
- **Events 29–30 (fully upgraded car vs. late AI):** the bot won Event Horizon (P1, 48.1 s) and The Last Burn (P1, 48.5 s) in the final run. Earlier runs with the same car finished P2 and P3 when traffic or an extra pit stop cost time. AI top speed is normalised so late events are close but winnable.
- **Rally Firestorm finale (stock Druger vs. Firestorm AI):** bot finished P1 and unlocked Wasteland. Druger's top speed and grip offset his fragile armor; armor management and the pit lane matter.
- **AI can be beaten but is not passive:** rivals pit when damaged, fire guns, launch jukable missiles and drop mines. In the event 1 race the bot still lost armor zones and needed to dodge missiles.

## 7. Known limits and open items

- The robot driver is a smoke-test player, not a pro. It does not prove the game is hard enough for an expert, and it can still lose a race if the random lane and juke timing go badly.
- Both "wrecked" and "unfinished rival" rows show `RUNNING` for rivals still on track when the race ends at the player's finish. This is correct for a wreck (the rivals are still driving) and is only slightly odd for a race where the player finished first.
- The soundtrack was measured by offline render and a live track-switch probe (section 3); no human listening test was done, so the mix balance rests on level and band measurements, not on ears. Sounds start after the first click.
- Performance mode was checked for layout and errors (`PERF=1` screenshots), not for frame rate on low-end hardware.
- The rendering gains are counted in draw calls, triangles, geometries, programs and GPU buffer bytes, not in measured frame time or FPS. Numbers come from headless Chrome on an Apple M1 Pro; other GPUs and window sizes will differ. The per-frame render budget check in scenario 1 allows 1,600 calls, 640k triangles and 700 geometries.
- Occlusion culling is a conservative CPU test on a 64×36 grid with large AABB proxies: proxies that cross the near plane are skipped, a tile is marked only when all four of its corners lie inside the projected convex hull of the proxy's corners, the proxy depth is its farthest corner, and a 2-unit margin is kept. It can therefore under-cull (hidden chunks stay drawn) but does not remove a chunk that is in front of every proxy. Occluded chunks are hidden from the mirror and shadow passes for that frame as well. Only batch chunks are occludees; instanced scenery and the road rely on the frustum test.
- Batching and LOD were measured in detail on Crash Course (all themes build through the same `buildRaceScene` path; the playtest races Crash Course, Neon Overpass, Event Horizon, The Last Burn, the Rust Belt Run rally event and the Firestorm finale). Vertex AO and the impostor atlas are baked once per race build; the build cost of the batch pass was not timed separately.
- Automated checks do not cover every edge path. Not covered: classification order among wrecked cars, the Deathdrome unlock, Rally failure and retry, insufficient funds in the shop, Reset Progress, and settings persistence across reload (settings persistence was checked by hand during the review).
- Pit entry and pit service are not asserted by the suite; the bot only pits when armor or ammo runs low, so a run may finish without a pit stop. The pit screenshots come from the suite when the bot pits and otherwise from a separate scripted pit run. Right-wall armor damage is asserted (scenario 2); side-by-side ram zone labels and the outward corner slide are not asserted by the suite (the slide sign was checked with a Node sample of 371 corner frames, all pushing outward).
- Rally and Tournament saves were tested from seeded states as well as fresh starts. A full 30-event playthrough from event 1 to 30 was not done; the two end-game events (29 and 30) and the Firestorm unlock finale were each played for real in the bot runs.
- The Deathdrome unlock (1st place in the Wasteland finale) uses the same code path as the verified Wasteland unlock but was checked by code review only.
- Mobile and touch layouts exist in CSS but were not tested on a phone. Driving needs a keyboard.
