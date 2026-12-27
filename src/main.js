// Crash 'N' Burn: Redline 2044 — application shell.
// One WebGL renderer, a live showroom behind the menus, and a race engine
// instance while a race or its results screen is on screen.

import '@fontsource/bebas-neue/400.css';
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/share-tech-mono/400.css';
import './styles.css';

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PostFX } from './gfx/post.js';
import { PlanarReflection } from './gfx/reflection.js';
import { getHdriEnvironment } from './gfx/skyEnv.js';

import {
  DRIVERS, DRIVER_MAP, CIRCUITS, SURFACES, UPGRADE_CATEGORIES, UPGRADE_MAP,
  DEFAULT_UPGRADES, SCORING, POSITION_POINTS, POSITION_MONEY, DISPLAY_SPEED_FACTOR,
  getTrackInfo, getOrdinal, formatTime, formatMoney, computePlayerStats, circuitMoneyMultiplier,
  isCircuitUnlocked,
} from './data.js';
import { getTrack } from './track.js';
import { Showroom, createCarEnvMap } from './showroom.js';
import { Race } from './race.js';
import { GameAudio } from './audio.js';
import { SONGS } from './songs.js';

// ------------------------------------------------------------------ Helpers
const SAVE_KEY = 'cnb_redline_save_v1';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ORD_SUFFIX = ['TH', 'ST', 'ND', 'RD'];
const ordinalSuffix = (n) => { const v = n % 100; return ORD_SUFFIX[(v - 20) % 10] || ORD_SUFFIX[v] || ORD_SUFFIX[0]; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  if (!m) return '255, 122, 42';
  return `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}`;
}

// ------------------------------------------------------------------ Save data
function defaultSave() {
  return {
    settings: { music: true, sfx: true, quality: 'high', viewMode: 'chase', lastDriver: 'druger', tutorialSeen: false },
    records: {},
    rally: { unlocked: [true, true, true, true, false, false], completed: [] },
    tournament: null,
    champion: null,
    stats: { races: 0, wins: 0, kills: 0, bestLap: null },
  };
}

function mergeSave(base, raw) {
  if (!raw || typeof raw !== 'object') return base;
  const out = defaultSave();
  out.settings = { ...out.settings, ...(raw.settings || {}) };
  out.records = {};
  if (raw.records && typeof raw.records === 'object' && !Array.isArray(raw.records)) {
    for (const [id, rec] of Object.entries(raw.records)) {
      const lap = Number(rec?.lap);
      if (rec && typeof rec === 'object' && Number.isFinite(lap) && lap > 0) {
        out.records[id] = {
          lap,
          holder: typeof rec.holder === 'string' ? rec.holder : '',
          ...(DRIVER_MAP[rec.driverId] ? { driverId: rec.driverId } : {}),
        };
      }
    }
  }
  out.rally = {
    unlocked: Array.isArray(raw.rally?.unlocked) && raw.rally.unlocked.length === 6 ? raw.rally.unlocked.map(Boolean) : out.rally.unlocked,
    completed: Array.isArray(raw.rally?.completed) ? raw.rally.completed.filter((x) => typeof x === 'string') : [],
  };
  if (raw.tournament && typeof raw.tournament === 'object' && DRIVER_MAP[raw.tournament.driverId]) {
    const t = raw.tournament;
    out.tournament = {
      driverId: t.driverId,
      trackIndex: clamp(Number.isFinite(t.trackIndex) ? t.trackIndex : 0, 0, 29),
      cash: Math.max(0, Number(t.cash) || 0),
      points: Math.max(0, Number(t.points) || 0),
      continues: clamp(Number.isFinite(t.continues) ? t.continues : SCORING.continues, 0, SCORING.continues),
      upgrades: { ...DEFAULT_UPGRADES, ...(t.upgrades || {}) },
      standings: {},
      kills: Math.max(0, Number(t.kills) || 0),
      wins: Math.max(0, Number(t.wins) || 0),
      lastFinish: Number.isFinite(t.lastFinish) ? t.lastFinish : null,
      createdAt: t.createdAt || Date.now(),
    };
    for (const d of DRIVERS) {
      const s = t.standings?.[d.id] || {};
      out.tournament.standings[d.id] = { points: Math.max(0, Number(s.points) || 0), kills: Math.max(0, Number(s.kills) || 0), wins: Math.max(0, Number(s.wins) || 0) };
    }
    for (const k of Object.keys(out.tournament.upgrades)) out.tournament.upgrades[k] = clamp(Math.round(Number(out.tournament.upgrades[k]) || 0), 0, 3);
  }
  if (raw.champion && DRIVER_MAP[raw.champion.driverId]) {
    out.champion = { driverId: raw.champion.driverId, date: raw.champion.date || '' };
  }
  const rs = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const rsBest = Number(rs.bestLap);
  out.stats = {
    races: Math.max(0, Math.round(Number(rs.races) || 0)),
    wins: Math.max(0, Math.round(Number(rs.wins) || 0)),
    kills: Math.max(0, Math.round(Number(rs.kills) || 0)),
    bestLap: Number.isFinite(rsBest) && rsBest > 0 ? rsBest : null,
  };
  if (typeof out.settings.lastDriver !== 'string' || !DRIVER_MAP[out.settings.lastDriver]) out.settings.lastDriver = 'druger';
  if (!['high', 'performance'].includes(out.settings.quality)) out.settings.quality = 'high';
  if (!['chase', 'cockpit'].includes(out.settings.viewMode)) out.settings.viewMode = 'chase';
  return out;
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    return mergeSave(defaultSave(), JSON.parse(raw));
  } catch (err) {
    console.warn('Could not read save data', err);
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    return defaultSave();
  }
}

let save = loadSave();

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (err) { /* storage can be blocked; game still works in memory */ }
}

// ------------------------------------------------------------------ App state
const audio = new GameAudio();
const state = {
  screen: 'title',
  mode: 'tournament',
  driverId: DRIVER_MAP[save.settings.lastDriver] ? save.settings.lastDriver : 'druger',
  rallySession: null,
  briefing: null,
  race: null,
  paused: false,
  lastResult: null,
  lastOutcome: null,
  shopTab: 'guns',
  shopFrom: 'results',
  quality: save.settings.quality === 'performance' ? 'performance' : 'high',
  viewMode: save.settings.viewMode === 'cockpit' ? 'cockpit' : 'chase',
  toastTimer: null,
};

let renderer = null;
let postfx = null;
let envMap = null;
let showroom = null;
let planarRace = null;
let planarShow = null;
let raceReflUniforms = null;
let showReflUniforms = null;
let sssUniforms = null;
let hdriEnv = null;
const _planePoint = new THREE.Vector3();
const _planeNormal = new THREE.Vector3();
const _sunWorld = new THREE.Vector3();
const _sunNdc = new THREE.Vector3();
const _camFwd = new THREE.Vector3();

// ------------------------------------------------------------------ Audio unlock
function ensureAudio() {
  try {
    if (!audio.ctx || audio.ctx.state === 'closed') {
      audio.init();
      if (audio.ctx) audio.setSettings({ music: save.settings.music, sfx: save.settings.sfx });
    } else {
      audio.resume();
    }
  } catch (err) {
    console.warn('Audio unavailable', err);
  }
}
document.addEventListener('pointerdown', ensureAudio, { capture: true });
document.addEventListener('keydown', ensureAudio, { capture: true });
// A hidden tab, lost focus or a restored page can suspend or interrupt audio. This only wakes an
// existing context: audio is never created before the first user gesture.
function wakeAudio() {
  try { if (audio.ctx) audio.resume(); } catch (err) { /* ignore */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeAudio(); });
window.addEventListener('focus', wakeAudio);
window.addEventListener('pageshow', wakeAudio);

// ------------------------------------------------------------------ Renderer
function initRenderer() {
  const canvas = $('gl');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // Soft variance shadow maps for the sun (race) and the showroom spotlights.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  // Frame totals: info accumulates across shadow, reflection, scene and post passes, and resets
  // once per frame in frame(). Used by window.__cnb.gfx().stats and the playtest budgets.
  renderer.info.autoReset = false;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  envMap = pmrem.fromScene(room, 0.04).texture;
  room.dispose?.();
  pmrem.dispose();

  // Planar mirror targets: wet race road (local road plane) and the showroom floor.
  planarRace = new PlanarReflection(renderer, { width: 1024, height: 576 });
  planarShow = new PlanarReflection(renderer, { width: 1024, height: 576 });
  raceReflUniforms = planarRace.uniforms;
  showReflUniforms = planarShow.uniforms;
  sssUniforms = {
    uSssSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSssSunColor: { value: new THREE.Color(0, 0, 0) },
    uSssTime: { value: 0 },
  };

  postfx = new PostFX(renderer);
  showroom = new Showroom(envMap, createCarEnvMap(renderer), {
    reflectionUniforms: showReflUniforms,
    highQuality: state.quality !== 'performance',
  });

  applyQuality(true);
  window.addEventListener('resize', onResize);
}

function applyQuality(doResize = true) {
  state.quality = save.settings.quality === 'performance' ? 'performance' : 'high';
  // The high pipeline (FXAA, SSAO, bloom, motion blur, reflection, VSM shadows) is fill-rate heavy,
  // so its internal resolution is capped below the old 1.6 cap to stay smooth on laptop GPUs.
  const pr = state.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 1.25) : 1;
  renderer.setPixelRatio(pr);
  if (postfx) {
    postfx.setPixelRatio(pr);
    postfx.setQuality(state.quality);
  }
  // Mirror terms in the patched road / floor shaders follow the same switch as the
  // mirror passes: in performance mode no target is rendered, so the terms are off.
  if (raceReflUniforms) raceReflUniforms.uReflectionOn.value = state.quality === 'high' ? 1 : 0;
  if (showReflUniforms) showReflUniforms.uReflectionOn.value = state.quality === 'high' ? 1 : 0;
  if (showroom) showroom.setQuality(state.quality === 'high');
  if (state.race?.world?.setQuality) state.race.world.setQuality(state.quality === 'high');
  renderer.toneMappingExposure = state.quality === 'high' ? 1.05 : 1.14;
  if (doResize) onResize();
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (renderer) renderer.setSize(w, h, false);
  if (postfx) postfx.setSize(w, h);
  const pr = renderer ? renderer.getPixelRatio() : 1;
  const rw = Math.min(1152, w * pr * 0.5);
  const rh = Math.min(720, h * pr * 0.5);
  if (planarRace) planarRace.setSize(rw, rh);
  if (planarShow) planarShow.setSize(rw, rh);
  if (showroom) showroom.resize(w / h);
  if (state.race) state.race.resize(w, h);
}

