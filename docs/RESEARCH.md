# Research: Crash 'N' Burn (1993)

This document records the research behind **Crash 'N' Burn: Redline 2044**. The goal is to understand the original Crystal Dynamics game and carry its ideas into a modern browser-based 3D racing game. It is not a copy of the original code or assets.

## 1. Fact sheet

| Item | Detail |
| --- | --- |
| Title | Crash 'N' Burn |
| Developer / publisher | Crystal Dynamics |
| Platform | 3DO Interactive Multiplayer (launch title and North American pack-in game) |
| Release | North America: October 4, 1993. Japan: March 26, 1994. |
| Design leads | Mark Cerny (designer), Mark Wallace (producer), David Burke (director), Bill Mitchell and Bill Willis (programmers) |
| Music | Burke Trieschmann |
| Genre | Futuristic combat racing / vehicular combat |
| Players | 1 |
| Setting | Post-apocalyptic 2044; the Deathdrome racing championship |
| Content | 2 modes, 6 drivers/cars, 6 circuits x 5 tracks = 30 tracks |

Note: Crystal Dynamics' own project page and some databases list a March 1993 date. Wikipedia, MobyGames, Giant Bomb and 3DO World place the release on October 4, 1993, with a Japanese release on March 26, 1994. This project follows the October 1993 date.

## 2. What made the original distinct

- **Racing and shooting are one loop.** It is not an arena shooter. You race a closed 3D circuit while guns, lasers, missiles and rear-dropped hazards fight over the same road.
- **Fully 3D tracks, sprite cars.** The tracks were real-time 3D with hills, drops, banked turns, tunnels, water and mud. Cars were pre-rendered sprites, so they looked detailed but turned stiffly. Reviews of the time praised the speed and draw distance.
- **Damage is directional.** Four quadrants (front, rear, left, right) take damage independently. The dashboard diagram shows each zone as green, flashing yellow (slight), flashing red (moderate) or solid red (severe, likely fatal on the next hit).
- **Pit stops are a gamble.** Every track has one pit. It repairs armor and reloads ammunition over time. You can leave at any time by accelerating; leaving early keeps partial repairs. Pit time counts against your race time and lets rivals pass.
- **Weapons are limited by ammo.** Guns, energy weapons, missiles and rear hazards all draw from their own ammunition pools. Getting hit from behind with no mines is a real problem.
- **Simple guided driving.** The original is an arcade game, not a simulation. You steer along the track, cannot drive backward around the circuit or fall off, and slide a little on low-grip surfaces.
- **A soundtrack of its era.** Grungy MIDI-style rock, cheesy full-motion-video driver introductions, a cluttered video-disc-style interface and loud, lurid colors. The presentation is as memorable as the racing.

## 3. Modes

### Rally

- Play any unlocked circuit. Each circuit has five tracks.
- Finish 1st, 2nd or 3rd to advance. Finish 4th or lower and you rank out.
- You start with three Continues. A Continue lets you re-race the track.
- There are no upgrades in Rally mode. Rally exists to learn tracks and cars.
- Four circuits are available at the start: Crash Course, Whiplash, Shockwave and Firestorm.
- Winning Firestorm in 1st place unlocks Wasteland.
- Winning Wasteland in 1st place unlocks Deathdrome.

### Tournament

- The main mode. Start as a rookie in Crash Course with a stock car; every driver starts equal in the original.
- Top-three finishes advance. You earn prize money from placement, kills, damage and setting a new lap record.
- Between races, spend money at **Floyd's Auto Shop** on guns, energy weapons, missiles, hazards, armor and special enhancements.
- Tournament progress saves automatically after each race.
- Three Continues per tournament. Continue or restart if you rank out; run out and the tournament ends.
- Clear all six circuits to become Deathdrome World Champion.

## 4. Drivers and cars

| Driver | Car | Strength | Rally stats (speed / acceleration / armor) |
| --- | --- | --- | --- |
| Fang | Hammerhead | Firepower | 270 / Awesome / Great |
| Druger | Vortex | Speed | 310 / Poor / Poor |
| Tasman Twix | Caretaker | Balance | 300 / Fair / Good |
| Max Amillion | Assassin | Speed | 320 / Poor / Poor |
| Klaw | Sniper | Balance | 295 / Good / Fair |
| Rocker | Flatliner | Firepower | 290 / Great / Good |

The manual highlights a "superior attribute" per driver (firepower, speed or balance); Giant Bomb lists detailed speed, acceleration and armor values. The original cast was played by live-action actors in FMV introductions.

## 5. Circuits

| # | Circuit | Unlock in Rally | Character in Redline 2044 |
| --- | --- | --- | --- |
| 1 | Crash Course | Open | Sunset industrial ruins and elevated highway. Asphalt focus. |
| 2 | Whiplash | Open | Red canyon quarry and rust belt. Mud sections. |
| 3 | Shockwave | Open | Storm-lashed sea wall and flooded docks. Water sections. |
| 4 | Firestorm | Open | Volcanic foundry and slag hills. Steel bridge and ash. |
| 5 | Wasteland | Win Firestorm | Frozen toxic badlands under aurora light. Ice sections. |
| 6 | Deathdrome | Win Wasteland | Orbital neon arena. Glass roadway, the final test. |

Each circuit has five tracks. The original tracks are remembered as visually similar, with hills, drops, tunnels and surface changes (water, mud, ice, oil). Redline 2044 procedurally generates five distinct layouts per circuit, so all 30 tracks exist and are playable.

## 6. Weapons, hazards, armor and upgrades

The manual's Kill Toys catalog groups equipment into six families:

