# Crash 'N' Burn: Redline 2044

A browser-based 3D combat racing game inspired by Crystal Dynamics' **Crash 'N' Burn** (3DO, 1993). Race, shoot and survive across 30 procedural tracks in six Deathdrome circuits.

> **Fan-made tribute.** Not affiliated with or endorsed by Crystal Dynamics or the original rights holders. All code, 3D models, tracks, textures, music and sound are made for this project. The six driver portraits are AI-generated for this project.

![Title screen](public/screenshots/01-title.jpg)

## Features

- **Two modes.** A 30-event Tournament with money, Floyd's Auto Shop upgrades and a championship crown, plus Rally Arcade: five-event circuit sessions with stock cars and unlockable Wasteland and Deathdrome circuits.
- **Six drivers, six cars.** Fang, Druger, Tasman Twix, Max Amillion, Klaw and Rocker, each with a distinct 3D car body and stats.
- **30 tracks, six themes.** Sunset scrapyard, red canyon, storm breakwater, volcanic foundry, frozen badlands and an orbital neon arena. Hills, banked turns, oil, water, mud, ice, steel and glass surface zones.
- **Combat racing.** Four weapons (Vulcan MG, Pulse Laser, Odin Missile, HEAV Mine), homing missiles that can be juked, rear-dropped mines, patrolling drones, and a marked Track Champion worth extra cash.
- **Four-zone armor.** Front, rear, left and right zones take damage on their own. Any zone at zero destroys the car.
- **Pit stops.** Keep right before the start/finish straight to enter the pit lane. Lift off to repair and rearm, or hold throttle to leave early with partial work.
- **Floyd's Auto Shop.** Six upgrade families, four tiers each. Tier stats, prices, current-build stats and OWNED / NEXT / LOCKED states.
- **Chase and cockpit cameras**, live track map, standings, lock reticle and a results screen that explains every point and dollar.
- **Original rock 'n' roll and heavy metal soundtrack and SFX**, synthesised live with the Web Audio API. No audio files. Seven songs: four rock 'n' roll and three heavy metal. Crash Course, the first circuit and open from the start, plays thrash metal ("Slag Hammer"); Whiplash and Shockwave play desert rock and hard rock; Firestorm plays rock 'n' roll; Wasteland and Deathdrome play doom-flavoured heavy metal and a twin-guitar power metal anthem. Each Rally circuit card shows its song name and style.
- **Saves progress** in the browser (localStorage): tournament, records, rally clears, unlocks and champion.
- **High and Performance graphics modes.** High adds an HDR sky environment, soft shadows, ambient occlusion, planar road and floor reflections, subsurface scattering on water, ice and glass, volumetric light shafts, speed and nitro motion blur, wheel spray and tire smoke particles, bloom, FXAA and a per-circuit colour grade. Performance mode draws the scene directly with no post pipeline. Both modes share a batched static world on a 4×4 trim sheet with a packed sign atlas, baked vertex AO, quantized meshes, frustum and CPU occlusion culling, three-tier vehicle LOD (full model, low proxy, baked billboard impostor), pooled effects and projectiles, and a uniform-driven combined reflection/subsurface shader.

![Race action](public/screenshots/race1-action.jpg)
![Floyd's Auto Shop](public/screenshots/09-shop.jpg)

## Run it

You need Node.js 20 or newer and a modern desktop browser with WebGL2.

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` and click once to turn on audio.

Build a production bundle and preview it:

```bash
npm run build
npm run preview
```

The built site is static and lives in `dist/`.

## Controls

| Key | Action |
| --- | --- |
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake |
| `A` `D` / `←` `→` | Steer left / right |
| `Space` | Fire the selected weapon (hold for guns) |
| `Shift` | Nitro boost (needs throttle) |
| `Q` `E` / `1`–`4` | Cycle / select weapon, or click a weapon slot |
| `C` | Toggle chase / cockpit camera |
| `P` / `Esc` | Pause |

Gamepad and touch driving are not supported. Menus work with mouse or keyboard.

## How to play

- **Goal:** finish in the top three of a 3-lap race against five rivals.
- **Armor:** four zones. Watch the armor panel; if any zone reaches zero, you are wrecked.
- **Pit stops:** keep right in the pit zone before the line to enter. Lift off the throttle to finish repairs and rearming; hold throttle to exit fast with partial repairs.
- **Earn:** prize money for 1st–3rd, cash and points for wrecking rivals, drones and the Track Champion, and $2,000 for a new lap record. Money scales up in later circuits.
- **Tournament:** every driver starts stock. Spend winnings at Floyd's Auto Shop between events. You have three Continues. Finish event 30 on the podium to become Champion of Redline 2044.
- **Rally Arcade:** pick a circuit and any driver; cars use driver stats and no upgrades. Win the **Firestorm** finale (Inferno Loop) in 1st place to unlock **Wasteland**. Win the **Wasteland** finale (Aurora Abyss) in 1st place to unlock **Deathdrome**.

Full rules and design notes are in [docs/DESIGN.md](docs/DESIGN.md).

## Screenshots

| | |
| --- | --- |
| ![Driver select](public/screenshots/03-driver-select.jpg) | ![Countdown](public/screenshots/05-countdown.jpg) |
| ![Cockpit view](public/screenshots/07-cockpit.jpg) | ![Results](public/screenshots/08-results.jpg) |
| ![Rally circuits](public/screenshots/17-rally-circuits.jpg) | ![Champion](public/screenshots/14-champion.jpg) |

The files in `public/screenshots/` are captured by the automated playtest.

## Playtest

The game ships with an end-to-end browser playtest. It drives real races with a robot driver that sends real keyboard input, then checks results, saves, the shop, championship, rally unlocks and error logs.

```bash
npm run playtest          # full run (about 5 minutes)
npm run playtest -- quick # first race, shop and reload only
```

The script starts the dev server itself if none is running at `http://127.0.0.1:5173`, uses `playwright-core` with the local Google Chrome install, and writes fresh screenshots to `public/screenshots/`. On other systems, set `CHROME_PATH` to your Chrome or Chromium binary. See [docs/PLAYTEST.md](docs/PLAYTEST.md) for scenarios, results and fixes found during testing.

## Tech

- [three.js](https://threejs.org/) 0.188 (WebGL renderer, post-processing bloom, procedural geometry and materials)
- [Vite](https://vite.dev/) 8 (dev server and production build)
- Plain ES modules and CSS. No UI framework.
- Fonts via `@fontsource`: Bebas Neue, Rajdhani, Chakra Petch, Share Tech Mono.
- `playwright-core` drives the headless Chrome playtest.

Source layout: `src/main.js` (app shell and menus), `src/race.js` (race engine), `src/track.js` (track generator), `src/world.js` + `src/worldArt.js` (race world), `src/carModel.js` (cars), `src/showroom.js` (title showroom), `src/effects.js` (particles), `src/audio.js` (sound effects and music scheduler), `src/soundtrack.js` (live rock and heavy metal band engine), `src/songs.js` (rock song book), `src/songs-metal.js` (heavy metal songs), `src/data.js` (drivers, circuits, weapons, upgrades, scoring), `src/styles.css` (UI).

## Documentation

- [Design and architecture](docs/DESIGN.md)
- [Playtest log](docs/PLAYTEST.md)
- [Research on the original Crash 'N' Burn (1993)](docs/RESEARCH.md)
