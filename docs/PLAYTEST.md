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

`scripts/playtest.mjs` is an end-to-end test. It does not call internal cheat functions to drive the car. A small **bot** reads the HUD state (`window.__cnb.state.race`) for feedback, then presses real keys: `KeyW`, `KeyS`, `KeyA`, `KeyD`, `Space`, `ShiftLeft`, `Digit1`/`Digit3`/`Digit4` and `KeyC`, plus real clicks on menu buttons. It plays full 3-lap races: accelerate, hold a lane near the middle, steer to juke inbound missiles, launch missiles under lock, drop mines on tailgaters, use nitro, and enter the pit lane when armor is low or all ammo is spent.

The test asserts on visible DOM state, the saved game in `localStorage` and the results payload: screen names, HUD values, banners, tickers, classification, points, money, records, unlocks, `save.champion`, and console/page errors.

The script is self-contained: if `http://127.0.0.1:5173` does not answer, it starts `npm run dev`, waits for it, and stops it on exit. Screenshots are written to `public/screenshots/` (tracked files, so a run refreshes them in the working tree).

The test has six scenarios:

1. **Tournament from scratch** — boot, title, help and quality toggle, driver select, briefing, countdown, pause during countdown, camera toggle, race 1, results, shop purchase, next-event briefing, reload, Continue.
2. **Wreck, continue, pause restart** — a seeded event 2 save; pause → restart; then a wreck run (hold throttle and steer hard into the wall with damage fixed to walls) until the player is destroyed; verify failure results, Continue decrement and kept cash/upgrades; quit to title keeps the tournament.
3. **Championship run** — a seeded save at event 29 of 30 with a fully upgraded car and 420 points; two real races (Event Horizon, The Last Burn) through the shop and into the champion screen, champion save and title display.
4. **Rally flow** — fresh save; Rally Arcade → driver select in rally mode → circuit board (Wasteland and Deathdrome locked; locked card refuses entry) → real race on Rust Belt Run → podium advances the session to event 2 (Neon Overpass) and records the clear.
5. **Firestorm finale unlock** — seeded save with Crash Course, Whiplash, Shockwave cleared and Firestorm tracks 1–4 cleared; Rally → Firestorm → finale (Inferno Loop); a 1st place finish unlocks Wasteland; the circuit board shows Wasteland open and Deathdrome still locked.
6. **Damaged saves and title record line** — boots with a save whose `records` hold null, text and array entries (expects no crash, bad records dropped, singular career words); boots with unreadable JSON in the save slot (expects a fresh save); boots a clean save with one record and checks that the title record line fits its box, clears the hero card and shows `FASTEST RECORD … 1 RACE · 1 WIN · 1 WRECK`.

Useful commands:

```bash
node scripts/playtest.mjs            # all scenarios, about 5–6 minutes
node scripts/playtest.mjs quick      # scenario 1 only
node scripts/playtest.mjs late       # scenarios 3–5 only
node scripts/playtest.mjs late s3    # scenario 3 only
node scripts/playtest.mjs late s45   # scenarios 4–5 only
node scripts/playtest.mjs s6         # scenario 6 only
```

Screenshots are written to `public/screenshots/`.

## 3. Final result

Final full run: **78 / 78 checks passed**, exit code 0, no console errors or page errors in any scenario. The run began with no dev server running, started it automatically and stopped it when the suite ended.

| Scenario | Checks | Key observations |
| --- | --- | --- |
| 1. Tournament from scratch | 33 / 33 | Race 1 won in P1 at 53.781 s (best lap 17.033 s, new record, one rival wrecked). Payout $4,500 ($2,000 finish + $500 kill + $2,000 record). Gun upgrade bought for $700, cash $4,500 → $3,800. Reload kept event 2, cash and the tier-1 gun. Continue resumed the event 2 briefing. |
| 2. Wreck, continue, pause restart | 8 / 8 | Pause restart gave a fresh countdown. Wreck run ended in results after 42.2 s, classified P6 and destroyed. Continue offered and used: continues 3 → 2, event 2 kept, cash and upgrades kept. Quit to title kept the active tournament. |
| 3. Championship run | 13 / 13 | Seeded at event 29 of 30 with every upgrade at tier 3. Event Horizon won in P1 (49.0 s, max 103 u/s), The Last Burn won in P1 (48.4 s). Headline `CHAMPION OF REDLINE 2044`. Saved champion `{ driverId: "druger", date: "2026-12-23" }`, active tournament cleared, and the title showed the reigning champion. |
| 4. Rally flow | 10 / 10 | Rally opened in rally mode with 6 drivers. Circuit board showed 6 circuits; Wasteland and Deathdrome locked; a locked card refused entry with a notice. Rust Belt Run won in P1 (50.3 s), session advanced to Neon Overpass (event 2 of 5), save recorded `crash-course-0` cleared. |
| 5. Firestorm finale unlock | 6 / 6 | Firestorm resumed at Inferno Loop (event 5 of 5). Player finished P1 in 50.5 s. Wasteland unlocked (`rally.unlocked[4] = true`), the circuit card switched to open, and Deathdrome stayed locked. |
| 6. Damaged saves and title record line | 8 / 8 | Null, text and array record entries were dropped without errors; career stats read `1 RACE · 1 WIN · 1 WRECK`. Unreadable JSON in the save slot was cleared and the game booted with a fresh save. With one valid record, the title record box measured 599 px wide and ended at x = 659 (the hero card starts at x = 1084), with no overflow, and showed `FASTEST RECORD 00:16.983 DRUGER · RUST BELT RUN CAREER · 1 RACE · 1 WIN · 1 WRECK`. |