- **Guns:** .30 rifle, .30 machine gun, .50 rifle, flamethrower, 40 mm grenade launcher, Vulcan minigun, Hellfire rotogun.
- **Energy weapons:** pulse laser, twin laser, photon gun, fusion caster, flash laser, stiletto laser, plasma sun gun.
- **Missiles:** rocket pack, TOW, Odin's Eye radar missile, Wild Devil IR missile, Starburst, Black Widow, Bulls-Eye.
- **Rear hazards:** wheel spikes, HEAV road mine, acid mine, magnetic mine, Bombot, penetrator mine, vortex mine.
- **Armor:** steel plate, Kevlar, reactive, reflective, regenerative, ceramic.
- **Special items:** nitro boost, combat tires, polarized glass, auto flare gun, auto chaff gun, taser coil. The manual also mentions black-market items.

Black-market items listed in period cheat guides include the stealth generator, polarity inverter, targeting computer, doomsday missile, 120 mm Gauss gun and Dragon Laser.

## 7. HUD, views and scoring

- **Chase Car view:** camera behind the car. Speedometer frame turns green when searching and red on target lock. Weapon info appears in this view.
- **Cockpit view:** first-person dashboard with steering wheel, rear-view display, delivery systems, overhead track scan, hazard lights and weapon info.
- **Overhead Track Scan:** minimap with a flashing red dot for the player, white dots for moving cars and dark gray dots for destroyed cars.
- **Targeting crosshairs:** green when idle, flashing red while searching, solid red on lock. Square = gun, round = missile, triangle = energy weapon.
- **Scoring:**

| Result | Points | Prize money |
| --- | --- | --- |
| 1st place | 10 | $2,000 |
| 2nd place | 8 | $750 |
| 3rd place | 5 | $500 |
| Driver killed | 8 each | $500 |
| Drone killed | 1 each | $100 |
| Champion killed | 16 | $1,000 |
| New lap record | 0 | $2,000 |

Prize money scales up in later circuits. Destroyed cars keep their finishing order by elimination: if a car dies while two rivals are running, it finishes 3rd.

## 8. Reception and legacy

Contemporary reviews praised the visuals and sense of speed. GamePro called it some of the best home racing graphics at the time and GameFan named it Best Driving Game of 1993. Critics also named real weaknesses: the cars drove too similarly, tracks looked alike, there was no multiplayer, you could not actually crash out, and difficulty swung between easy and unfair. The game introduced Crystal Dynamics, a studio later known for Gex, Legacy of Kain and Tomb Raider.

## 9. Design translation for Redline 2044

| Original idea | In Redline 2044 |
| --- | --- |
| Guided 3D arcade racing | Custom Three.js track system with hills, banking, surface grip, inertia and collisions. No fall-off, so combat stays readable. |
| Four-zone damage | Live front / rear / left / right armor diagram. Any zone at zero destroys the car. Hits damage the side they strike. |
| Optional pit stop | Right-side pit lane in every track. Entering it repairs all zones, reloads ammo and refills nitro over time. Hold throttle to leave early. |
| Weapons and hazards | Four selectable systems: machine gun, pulse laser, homing missile and rear mine. Players switch instantly and see ammo and lock state. |
| Kill Toys shop | Floyd's Auto Shop with six upgrade families, clear tier pips, owned states and real stat effects in Tournament. |
| Six drivers and cars | All six original pairings, each with distinct 3D car shapes, stats and colors. |
| 30 tracks in six circuits | All 30 tracks procedurally built across five circuit variants each, with distinct palettes, layouts, surface zones and names. AI names all five opponents per race. |
| Drones and track champion | Drone traffic adds hazards, and one rival is marked Track Champion for bonus cash. |
| Dual views | Chase and Cockpit views. Chase shows lock bracket and weapon details; Cockpit shows a dashboard overlay with the original's instrument feel. |
| 2044 Deathdrome attitude | Retro-futurist poster UI, bold display type, glowing displays, an original rock and heavy metal soundtrack and a hand-built Web Audio engine. |

### Deliberate improvements over the original

- Real collisions, speed loss and explosions that visibly remove rivals from the road.
- Distinct handling, top speed, armor and weapon feel for every car.
- Each track has a readable identity and a visible minimap.
- The shop marks OWNED, NEXT and LOCKED tiers and shows the car's current stats.
- A post-race results screen explains every credit and point.
- Keyboard and mouse/touch-friendly menus, pause menu, audio settings and saved progress.
- A controls hint strip at the start of every race, plus a How to Play and Settings panel.

## 10. Sources

- Wikipedia, "Crash 'N Burn (1993 video game)": https://en.wikipedia.org/wiki/Crash_%27N_Burn_(1993_video_game)
- Original 3DO manual, Internet Archive: https://archive.org/details/crashn-burn-3do (full text: https://archive.org/stream/crashn-burn-3do/manual_djvu.txt)
- Giant Bomb wiki: https://www.giantbomb.com/crash-n-burn/3030-12850/
- MobyGames: https://www.mobygames.com/game/26762/crash-n-burn
- Infinity Retro review: https://infinityretro.com/crash-n-burn-review
- Retro Archives review (French): https://retroarchives.fr/crashn-burn
- Super Adventures in Gaming playthrough: http://superadventuresingaming.blogspot.com/2011/03/crash-n-burn-3do.html
- Real 3DO review: https://real3do.uk/3do-game-reviews/crash-and-burn-3do-review
- Crystal Dynamics project page: https://crystaldynamics.com/projects/crash-n-burn
- 3DO World: https://3do.world/index.php?title=CrashnBurn(NA)
- GameGenie cheat listing (black-market items): https://gamegenie.com/cheats/3do/crashnb.html
- GameFabrique retrospective: https://gamefabrique.com/games/crash-n-burn