// One HDR equirectangular sky per circuit, baked once from the theme's sky palette
// and filtered to a PMREM environment map for reflections and image-based lights.
function getRaceEnv(circuit) {
  if (!hdriEnv || hdriEnv.circuitId !== circuit.id) {
    const entry = getHdriEnvironment(renderer, circuit);
    hdriEnv = { circuitId: circuit.id, tex: entry.tex };
  }
  return hdriEnv.tex;
}

// Screen-space sun position and intensity for the volumetric light shafts pass.
function computeSunShaft(race) {
  const shaft = race.world?.sunShaft;
  if (!shaft) return null;
  const cam = race.camera;
  cam.updateMatrixWorld();
  cam.getWorldDirection(_camFwd);
  const facing = _camFwd.dot(shaft.dir);
  if (facing <= 0.02) return null;
  _sunWorld.copy(cam.position).addScaledVector(shaft.dir, 1500);
  _sunNdc.copy(_sunWorld).project(cam);
  if (_sunNdc.z > 1 || _sunNdc.z < -1) return null;
  const x = _sunNdc.x, y = _sunNdc.y;
  if (Math.abs(x) > 1.25 || Math.abs(y) > 1.25) return null;
  const off = Math.max(Math.abs(x), Math.abs(y));
  const edge = 1 - clamp((off - 0.55) / 0.7, 0, 1);
  const intensity = shaft.strength * edge * clamp(facing * 1.6, 0, 1);
  if (intensity < 0.02) return null;
  return { uv: [x * 0.5 + 0.5, y * 0.5 + 0.5], intensity, color: shaft.color.toArray() };
}

// Render the active 3D scene: planar mirror pass first, then either the full post
// pipeline (high: SSAO, sun shafts, bloom, motion blur, ACES, colour grade) or a
// direct render (performance).
function renderWorld(dt, time) {
  const race = state.race;
  const screen = state.screen;
  const high = state.quality === 'high';
  if (race && (screen === 'race' || screen === 'results')) {
    if (high && planarRace) {
      const f = race.track.frameAt(race.player.s);
      _planePoint.copy(f.pos).addScaledVector(f.up, 0.06);
      _planeNormal.copy(f.up);
      planarRace.render(_planePoint, _planeNormal, race.scene, race.camera, race.world.reflectionHide || []);
    }
    if (high && postfx) {
      const p = race.player;
      const speedRatio = clamp(p.speed / race.stats.topSpeed, 0, 1.4);
      const active = screen === 'race' && !state.paused && !race.paused;
      const blur = active ? clamp((speedRatio - 0.42) * 0.28, 0, 0.2) + (race.nitroActive ? 0.22 : 0) : 0;
      postfx.render(race.scene, race.camera, 'race', {
        time, dt,
        grade: race.circuit.theme,
        sun: computeSunShaft(race),
        motionBlur: active ? blur : 0,
      });
    } else if (renderer) {
      renderer.render(race.scene, race.camera);
    }
  } else if (showroom) {
    if (high && planarShow) {
      _planePoint.set(0, -0.02, 0);
      _planeNormal.set(0, 1, 0);
      planarShow.render(_planePoint, _planeNormal, showroom.scene, showroom.camera, showroom.reflectionHide || []);
    }
    if (high && postfx) {
      postfx.render(showroom.scene, showroom.camera, 'showroom', { time, dt, grade: 'showroom', motionBlur: 0 });
    } else if (renderer) {
      renderer.render(showroom.scene, showroom.camera);
    }
  }
}

// ------------------------------------------------------------------ Accent + screens
function applyAccent(primary, secondary) {
  const root = document.documentElement.style;
  root.setProperty('--accent', primary || '#ff7a2a');
  root.setProperty('--accent-2', secondary || '#ffd35a');
  root.setProperty('--accent-rgb', hexToRgb(primary || '#ff7a2a'));
  root.setProperty('--accent-2-rgb', hexToRgb(secondary || '#ffd35a'));
}

function setShowroomDriver(driver) {
  if (!showroom || !driver) return;
  if (showroom.driver?.id !== driver.id) showroom.setDriver(driver);
}

function disposeRace() {
  if (state.race) {
    try { state.race.dispose(); } catch (err) { console.warn('Race dispose error', err); }
    state.race = null;
  }
  state.paused = false;
  $('modal-pause')?.classList.remove('open');
}

function syncShowroomForScreen(name) {
  if (!showroom) return;
  if (name === 'title') {
    const drv = DRIVER_MAP[save.settings.lastDriver] || DRIVER_MAP.druger;
    showroom.setLayout('title');
    setShowroomDriver(drv);
    applyAccent(drv.color, drv.color2);
  } else if (name === 'driver') {
    const drv = DRIVER_MAP[state.driverId] || DRIVERS[0];
    showroom.setLayout('side');
    setShowroomDriver(drv);
    applyAccent(drv.color, drv.color2);
  } else if (name === 'rally') {
    const drv = DRIVER_MAP[state.driverId] || DRIVERS[0];
    showroom.setLayout('center');
    setShowroomDriver(drv);
    applyAccent(CIRCUITS[0].accent, CIRCUITS[0].accent2);
  } else if (name === 'briefing' && state.briefing) {
    applyAccent(state.briefing.circuit.accent, state.briefing.circuit.accent2);
  } else if (name === 'shop') {
    const drv = DRIVER_MAP[save.tournament?.driverId || state.driverId] || DRIVERS[0];
    showroom.setLayout('title');
    setShowroomDriver(drv);
    applyAccent(drv.color, drv.color2);
  } else if (name === 'results' && state.briefing) {
    applyAccent(state.briefing.circuit.accent, state.briefing.circuit.accent2);
  }
}

function showScreen(name) {
  if (name !== 'race' && name !== 'results') disposeRace();
  // Menu screens play the title song; the race screen sets its own circuit song.
  if (name !== 'race' && name !== 'results') {
    audio.setMusicTrack('title');
    audio.setMusicIntensity(0.85);
  }
  state.screen = name;
  document.body.dataset.screen = name;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  syncShowroomForScreen(name);
  if (name === 'title') renderTitle();
  if (name === 'driver') renderDriverScreen();
  if (name === 'rally') renderRallyScreen();
  if (name === 'briefing') renderBriefing();
  if (name === 'shop') renderShop();
  if (name === 'results') renderResults();
}