Additional checks run outside the browser:

- `npm run build` completed with exit code 0 (the only warning is the expected chunk-size note for the three.js bundle).
- A Node check built all 30 tracks: 30 unique IDs, lengths from 1016 to 1330 units, valid widths and surface lists.
- Data tables were checked against the docs: upgrade prices total $26,850, stock Tournament car is 68 top speed / 100 armor, fully upgraded is 71.06 top speed / 185 armor, driver Rally stats match the table in the design doc.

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
| `17-rally-circuits.jpg` | Rally circuit board: four open, Wasteland and Deathdrome locked |
| `18-rally-results.jpg` | Rally event results: session continues to Neon Overpass |
| `19-rally-unlock.jpg` | Firestorm finale win: Wasteland unlocked badge |
| `20-rally-wasteland-unlocked.jpg` | Circuit board with Wasteland open |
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

## 5. Fixes made during testing

These are the defects the playtest and visual review found, with the fix that went in.

### Lifecycle and startup

- **Initial canvas was 300 × 150.** `applyQuality(false)` ran before the first resize and left the renderer at the default size until the window changed. `applyQuality(true)` now calls `onResize()` on start.
- **Race crash on first update.** The race constructor did not initialise `lapTimes`, `bestLap` and `lapStartTime` before early HUD updates. They are now set in the constructor.
- **Drone wheel animation crash.** `_poseDrone` called `animateCarWheels` on drone models, which have no `frontPivots`. Drones now spin their wheels directly.

### Gameplay

- **AI gunfire at drones crashed the race update.** Rivals can pick a patrolling drone as a target. The AI gun/laser branch sent every target to the racer damage routine, but a drone stores armor as a single number, not four zones, so the hit threw `Cannot read properties of undefined (reading 'rear')` and aborted that frame's update. The AI branch now routes drones to the drone damage routine, and `_damageRacer` rejects non-racer targets as a guard. This was caught by the console-error check on the final run.
- **Pit rearm float leftovers.** Ammo could leave a fractional value after pit service. `_exitPit` rounds and clamps; `_applyPitProgress` snaps to full at completion, and the HUD shows `Math.ceil`.
- **Repeated ticker spam.** The same ticker could queue several times and flood the HUD. Tickers now dedupe, the queue is capped at three, the display time is 2.1 s and armor warnings are throttled.
- **Wall grinding dealt no damage.** A car held against a barrier had its lateral velocity reset every frame, so the "hard impact" test never fired again and the car could lean on walls for free. Grinding with the wheel turned into the wall at speed now takes damage and costs speed on the same 0.42 s cooldown.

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

- **Tournament, event 1 (stock car):** the bot won in 53.8 s, P1, with 1 rival wrecked and 3 drones scrapped. Event 1 is an easy introduction, as intended.
- **Events 29–30 (fully upgraded car vs. late AI):** the bot won Event Horizon (P1, 49.0 s) and The Last Burn (P1, 48.4 s) in the final run. Earlier runs with the same car finished P2 and P3 when traffic or an extra pit stop cost time. AI top speed is normalised so late events are close but winnable.
- **Rally Firestorm finale (stock Druger vs. Firestorm AI):** bot finished P1 and unlocked Wasteland. Druger's top speed and grip offset his fragile armor; armor management and the pit lane matter.
- **AI can be beaten but is not passive:** rivals pit when damaged, fire guns, launch jukable missiles and drop mines. In the event 1 race the bot still lost armor zones and needed to dodge missiles.

## 7. Known limits and open items

- The robot driver is a smoke-test player, not a pro. It does not prove the game is hard enough for an expert, and it can still lose a race if the random lane and juke timing go badly.
- Both "wrecked" and "unfinished rival" rows show `RUNNING` for rivals still on track when the race ends at the player's finish. This is correct for a wreck (the rivals are still driving) and is only slightly odd for a race where the player finished first.
- Audio was checked by construction and during tests with autoplay allowed, but no audio capture or loudness measurement was done. Sounds start after the first click.
- Performance mode was checked for layout and errors (`PERF=1` screenshots), not for frame rate on low-end hardware.
- Automated checks do not cover every edge path. Not covered: classification order among wrecked cars, the Deathdrome unlock, Rally failure and retry, insufficient funds in the shop, Reset Progress, and settings persistence across reload (settings persistence was checked by hand during the review).
- Rally and Tournament saves were tested from seeded states as well as fresh starts. A full 30-event playthrough from event 1 to 30 was not done; the two end-game events (29 and 30) and the Firestorm unlock finale were each played for real in the bot runs.
- The Deathdrome unlock (1st place in the Wasteland finale) uses the same code path as the verified Wasteland unlock but was checked by code review only.
- Mobile and touch layouts exist in CSS but were not tested on a phone. Driving needs a keyboard.
