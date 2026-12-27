// End-to-end playtest for Crash 'N' Burn: Redline 2044.
// Drives the real game in headless Chrome with keyboard and mouse input, checks
// progression and saves, and writes screenshots into public/screenshots/.
//
// Usage: npm run playtest            (full run; takes several minutes)
//        node scripts/playtest.mjs quick   (boot + UI + one race + shop only)
// If no dev server is listening at 127.0.0.1:5173, the script starts `npm run dev` itself.
// Set CHROME_PATH to use a browser other than the macOS Google Chrome default.

import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = 'http://127.0.0.1:5173/';
const KEY = 'cnb_redline_save_v1';
const SHOTS = 'public/screenshots';
const QUICK = process.argv.includes('quick');
const LATE = process.argv.includes('late');
const ONLY3 = process.argv.includes('s3');
const ONLY45 = process.argv.includes('s45');
const ONLY6 = process.argv.includes('s6');
const DIAG = Boolean(process.env.DIAG);
fs.mkdirSync(SHOTS, { recursive: true });

const checks = [];
function check(name, cond, detail = '') {
  checks.push({ name, pass: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Make the playtest self-contained: start the Vite dev server when it is not already up.
async function serverReachable() {
  try { const res = await fetch(URL); return res.ok; } catch { return false; }
}
let serverProc = null;
if (!(await serverReachable())) {
  console.log('Starting dev server (npm run dev) ...');
  serverProc = spawn('npm', ['run', 'dev'], { stdio: 'ignore', cwd: process.cwd() });
  let up = false;
  for (let i = 0; i < 80 && !up; i++) { await sleep(400); up = await serverReachable(); }
  if (!up) { serverProc.kill(); throw new Error(`Dev server did not start at ${URL}`); }
}
process.on('exit', () => { try { serverProc?.kill(); } catch { /* ignore */ } });

function fullUpgradeSave(overrides = {}) {
  const base = {
    settings: { music: false, sfx: false, quality: 'high', viewMode: 'chase', lastDriver: 'druger', tutorialSeen: true },
    records: {},
    rally: { unlocked: [true, true, true, true, false, false], completed: [] },
    tournament: null,
    champion: null,
    stats: { races: 0, wins: 0, kills: 0, bestLap: null },
  };
  return { ...base, ...overrides };
}
function tournamentSave(over = {}) {
  const ids = ['fang', 'druger', 'tasman', 'max', 'klaw', 'rocker'];
  const standings = {};
  ids.forEach((id, i) => { standings[id] = { points: [310, 240, 205, 170, 130, 95][i], kills: 6, wins: 3 }; });
  return fullUpgradeSave({
    tournament: {
      driverId: 'druger', trackIndex: 0, cash: 0, points: 0, continues: 3,
      upgrades: { guns: 0, energy: 0, missiles: 0, hazards: 0, armor: 0, special: 0 },
      standings: Object.fromEntries(ids.map((id) => [id, { points: 0, kills: 0, wins: 0 }])),
      kills: 0, wins: 0, lastFinish: null, createdAt: Date.now(),
      ...over,
    },
  });
}

function rallyProgressSave() {
  const completed = [];
  ['crash-course', 'whiplash', 'shockwave'].forEach((id) => { for (let i = 0; i < 5; i++) completed.push(`${id}-${i}`); });
  for (let i = 0; i < 4; i++) completed.push(`firestorm-${i}`);
  return fullUpgradeSave({ rally: { unlocked: [true, true, true, true, false, false], completed } });
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});

async function openGame(seedSave = null) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  if (seedSave) {
    await page.addInitScript(({ key, save }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    }, { key: KEY, save: seedSave });
  }
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message} @ ${(e.stack || '').split('\n')[1]?.trim() || ''}`));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__cnb), null, { timeout: 20000 });
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 10000 }).catch(() => {});
  await sleep(600);
  return { context, page, logs };
}

async function shot(page, name, quality = 82) {
  await page.screenshot({ path: `${SHOTS}/${name}`, type: 'jpeg', quality });
}

// Wreck stability tracking: a wrecked car must keep the same pose, sit on its
// track frame, point upright along the track and stay inside the wall limit.
function emptyWreckTrack() {
  return { ref: null, samples: 0, maxPos: 0, minQuatDot: 1, visible: true, maxErr: 0, minUpDot: 1, maxD: 0, dLimit: 0 };
}
function addPose(track, pose) {
  track.samples++;
  track.visible = track.visible && pose.visible;
  track.maxErr = Math.max(track.maxErr, pose.err);
  track.minUpDot = Math.min(track.minUpDot, pose.upDot);
  track.maxD = Math.max(track.maxD, Math.abs(pose.d));
  if (pose.dLimit) track.dLimit = pose.dLimit;
  if (!track.ref) { track.ref = pose; return; }
  track.maxPos = Math.max(track.maxPos, Math.hypot(pose.pos[0] - track.ref.pos[0], pose.pos[1] - track.ref.pos[1], pose.pos[2] - track.ref.pos[2]));
  const dot = Math.abs(pose.quat[0] * track.ref.quat[0] + pose.quat[1] * track.ref.quat[1] + pose.quat[2] * track.ref.quat[2] + pose.quat[3] * track.ref.quat[3]);
  track.minQuatDot = Math.min(track.minQuatDot, dot);
}
function trackResult(t) {
  return { samples: t.samples, maxPos: t.maxPos, minQuatDot: t.minQuatDot, visible: t.visible, maxErr: t.maxErr, minUpDot: t.minUpDot, dExcess: Math.max(0, t.maxD - t.dLimit) };
}
function wreckOk(t) {
  return t.samples >= 3 && t.maxPos < 0.001 && t.minQuatDot > 0.9999 && t.visible && t.maxErr < 0.01 && t.minUpDot > 0.999 && t.dExcess <= 0.01;
}
function wreckDetail(t) {
  return `samples ${t.samples}, max move ${t.maxPos.toFixed(4)}, min quat dot ${t.minQuatDot.toFixed(4)}, max track-frame error ${t.maxErr.toFixed(4)}, min up dot ${t.minUpDot.toFixed(4)}, past wall limit ${t.dExcess.toFixed(4)}, visible=${t.visible}`;
}
const rivalWreckAll = { races: 0, samples: 0, maxPos: 0, minQuatDot: 1, visible: true, maxErr: 0, minUpDot: 1, dExcess: 0 };
function mergeRivalWreck(track) {
  const r = trackResult(track);
  if (!r.samples) return;
  rivalWreckAll.races++;
  rivalWreckAll.samples += r.samples;
  rivalWreckAll.maxPos = Math.max(rivalWreckAll.maxPos, r.maxPos);
  rivalWreckAll.minQuatDot = Math.min(rivalWreckAll.minQuatDot, r.minQuatDot);
  rivalWreckAll.visible = rivalWreckAll.visible && r.visible;
  rivalWreckAll.maxErr = Math.max(rivalWreckAll.maxErr, r.maxErr);
  rivalWreckAll.minUpDot = Math.min(rivalWreckAll.minUpDot, r.minUpDot);
  rivalWreckAll.dExcess = Math.max(rivalWreckAll.dExcess, r.dExcess);
}
async function stateOf(page) {
  return page.evaluate(() => {
    const st = window.__cnb.state;
    const r = st.race;
    const p = r?.player;
    const o = st.lastOutcome;
    return {
      screen: st.screen, mode: st.mode, paused: st.paused, driverId: st.driverId,
      phase: r?.phase, pAlive: p?.alive, pS: p?.s, pSpeed: p?.speed, pD: p?.d,
      cameraMode: r?.cameraMode, inPit: r?.inPit, repair: r?.pitRepair, rearm: r?.pitAmmo,
      armor: p ? { ...p.armor.zones } : null, ammo: r ? { ...r.ammo } : null, nitro: r?.nitro,
      raceTime: r?.raceTime, pausedRace: r?.paused, lock: r?.lockTarget ? (r.lockTarget.driver?.name || r.lockTarget.id) : null,
      outcome: o ? {
        podium: o.podium, advanced: o.advanced, champion: o.champion, canContinue: o.canContinue,
        eliminated: o.eliminated, breakout: o.circuitComplete, sessionContinues: o.sessionContinues, canRetry: o.canRetry,
        unlockedCircuit: o.unlockedCircuit, nextTrack: o.nextTrack,
        position: o.result.position, destroyed: o.result.destroyed, finished: o.result.finished, time: o.result.time,
        bestLap: o.result.bestLap, recordBroken: o.result.recordBroken, kills: o.result.kills,
        payout: o.payout, headline: document.querySelector('.results-headline-text')?.textContent || '',
        actions: [...document.querySelectorAll('.results-actions .btn')].map((b) => b.dataset.action),
      } : null,
      save: JSON.parse(localStorage.getItem('cnb_redline_save_v1') || 'null'),
    };
  });
}

// ------------------------------------------------------------------ Driving bot
// Uses only real keyboard input. style: 'racer' (throttle, fire, nitro, missiles, mines, pit, jukes)
// or 'wreck' (throttle + steer into the right wall until destroyed).
async function driveRace(page, { style = 'racer', maxMs = 110000, tag = 'race', onTick = null, wantPit = true } = {}) {
  const held = new Set();
  const setKey = async (code, on) => {
    if (on && !held.has(code)) { held.add(code); await page.keyboard.down(code); }
    else if (!on && held.has(code)) { held.delete(code); await page.keyboard.up(code); }
  };
  const releaseAll = async () => { for (const k of [...held]) await setKey(k, false); };

  await page.waitForFunction(() => ['racing', 'finishing', 'wrecked', 'ended'].includes(window.__cnb.state.race?.phase), null, { timeout: 15000 });
  // At a standstill, steering must not slide the car sideways (short tap of D before setting off).
  let still = null;
  if (style === 'racer' && await page.evaluate(() => window.__cnb.state.race.phase === 'racing')) {
    const before = await page.evaluate(() => { const p = window.__cnb.state.race.player; return { d: p.d, s: p.s }; });
    await setKey('KeyD', true);
    await sleep(300);
    const after = await page.evaluate(() => { const p = window.__cnb.state.race.player; return { d: p.d, lv: p.lateralVel, speed: p.speed }; });
    await setKey('KeyD', false);
    still = { dd: Math.abs(after.d - before.d), lv: Math.abs(after.lv), speed: after.speed };
  }
  const t0 = Date.now();
  let droneLockTicks = 0;
  let laneKey = null;
  let laneUntil = 0;
  let laneTarget = 0;
  let jukeUntil = 0;
  let nextLaneChange = Date.now() + 1800;
  let nextMissile = Date.now() + 4200;
  let pitPhase = 'none';
  let pitDone = false;
  let lastBanner = '';
  let lastTicker = '';
  let shotsTaken = 0;
  let nextShotAt = t0 + 7500;
  let maxSpeed = 0;
  let sawPit = false;
  let tickCount = 0;
  let lastDiagAt = 0;
  let pitCount = 0;
  let timeInPit = 0;
  let lastLoopAt = Date.now();
  let wasInPit = false;
  let prevSteerKey = null;
  let prev2SteerKey = null;
  const steerTally = { right: 0, rightOk: 0, left: 0, leftOk: 0 };
  let maxD = -Infinity, minD = Infinity, maxHW = 0;
  let lastArmor = null;
  const rightDots = [];
  const wreckPoseTrack = emptyWreckTrack();
  const rivalWreckTrack = emptyWreckTrack();
  let rivalWreckId = null;
  const seenTickers = [];
  await page.evaluate(() => { window.__pt = { lastBanner: '', lastTicker: '', banners: [], tickers: [] }; }).catch(() => {});

  while (Date.now() - t0 < maxMs) {
    const s = await page.evaluate(() => {
      const st = window.__cnb.state;
      const r = st.race;
      if (!r) return null;
      const p = r.player;
      const tr = r.track;
      const hw = tr.halfWidth;
      const t = ((p.s / tr.length) % 1 + 1) % 1;
      const inbound = r.missiles.filter((m) => m.target === p && m.owner !== p).map((m) => ({ gap: m.s - p.s, d: m.d }));
      const tgt = r.lockTarget;
      const zones = p.armor.zones;
      const cr = r.camera && r.camera.matrixWorld ? r.camera.matrixWorld.elements : null;
      const fr = tr.frameAt(p.s);
      // Dot product of the track's right vector with the camera's screen-right axis.
      const camRightDot = cr ? fr.right.x * cr[0] + fr.right.y * cr[1] + fr.right.z * cr[2] : 0;
      // Wreck pose plus how it relates to the track frame at the car's s and d.
      const poseAt = (rc) => {
        const g = rc.carModel.group;
        const wf = tr.frameAt(rc.s);
        const ex = g.position.x - (wf.pos.x + wf.right.x * rc.d + wf.up.x * 0.03);
        const ey = g.position.y - (wf.pos.y + wf.right.y * rc.d + wf.up.y * 0.03);
        const ez = g.position.z - (wf.pos.z + wf.right.z * rc.d + wf.up.z * 0.03);
        const q = g.quaternion;
        const upX = 2 * (q.x * q.y - q.w * q.z), upY = 1 - 2 * (q.x * q.x + q.z * q.z), upZ = 2 * (q.y * q.z + q.w * q.x);
        return { pos: g.position.toArray(), quat: q.toArray(), visible: g.visible, err: Math.hypot(ex, ey, ez), upDot: upX * wf.up.x + upY * wf.up.y + upZ * wf.up.z, d: rc.d, dLimit: tr.halfWidth - 1.55 };
      };
      const wreckPose = r.phase === 'wrecked' && p.wreck && p.carModel ? { age: p.wreck.age, ...poseAt(p) } : null;
      const rivalWrecks = [];
      for (const rc of r.racers) {
        if (rc.isPlayer || rc.alive || !rc.wreck || rc.wreck.age < 0.35 || !rc.carModel) continue;
        rivalWrecks.push({ id: rc.driver.id, ...poseAt(rc) });
      }
      const pt = window.__pt;
      const banner = r.el?.banner?.classList.contains('show') ? `${r.el.bannerTitle?.textContent} | ${r.el.bannerSub?.textContent}` : '';
      const ticker = r.el?.ticker?.classList.contains('show') ? r.el.tickerText?.textContent : '';
      if (banner && banner !== pt.lastBanner) { pt.banners.push(banner); pt.lastBanner = banner; }
      if (ticker && ticker !== pt.lastTicker) { pt.tickers.push(ticker); pt.lastTicker = ticker; }
      return {
        screen: st.screen, phase: r.phase, s: p.s, d: p.d, speed: p.speed, alive: p.alive, finished: p.finished, pos: p.position,
        armor: { front: Math.round(zones.front), rear: Math.round(zones.rear), left: Math.round(zones.left), right: Math.round(zones.right) },
        max: p.armor.max, inPit: r.inPit, pitArmed: r.pitArmed, t, hw, pitStart: tr.pitStart, pitEnd: tr.pitEnd,
        ammo: { ...r.ammo }, nitro: r.nitro, repair: r.pitRepair, rearm: r.pitAmmo, raceTime: r.raceTime,
        lock: tgt ? { gap: tgt.s - p.s, name: tgt.driver?.name || tgt.id, drone: !!tgt.isDrone } : null,
        inbound, banner, ticker,
        lv: p.lateralVel, cameraMode: r.cameraMode, rightDot: camRightDot,
        wreckPose, rivalWrecks,
        racersAlive: r.racers.filter((x) => x.alive).length,
        rivalsAlive: r.racers.filter((x) => !x.isPlayer && x.alive).length,
        missilesInFlight: r.missiles.length,
      };
    });
    if (!s) break;
    if (s.screen === 'results' || s.phase === 'ended') break;
    const now = Date.now();
    if (s.inPit) timeInPit += now - lastLoopAt;
    lastLoopAt = now;
    if (s.inPit && !wasInPit) pitCount++;
    wasInPit = s.inPit;
    maxSpeed = Math.max(maxSpeed, s.speed);
    if (s.phase === 'racing') {
      maxD = Math.max(maxD, s.d); minD = Math.min(minD, s.d); maxHW = s.hw;
      lastArmor = s.armor;
      if (s.lock && s.lock.drone) droneLockTicks++;
      if (s.cameraMode === 'chase' && rightDots.length < 200) rightDots.push(s.rightDot);
    }
    if (s.wreckPose && s.wreckPose.age >= 0.35) addPose(wreckPoseTrack, s.wreckPose);
    for (const rw of s.rivalWrecks || []) {
      if (!rivalWreckId) rivalWreckId = rw.id;
      if (rw.id === rivalWreckId) addPose(rivalWreckTrack, rw);
    }
    if (DIAG && now - lastDiagAt > 3500) {
      lastDiagAt = now;
      console.log(`  [diag ${((now - t0) / 1000).toFixed(1)}s] pos=${s.pos} t=${((s.s / (await page.evaluate(() => window.__cnb.state.race.track.length))) % 1).toFixed(2)} d=${s.d.toFixed(1)} v=${s.speed.toFixed(0)} armor=${JSON.stringify(s.armor)}/${Math.round(s.max)} ammo=${Math.round(s.ammo.gun)}/${Math.round(s.ammo.missile)} nitro=${s.nitro.toFixed(1)} inPit=${s.inPit} rivalsAlive=${s.rivalsAlive} lock=${s.lock ? s.lock.name + '@' + s.lock.gap.toFixed(0) : '-'} ticker="${s.ticker}"`);
    }
    if (s.banner && s.banner !== lastBanner) { lastBanner = s.banner; if (onTick) await onTick('banner', s.banner, s); }
    if (s.ticker && s.ticker !== lastTicker) { lastTicker = s.ticker; seenTickers.push(s.ticker); if (onTick) await onTick('ticker', s.ticker, s); }

    if (s.phase !== 'racing') {
      prevSteerKey = null; prev2SteerKey = null;
      await releaseAll();
      await sleep(90);
      continue;
    }

    if (onTick && await onTick('tick', null, s)) { /* callback handled */ }

    if (style === 'wreck') {
      await setKey('KeyW', true);
      await setKey('KeyD', true);
      await sleep(70);
      continue;
    }

    // Screenshots: one mid-race action shot, plus a pit shot when relevant.
    if (shotsTaken === 0 && now >= nextShotAt) {
      shotsTaken = 1;
      await shot(page, `${tag}-action.jpg`);
    }
    if (s.inPit && s.repair > 0.35 && s.rearm > 0.35 && shotsTaken < 2) {
      shotsTaken = 2;
      await shot(page, `${tag}-pit.jpg`);
    }

    const lowZone = Math.min(s.armor.front, s.armor.rear, s.armor.left, s.armor.right) / s.max;
    const inPitWindow = s.t > s.pitStart - 0.01 && s.t < s.pitStart + 0.04;
    const needPit = wantPit && !pitDone && !s.inPit && (lowZone < 0.4 || (s.ammo.gun <= 28 && s.ammo.energy <= 4 && s.ammo.missile <= 0)) && s.t > s.pitStart - 0.02 && s.t < s.pitStart + 0.05 && s.pitArmed;

    if (s.inPit) {
      if (pitPhase !== 'inside') { pitPhase = 'inside'; sawPit = true; }
      prevSteerKey = null; prev2SteerKey = null;
      await setKey('KeyA', false); await setKey('KeyD', false); await setKey('Space', false); await setKey('ShiftLeft', false);
      await setKey('KeyW', s.repair >= 0.995 && s.rearm >= 0.995);
    } else {
      pitPhase = 'done';
      await setKey('KeyW', true);
      await setKey('Space', true);
      await setKey('ShiftLeft', s.nitro > 0.6 && !inPitWindow);

      const danger = s.inbound.find((m) => m.gap < 26 && m.gap > 3);
      let wantKey = null;
      if (needPit && s.d < s.hw * 0.46) {
        wantKey = 'KeyD';
      } else if (danger && now > jukeUntil - 10) {
        if (now >= jukeUntil) {
          const away = s.d >= 0 ? 'KeyA' : 'KeyD';
          laneKey = away; jukeUntil = now + 900; nextLaneChange = now + 1600;
        }
        wantKey = laneKey;
      } else if (needPit) {
        wantKey = 'KeyD';
      } else if (now > jukeUntil) {
        // Hold a lane near the middle so the car does not drift into the right wall or the pit lane.
        if (now > nextLaneChange) {
          laneTarget = [-2.6, -0.4, 1.4][Math.floor(Math.random() * 3)];
          nextLaneChange = now + 1600 + Math.random() * 1800;
        }
        if (s.d < laneTarget - 0.7) wantKey = 'KeyD';
        else if (s.d > laneTarget + 0.7) wantKey = 'KeyA';
      }
      // Verify the held direction key pushes the car the right way: D -> +lateral velocity, A -> -.
      // s.lv is sampled before this tick's key change, so only count ticks where the same key
      // was already held for two full intervals.
      if (prevSteerKey === wantKey && prev2SteerKey === wantKey && Math.abs(s.d) < s.hw - 1.75) {
        if (wantKey === 'KeyD') { steerTally.right++; if (s.lv > 0.15) steerTally.rightOk++; }
        else if (wantKey === 'KeyA') { steerTally.left++; if (s.lv < -0.15) steerTally.leftOk++; }
      }
      prev2SteerKey = prevSteerKey;
      prevSteerKey = wantKey;
      await setKey('KeyA', wantKey === 'KeyA');
      await setKey('KeyD', wantKey === 'KeyD');

      if (s.lock && s.ammo.missile >= 1 && now > nextMissile && s.lock.gap > 10 && s.lock.gap < 96) {
        nextMissile = now + 3200;
        await page.keyboard.press('Digit3');
        await sleep(40);
        await setKey('Space', true);
        await sleep(90);
        await page.keyboard.press('Digit1');
      }
      if (s.ammo.mine >= 1 && now > nextMissile + 1400 && s.pos > 1) {
        const chaserNear = await page.evaluate(() => {
          const r = window.__cnb.state.race; const p = r.player;
          return r.racers.some((o) => o !== p && o.alive && !o.inPit && p.s - o.s > 3 && p.s - o.s < 22);
        });
        if (chaserNear) {
          await page.keyboard.press('Digit4');
          await sleep(40);
          await setKey('Space', true);
          await sleep(90);
          await page.keyboard.press('Digit1');
          nextMissile = now + 2500;
        }
      }
    }
    await sleep(70);
    tickCount++;
  }
  await releaseAll();
  await page.waitForFunction(() => window.__cnb.state.screen === 'results', null, { timeout: 12000 }).catch(() => {});
  await sleep(450);
  const meta = await page.evaluate(() => {
    const r = window.__cnb.state.race;
    return {
      banners: window.__pt?.banners || [], tickers: window.__pt?.tickers || [],
      racers: r ? r.racers.map((x) => ({ name: x.driver.name, alive: x.alive, finished: x.finished, pos: x.position, s: Math.round(x.s), killsD: x.killsDriver, killsC: x.killsChampion, killsDrone: x.killsDrone, laps: x.completedLaps })) : [],
      lapTimes: r ? r.lapTimes.map((t) => +t.toFixed(2)) : [],
      playerArmor: r ? Object.fromEntries(Object.entries(r.player.armor.zones).map(([k, v]) => [k, Math.round(v)])) : null,
    };
  });
  const s = await stateOf(page);
  if (DIAG) console.log(`  [diag end] pitCount=${pitCount} timeInPit=${(timeInPit / 1000).toFixed(1)}s lapTimes=${JSON.stringify(meta.lapTimes)} racers=${JSON.stringify(meta.racers)}\n  playerArmor=${JSON.stringify(meta.playerArmor)}`);
  const rightDot = rightDots.length ? rightDots.reduce((a, b) => a + b, 0) / rightDots.length : 0;
  mergeRivalWreck(rivalWreckTrack);
  return { ...s, elapsed: (Date.now() - t0) / 1000, maxSpeed, sawPit, pitCount, timeInPit: timeInPit / 1000, lapTimes: meta.lapTimes, racers: meta.racers, banners: meta.banners, tickers: meta.tickers, steer: steerTally, still, droneLockTicks, maxD, minD, hw: maxHW, rightDot, lastArmor,
    wreckPose: trackResult(wreckPoseTrack) };
}

// ================================================================== SCENARIO 1: boot, menus, first tournament race, shop, reload
console.log('\n=== SCENARIO 1: boot, help, tournament race 1, shop, reload ===');
if (!LATE && !ONLY6) {
  const { context, page, logs } = await openGame();
  await sleep(1300);
  check('title screen visible', await page.evaluate(() => document.body.dataset.screen === 'title'));
  check('start tournament button visible', await page.isVisible('#btn-start-tournament'));
  await shot(page, '01-title.jpg');

  // Help modal.
  await page.click('#btn-help');
  await sleep(350);
  check('help modal opens', await page.evaluate(() => document.getElementById('modal-help').classList.contains('open')));
  await shot(page, '02-help.jpg');
  // Toggle quality to performance and back, verify persisted setting.
  await page.click('#toggle-quality');
  await sleep(150);
  check('quality toggles to performance', await page.evaluate(() => JSON.parse(localStorage.getItem('cnb_redline_save_v1')).settings.quality === 'performance'));
  await page.click('#toggle-quality');
  await sleep(150);
  check('quality toggles back to high', await page.evaluate(() => JSON.parse(localStorage.getItem('cnb_redline_save_v1')).settings.quality === 'high'));
  await page.keyboard.press('Escape');
  await sleep(250);
  check('Escape closes help modal', await page.evaluate(() => !document.getElementById('modal-help').classList.contains('open')));

  // Driver select.
  await page.click('#btn-start-tournament');
  await page.waitForFunction(() => document.body.dataset.screen === 'driver');
  await sleep(700);
  check('driver screen shows 6 drivers', (await page.locator('#driver-grid .driver-card').count()) === 6);
  await page.click('.driver-card[data-driver="fang"]');
  await sleep(450);
  check('selecting Fang updates detail panel', (await page.textContent('#driver-detail .dd-name')).trim() === 'FANG');
  await shot(page, '03-driver-select.jpg');
  await page.click('.driver-card[data-driver="druger"]');
  await sleep(400);
  await page.click('#btn-driver-continue');
  await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
  await sleep(700);
  check('briefing screen for event 1', (await page.textContent('#briefing-step')).trim() === 'EVENT 1 / 30');
  check('briefing track name', (await page.textContent('.briefing-track-name')).trim() === 'RUST BELT RUN');
  await shot(page, '04-briefing.jpg');

  // Soundtrack: every song in the book compiles without errors.
  const songs = await page.evaluate(async () => {
    const { SONGS, SONG_IDS } = await import('/src/songs.js');
    const { compileSong } = await import('/src/soundtrack.js');
    return SONG_IDS.map((id) => {
      const c = compileSong(SONGS[id]);
      return { id, bpm: SONGS[id].bpm, bars: c.total / 16, events: c.steps.reduce((n, st) => n + (st ? st.length : 0), 0) };
    });
  });
  check('all 7 soundtrack songs compile', songs.length === 7 && songs.every((s) => s.bars >= 24 && s.events >= 700) && new Set(songs.map((s) => s.bpm)).size === 7,
    songs.map((s) => `${s.id} ${s.bpm} BPM ${s.bars} bars ${s.events} events`).join('; '));

  // Start race.
  await page.click('#btn-start-race');
  await page.waitForFunction(() => Boolean(window.__cnb.state.race), null, { timeout: 8000 });
  await sleep(900);
  await shot(page, '05-countdown.jpg');
  check('countdown phase active', await page.evaluate(() => window.__cnb.state.race.phase === 'countdown'));

  // Soundtrack: the race switched the band from the title song to the circuit song, and steps keep coming.
  const musicSnap = () => page.evaluate(() => {
    const a = window.__cnb.audio;
    return { track: a.trackId, song: a.band?.song?.id || null, step: a.step, loop: a.band?.loopSteps || 0, gain: a.musicBus?.gain.value ?? 0, state: a.ctx?.state || 'none' };
  });
  const musicA = await musicSnap();
  await sleep(650);
  const musicB = await musicSnap();
  const musicAdv = musicB.step >= musicA.step ? musicB.step - musicA.step : musicB.step + musicB.loop - musicA.step;
  check('race music plays the circuit song', musicB.song === 'crash-course' && musicB.track === 'crash-course' && musicB.loop === 896 && musicAdv >= 3 && musicB.state === 'running' && musicB.gain > 0.45,
    `song ${musicA.song} -> ${musicB.song}, loop ${musicB.loop}, steps +${musicAdv} in 0.65 s, gain ${musicB.gain.toFixed(3)}, state ${musicB.state}`);

  // Pause via P during countdown, verify frozen, resume via button.
  await page.keyboard.press('KeyP');
  await sleep(350);
  check('P opens pause modal', await page.evaluate(() => document.getElementById('modal-pause').classList.contains('open')));
  const cdA = await page.evaluate(() => window.__cnb.state.race.countdown);
  await sleep(400);
  const cdB = await page.evaluate(() => window.__cnb.state.race.countdown);
  check('countdown frozen while paused', Math.abs(cdA - cdB) < 0.001, `countdown ${cdA.toFixed(2)} -> ${cdB.toFixed(2)}`);
  await shot(page, '06-pause.jpg');
  await page.click('#btn-pause-resume');
  await sleep(220);
  check('resume closes pause modal', await page.evaluate(() => !document.getElementById('modal-pause').classList.contains('open') && !window.__cnb.state.paused));

  await page.waitForFunction(() => window.__cnb.state.race.phase === 'racing', null, { timeout: 8000 });
  await sleep(250);
  const goBanner = await page.evaluate(() => ({ title: document.getElementById('banner-title').textContent, cls: document.getElementById('race-banner').className }));
  check('BURN! banner shows when the race starts', goBanner.title === 'BURN!' && goBanner.cls.includes('go'), `${goBanner.title} / ${goBanner.cls}`);
  await sleep(150);
  // Camera toggle to cockpit and back.
  await page.keyboard.press('KeyC');
  await sleep(650);
  check('C switches to cockpit camera', await page.evaluate(() => window.__cnb.state.race.cameraMode === 'cockpit' && document.getElementById('hud').classList.contains('cockpit')));
  await shot(page, '07-cockpit.jpg');
  await page.keyboard.press('KeyC');
  await sleep(500);
  check('C switches back to chase camera', await page.evaluate(() => window.__cnb.state.race.cameraMode === 'chase'));

  // Rendering techniques: static batching on a trim sheet + sign atlas, baked vertex AO,
  // quantized attributes, LOD proxies, billboard impostors, software occlusion culling.
  const tech = await page.evaluate(() => {
    const r = window.__cnb.state.race;
    const w = r.world;
    const batches = w.scene.getObjectByName('static-batches');
    const chunks = batches ? batches.children : [];
    const withColor = chunks.find((m) => m.geometry.attributes.color && m.name.startsWith('batch-steel')) || chunks.find((m) => m.geometry.attributes.color);
    const cg = withColor ? withColor.geometry : null;
    const dist = (m) => r.camera.position.distanceTo(m.group.position);
    const countMeshes = (root) => { let n = 0; root.traverse((o) => { if (o.isMesh) n++; }); return n; };
    const tiers = r.racers.map((x) => ({
      id: x.driver.id, player: x.isPlayer, tier: x.carModel.lodTier, dist: dist(x.carModel),
      hasLow: Boolean(x.carModel.low), hasImpostor: Boolean(x.carModel.impostor), lowMeshes: countMeshes(x.carModel.low),
      bodyMeshes: x.carModel.batchStats.bodyAfter, bodyParts: x.carModel.batchStats.bodyBefore,
    }));
    const roadMat = w.scene.getObjectByName('road-asphalt')?.material;
    return {
      stats: w.stats,
      batches: chunks.length,
      culling: { ...w.state.culling },
      tiers,
      tierOk: tiers.every((t) => t.tier === r.lodTierFor(t.dist, t.player, t.hasImpostor)),
      tierFn: { near: r.lodTierFor(10), mid: r.lodTierFor(60), far: r.lodTierFor(200), noImp: r.lodTierFor(200, false, false), player: r.lodTierFor(500, true) },
      atlas: r.impostorAtlas ? { w: r.impostorAtlas.width, h: r.impostorAtlas.height, tiles: r.impostorAtlas.tiles.size, material: r.impostorAtlas.material.name } : null,
      normals: cg?.attributes.normal?.array?.constructor?.name || null,
      uvs: cg?.attributes.uv?.array?.constructor?.name || null,
      colors: cg?.attributes.color?.array?.constructor?.name || null,
      signMeshes: (() => { let n = 0; r.scene.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'sign-atlas') n++; }); return n; })(),
      patchKey: roadMat?.userData?.cnbPatchKey || null,
      uv: (() => {
        let bad = 0, signSpan = 0, trimSpan = 0;
        for (const m of chunks) {
          const uv = m.geometry.attributes.uv;
          let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
          for (let i = 0; i < uv.count; i++) {
            const u = uv.getX(i), v = uv.getY(i);
            if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
          }
          if (!(Math.min(u1 - u0, v1 - v0) > 0.02)) bad++;
          if (m.name.startsWith('batch-sign')) signSpan = Math.max(signSpan, u1 - u0);
          else trimSpan = Math.max(trimSpan, u1 - u0);
        }
        return { chunks: chunks.length, bad, signSpan, trimSpan };
      })(),
      impostors: r.racers.every((x) => x.carModel.impostor && x.carModel.impostor.parent === x.carModel.group && x.carModel.impostor.material && x.carModel.impostor.material.map && x.carModel.impostor.geometry.attributes.uv.count === 4),
      rendererState: (() => {
        const rn = window.__cnb.renderer;
        const vp = { x: 0, y: 0, z: 0, w: 0, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } };
        rn.getViewport(vp);
        return { target: rn.getRenderTarget() === null, scissorTest: rn.getScissorTest(), vpW: vp.z, vpH: vp.w };
      })(),
      render: window.__cnb.gfx().stats,
    };
  });
  check('static world batches into trim-sheet chunks', tech.stats.staticSourceMeshes >= 80 && tech.batches >= 10 && tech.batches <= tech.stats.staticSourceMeshes / 2 && tech.stats.trimSheet.grid === 4,
    `${tech.stats.staticSourceMeshes} props -> ${tech.batches} chunks, trim ${tech.stats.trimSheet.size}px ${tech.stats.trimSheet.grid}x${tech.stats.trimSheet.grid}`);
  check('signs and billboards share one packed atlas material', tech.stats.signAtlas && tech.stats.signAtlas.count >= 10 && tech.stats.signAtlas.size <= 2048 && tech.signMeshes >= 1,
    `${tech.stats.signAtlas?.count} signs in a ${tech.stats.signAtlas?.size}px atlas, ${tech.signMeshes} batched sign meshes`);
  check('mesh quantization stores Int8 normals, Uint16 UVs and Uint8 colours', tech.normals === 'Int8Array' && tech.uvs === 'Uint16Array' && tech.colors === 'Uint8Array' && tech.stats.batchGeometryBytes.after < tech.stats.batchGeometryBytes.before,
    `normals ${tech.normals}, uv ${tech.uvs}, colour ${tech.colors}, batch bytes ${tech.stats.batchGeometryBytes.before} -> ${tech.stats.batchGeometryBytes.after}`);
  check('batch UVs span their trim cell and atlas tile', tech.uv.bad === 0 && tech.uv.signSpan > 0.2 && tech.uv.signSpan < 0.99 && tech.uv.trimSpan > 0.05 && tech.uv.trimSpan <= 0.25,
    `${tech.uv.chunks} chunks, degenerate ${tech.uv.bad}, max sign U span ${tech.uv.signSpan.toFixed(3)}, max trim U span ${tech.uv.trimSpan.toFixed(3)}`);
  check('vertex AO is baked into batch colours', tech.stats.bake.vertices >= 1000 && tech.stats.bake.aoMin < 0.8 && tech.stats.bake.aoAvg > 0.6 && tech.stats.bake.aoAvg < 0.95 && tech.stats.bake.occluders >= 50,
    `${tech.stats.bake.vertices} vertices, AO min ${tech.stats.bake.aoMin.toFixed(2)} avg ${tech.stats.bake.aoAvg.toFixed(2)}, ${tech.stats.bake.occluders} occluders`);
  check('software occlusion culling tests batch chunks against occluder proxies', tech.culling.active === true && tech.culling.occluders >= 50 && tech.culling.tested > 0 && tech.culling.occluded <= tech.culling.tested,
    `tested ${tech.culling.tested}, occluded ${tech.culling.occluded}, proxies ${tech.culling.occluders}`);
  check('cars collapse rigid parts and carry low LOD, impostor and tier function', tech.tiers.every((t) => t.hasLow && t.hasImpostor && t.lowMeshes > 0 && t.lowMeshes <= 12 && t.bodyMeshes < t.bodyParts / 2) && tech.tierOk && tech.tierFn.near === 'high' && tech.tierFn.mid === 'low' && tech.tierFn.far === 'impostor' && tech.tierFn.noImp === 'low' && tech.tierFn.player === 'high',
    `body parts ${tech.tiers[0].bodyParts} -> ${tech.tiers[0].bodyMeshes} meshes, low ${tech.tiers[0].lowMeshes} meshes, tiers ${tech.tiers.map((t) => `${t.id}:${t.tier}@${t.dist.toFixed(0)}`).join(' ')}`);
  check('billboard impostor atlas is baked for all six cars', tech.atlas && tech.atlas.tiles === 6 && tech.atlas.material === 'car-impostor' && tech.atlas.w <= 1024 && tech.impostors,
    JSON.stringify(tech.atlas));
  check('impostor bake restores the renderer target, viewport and scissor state', tech.rendererState.target === true && tech.rendererState.scissorTest === false && tech.rendererState.vpW > 500 && tech.rendererState.vpH > 400,
    JSON.stringify(tech.rendererState));
  check('reflection shader patch compiles under one combined program key', tech.patchKey === 'cnb-refl', `road-asphalt patch key: ${tech.patchKey}`);
  check('race frame render budget holds', tech.render.render.calls < 1600 && tech.render.render.triangles < 640000 && tech.render.memory.geometries < 700,
    `calls ${tech.render.render.calls}, triangles ${tech.render.render.triangles}, geometries ${tech.render.memory.geometries}, programs ${tech.render.programs}`);
  const poolCheck = await page.evaluate(async () => {
    const r = window.__cnb.state.race;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const before = { ...r.poolStats };
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 2; i++) r._spawnMissile(r.player, r.aiRacers[0], { ttl: 0.03, speed: 18 });
      r._spawnMine(r.player, 5); r._spawnMine(r.player, 5);
      for (const m of r.mines) { m.ttl = 0.03; m.arm = 99; }
      await wait(380);
    }
    return { before, after: { ...r.poolStats }, live: r.missiles.length + r.mines.length, pooled: r.missilePool.length + r.minePool.length };
  });
  check('missiles and mines recycle pooled meshes instead of allocating', poolCheck.after.missileReused >= 2 && poolCheck.after.mineReused >= 2 && poolCheck.after.missileCreated === poolCheck.before.missileCreated + 2 && poolCheck.after.mineCreated === poolCheck.before.mineCreated + 2 && poolCheck.live === 0 && poolCheck.pooled >= 4,
    `missiles created ${poolCheck.after.missileCreated} reused ${poolCheck.after.missileReused}, mines created ${poolCheck.after.mineCreated} reused ${poolCheck.after.mineReused}, pooled ${poolCheck.pooled}`);

  // Drive the race with the bot.
  const race1 = await driveRace(page, { style: 'racer', tag: 'race1', maxMs: 115000 });
  check('race 1 reaches results', race1.screen === 'results' && Boolean(race1.outcome), `elapsed ${race1.elapsed.toFixed(1)}s, max ${race1.maxSpeed.toFixed(0)} u/s`);
  const resultsAudio = await page.evaluate(async () => {
    const a = window.__cnb.audio;
    if (!a.ctx || !a.analyser) return { state: 'none', rms: 0 };
    let best = 0;
    for (let i = 0; i < 6; i++) {
      await new Promise((res) => setTimeout(res, 160));
      if (a.ctx.state !== 'running' || !a.analyser) continue;
      const buf = new Float32Array(a.analyser.fftSize);
      a.analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      best = Math.max(best, Math.sqrt(sum / buf.length));
    }
    return { state: a.ctx.state, rms: best };
  });
  check('soundtrack still plays on the results screen', resultsAudio.state === 'running' && resultsAudio.rms > 0.002, `state ${resultsAudio.state}, rms ${resultsAudio.rms.toFixed(4)}`);
  // Audio self-recovery: a frozen audio clock (context still "running", currentTime stuck) must be
  // replaced by a fresh context, and a hidden tab must schedule far enough ahead for 1 Hz timers.
  const audioRecovery = await page.evaluate(async () => {
    const a = window.__cnb.audio;
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const oldCtx = a.ctx; const rec0 = a.recoveries;
    const frozen = oldCtx.currentTime;
    Object.defineProperty(oldCtx, 'currentTime', { configurable: true, get: () => frozen });
    let fresh = null;
    for (let i = 0; i < 60 && !fresh; i++) {
      await wait(250);
      if (a.ctx && a.ctx !== oldCtx && a.recoveries > rec0 && a.ctx.state === 'running') fresh = a.ctx;
    }
    if (!fresh) return { fresh: false, rec: a.recoveries - rec0 };
    const s0 = a.step;
    let best = 0;
    for (let i = 0; i < 8; i++) {
      await wait(180);
      const buf = new Float32Array(a.analyser.fftSize);
      a.analyser.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v;
      best = Math.max(best, Math.sqrt(sum / buf.length));
    }
    const s1 = a.step;
    const c = a.ctx;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    a.nextNoteTime = c.currentTime + 0.02;
    a.scheduler();
    const hiddenAhead = a.nextNoteTime - c.currentTime;
    delete document.hidden;
    a.nextNoteTime = c.currentTime + 0.06;
    a.scheduler();
    const visibleAhead = a.nextNoteTime - c.currentTime;
    return { fresh: true, rec: a.recoveries - rec0, state: c.state, rms: best, stepAdv: (s1 - s0 + a.band.loopSteps) % a.band.loopSteps, hiddenAhead, visibleAhead, song: a.band?.song?.id, gain: a.musicBus?.gain.value ?? 0 };
  });
  check('frozen audio clock is replaced by a fresh context and music resumes', audioRecovery.fresh && audioRecovery.rec >= 1 && audioRecovery.state === 'running' && audioRecovery.rms > 0.002 && audioRecovery.stepAdv > 5 && audioRecovery.song === 'crash-course' && audioRecovery.gain > 0.2 && audioRecovery.gain < 0.4, JSON.stringify(audioRecovery));
  check('hidden tabs schedule far ahead; visible tabs keep the short lookahead', audioRecovery.hiddenAhead > 1.4 && audioRecovery.hiddenAhead < 2.2 && audioRecovery.visibleAhead < 0.35, `hidden ${audioRecovery.hiddenAhead?.toFixed(2)} s, visible ${audioRecovery.visibleAhead?.toFixed(2)} s`);
  check('race 1 player finished on podium', race1.outcome?.finished && !race1.outcome?.destroyed && race1.outcome?.position <= 3, `P${race1.outcome?.position}, time ${race1.outcome?.time?.toFixed(2)}s, kills ${race1.outcome?.kills?.drivers?.length}`);
  check('race 1 shows lap and FINISH banners', race1.banners.some((b) => b.startsWith('LAP 2')) && race1.banners.some((b) => b.startsWith('FINISH')), race1.banners.slice(0, 8).join(' / '));
  check('race 1 tickers include missile / hits or lap callouts', race1.tickers.length > 0, race1.tickers.slice(0, 6).join(' | '));
  const st = race1.steer;
  check('D steers right and A steers left', st.right >= 5 && st.rightOk / st.right >= 0.9 && st.left >= 5 && st.leftOk / st.left >= 0.9, `D moved right on ${st.rightOk}/${st.right} ticks, A moved left on ${st.leftOk}/${st.left}`);
  check('car does not slide sideways at standstill', Boolean(race1.still) && race1.still.speed < 0.2 && race1.still.dd < 0.01 && race1.still.lv < 0.01, `moved ${race1.still ? race1.still.dd.toFixed(4) : '?'} in d, lateral ${race1.still ? race1.still.lv.toFixed(4) : '?'}, speed ${race1.still ? race1.still.speed.toFixed(2) : '?'}`);
  check('drones are tracked as lock targets', race1.droneLockTicks > 0, `drone lock ticks ${race1.droneLockTicks}`);
  check('track right is screen right in the chase camera', race1.rightDot > 0.75, `mean dot(track right, camera right) = ${race1.rightDot.toFixed(2)}`);
  await shot(page, '08-results.jpg');
  if (race1.outcome?.podium) {
    const sv = race1.save;
    check('win advances tournament to event 2', sv.tournament?.trackIndex === 1, `trackIndex=${sv.tournament?.trackIndex}`);
    check('payout banked in tournament cash', sv.tournament?.cash >= 2000, `cash=${sv.tournament?.cash}`);
    check('record saved for track', typeof sv.records?.['crash-course-0']?.lap === 'number', `lap=${sv.records?.['crash-course-0']?.lap}`);
    check('race 1 outcome has shop action', race1.outcome.actions.includes('shop'), race1.outcome.actions.join(','));

    // Shop.
    await page.click('.results-actions [data-action="shop"]');
    await page.waitForFunction(() => document.body.dataset.screen === 'shop');
    await sleep(700);
    check('shop opens with cash', (await page.textContent('#shop-cash')).startsWith('$'));
    const cashBefore = await page.evaluate(() => window.__cnb.getSave().tournament.cash);
    await shot(page, '09-shop.jpg');
    // Buy first gun tier.
    const buyBtn = page.locator('#btn-buy-upgrade');
    if (await buyBtn.count()) {
      await buyBtn.click();
      await sleep(350);
      const afterBuy = await page.evaluate(() => { const t = window.__cnb.getSave().tournament; return { cash: t.cash, guns: t.upgrades.guns }; });
      check('buying a gun upgrade deducts cash', afterBuy.cash === cashBefore - 700 && afterBuy.guns === 1, `cash ${cashBefore} -> ${afterBuy.cash}, guns ${afterBuy.guns}`);
      await shot(page, '10-shop-upgraded.jpg');
    } else {
      check('buy button present', false, 'no #btn-buy-upgrade');
    }
    await page.click('.shop-tab[data-cat="energy"]');
    await sleep(250);
    check('shop tab switch works', (await page.textContent('.shop-cat-head h3')).includes('ENERGY'));
    // Next event briefing.
    await page.click('#btn-shop-next');
    await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
    await sleep(600);
    check('shop next goes to event 2 briefing', (await page.textContent('#briefing-step')).trim() === 'EVENT 2 / 30' && (await page.textContent('.briefing-track-name')).trim() === 'NEON OVERPASS');
    await shot(page, '11-briefing-event2.jpg');

    // Save survives reload.
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__cnb), null, { timeout: 20000 });
    await sleep(1000);
    const sv2 = await page.evaluate(() => window.__cnb.getSave());
    check('save survives reload (cash, upgrade, event)', sv2.tournament?.trackIndex === 1 && sv2.tournament?.upgrades?.guns === 1 && sv2.tournament?.cash === cashBefore - 700);
    check('title shows Continue Tournament after reload', await page.isVisible('#btn-continue-tournament'));
    await shot(page, '12-title-continue.jpg');
    await page.click('#btn-continue-tournament');
    await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
    await sleep(500);
    check('Continue resumes event 2 briefing', (await page.textContent('#briefing-step')).trim() === 'EVENT 2 / 30');
  }
  check('no console or page errors in scenario 1', logs.length === 0, logs.slice(0, 6).join(' || '));
  await context.close();
}

// ================================================================== SCENARIO 2: failure, continue, restart, exit
if (!QUICK && !LATE && !ONLY6) {
  console.log('\n=== SCENARIO 2: wreck, continue, pause restart ===');
  {
    const { context, page, logs } = await openGame(tournamentSave({
      trackIndex: 1, cash: 4500, points: 58, continues: 3,
      upgrades: { guns: 1, energy: 0, missiles: 0, hazards: 0, armor: 0, special: 0 },
      lastFinish: 1,
      standings: { fang: { points: 12, kills: 1, wins: 0 }, druger: { points: 58, kills: 5, wins: 1 }, tasman: { points: 18, kills: 2, wins: 0 }, max: { points: 3, kills: 0, wins: 0 }, klaw: { points: 6, kills: 1, wins: 0 }, rocker: { points: 2, kills: 0, wins: 0 } },
    }));
    await sleep(900);
    await page.click('#btn-continue-tournament');
    await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
    await sleep(500);
    // Pause while on the grid, then restart from pause (tests the restart button).
    await page.click('#btn-start-race');
    await page.waitForFunction(() => Boolean(window.__cnb.state.race));
    await sleep(500);
    const raceIdBefore = await page.evaluate(() => { window.__raceRef = window.__cnb.state.race; return true; });
    await page.keyboard.press('KeyP');
    await sleep(250);
    await page.click('#btn-pause-restart');
    await sleep(800);
    check('pause restart creates a fresh race in countdown', await page.evaluate(() => window.__cnb.state.race && window.__cnb.state.race !== window.__raceRef && window.__cnb.state.race.phase === 'countdown'));

    // Wreck run: throttle into the right wall, no firing.
    await page.waitForFunction(() => window.__cnb.state.race.phase === 'racing', null, { timeout: 8000 });
    const wreck = await driveRace(page, { style: 'wreck', tag: 'wreck', maxMs: 90000 });
    check('wreck run ends in results', wreck.screen === 'results' && Boolean(wreck.outcome), `elapsed ${wreck.elapsed.toFixed(1)}s`);
    check('holding D runs the car into the right wall', wreck.maxD > wreck.hw - 1.65 && wreck.rightDot > 0.75, `max d ${wreck.maxD.toFixed(1)} (limit ${(wreck.hw - 1.55).toFixed(1)}), screen dot ${wreck.rightDot.toFixed(2)}`);
    check('right wall hits damage the right armor zone', Boolean(wreck.lastArmor) && wreck.lastArmor.right < wreck.lastArmor.left, `armor F${wreck.lastArmor?.front} R${wreck.lastArmor?.rear} L${wreck.lastArmor?.left} R${wreck.lastArmor?.right}`);
    check('wrecked player car stays on the track, still and upright', wreckOk(wreck.wreckPose), wreckDetail(wreck.wreckPose));
    check('wrecked player is classified not finished / not podium', wreck.outcome?.destroyed === true && wreck.outcome?.finished === false && wreck.outcome?.podium === false, `P${wreck.outcome?.position}, destroyed=${wreck.outcome?.destroyed}`);
    check('failure offers a continue', wreck.outcome?.canContinue === true && wreck.outcome?.actions.includes('continue'), wreck.outcome?.actions.join(','));
    await shot(page, '13-wrecked-results.jpg');
    const before = wreck.save.tournament?.continues;
    await page.click('.results-actions [data-action="continue"]');
    await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
    await sleep(500);
    const sv = await page.evaluate(() => window.__cnb.getSave());
    check('continue decrements continues and keeps event', sv.tournament?.continues === before - 1 && sv.tournament?.trackIndex === 1, `continues ${before} -> ${sv.tournament?.continues}`);
    check('continue keeps cash and upgrades', sv.tournament?.cash === 4500 && sv.tournament?.upgrades?.guns === 1);

    // Quit to title from pause keeps tournament saved.
    await page.click('#btn-start-race');
    await page.waitForFunction(() => window.__cnb.state.race?.phase === 'racing', null, { timeout: 10000 });
    await sleep(300);
    await page.keyboard.press('KeyP');
    await sleep(250);
    await page.click('#btn-pause-quit');
    await page.waitForFunction(() => document.body.dataset.screen === 'title');
    await sleep(500);
    const sv2 = await page.evaluate(() => window.__cnb.getSave());
    check('quit to title keeps active tournament', Boolean(sv2.tournament) && await page.isVisible('#btn-continue-tournament'));
    check('no console or page errors in scenario 2', logs.length === 0, logs.slice(0, 6).join(' || '));
    await context.close();
  }
}

// ================================================================== SCENARIO 3: championship run
if (!QUICK && !ONLY45 && !ONLY6) {
  console.log('\n=== SCENARIO 3: championship run (events 29 and 30) ===');
  {
    const seed = tournamentSave({
      trackIndex: 28, cash: 12000, points: 420, continues: 1, lastFinish: 1,
      upgrades: { guns: 3, energy: 3, missiles: 3, hazards: 3, armor: 3, special: 3 },
      standings: { fang: { points: 300, kills: 8, wins: 3 }, druger: { points: 420, kills: 22, wins: 9 }, tasman: { points: 282, kills: 7, wins: 2 }, max: { points: 255, kills: 6, wins: 2 }, klaw: { points: 205, kills: 5, wins: 1 }, rocker: { points: 160, kills: 4, wins: 1 } },
      kills: 22, wins: 9,
    });
    const { context, page, logs } = await openGame(seed);
    await sleep(900);
    await page.click('#btn-continue-tournament');
    await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
    await sleep(600);
    check('injected save resumes at EVENT 29 / 30', (await page.textContent('#briefing-step')).trim() === 'EVENT 29 / 30');
    check('event 29 track is EVENT HORIZON', (await page.textContent('.briefing-track-name')).trim() === 'EVENT HORIZON');
    check('briefing grid shows pole after win', (await page.textContent('#briefing-stats')).includes('P1 / 6'));
    await page.click('#btn-start-race');
    const r29 = await driveRace(page, { style: 'racer', tag: 'r29', maxMs: 125000 });
    check('event 29 reaches results', r29.screen === 'results' && Boolean(r29.outcome), `elapsed ${r29.elapsed.toFixed(1)}s, max ${r29.maxSpeed.toFixed(0)} u/s, P${r29.outcome?.position}, alive=${!r29.outcome?.destroyed}`);
    check('event 29 podium advances to event 30', Boolean(r29.outcome?.podium) && r29.save.tournament?.trackIndex === 29, `P${r29.outcome?.position}, trackIndex=${r29.save.tournament?.trackIndex}`);
    if (r29.outcome?.podium) {
      await page.click('.results-actions [data-action="shop"]');
      await page.waitForFunction(() => document.body.dataset.screen === 'shop');
      await sleep(600);
      check('maxed tier shows fully upgraded state', (await page.textContent('#shop-body')).includes('FULLY UPGRADED'));
      await page.click('#btn-shop-next');
      await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
      await sleep(600);
      check('event 30 briefing is THE LAST BURN', (await page.textContent('#briefing-step')).trim() === 'EVENT 30 / 30' && (await page.textContent('.briefing-track-name')).trim() === 'THE LAST BURN');
      await page.click('#btn-start-race');
      const r30 = await driveRace(page, { style: 'racer', tag: 'r30', maxMs: 125000 });
      check('event 30 reaches results', r30.screen === 'results' && Boolean(r30.outcome), `elapsed ${r30.elapsed.toFixed(1)}s, P${r30.outcome?.position}`);
      check('event 30 podium crowns champion', r30.outcome?.champion === true && r30.outcome?.headline.includes('CHAMPION'), `headline="${r30.outcome?.headline}", P${r30.outcome?.position}`);
      if (r30.outcome?.champion) {
        check('champion saved and tournament cleared', r30.save.champion?.driverId === 'druger' && r30.save.tournament === null, `champion=${JSON.stringify(r30.save.champion)}`);
        check('champion result offers title return', r30.outcome.actions.includes('title'));
        await shot(page, '14-champion.jpg');
        await page.click('.results-actions [data-action="title"]');
        await page.waitForFunction(() => document.body.dataset.screen === 'title');
        await sleep(900);
        check('title shows reigning champion', await page.evaluate(() => !document.getElementById('title-champion').hidden && document.getElementById('title-champion').textContent.includes('CHAMPION')));
        await shot(page, '15-title-champion.jpg');
      }
    }
    check('no console or page errors in scenario 3', logs.length === 0, logs.slice(0, 6).join(' || '));
    await context.close();
  }
}

if (!QUICK && !ONLY3 && !ONLY6) {
  // ================================================================== SCENARIO 4: rally arcade flow
  console.log('\n=== SCENARIO 4: rally arcade flow ===');
  {
    const seed = fullUpgradeSave({ settings: { music: false, sfx: false, quality: 'high', viewMode: 'chase', lastDriver: 'druger', tutorialSeen: true } });
    const { context, page, logs } = await openGame(seed);
    await sleep(800);
    await page.click('#btn-rally');
    await page.waitForFunction(() => document.body.dataset.screen === 'driver');
    await sleep(600);
    check('rally opens driver select in rally mode', await page.evaluate(() => window.__cnb.state.mode === 'rally' && document.querySelector('.mode-btn[data-mode="rally"]').classList.contains('active')));
    await shot(page, '16-driver-rally.jpg');
    await page.click('#btn-driver-continue');
    await page.waitForFunction(() => document.body.dataset.screen === 'rally');
    await sleep(700);
    check('rally circuit board lists 6 circuits', (await page.locator('#rally-grid .circuit-card').count()) === 6);
    const cardSongs = await page.evaluate(() => [...document.querySelectorAll('#rally-grid .circuit-card')].map((el) => (el.querySelector('.circuit-card-song')?.textContent || '').replace(/\s+/g, ' ').trim()));
    check('every circuit card shows its song name and style', cardSongs.length === 6 && cardSongs.every((t) => t.length > 0) && cardSongs[0].includes('Slag Hammer') && /thrash metal/i.test(cardSongs[0]) && cardSongs[3].includes('Rust Belt Rocker') && cardSongs[3].toLowerCase().includes("rock 'n' roll") && cardSongs[4].includes('Winterfang') && cardSongs[5].includes('The Last Burn') && /power metal/i.test(cardSongs[5]), cardSongs.join(' | '));
    check('a heavy metal circuit is open from the start and plays first', await page.evaluate(() => document.querySelector('.circuit-card[data-circuit="0"]').dataset.locked === 'false' && document.querySelector('.circuit-card[data-circuit="0"] .circuit-card-song').classList.contains('metal')));
    check('Wasteland and Deathdrome start locked', await page.evaluate(() => document.querySelector('.circuit-card[data-circuit="4"]').dataset.locked === 'true' && document.querySelector('.circuit-card[data-circuit="5"]').dataset.locked === 'true'));
    await shot(page, '17-rally-circuits.jpg');
    await page.click('.circuit-card[data-circuit="4"]');
    await sleep(350);
    check('locked circuit refuses entry', await page.evaluate(() => document.body.dataset.screen === 'rally' && document.getElementById('toast').classList.contains('show')));
    await page.click('.circuit-card[data-circuit="0"]');
    await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
    await sleep(600);
    check('rally briefing is EVENT 1 / 5 on RUST BELT RUN', (await page.textContent('#briefing-step')).trim() === 'EVENT 1 / 5' && (await page.textContent('.briefing-track-name')).trim() === 'RUST BELT RUN');
    await page.click('#btn-start-race');
    const rr = await driveRace(page, { style: 'racer', tag: 'rally1', maxMs: 120000 });
    check('rally race reaches results', rr.screen === 'results' && Boolean(rr.outcome), `elapsed ${rr.elapsed.toFixed(1)}s, P${rr.outcome?.position}, kills ${rr.outcome?.kills?.drivers?.length}`);
    check('rally podium advances session to event 2', rr.outcome?.sessionContinues === true && rr.outcome?.nextTrack === 'NEON OVERPASS', `P${rr.outcome?.position}, next=${rr.outcome?.nextTrack}`);
    check('rally save records cleared event', Boolean(rr.save.rally.completed.includes('crash-course-0')), `completed=${rr.save.rally.completed.join(',')}`);
    await shot(page, '18-rally-results.jpg');
    if (rr.outcome?.sessionContinues) {
      await page.click('.results-actions [data-action="next-rally"]');
      await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
      await sleep(600);
      check('next rally event briefing loaded', (await page.textContent('#briefing-step')).trim() === 'EVENT 2 / 5' && (await page.textContent('.briefing-track-name')).trim() === 'NEON OVERPASS');
    }
    check('no console or page errors in scenario 4', logs.length === 0, logs.slice(0, 6).join(' || '));
    await context.close();
  }

  // ================================================================== SCENARIO 5: Firestorm finale unlock
  console.log('\n=== SCENARIO 5: Firestorm finale unlocks Wasteland ===');
  {
    const { context, page, logs } = await openGame(rallyProgressSave());
    await sleep(800);
    await page.click('#btn-rally');
    await page.waitForFunction(() => document.body.dataset.screen === 'driver');
    await sleep(450);
    await page.click('#btn-driver-continue');
    await page.waitForFunction(() => document.body.dataset.screen === 'rally');
    await sleep(650);
    await page.click('.circuit-card[data-circuit="3"]');
    await page.waitForFunction(() => document.body.dataset.screen === 'briefing');
    await sleep(600);
    check('Firestorm resumes at its finale (INFERNO LOOP)', (await page.textContent('#briefing-step')).trim() === 'EVENT 5 / 5' && (await page.textContent('.briefing-track-name')).trim() === 'INFERNO LOOP');
    await page.click('#btn-start-race');
    const rf = await driveRace(page, { style: 'racer', tag: 'firestorm', maxMs: 130000 });
    check('Firestorm finale reaches results', rf.screen === 'results' && Boolean(rf.outcome), `elapsed ${rf.elapsed.toFixed(1)}s, P${rf.outcome?.position}, destroyed=${rf.outcome?.destroyed}`);
    check('1st place in Firestorm finale unlocks Wasteland', rf.outcome?.position === 1 && rf.outcome?.unlockedCircuit === 'WASTELAND' && rf.save.rally.unlocked[4] === true, `P${rf.outcome?.position}, ${rf.outcome?.unlockedCircuit}`);
    await shot(page, '19-rally-unlock.jpg');
    if (rf.outcome?.unlockedCircuit) {
      await page.click('.results-actions [data-action="circuits"]');
      await page.waitForFunction(() => document.body.dataset.screen === 'rally');
      await sleep(700);
      check('Wasteland card is unlocked on the circuit board', await page.evaluate(() => document.querySelector('.circuit-card[data-circuit="4"]').dataset.locked === 'false'));
      check('Deathdrome still locked', await page.evaluate(() => document.querySelector('.circuit-card[data-circuit="5"]').dataset.locked === 'true'));
      await shot(page, '20-rally-wasteland-unlocked.jpg');
    }
    check('no console or page errors in scenario 5', logs.length === 0, logs.slice(0, 6).join(' || '));
    await context.close();
  }
}

// ================================================================== SCENARIO 6: robustness
if (!QUICK) {
  console.log('\n=== SCENARIO 6: damaged saves and title record line ===');
  {
    const seed = fullUpgradeSave({
      records: { 'crash-course-0': null, 'whiplash-1': { lap: 'oops' }, 'firestorm-2': [] },
      stats: { races: 1, wins: 1, kills: 1, bestLap: null },
    });
    const { context, page, logs } = await openGame(seed);
    const bestTxt = (await page.textContent('#title-best')).replace(/\s+/g, ' ').trim();
    check('boot survives broken record entries', await page.evaluate(() => document.body.dataset.screen === 'title' && Boolean(window.__cnb) && !document.getElementById('loading')));
    check('broken records are dropped', bestTxt.includes('NO RECORDS YET'), bestTxt);
    check('career stats use singular words', bestTxt.includes('1 RACE · 1 WIN · 1 WRECK') && !bestTxt.includes('1 RACES'), bestTxt);
    check('no console or page errors with broken records', logs.length === 0, logs.slice(0, 4).join(' || '));
    await context.close();

    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const p2 = await ctx2.newPage();
    const logs2 = [];
    p2.on('pageerror', (e) => logs2.push(e.message));
    await p2.addInitScript(({ key }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, '{not valid json'); }, { key: KEY });
    await p2.goto(URL, { waitUntil: 'load' });
    await p2.waitForFunction(() => Boolean(window.__cnb), null, { timeout: 20000 });
    await p2.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 6000 }).catch(() => {});
    await sleep(300);
    const st2 = await p2.evaluate(() => ({ screen: document.body.dataset.screen, loading: Boolean(document.getElementById('loading')), raw: String(localStorage.getItem('cnb_redline_save_v1')).slice(0, 24), game: Boolean(window.__cnb) }));
    check('boot survives unreadable save data', st2.screen === 'title' && !st2.loading && st2.game && st2.raw !== '{not valid json', `${JSON.stringify(st2)} errors=${logs2.length}`);
    await ctx2.close();

    const seed2 = fullUpgradeSave({
      records: { 'crash-course-0': { lap: 16.983, holder: 'DRUGER', driverId: 'druger' } },
      stats: { races: 1, wins: 1, kills: 1, bestLap: 16.983 },
    });
    const g3 = await openGame(seed2);
    await shot(g3.page, '21-title-record.jpg');
    const box = await g3.page.evaluate(() => {
      const el = document.getElementById('title-best');
      const b = el.getBoundingClientRect();
      const hero = document.getElementById('title-hero-card').getBoundingClientRect();
      return { width: Math.round(b.width), right: Math.round(b.right), heroLeft: Math.round(hero.left), overflow: el.scrollWidth > el.clientWidth + 2, text: [...el.children].map((c) => c.textContent.trim()).join(' ') };
    });
    check('title record line fits its box and clears the hero card', box.width <= 601 && box.right < box.heroLeft && !box.overflow, JSON.stringify(box));
    check('title record line shows the record and career', box.text.includes('FASTEST RECORD 00:16.983 DRUGER · RUST BELT RUN') && box.text.includes('1 RACE · 1 WIN · 1 WRECK'), box.text);
    check('no console or page errors in scenario 6', logs2.length === 0 && g3.logs.length === 0, [...logs2, ...g3.logs].slice(0, 4).join(' || '));
    await g3.context.close();
  }
}

console.log('\n=== WRECK STABILITY (rival wrecks in all races) ===');
check('wrecked rival cars stay on the track, still and upright', rivalWreckAll.samples === 0 || wreckOk(rivalWreckAll), rivalWreckAll.samples ? `${rivalWreckAll.races} race(s), ${wreckDetail(rivalWreckAll)}` : 'no rival wreck in this run');

console.log('\n=== SUMMARY ===');
const failed = checks.filter((c) => !c.pass);
console.log(`${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length) { console.log('FAILED:'); failed.forEach((f) => console.log(` - ${f.name} ${f.detail ? `(${f.detail})` : ''}`)); }
await browser.close();
process.exit(failed.length ? 1 : 0);