// ------------------------------------------------------------------ Toast
function toast(text, tone = '') {
  const el = $('toast');
  if (!el) return;
  el.textContent = text;
  el.className = `toast show${tone ? ` ${tone}` : ''}`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ------------------------------------------------------------------ Title
function trackNameFromId(trackId) {
  for (let g = 0; g < 30; g++) {
    const info = getTrackInfo(g);
    if (info.trackId === trackId) return info.trackName;
  }
  return trackId;
}

function renderTitle() {
  state.mode = 'tournament';
  const hasT = Boolean(save.tournament);
  const cont = $('btn-continue-tournament');
  const start = $('btn-start-tournament');
  const rally = $('btn-rally');
  const help = $('btn-help');
  if (cont) cont.hidden = !hasT;
  // Re-number menu entries depending on whether Continue is shown.
  const setIdx = (btn, n) => { const el = btn?.querySelector('.btn-index'); if (el) el.textContent = String(n).padStart(2, '0'); };
  if (hasT) {
    const t = save.tournament;
    const info = getTrackInfo(clamp(t.trackIndex, 0, 29));
    $('continue-sub').textContent = `EVENT ${t.trackIndex + 1}/30 · ${info.circuit.name} · ${DRIVER_MAP[t.driverId]?.name || ''}`;
    setIdx(cont, 1); setIdx(start, 2); setIdx(rally, 3); setIdx(help, 4);
    start.querySelector('b').textContent = 'NEW TOURNAMENT';
    start.querySelector('small').textContent = 'Fresh run · replaces the active tournament';
    start.classList.remove('primary');
    cont.classList.add('primary');
  } else {
    setIdx(start, 1); setIdx(rally, 2); setIdx(help, 3);
    start.querySelector('b').textContent = 'START TOURNAMENT';
    start.querySelector('small').textContent = '30 events · upgrades · one champion';
    start.classList.add('primary');
  }

  // Active run takes priority over the champion banner; the crown returns when no run is open.
  const champEl = $('title-champion');
  if (hasT) {
    const t = save.tournament;
    const drv = DRIVER_MAP[t.driverId];
    champEl.hidden = false;
    champEl.innerHTML = `<span class="champ-star">◆</span><div><b>ACTIVE RUN · ${esc(drv?.name || '')}</b><span>${formatMoney(t.cash)} cash · ${t.points} pts · ${t.continues} continues</span></div>`;
  } else if (save.champion) {
    const cd = DRIVER_MAP[save.champion.driverId];
    champEl.hidden = false;
    champEl.innerHTML = `<span class="champ-star">★</span><div><b>REIGNING CHAMPION</b><span>${esc(cd?.name || 'UNKNOWN')} · ${esc(cd?.car || '')} · crowned ${esc(save.champion.date || '')}</span></div>`;
  } else {
    champEl.hidden = true;
  }

  // Best record line.
  const bestEl = $('title-best');
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 'S'}`;
  const statsLine = `CAREER · ${plural(save.stats.races || 0, 'RACE')} · ${plural(save.stats.wins || 0, 'WIN')} · ${plural(save.stats.kills || 0, 'WRECK')}`;
  const recs = Object.entries(save.records).filter(([, rec]) => rec && Number.isFinite(rec.lap));
  if (recs.length) {
    recs.sort((a, b) => a[1].lap - b[1].lap);
    const [id, rec] = recs[0];
    bestEl.innerHTML = `<span class="tb-label">FASTEST RECORD</span><b>${formatTime(rec.lap)}</b><span>${esc(rec.holder || '')} · ${esc(trackNameFromId(id))}</span><span class="tb-stats">${statsLine}</span>`;
  } else {
    bestEl.innerHTML = `<span class="tb-label">NO RECORDS YET</span><span class="tb-stats">${statsLine}</span>`;
  }

  // Hero card for the last used driver.
  const drv = DRIVER_MAP[save.settings.lastDriver] || DRIVER_MAP.druger;
  const hero = $('title-hero-card');
  const topKmh = Math.round(drv.stats.topSpeed * DISPLAY_SPEED_FACTOR);
  hero.innerHTML = `
    <div class="hero-badge"><span>FEATURED DRIVER</span><span class="hero-num">#${String(DRIVERS.indexOf(drv) + 1).padStart(2, '0')}</span></div>
    <div class="hero-portrait" style="--drv:${drv.color};--drv2:${drv.color2}">
      <img src="${drv.img}" alt="${esc(drv.name)}" draggable="false" />
      <div class="hero-portrait-fade"></div>
      <div class="hero-car">${esc(drv.car)}</div>
    </div>
    <div class="hero-info">
      <div class="hero-name">${esc(drv.name)}</div>
      <div class="hero-strength"><span>${esc(drv.strength)}</span><em>${esc(drv.specialty)}</em></div>
      <div class="hero-quote">"${esc(drv.tagline)}"</div>
      <div class="hero-stats">
        <div><b>${topKmh}</b><span>TOP KM/H</span></div>
        <div><b>${drv.stats.accel.toFixed(2)}×</b><span>LAUNCH</span></div>
        <div><b>${drv.stats.handling.toFixed(2)}×</b><span>GRIP</span></div>
        <div><b>${Math.round(drv.stats.armor * 100)}</b><span>ARMOR</span></div>
      </div>
      <button id="btn-hero-change" class="btn small ghost">CHANGE DRIVER</button>
    </div>`;
  $('btn-hero-change')?.addEventListener('click', () => { audio.uiClick(); openDriverSelect('tournament'); });
}

// ------------------------------------------------------------------ Driver select
function openDriverSelect(mode) {
  state.mode = mode === 'rally' ? 'rally' : 'tournament';
  if (!DRIVER_MAP[state.driverId]) state.driverId = 'druger';
  showScreen('driver');
}

function statRow(label, valueText, pct, accent = 'var(--accent)') {
  return `<div class="stat-row"><span class="stat-label">${label}</span><div class="stat-bar"><div style="width:${clamp(pct * 100, 2, 100).toFixed(0)}%;background:${accent}"></div></div><span class="stat-val">${valueText}</span></div>`;
}

function renderDriverScreen() {
  const mode = state.mode;
  const sel = DRIVER_MAP[state.driverId] || DRIVERS[0];
  $('driver-crumb-title').textContent = mode === 'rally' ? 'RALLY ARCADE · CHOOSE YOUR DRIVER' : 'TOURNAMENT · CHOOSE YOUR DRIVER';
  document.querySelectorAll('#mode-toggle .mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  $('mode-blurb').textContent = mode === 'rally'
    ? 'Stock cars with full driver character. Choose a chassis that fits how you race: top speed, launch, grip, armor and firepower all differ.'
    : 'Every driver starts with the same stock car and builds it up at Floyd\'s Auto Shop. Your pick decides your machine, your look and which five rivals hunt you.';

  const grid = $('driver-grid');
  grid.innerHTML = DRIVERS.map((d) => `
    <button class="driver-card${d.id === sel.id ? ' selected' : ''}" data-driver="${d.id}" style="--drv:${d.color};--drv2:${d.color2}" aria-pressed="${d.id === sel.id}">
      <img src="${d.img}" alt="${esc(d.name)}" draggable="false" />
      <span class="driver-card-shade"></span>
      <span class="driver-card-text">
        <b>${esc(d.name)}</b>
        <span>${esc(d.car)}</span>
        <em>${esc(d.strength)}</em>
      </span>
    </button>`).join('');

  const detail = $('driver-detail');
  let statsHtml;
  if (mode === 'rally') {
    statsHtml = [
      statRow('TOP SPEED', `${Math.round(sel.stats.topSpeed * DISPLAY_SPEED_FACTOR)} KM/H`, sel.stats.topSpeed / 80, 'var(--accent)'),
      statRow('LAUNCH', `${sel.stats.accel.toFixed(2)}×`, sel.stats.accel / 1.28, 'var(--accent)'),
      statRow('GRIP', `${sel.stats.handling.toFixed(2)}×`, sel.stats.handling / 1.18, 'var(--accent)'),
      statRow('ARMOR', `${Math.round(sel.stats.armor * 100)}`, sel.stats.armor / 1.25, 'var(--accent)'),
      statRow('FIREPOWER', `${sel.stats.firepower.toFixed(2)}×`, sel.stats.firepower / 1.25, 'var(--accent)'),
    ].join('');
  } else {
    statsHtml = [
      statRow('TOP SPEED', `${Math.round(68 * DISPLAY_SPEED_FACTOR)} KM/H`, 68 / 80, 'var(--accent)'),
      statRow('LAUNCH', '1.00×', 1.0 / 1.28, 'var(--accent)'),
      statRow('GRIP', '1.00×', 1.0 / 1.18, 'var(--accent)'),
      statRow('ARMOR', '100', 100 / 185, 'var(--accent)'),
      statRow('FIREPOWER', '1.00×', 1.0 / 1.4, 'var(--accent)'),
    ].join('');
  }
  detail.innerHTML = `
    <div class="dd-head" style="--drv:${sel.color};--drv2:${sel.color2}">
      <img src="${sel.img}" alt="${esc(sel.name)}" draggable="false" />
      <div>
        <div class="dd-car">${esc(sel.car)}</div>
        <div class="dd-name">${esc(sel.name)}</div>
        <div class="dd-chips"><span class="chip accent">${esc(sel.strength)}</span><span class="chip">${mode === 'rally' ? 'RALLY SPEC' : 'TOURNAMENT SPEC'}</span></div>
      </div>
    </div>
    <div class="dd-tagline">"${esc(sel.tagline)}"</div>
    <p class="dd-bio">${esc(sel.bio)}</p>
    <div class="dd-stats">${statsHtml}</div>
    <div class="dd-specialty"><b>EDGE</b><span>${esc(sel.specialty)}</span></div>
    ${mode === 'tournament' ? '<p class="dd-note">Tournament rules: all cars start from equal stock stats. Buy upgrades at Floyd\'s Auto Shop with your race winnings.</p>' : '<p class="dd-note">Rally rules: driver stats above apply as-is, no upgrades and no shop. Five events per circuit.</p>'}
  `;

  const note = $('driver-cta-note');
  const btn = $('btn-driver-continue');
  if (mode === 'rally') {
    note.textContent = `RALLY ARCADE · ${sel.name} / ${sel.car}`;
    btn.innerHTML = 'CONTINUE → CHOOSE CIRCUIT <span class="btn-arrow">▸</span>';
  } else if (save.tournament && save.tournament.driverId === sel.id) {
    note.textContent = `ACTIVE TOURNAMENT · EVENT ${save.tournament.trackIndex + 1}/30 · ${formatMoney(save.tournament.cash)} CASH`;
    btn.innerHTML = 'RESUME TOURNAMENT <span class="btn-arrow">▸</span>';
  } else if (save.tournament) {
    note.textContent = `ACTIVE TOURNAMENT USES ${DRIVER_MAP[save.tournament.driverId]?.name || 'ANOTHER DRIVER'} — CONTINUING HERE STARTS A NEW RUN AND REPLACES IT`;
    btn.innerHTML = 'START NEW TOURNAMENT <span class="btn-arrow">▸</span>';
  } else {
    note.textContent = `TOURNAMENT · ${sel.name} / ${sel.car} · 30 EVENTS`;
    btn.innerHTML = 'START TOURNAMENT <span class="btn-arrow">▸</span>';
  }
}

function selectDriver(id) {
  if (!DRIVER_MAP[id]) return;
  state.driverId = id;
  save.settings.lastDriver = id;
  persist();
  if (showroom) {
    showroom.setLayout('side');
    setShowroomDriver(DRIVER_MAP[id]);
  }
  applyAccent(DRIVER_MAP[id].color, DRIVER_MAP[id].color2);
  renderDriverScreen();
}

// ------------------------------------------------------------------ Tournament setup
function startNewTournament(driverId) {
  const standings = {};
  for (const d of DRIVERS) standings[d.id] = { points: 0, kills: 0, wins: 0 };
  save.tournament = {
    driverId,
    trackIndex: 0,
    cash: 0,
    points: 0,
    continues: SCORING.continues,
    upgrades: { ...DEFAULT_UPGRADES },
    standings,
    kills: 0,
    wins: 0,
    lastFinish: null,
    createdAt: Date.now(),
  };
  persist();
}

function gridSlotFor(lastFinish) {
  if (!lastFinish || lastFinish > 3) return 4;
  return Math.max(0, lastFinish - 1);
}

// ------------------------------------------------------------------ Rally select
function rallyNextTrack(circuitIndex) {
  const circ = CIRCUITS[circuitIndex];
  const completed = save.rally.completed || [];
  for (let i = 0; i < 5; i++) {
    if (!completed.includes(`${circ.id}-${i}`)) return i;
  }
  return 0;
}

function circuitUnlockText(i) {
  if (i === 4) return "WIN THE FIRESTORM FINALE (INFERNO LOOP) IN 1ST PLACE";
  if (i === 5) return "WIN THE WASTELAND FINALE (AURORA ABYSS) IN 1ST PLACE";
  return '';
}

function openRallySelect() {
  if (!DRIVER_MAP[state.driverId]) state.driverId = 'druger';
  showScreen('rally');
}

function renderRallyScreen() {
  const drv = DRIVER_MAP[state.driverId] || DRIVERS[0];
  $('rally-driver-chip').innerHTML = `<img src="${drv.img}" alt="" /><span><b>${esc(drv.name)}</b>${esc(drv.car)}</span>`;
  const grid = $('rally-grid');
  grid.innerHTML = CIRCUITS.map((c, i) => {
    const locked = !isCircuitUnlocked(save, i);
    const nextTi = rallyNextTrack(i);
    const track = getTrack(i, nextTi);
    const cleared = (save.rally.completed || []).filter((id) => id.startsWith(`${c.id}-`)).length;
    const map = track.minimap;
    const song = SONGS[c.id];
    let best = null;
    for (let ti = 0; ti < 5; ti++) {
      const rec = save.records[`${c.id}-${ti}`];
      if (rec && (best == null || rec.lap < best)) best = rec.lap;
    }
    return `
      <button class="circuit-card${locked ? ' locked' : ''}" data-circuit="${i}" data-locked="${locked}" style="--c:${c.accent};--c2:${c.accent2}">
        <div class="circuit-card-top">
          <span class="circuit-num">0${i + 1}</span>
          <span class="circuit-theme">${esc(c.subtitle)}</span>
          ${locked ? '<span class="lock-chip">🔒 LOCKED</span>' : `<span class="cleared-chip">${cleared}/5 CLEARED</span>`}
        </div>
        <div class="circuit-card-art">
          <svg viewBox="0 0 200 104" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            <path class="cm-glow" d="${map.path}" />
            <path class="cm-line" d="${map.path}" />
          </svg>
          <span class="circuit-art-track">${locked ? 'ACCESS DENIED' : esc(c.tracks[nextTi])}</span>
        </div>
        <div class="circuit-card-name">${esc(c.name)}</div>
        <div class="circuit-card-song${song?.metal ? ' metal' : ''}">
          <span class="song-note" aria-hidden="true">♪</span>
          <span class="song-name">${esc(song?.name || '')}</span>
          <span class="song-style">${esc(song?.style || '')}</span>
        </div>
        <p class="circuit-card-blurb">${esc(c.blurb)}</p>
        <div class="circuit-card-meta">
          <span>${best != null ? `BEST LAP ${formatTime(best)}` : 'NO RECORD SET'}</span>
          <span>${c.surfacePool.map((s) => esc(SURFACES[s]?.label || s)).join(' · ')}</span>
        </div>
        <div class="circuit-card-cta">${locked ? circuitUnlockText(i) : `ENTER CIRCUIT — EVENT ${nextTi + 1}/5: ${esc(c.tracks[nextTi])} ▸`}</div>
      </button>`;
  }).join('');
  const completedTotal = (save.rally.completed || []).length;
  $('rally-foot').innerHTML = `
    <span><b>RALLY SESSION</b> One circuit, five events, cumulative points. Podium finishes advance; finish the circuit finale to end the run.</span>
    <span class="rally-foot-stats">${completedTotal}/30 EVENTS CLEARED · ${Object.keys(save.records).length} RECORDS SET</span>`;
}

function startRallyCircuit(circuitIndex) {
  state.rallySession = {
    circuitIndex,
    driverId: state.driverId,
    trackInCircuit: rallyNextTrack(circuitIndex),
    standings: Object.fromEntries(DRIVERS.map((d) => [d.id, { points: 0, kills: 0, wins: 0, events: 0 }])),
    lastPosition: null,
  };
  openBriefing();
}

// ------------------------------------------------------------------ Briefing
function computeBriefing() {
  let mode, driver, circuitIndex, trackInCircuit, globalIndex, lastFinish, session = null, tournament = null;
  if (state.mode === 'rally') {
    session = state.rallySession;
    if (!session) return null;
    mode = 'rally';
    driver = DRIVER_MAP[session.driverId];
    circuitIndex = clamp(session.circuitIndex, 0, 5);
    trackInCircuit = clamp(session.trackInCircuit, 0, 4);
    globalIndex = circuitIndex * 5 + trackInCircuit;
    lastFinish = session.lastPosition;
  } else {
    tournament = save.tournament;
    if (!tournament) return null;
    mode = 'tournament';
    driver = DRIVER_MAP[tournament.driverId];
    globalIndex = clamp(tournament.trackIndex, 0, 29);
    circuitIndex = Math.floor(globalIndex / 5);
    trackInCircuit = globalIndex % 5;
    lastFinish = tournament.lastFinish;
  }
  const info = getTrackInfo(globalIndex);
  const circuit = info.circuit;
  const track = getTrack(circuitIndex, trackInCircuit);
  const opponents = DRIVERS.filter((d) => d.id !== driver.id);
  const championId = opponents[(globalIndex * 2 + 1) % opponents.length].id;
  const gridSlot = gridSlotFor(lastFinish);
  const rec = save.records[track.trackId];
  const record = rec?.lap ?? track.defaultRecord;
  const recordHolder = rec?.holder ?? null;
  return {
    mode, driver, opponents, circuit, track, info, circuitIndex, trackInCircuit, globalIndex,
    championId, gridSlot, record, recordHolder, session, tournament,
    eventLabel: mode === 'rally' ? `EVENT ${trackInCircuit + 1} / 5` : `EVENT ${globalIndex + 1} / 30`,
  };
}

function openBriefing() {
  const b = computeBriefing();
  if (!b) {
    if (state.mode === 'rally') openRallySelect(); else { showScreen('title'); }
    return;
  }
  state.briefing = b;
  showScreen('briefing');
}

function sortedStandings(map, extra = {}) {
  return Object.entries(map || {}).map(([driverId, s]) => {
    const d = DRIVER_MAP[driverId];
    return { driverId, name: d?.name || driverId, car: d?.car || '', color: d?.color || '#888', img: d?.img || '', points: s.points || 0, kills: s.kills || 0, wins: s.wins || 0, events: s.events || 0, ...extra };
  }).sort((a, b) => b.points - a.points || b.wins - a.wins || b.kills - a.kills || a.name.localeCompare(b.name));
}

function renderBriefing() {
  const b = state.briefing;
  if (!b) return;
  $('briefing-step').textContent = b.eventLabel;
  $('briefing-crumb').textContent = `${b.mode === 'rally' ? 'RALLY ARCADE' : 'TOURNAMENT'} · BRIEFING`;
  const map = b.track.minimap;
  const startP = b.track.samples[0].pos;
  const startX = map.mapX(startP.x).toFixed(1);
  const startY = map.mapY(startP.z).toFixed(1);
  const champ = DRIVER_MAP[b.championId];

  $('briefing-circuit').innerHTML = `
    <span class="bc-sub">${esc(b.circuit.subtitle)}</span>
    <h2>${esc(b.circuit.name)}</h2>
    <span class="bc-round">${b.mode === 'tournament' ? `CIRCUIT ${b.circuitIndex + 1}/6 · EVENT ${getTrackInfo(b.globalIndex).trackInCircuit + 1}/5` : `RALLY CIRCUIT ${b.circuitIndex + 1}/6 · EVENT ${b.trackInCircuit + 1}/5`}</span>`;
  $('briefing-map').innerHTML = `
    <svg viewBox="0 0 200 104" preserveAspectRatio="xMidYMid meet" aria-label="Track map">
      <path class="bp-glow" d="${map.path}" />
      <path class="bp-line" d="${map.path}" />
      <path class="bp-dash" d="${map.path}" />
      <circle cx="${startX}" cy="${startY}" r="3.4" class="bp-start" />
      <text x="${startX}" y="${Number(startY) + 13}" text-anchor="middle" class="bp-start-text">START</text>
    </svg>`;

  const statCards = [
    ['LAPS', '3', 'SPRINT FORMAT'],
    ['LAP LENGTH', `${Math.round(b.track.length)} M`, 'CLOSED LOOP'],
    ['CORNERS', String(b.track.turnCount), 'BANKED TURNS'],
    [b.recordHolder ? `RECORD · ${b.recordHolder}` : 'TARGET RECORD', formatTime(b.record), `BEAT IT FOR +${formatMoney(SCORING.recordMoney)}`],
    ['GRID', `P${b.gridSlot + 1} / 6`, b.gridSlot === 0 ? 'POLE POSITION' : b.gridSlot <= 2 ? 'FRONT ROW' : 'MID PACK'],
    ['TRACK CHAMPION', champ.name, `★ WORTH ${formatMoney(SCORING.championKillMoney)} · ${SCORING.championKillPoints} PTS`],
  ];
  $('briefing-stats').innerHTML = statCards.map(([label, val, sub]) => `
    <div class="bstat"><span class="bstat-label">${esc(label)}</span><span class="bstat-val">${esc(val)}</span><span class="bstat-sub">${esc(sub)}</span></div>`).join('');

  const surfaces = b.track.surfaceSummary.map((s) => `
    <div class="surface-item" style="--sc:${s.color}">
      <b>${esc(s.label)} <span>${s.pct}%</span></b>
      <span>${esc(s.desc)}</span>
    </div>`).join('');

  const playerRankLine = (() => {
    if (b.mode === 'tournament' && b.tournament) {
      const list = sortedStandings(b.tournament.standings);
      const rank = list.findIndex((r) => r.driverId === b.driver.id) + 1;
      return `CHAMPIONSHIP: ${getOrdinal(rank).toUpperCase()} OF 6 · ${b.tournament.points} PTS · ${formatMoney(b.tournament.cash)} CASH · ${b.tournament.continues} CONTINUE${b.tournament.continues === 1 ? '' : 'S'}`;
    }
    if (b.mode === 'rally' && b.session) {
      const list = sortedStandings(b.session.standings);
      const rank = list.findIndex((r) => r.driverId === b.driver.id) + 1;
      return `CIRCUIT STANDINGS: ${getOrdinal(rank).toUpperCase()} OF 6 · ${list.find((r) => r.driverId === b.driver.id)?.points || 0} PTS`;
    }
    return '';
  })();

  $('briefing-main').innerHTML = `
    <div class="bm-driver" style="--drv:${b.driver.color}">
      <img src="${b.driver.img}" alt="" />
      <div>
        <span class="bm-label">${b.mode === 'rally' ? 'RALLY ENTRY' : 'TOURNAMENT ENTRY'}</span>
        <b>${esc(b.driver.name)} · ${esc(b.driver.car)}</b>
        <span>${esc(b.driver.strength)} build · ${esc(b.circuit.subtitle)}</span>
      </div>
    </div>
    <h2 class="briefing-track-name">${esc(b.track.trackName)}</h2>
    <p class="briefing-blurb">${esc(b.circuit.blurb)}</p>
    <div class="briefing-surfaces">${surfaces}</div>
    <div class="briefing-objective">
      <b>OBJECTIVE</b>
      <span>${b.mode === 'rally'
        ? `Finish in the top 3 to advance to event ${Math.min(5, b.trackInCircuit + 2)} of 5.`
        : 'Finish in the top 3 to advance. Break the lap target for a cash bonus.'}</span>
      <em>${esc(playerRankLine)}</em>
    </div>`;

  // Grid list.
  const grid = new Array(6).fill(null);
  grid[b.gridSlot] = b.driver;
  let oi = 0;
  for (let i = 0; i < 6; i++) if (i !== b.gridSlot) grid[i] = b.opponents[oi++];
  const rivalsHtml = grid.map((d, i) => {
    const isPlayer = d.id === b.driver.id;
    const isChamp = d.id === b.championId;
    return `<div class="rival-row${isPlayer ? ' me' : ''}${isChamp ? ' champ' : ''}">
      <span class="rival-pos">${i + 1}</span>
      <img src="${d.img}" alt="" />
      <div class="rival-info"><b>${esc(d.name)}${isPlayer ? ' · YOU' : ''}</b><span>${esc(d.car)} · ${esc(d.strength)}</span></div>
      ${isChamp ? '<span class="rival-champ">★ CHAMPION</span>' : ''}
    </div>`;
  }).join('');
  $('briefing-rivals').innerHTML = `<h3 class="panel-h3">GRID &amp; RIVALS <span>TRACK CHAMPION: ${esc(champ.name)}</span></h3><div class="rival-list">${rivalsHtml}</div>`;

  const notesHtml = `
    <h3 class="panel-h3">FIELD NOTES</h3>
    <ul class="notes-list">
      <li><b>WIN CONDITION</b><span>Top 3 finish advances. The race is 3 laps.</span></li>
      <li><b>WRECK BONUS</b><span>Rival ${formatMoney(SCORING.driverKillMoney)} / ${SCORING.driverKillPoints} pts. Champion ${formatMoney(SCORING.championKillMoney)} / ${SCORING.championKillPoints} pts. Drone ${formatMoney(SCORING.droneKillMoney)} / ${SCORING.droneKillPoints} pt.</span></li>
      <li><b>PIT STOP</b><span>Pit zone is on the right before the line. Keep right to enter. Lift off to repair; hold throttle to exit fast.</span></li>
      <li><b>ARMOR</b><span>Four zones: front, rear, left, right. Any zone at zero destroys the car.</span></li>
      ${b.mode === 'tournament' ? `<li><b>SHOP</b><span>After each podium, spend winnings at Floyd's Auto Shop.</span></li>` : `<li><b>RALLY RULES</b><span>No upgrades. Unlock Wasteland and Deathdrome by winning circuit finales.</span></li>`}
    </ul>`;
  $('briefing-notes').innerHTML = notesHtml;

  $('briefing-actions').innerHTML = `
    <div class="briefing-controls-mini">
      <span><kbd>W</kbd><kbd>S</kbd> THROTTLE / BRAKE</span><span><kbd>A</kbd><kbd>D</kbd> STEER</span><span><kbd>SPACE</kbd> FIRE</span><span><kbd>SHIFT</kbd> NITRO</span><span><kbd>Q</kbd><kbd>E</kbd> / <kbd>1</kbd>–<kbd>4</kbd> WEAPON</span><span><kbd>C</kbd> CAMERA</span>
    </div>
    <button id="btn-start-race" class="btn primary big">START RACE <span class="btn-arrow">▸</span></button>
    <button id="btn-briefing-back2" class="btn ghost">BACK</button>`;
}

function briefingBack() {
  audio.uiBack();
  const b = state.briefing;
  if (b && b.mode === 'rally') openRallySelect();
  else showScreen('title');
}

// ------------------------------------------------------------------ Race lifecycle
function startRace() {
  const b = state.briefing;
  if (!b) return;
  ensureAudio();
  disposeRace();
  $('modal-pause')?.classList.remove('open');
  const upgrades = b.mode === 'tournament' ? (save.tournament?.upgrades || DEFAULT_UPGRADES) : DEFAULT_UPGRADES;
  let race;
  try {
    race = new Race({
      track: b.track,
      circuit: b.circuit,
      driver: b.driver,
      opponents: b.opponents,
      mode: b.mode,
      upgrades,
      gridSlot: b.gridSlot,
      championId: b.championId,
      record: b.record,
      audio,
      renderer,
      viewMode: state.viewMode,
      envMap: getRaceEnv(b.circuit),
      reflectionUniforms: raceReflUniforms,
      sssUniforms,
      highQuality: state.quality === 'high',
      aspect: window.innerWidth / window.innerHeight,
      viewportHeight: window.innerHeight,
      onFinish: handleRaceFinish,
      onPauseRequest: openPause,
    });
  } catch (err) {
    console.error('Race could not start', err);
    toast('Race could not start. Check the console for details.', 'danger');
    return;
  }
  state.race = race;
  state.paused = false;
  state.lastResult = null;
  state.screen = 'race';
  document.body.dataset.screen = 'race';
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-race'));
  applyAccent(b.circuit.accent, b.circuit.accent2);
  race.resize(window.innerWidth, window.innerHeight);
  if (audio.ctx) {
    audio.setSettings({ music: save.settings.music, sfx: save.settings.sfx });
    audio.resume();
    audio.setMusicIntensity(1.0);
  }
}

function openPause() {
  if (!state.race || state.screen !== 'race' || state.race.phase === 'ended') return;
  state.paused = true;
  state.race.setPaused(true);
  const b = state.briefing;
  const el = $('pause-track');
  if (el) el.textContent = b ? `${b.circuit.name} · ${b.track.trackName} · ${b.mode === 'rally' ? 'RALLY ARCADE' : 'TOURNAMENT'} · ${b.eventLabel}` : '';
  $('modal-pause')?.classList.add('open');
}

function closePause(resume = true) {
  $('modal-pause')?.classList.remove('open');
  if (resume && state.race && state.screen === 'race') {
    state.paused = false;
    state.race.setPaused(false);
    ensureAudio();
  }
}

// ------------------------------------------------------------------ Results and progression
function killBreakdown(result) {
  const k = result.kills || { drivers: [], droneCount: 0, champion: false };
  const champion = k.champion ? 1 : 0;
  const drivers = (k.drivers || []).filter((d) => !d.champion).length;
  const droneCount = k.droneCount || 0;
  return {
    drivers, champion, droneCount,
    list: k.drivers || [],
    units: drivers + champion + droneCount,
    points: drivers * SCORING.driverKillPoints + champion * SCORING.championKillPoints + droneCount * SCORING.droneKillPoints,
    money: drivers * SCORING.driverKillMoney + champion * SCORING.championKillMoney + droneCount * SCORING.droneKillMoney,
  };
}

function applyRacerToStandings(st, racer) {
  const e = st[racer.driverId] || (st[racer.driverId] = { points: 0, kills: 0, wins: 0 });
  const kDriver = racer.killsDriver || 0;
  const kChamp = racer.killsChampion || 0;
  const kDrone = racer.killsDrone || 0;
  const killPts = kDriver * SCORING.driverKillPoints + kChamp * SCORING.championKillPoints + kDrone * SCORING.droneKillPoints;
  const finishedRace = racer.finished && !racer.destroyed;
  const posPts = finishedRace ? (POSITION_POINTS[racer.position - 1] || 0) : 0;
  e.points += posPts + killPts;
  e.kills += kDriver + kChamp + kDrone;
  if (finishedRace && racer.position === 1) e.wins += 1;
  e.events = (e.events || 0) + 1;
  return posPts + killPts;
}

function handleRaceFinish(result) {
  state.lastResult = result;
  const k = killBreakdown(result);
  const driver = DRIVER_MAP[result.driverId];
  const podium = Boolean(result.finished && !result.destroyed && result.position <= 3);
  const mult = result.mode === 'tournament' ? circuitMoneyMultiplier(result.circuitIndex) : 1;
  const outcome = {
    mode: result.mode, result, kills: k, podium, mult, driver, recordUpdated: false,
    circuit: CIRCUITS[result.circuitIndex], unlockedCircuit: null, unlockedCircuitIndex: null,
  };

  // Career stats and records.
  save.stats.races = (save.stats.races || 0) + 1;
  if (podium && result.position === 1) save.stats.wins = (save.stats.wins || 0) + 1;
  save.stats.kills = (save.stats.kills || 0) + k.units;
  if (result.bestLap && (!save.stats.bestLap || result.bestLap < save.stats.bestLap)) save.stats.bestLap = result.bestLap;
  if (result.recordBroken && result.bestLap) {
    const prev = save.records[result.trackId];
    if (!prev || result.bestLap < prev.lap) {
      save.records[result.trackId] = { lap: result.bestLap, holder: driver.name, driverId: driver.id };
      outcome.recordUpdated = true;
    }
  }

  if (result.mode === 'tournament' && save.tournament) {
    const t = save.tournament;
    for (const d of DRIVERS) if (!t.standings[d.id]) t.standings[d.id] = { points: 0, kills: 0, wins: 0 };
    const beforePts = t.standings[result.driverId].points;
    for (const r of result.racers) applyRacerToStandings(t.standings, r);
    const playerEarned = t.standings[result.driverId].points - beforePts;
    const posMoneyBase = (result.finished && !result.destroyed && result.position <= 3) ? (POSITION_MONEY[result.position - 1] || 0) : 0;
    const posMoney = Math.round(posMoneyBase * mult);
    const killMoney = Math.round(k.money * mult);
    const recordMoney = result.recordBroken ? SCORING.recordMoney : 0;
    const totalMoney = posMoney + killMoney + recordMoney;
    t.cash += totalMoney;
    t.points = t.standings[result.driverId].points;
    t.kills += k.units;
    if (podium && result.position === 1) t.wins += 1;
    t.lastFinish = result.position;

    outcome.eventIndex = result.globalIndex;
    outcome.payout = { posMoney, killMoney, recordMoney, totalMoney, mult, cashAfter: t.cash, pointsEarned: playerEarned, pointsAfter: t.points, continues: t.continues };
    outcome.userPoints = playerEarned;
    outcome.standingsMode = 'tournament';

    if (podium) {
      outcome.advanced = true;
      t.trackIndex = result.globalIndex + 1;
      if (t.trackIndex >= 30) {
        save.champion = { driverId: driver.id, date: new Date().toISOString().slice(0, 10) };
        outcome.champion = true;
        outcome.standings = sortedStandings(t.standings);
        save.tournament = null;
      } else {
        outcome.nextInfo = getTrackInfo(t.trackIndex);
        outcome.standings = sortedStandings(t.standings);
      }
      persist();
    } else {
      outcome.advanced = false;
      outcome.standings = sortedStandings(t.standings);
      outcome.continuesLeft = t.continues;
      if (t.continues > 0) {
        outcome.canContinue = true;
      } else {
        outcome.eliminated = true;
        save.tournament = null;
      }
      persist();
    }
  } else if (result.mode === 'rally' && state.rallySession) {
    const s = state.rallySession;
    s.circuitIndex = result.circuitIndex;
    if (!s.standings) s.standings = Object.fromEntries(DRIVERS.map((d) => [d.id, { points: 0, kills: 0, wins: 0, events: 0 }]));
    const beforePts = s.standings[result.driverId]?.points || 0;
    for (const r of result.racers) {
      const e = s.standings[r.driverId] || (s.standings[r.driverId] = { points: 0, kills: 0, wins: 0, events: 0 });
      applyRacerToStandings(s.standings, r);
      e.events = (e.events || 1);
    }
    const playerEarned = (s.standings[result.driverId]?.points || 0) - beforePts;
    s.lastPosition = result.position;
    outcome.userPoints = playerEarned;
    outcome.payout = { posMoney: 0, killMoney: k.money, recordMoney: 0, totalMoney: 0, mult: 1, pointsEarned: playerEarned };
    outcome.standingsMode = 'rally';

    if (podium) {
      const trackId = result.trackId;
      if (!save.rally.completed.includes(trackId)) save.rally.completed.push(trackId);
      if (result.trackInCircuit === 4 && result.position === 1) {
        if (result.circuitIndex === 3 && !save.rally.unlocked[4]) { save.rally.unlocked[4] = true; outcome.unlockedCircuit = CIRCUITS[4].name; outcome.unlockedCircuitIndex = 4; }
        if (result.circuitIndex === 4 && !save.rally.unlocked[5]) { save.rally.unlocked[5] = true; outcome.unlockedCircuit = CIRCUITS[5].name; outcome.unlockedCircuitIndex = 5; }
      }
      outcome.finaleWin = result.trackInCircuit === 4 && result.position === 1;
      if (result.trackInCircuit < 4) {
        s.trackInCircuit = result.trackInCircuit + 1;
        s.circuitIndex = result.circuitIndex;
        outcome.sessionContinues = true;
        outcome.nextTrack = CIRCUITS[s.circuitIndex].tracks[s.trackInCircuit];
        outcome.nextGlobalIndex = s.circuitIndex * 5 + s.trackInCircuit;
      } else {
        outcome.circuitComplete = true;
        s.trackInCircuit = 4;
      }
    } else {
      s.trackInCircuit = result.trackInCircuit;
      s.circuitIndex = result.circuitIndex;
      outcome.canRetry = true;
    }
    outcome.standings = sortedStandings(s.standings);
    persist();
  }

  state.lastOutcome = outcome;
  state.screen = 'results';
  document.body.dataset.screen = 'results';
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-results'));
  applyAccent(outcome.circuit.accent, outcome.circuit.accent2);
  renderResults();
}

function standingsTableHtml(list, mode) {
  const rows = list.map((r, i) => `
    <tr class="${r.isPlayer ? 'me' : ''}">
      <td class="col-pos">${i + 1}</td>
      <td class="col-driver"><span class="tbl-chip" style="background:${r.color}"></span><img src="${r.img}" alt="" /><b>${esc(r.name)}</b>${r.isChampion ? ' <i class="tbl-crown" title="Track Champion">★</i>' : ''}${r.isPlayer ? ' <span class="you-tag">YOU</span>' : ''}</td>
      <td>${r.car || ''}</td>
      <td class="num">${r.points}</td>
      <td class="num">${r.wins || 0}</td>
      <td class="num">${r.kills || 0}</td>
    </tr>`).join('');
  return `<table class="standings-table">
    <thead><tr><th>#</th><th>DRIVER</th><th>CAR</th><th class="num">PTS</th><th class="num">WINS</th><th class="num">WRECKS</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function renderResults() {
  const o = state.lastOutcome;
  if (!o) return;
  const r = o.result;
  const drv = o.driver;
  const circ = o.circuit;
  const wrap = $('results-wrap');
  const pos = r.position;
  const suffix = ordinalSuffix(pos);
  const seat = o.podium ? (pos === 1 ? 'VICTORY' : 'PODIUM') : (r.destroyed ? 'WRECKED' : 'OFF THE PODIUM');
  let headline, subline, actions = [];
  const modeLabel = o.mode === 'rally' ? 'RALLY ARCADE' : 'TOURNAMENT';
  const eventTxt = o.mode === 'rally' ? `CIRCUIT ${r.circuitIndex + 1}/6 · EVENT ${r.trackInCircuit + 1}/5` : `EVENT ${r.globalIndex + 1}/30 · CIRCUIT ${r.circuitIndex + 1}/6`;

  if (o.mode === 'tournament') {
    if (o.champion) {
      headline = `CHAMPION OF REDLINE 2044`;
      subline = `${drv.name} conquered all 30 events. ${formatMoney(o.payout.cashAfter)} in winnings, ${o.payout.pointsAfter} championship points, and a crown that never comes off.`;
      actions = [{ id: 'title', label: 'BACK TO TITLE', cls: 'primary' }];
    } else if (o.advanced) {
      headline = pos === 1 ? 'EVENT WON' : 'PODIUM FINISH';
      subline = `Next stop: ${o.nextInfo.circuit.name} — ${o.nextInfo.trackName}. Spend your winnings at Floyd's Auto Shop before the green light.`;
      actions = [
        { id: 'shop', label: 'NEXT: FLOYD\'S AUTO SHOP →', cls: 'primary' },
        { id: 'title', label: 'SAVE & QUIT TO TITLE', cls: 'ghost' },
      ];
    } else if (o.canContinue) {
      headline = r.destroyed ? 'WRECKED OUT' : 'OFF THE PODIUM';
      subline = `You need a top 3 finish to advance. Use a continue to retry ${r.trackName}. Cash, upgrades and points are kept.`;
      actions = [
        { id: 'continue', label: `USE CONTINUE (${o.continuesLeft} LEFT) — RETRY EVENT`, cls: 'primary' },
        { id: 'retire', label: 'RETIRE FROM TOURNAMENT', cls: 'ghost' },
      ];
    } else {
      headline = 'TOURNAMENT OVER';
      subline = `No continues left. ${drv.name}'s run ends at event ${r.globalIndex + 1} with ${o.payout.pointsAfter} points and ${formatMoney(o.payout.cashAfter)} in the bank.`;
      actions = [{ id: 'title', label: 'BACK TO TITLE', cls: 'primary' }];
    }
  } else {
    if (o.circuitComplete) {
      headline = o.finaleWin ? 'CIRCUIT CHAMPION' : 'CIRCUIT COMPLETE';
      subline = o.unlockedCircuit
        ? `${o.unlockedCircuit} is now unlocked. Head back to the circuit board and pick your next challenge.`
        : 'That is all five events of this circuit. Pick another circuit, or run this one back for a faster record.';
      actions = [
        { id: 'circuits', label: 'BACK TO CIRCUITS', cls: 'primary' },
        { id: 'title', label: 'BACK TO TITLE', cls: 'ghost' },
      ];
    } else if (o.sessionContinues) {
      headline = pos === 1 ? 'EVENT WON' : 'PODIUM FINISH';
      subline = `Next event: ${o.nextTrack}${o.unlockedCircuit ? ` · ${o.unlockedCircuit} unlocked!` : ''}. Circuit points carry over.`;
      actions = [
        { id: 'next-rally', label: `NEXT EVENT: ${o.nextTrack} →`, cls: 'primary' },
        { id: 'circuits', label: 'END SESSION', cls: 'ghost' },
      ];
    } else {
      headline = r.destroyed ? 'WRECKED OUT' : 'OFF THE PODIUM';
      subline = `Finish in the top 3 to advance to the next event. Retry ${r.trackName} with the same circuit points.`;
      actions = [
        { id: 'retry-rally', label: 'RETRY EVENT', cls: 'primary' },
        { id: 'circuits', label: 'BACK TO CIRCUITS', cls: 'ghost' },
      ];
    }
  }

  // Timing card.
  const recStatus = r.recordBroken
    ? `<span class="good">NEW RECORD!${o.mode === 'tournament' ? ` +${formatMoney(SCORING.recordMoney)}` : ''}</span>`
    : `<span class="dim">TARGET ${formatTime(r.recordAtStart)}</span>`;
  const lapTimes = (r.lapTimes || []).map((t, i) => `<span class="lap-chip">L${i + 1} ${formatTime(t)}</span>`).join('');

  // Payout / score card.
  let moneyCardTitle, moneyRows;
  const multChip = o.mode === 'tournament' ? `<span class="mult-chip">CIRCUIT PAY ×${o.mult.toFixed(2)}</span>` : '';
  if (o.mode === 'tournament') {
    moneyCardTitle = 'PAYOUT';
    moneyRows = `
      <div class="pay-row"><span>Position finish · ${getOrdinal(pos)}</span><b>${formatMoney(o.payout.posMoney)}</b></div>
      <div class="pay-row"><span>Wreck sheet (${o.kills.units} kill${o.kills.units === 1 ? '' : 's'})</span><b>${formatMoney(o.payout.killMoney)}</b></div>
      <div class="pay-row"><span>Record bonus</span><b>${formatMoney(o.payout.recordMoney)}</b></div>
      <div class="pay-row total"><span>TOTAL EARNED</span><b>${formatMoney(o.payout.totalMoney)}</b></div>
      <div class="pay-row sub"><span>Cash in hand</span><b>${formatMoney(o.payout.cashAfter)}</b></div>
      <div class="pay-row sub"><span>Championship points earned</span><b>+${o.payout.pointsEarned} → ${o.payout.pointsAfter} PTS</b></div>`;
  } else {
    moneyCardTitle = 'CIRCUIT SCORE';
    moneyRows = `
      <div class="pay-row"><span>Finishing points · ${getOrdinal(pos)}</span><b>+${Math.max(0, o.userPoints - o.kills.points)} PTS</b></div>
      <div class="pay-row"><span>Wreck points (${o.kills.units} kill${o.kills.units === 1 ? '' : 's'})</span><b>+${o.kills.points} PTS</b></div>
      <div class="pay-row total"><span>EVENT POINTS</span><b>+${o.userPoints} PTS</b></div>
      <div class="pay-row sub"><span>Wreck credits (flavor)</span><b>${formatMoney(o.kills.money)}</b></div>
      ${o.recordUpdated ? `<div class="pay-row sub"><span>Track record saved</span><b>${formatTime(r.bestLap)}</b></div>` : ''}`;
  }

  // Kill sheet.
  const killItems = [];
  for (const k of o.kills.list) {
    killItems.push(`<li><span class="kill-tag${k.champion ? ' champ' : ''}">${k.champion ? '★ CHAMPION' : 'RIVAL'}</span><b>${esc(k.name)}</b><span>${esc(k.car)}</span><em>${k.champion ? `+${formatMoney(SCORING.championKillMoney)} · +${SCORING.championKillPoints} PTS` : `+${formatMoney(SCORING.driverKillMoney)} · +${SCORING.driverKillPoints} PTS`}</em></li>`);
  }
  if (o.kills.droneCount > 0) {
    killItems.push(`<li><span class="kill-tag drone">DRONE</span><b>Patrol drones ×${o.kills.droneCount}</b><span>scrapped</span><em>+${formatMoney(o.kills.droneCount * SCORING.droneKillMoney)} · +${o.kills.droneCount * SCORING.droneKillPoints} PTS</em></li>`);
  }
  const killsHtml = killItems.length
    ? `<ul class="kill-list">${killItems.join('')}</ul>`
    : `<div class="kills-empty">No kills this race. Clean… ish.<span>Rivals pay ${formatMoney(SCORING.driverKillMoney)} · the champion pays ${formatMoney(SCORING.championKillMoney)} · drones pay ${formatMoney(SCORING.droneKillMoney)}.</span></div>`;

  // Race classification.
  const racersHtml = (r.racers || []).map((rc) => {
    const d = DRIVER_MAP[rc.driverId];
    const status = rc.destroyed ? 'WRECKED' : (rc.finished ? formatTime(rc.time) : 'RUNNING');
    return `<tr class="${rc.isPlayer ? 'me' : ''}${rc.isChampion ? ' champ' : ''}">
      <td class="col-pos">${rc.position}</td>
      <td class="col-driver"><span class="tbl-chip" style="background:${d?.color || '#888'}"></span><img src="${d?.img || ''}" alt="" /><b>${esc(rc.name)}</b>${rc.isChampion ? ' <i class="tbl-crown">★</i>' : ''}${rc.isPlayer ? ' <span class="you-tag">YOU</span>' : ''}</td>
      <td>${esc(rc.car)}</td>
      <td class="num mono">${status}</td>
      <td class="num">${(rc.killsDriver || 0) + (rc.killsChampion || 0) + (rc.killsDrone || 0)}</td>
    </tr>`;
  }).join('');

  // Standings table.
  const stList = (o.standings || []).map((s) => {
    const d = DRIVER_MAP[s.driverId];
    return { ...s, color: d?.color, img: d?.img, car: d?.car, isPlayer: s.driverId === r.driverId, isChampion: false };
  });
  const standingsTitle = o.mode === 'tournament' ? 'TOURNAMENT STANDINGS' : 'CIRCUIT STANDINGS';

  // Extra banner notes.
  const badges = [];
  if (o.recordUpdated) badges.push(`<span class="res-badge gold">NEW TRACK RECORD ${formatTime(r.bestLap)}</span>`);
  if (o.mode === 'tournament' && r.recordBroken) badges.push(`<span class="res-badge gold">RECORD BONUS +${formatMoney(SCORING.recordMoney)}</span>`);
  if (o.champion) badges.push('<span class="res-badge champion">★ 30 EVENTS CLEARED ★</span>');
  if (o.unlockedCircuit) badges.push(`<span class="res-badge unlock">${esc(o.unlockedCircuit)} UNLOCKED</span>`);
  if (o.kills.champion) badges.push('<span class="res-badge">TRACK CHAMPION DESTROYED</span>');

  wrap.innerHTML = `
    <div class="results-top">
      <div class="results-headline">
        <div class="results-kicker"><span class="chip accent">${modeLabel}</span><span class="chip">${esc(circ.name)} · ${esc(r.trackName)}</span><span class="results-event">${eventTxt}</span></div>
        <div class="results-place" style="--c:${drv.color};--c2:${drv.color2}">
          <div class="place-big"><span class="place-num">${pos}</span><span class="place-suffix">${suffix}</span></div>
          <div class="place-meta">
            <span class="place-seat">${seat}</span>
            <span class="place-who">${esc(drv.name)} · ${esc(drv.car)}</span>
            <span class="place-field">OF ${r.fieldSize} DRIVERS · 3 LAPS</span>
          </div>
        </div>
        <h2 class="results-headline-text">${esc(headline)}</h2>
        <p class="results-subline">${esc(subline)}</p>
        ${badges.length ? `<div class="res-badges">${badges.join('')}</div>` : ''}
        <div class="results-actions">${actions.map((a, i) => `<button class="btn${i === 0 ? ' primary big' : ' ghost'}" data-action="${a.id}">${esc(a.label)}${i === 0 ? ' <span class="btn-arrow">▸</span>' : ''}</button>`).join('')}</div>
      </div>
      <div class="results-cards">
        <div class="panel result-card">
          <h3 class="panel-h3">TIMING</h3>
          <div class="timing-grid">
            <div><span>TOTAL TIME</span><b class="mono">${r.finished ? formatTime(r.time) : 'DESTROYED'}</b></div>
            <div><span>BEST LAP</span><b class="mono">${r.bestLap ? formatTime(r.bestLap) : '—'}</b></div>
            <div><span>RECORD</span>${recStatus}</div>
            <div><span>LAPS</span><b>${r.lapTimes?.length || 0} / ${r.totalLaps}</b></div>
          </div>
          ${lapTimes ? `<div class="lap-chips">${lapTimes}</div>` : ''}
        </div>
        <div class="panel result-card payout">
          <h3 class="panel-h3">${moneyCardTitle} ${multChip}</h3>
          ${moneyRows}
        </div>
        <div class="panel result-card kills">
          <h3 class="panel-h3">WRECK SHEET <span>${o.kills.units} KILL${o.kills.units === 1 ? '' : 'S'} · ${o.kills.points} PTS</span></h3>
          ${killsHtml}
        </div>
      </div>
    </div>
    <div class="results-lower">
      <div class="panel classification-panel">
        <h3 class="panel-h3">RACE CLASSIFICATION <span>${esc(r.circuitName)} · ${esc(r.trackName)}</span></h3>
        <table class="standings-table classification-table">
          <thead><tr><th>#</th><th>DRIVER</th><th>CAR</th><th class="num">TIME</th><th class="num">KILLS</th></tr></thead>
          <tbody>${racersHtml}</tbody>
        </table>
      </div>
      <div class="panel standings-panel">
        <h3 class="panel-h3">${standingsTitle} <span>${o.mode === 'tournament' ? (o.champion ? 'FINAL' : `AFTER EVENT ${r.globalIndex + 1}`) : `AFTER EVENT ${r.trackInCircuit + 1}/5`}</span></h3>
        ${standingsTableHtml(stList)}
      </div>
    </div>`;
}

function resultsAction(action) {
  ensureAudio();
  audio.uiClick();
  if (action === 'title') {
    state.rallySession = null;
    showScreen('title');
  } else if (action === 'shop') {
    disposeRace();
    state.shopTab = 'guns';
    state.shopFrom = 'results';
    showScreen('shop');
  } else if (action === 'continue') {
    if (save.tournament && save.tournament.continues > 0) {
      save.tournament.continues -= 1;
      persist();
      audio.uiConfirm();
      openBriefing();
    }
  } else if (action === 'retire') {
    save.tournament = null;
    persist();
    showScreen('title');
    toast('Tournament retired.', '');
  } else if (action === 'circuits') {
    state.rallySession = null;
    openRallySelect();
  } else if (action === 'next-rally') {
    if (state.rallySession) openBriefing(); else openRallySelect();
  } else if (action === 'retry-rally') {
    if (state.rallySession) openBriefing(); else openRallySelect();
  }
}

// ------------------------------------------------------------------ Shop
function openShop() {
  const t = save.tournament;
  if (!t) { showScreen('title'); return; }
  state.shopFrom = 'results';
  state.shopTab = 'guns';
  showScreen('shop');
}

function parseMoney(str) {
  const n = Number(String(str).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function renderShop() {
  const t = save.tournament;
  if (!t) { showScreen('title'); return; }
  const driver = DRIVER_MAP[t.driverId];
  const stats = computePlayerStats(driver, 'tournament', t.upgrades);
  $('shop-cash').textContent = formatMoney(t.cash);
  $('shop-points').innerHTML = `<span class="sp-label">EVENT ${t.trackIndex + 1} / 30</span><b>${t.points} PTS</b><span>${t.continues} CONTINUE${t.continues === 1 ? '' : 'S'}</span>`;
  const nextBtn = $('btn-shop-next');
  const nextInfo = getTrackInfo(clamp(t.trackIndex, 0, 29));
  nextBtn.innerHTML = `NEXT EVENT: ${esc(nextInfo.trackName)} →`;

  const tabs = $('shop-tabs');
  tabs.innerHTML = UPGRADE_CATEGORIES.map((c) => `
    <button class="shop-tab${c.id === state.shopTab ? ' active' : ''}" data-cat="${c.id}">
      <b>${esc(c.label)}</b>
      <span>${c.tagline}</span>
      <em>${'◆'.repeat(t.upgrades[c.id] || 0)}${'◇'.repeat(3 - (t.upgrades[c.id] || 0))} LV ${t.upgrades[c.id] || 0}/3</em>
    </button>`).join('');

  const cat = UPGRADE_MAP[state.shopTab] || UPGRADE_CATEGORIES[0];
  const cur = t.upgrades[cat.id] || 0;
  const nextLvl = cur + 1;
  const nextTier = nextLvl <= 3 ? cat.tiers[nextLvl] : null;
  const canAfford = nextTier ? t.cash >= nextTier.price : false;

  const ladder = cat.tiers.map((tier, lvl) => {
    const stateCls = lvl <= cur ? 'owned' : (lvl === cur + 1 ? 'next' : 'locked');
    const badge = lvl <= cur ? 'OWNED' : (lvl === cur + 1 ? 'NEXT' : 'LOCKED');
    return `
      <div class="tier-row ${stateCls}">
        <div class="tier-lvl">${'◆'.repeat(lvl + 1)}</div>
        <div class="tier-info">
          <div class="tier-head"><b>${esc(tier.name)}</b><span class="tier-badge">${badge}</span><span class="tier-stat">${esc(tier.stat)}</span></div>
          <p>${esc(tier.desc)}</p>
        </div>
        <div class="tier-price">${tier.price > 0 ? formatMoney(tier.price) : 'STOCK'}</div>
      </div>`;
  }).join('');

  const buyRow = nextTier
    ? `<div class="shop-buy-row">
        <button id="btn-buy-upgrade" class="btn primary big${canAfford ? '' : ' disabled'}" data-afford="${canAfford}">
          ${canAfford ? `BUY ${esc(nextTier.name.toUpperCase())} — ${formatMoney(nextTier.price)}` : `${esc(nextTier.name.toUpperCase())} — ${formatMoney(nextTier.price)}`}
          <span class="btn-arrow">▸</span>
        </button>
        <span class="shop-buy-note">${canAfford ? `Cash after purchase: ${formatMoney(t.cash - nextTier.price)}` : `You need ${formatMoney(nextTier.price - t.cash)} more. Finish on the podium to earn cash.`}</span>
      </div>`
    : `<div class="shop-buy-row"><div class="maxed-badge">◆ ${esc(cat.label)} FULLY UPGRADED ◆</div><span class="shop-buy-note">Top tier installed. Floyd is out of ideas for this one.</span></div>`;

  $('shop-body').innerHTML = `
    <div class="shop-cat-head">
      <h3>${esc(cat.label)} <span>${esc(cat.tagline)}</span></h3>
      <p>${esc(cat.blurb)}</p>
    </div>
    <div class="tier-list">${ladder}</div>
    ${buyRow}`;

  const topKmh = Math.round(stats.topSpeed * DISPLAY_SPEED_FACTOR);
  const side = $('shop-side');
  side.innerHTML = `
    <div class="side-driver" style="--drv:${driver.color};--drv2:${driver.color2}">
      <img src="${driver.img}" alt="" />
      <div><span>YOUR RIDE</span><b>${esc(driver.car)}</b><em>${esc(driver.name)}</em></div>
    </div>
    <div class="side-stats">
      <div class="side-stat"><span>TOP SPEED</span><b>${topKmh} KM/H</b></div>
      <div class="side-stat"><span>BASE TOP SPEED</span><b>${stats.topSpeed.toFixed(1)} u/s</b></div>
      <div class="side-stat"><span>ACCELERATION</span><b>${stats.accel.toFixed(2)}×</b></div>
      <div class="side-stat"><span>HANDLING</span><b>${stats.handling.toFixed(2)}×</b></div>
      <div class="side-stat"><span>ARMOR (ALL 4 ZONES)</span><b>${Math.round(stats.maxArmor)}</b></div>
      <div class="side-stat"><span>ARMOR REPAIR</span><b>${stats.regen > 0 ? `+${stats.regen.toFixed(2)}/s` : 'NONE'}</b></div>
      <div class="side-stat"><span>NITRO</span><b>${stats.nitroCap.toFixed(1)}s · +${Math.round((stats.nitroPower - 1) * 100)}%</b></div>
      <div class="side-stat"><span>WEAPONS</span><b>${stats.weapons.gun.ammo} / ${stats.weapons.energy.ammo} / ${stats.weapons.missile.ammo} / ${stats.weapons.mine.ammo}</b></div>
    </div>
    <div class="side-next">
      <span class="side-next-label">NEXT EVENT · ${nextInfo.circuit.name}</span>
      <b>${esc(nextInfo.trackName)}</b>
      <span>${nextInfo.circuit.subtitle}</span>
    </div>
    <p class="side-tip">Upgrades are permanent for this tournament. You can also skip the shop and keep saving for later tiers.</p>`;

  // If the player cannot afford the next tier, pressing the button still explains why.
  const buyBtn = $('btn-buy-upgrade');
  if (buyBtn) {
    buyBtn.addEventListener('click', () => {
      ensureAudio();
      const t2 = save.tournament;
      if (!t2) return;
      const c2 = UPGRADE_MAP[state.shopTab];
      const lvl = t2.upgrades[c2.id] || 0;
      if (lvl >= 3) return;
      const tier = c2.tiers[lvl + 1];
      if (t2.cash < tier.price) {
        audio.error();
        toast(`Not enough cash. You need ${formatMoney(tier.price - t2.cash)} more.`, 'warn');
        return;
      }
      t2.cash -= tier.price;
      t2.upgrades[c2.id] = lvl + 1;
      persist();
      audio.purchase();
      toast(`${tier.name} installed!`, 'good');
      renderShop();
    });
  }
}

// ------------------------------------------------------------------ Help & settings
function syncSettingsUI() {
  const set = (id, on, text) => {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('on', Boolean(on));
  };
  set('toggle-music', save.settings.music, save.settings.music ? 'ON' : 'OFF');
  set('toggle-sfx', save.settings.sfx, save.settings.sfx ? 'ON' : 'OFF');
  set('toggle-view', state.viewMode === 'chase', state.viewMode === 'chase' ? 'CHASE' : 'COCKPIT');
  set('toggle-quality', state.quality === 'high', state.quality === 'high' ? 'HIGH' : 'PERFORMANCE');
}

function openHelp() {
  syncSettingsUI();
  $('modal-help')?.classList.add('open');
}
function closeHelp() {
  $('modal-help')?.classList.remove('open');
}

// ------------------------------------------------------------------ Event wiring
function wireUi() {
  // Title.
  $('btn-continue-tournament')?.addEventListener('click', () => {
    ensureAudio(); audio.uiConfirm();
    if (save.tournament) { state.mode = 'tournament'; state.driverId = save.tournament.driverId; openBriefing(); }
  });
  $('btn-start-tournament')?.addEventListener('click', () => { ensureAudio(); audio.uiClick(); openDriverSelect('tournament'); });
  $('btn-rally')?.addEventListener('click', () => { ensureAudio(); audio.uiClick(); openDriverSelect('rally'); });
  $('btn-help')?.addEventListener('click', () => { ensureAudio(); audio.uiClick(); openHelp(); });

  // Driver select.
  $('mode-toggle')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b || b.dataset.mode === state.mode) return;
    state.mode = b.dataset.mode;
    audio.uiClick();
    renderDriverScreen();
  });
  $('driver-grid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-driver]');
    if (!card) return;
    if (card.dataset.driver === state.driverId) return;
    audio.uiClick();
    selectDriver(card.dataset.driver);
  });
  $('btn-driver-back')?.addEventListener('click', () => { audio.uiBack(); showScreen('title'); });
  $('btn-driver-continue')?.addEventListener('click', () => {
    ensureAudio();
    const mode = state.mode;
    const id = state.driverId;
    save.settings.lastDriver = id;
    if (mode === 'rally') {
      persist(); audio.uiConfirm();
      openRallySelect();
      return;
    }
    const t = save.tournament;
    if (t && t.driverId === id) {
      persist(); audio.uiConfirm();
      openBriefing();
    } else {
      if (t) toast('New tournament started. The old run was replaced.', 'warn');
      startNewTournament(id);
      audio.uiConfirm();
      openBriefing();
    }
  });

  // Rally select.
  $('rally-grid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-circuit]');
    if (!card) return;
    ensureAudio();
    const idx = Number(card.dataset.circuit);
    if (card.dataset.locked === 'true' || !isCircuitUnlocked(save, idx)) {
      audio.error();
      toast(`LOCKED — ${circuitUnlockText(idx)}.`, 'warn');
      return;
    }
    audio.uiConfirm();
    startRallyCircuit(idx);
  });
  $('btn-rally-back')?.addEventListener('click', () => { audio.uiBack(); openDriverSelect('rally'); });

  // Briefing.
  $('btn-briefing-back')?.addEventListener('click', briefingBack);
  $('briefing-actions')?.addEventListener('click', (e) => {
    if (e.target.closest('#btn-start-race')) {
      ensureAudio(); audio.uiConfirm(); startRace();
    } else if (e.target.closest('#btn-briefing-back2')) {
      briefingBack();
    }
  });

  // Results.
  $('results-wrap')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    if (!b) return;
    resultsAction(b.dataset.action);
  });

  // Shop.
  $('shop-tabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    ensureAudio(); audio.uiClick();
    state.shopTab = b.dataset.cat;
    renderShop();
  });
  $('btn-shop-next')?.addEventListener('click', () => {
    ensureAudio(); audio.uiConfirm();
    if (save.tournament) openBriefing(); else { showScreen('title'); }
  });

  // Pause modal.
  $('btn-pause-resume')?.addEventListener('click', () => { audio.uiClick(); closePause(true); });
  $('btn-pause-restart')?.addEventListener('click', () => {
    audio.uiConfirm();
    $('modal-pause')?.classList.remove('open');
    state.paused = false;
    startRace();
  });
  $('btn-pause-quit')?.addEventListener('click', () => {
    audio.uiBack();
    $('modal-pause')?.classList.remove('open');
    state.paused = false;
    if (state.briefing?.mode === 'rally') state.rallySession = null;
    showScreen('title');
  });
  $('btn-hud-pause')?.addEventListener('click', () => { openPause(); });

  // Help modal.
  document.querySelectorAll('[data-close="help"]').forEach((b) => b.addEventListener('click', () => { audio.uiClick(); closeHelp(); }));
  $('modal-help')?.addEventListener('click', (e) => { if (e.target === $('modal-help')) closeHelp(); });
  $('toggle-music')?.addEventListener('click', () => {
    ensureAudio();
    save.settings.music = !save.settings.music;
    audio.setSettings({ music: save.settings.music, sfx: save.settings.sfx });
    persist(); syncSettingsUI(); audio.uiClick();
  });
  $('toggle-sfx')?.addEventListener('click', () => {
    ensureAudio();
    save.settings.sfx = !save.settings.sfx;
    audio.setSettings({ music: save.settings.music, sfx: save.settings.sfx });
    persist(); syncSettingsUI(); audio.uiClick();
  });
  $('toggle-view')?.addEventListener('click', () => {
    state.viewMode = state.viewMode === 'chase' ? 'cockpit' : 'chase';
    save.settings.viewMode = state.viewMode;
    persist(); syncSettingsUI(); audio.uiClick();
  });
  $('toggle-quality')?.addEventListener('click', () => {
    ensureAudio();
    save.settings.quality = state.quality === 'high' ? 'performance' : 'high';
    persist(); applyQuality(); syncSettingsUI(); audio.uiClick();
  });
  $('btn-reset-save')?.addEventListener('click', () => {
    const ok = window.confirm('Reset all progress? This erases records, unlocks, champion, active tournament and settings.');
    if (!ok) return;
    const lastQuality = save.settings.quality;
    save = defaultSave();
    persist();
    state.quality = save.settings.quality === 'performance' ? 'performance' : 'high';
    state.viewMode = 'chase';
    state.driverId = 'druger';
    state.rallySession = null;
    state.briefing = null;
    audio.setSettings({ music: save.settings.music, sfx: save.settings.sfx });
    applyQuality();
    syncSettingsUI();
    closeHelp();
    showScreen('title');
    toast('All progress reset.', '');
  });

  // Global keys for modals. Capture on window so the race's own key listener does not fire twice.
  window.addEventListener('keydown', (e) => {
    const helpOpen = $('modal-help')?.classList.contains('open');
    const pauseOpen = $('modal-pause')?.classList.contains('open');
    if (helpOpen) {
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeHelp(); }
      return;
    }
    if (pauseOpen) {
      if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePause(true); }
      return;
    }
  }, true);
}

// ------------------------------------------------------------------ Boot & loop
let lastT = performance.now();
let simTime = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (renderer) renderer.info.reset();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;
  simTime += dt;
  const race = state.race;
  const screen = state.screen;
  if (race && (screen === 'race' || screen === 'results')) {
    if (screen === 'race' && !state.paused && !race.paused) race.update(dt, simTime);
    renderWorld(dt, simTime);
  } else if (showroom) {
    showroom.update(dt, simTime);
    renderWorld(dt, simTime);
  }
}

function boot() {
  wireUi();
  try {
    initRenderer();
  } catch (err) {
    console.error('Renderer init failed', err);
    const loading = $('loading');
    if (loading) {
      loading.innerHTML = '<div class="loading-inner"><div class="loading-logo">CRASH \'N\' BURN</div><div class="loading-text">WebGL could not start in this browser. Enable hardware acceleration or try a current Chrome, Edge or Firefox.</div></div>';
    }
    window.__cnbFatal = String(err && err.message || err);
    return;
  }
  showScreen('title');
  requestAnimationFrame((t) => {
    lastT = t || performance.now();
    requestAnimationFrame(frame);
    // Hide the loading curtain after the first rendered frames.
    requestAnimationFrame(() => {
      const loading = $('loading');
      if (loading) {
        loading.classList.add('hide');
        setTimeout(() => loading.remove(), 700);
      }
    });
  });
  window.__cnb = {
    state,
    getSave: () => save,
    audio,
    renderer,
    gfx: () => ({
      stats: renderer ? { render: { ...renderer.info.render }, memory: { ...renderer.info.memory }, programs: renderer.info.programs?.length ?? 0 } : null,
      quality: state.quality,
      shadows: renderer?.shadowMap?.enabled ? renderer.shadowMap.type : 'off',
      passes: state.quality === 'high' && postfx ? postfx.composer.passes.filter((p) => p.enabled).map((p) => p.constructor.name) : [],
      hdri: Boolean(hdriEnv),
      planarRace: Boolean(planarRace), planarShow: Boolean(planarShow),
    }),
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
