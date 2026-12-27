// Race engine: player driving, combat, AI opponents, drones, pit stops, cameras,
// live HUD and race results. Movement happens in track space (s = distance along
// the loop, d = lateral offset), matching the guided arcade feel of the 1993 original.

import * as THREE from 'three';
import {
  DRIVERS, WEAPON_DEFS, SURFACES, SCORING, DEFAULT_UPGRADES, UPGRADE_MAP,
  computePlayerStats, computeAiTopSpeed, formatTime, getOrdinal,
} from './data.js';
import { buildRaceScene } from './world.js';
import { frameBasis } from './track.js';
import { createCarModel, createDroneModel, animateCarWheels, setCarFlames, setCarLOD, disposeModelGroup } from './carModel.js';
import { Effects } from './effects.js';
import { bakeCarImpostorAtlas, attachCarImpostor } from './gfx/impostors.js';

const UP = new THREE.Vector3(0, 1, 0);
const _tmpM = new THREE.Matrix4();
const _tmpQ = new THREE.Quaternion();
const _tmpQ2 = new THREE.Quaternion();
const _tmpV = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();

// Detail tiers: full model near the camera, proxy model in the middle distance,
// billboard impostor far away (see carModel.js setCarLOD and gfx/impostors.js).
const CAR_LOD_NEAR = 46;
const CAR_LOD_FAR = 128;
const DRONE_LOD_NEAR = 40;
const DRONE_LOD_FAR = 96;
const MISSILE_POOL_MAX = 16;
const MINE_POOL_MAX = 24;

const WEAPON_CD = { gun: 'gun', energy: 'energy', missile: 'missile', mine: 'mine' };
const AMMO_KEYS = ['gun', 'energy', 'missile', 'mine'];
const KEY_TO_ACTION = {
  KeyW: 'throttle', ArrowUp: 'throttle',
  KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'fire',
  ShiftLeft: 'nitro', ShiftRight: 'nitro',
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const randRange = (a, b) => a + Math.random() * (b - a);

function ordinalSuffix(n) {
  const s = ['TH', 'ST', 'ND', 'RD'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}

function zoneClass(pct) {
  if (pct <= 0) return 'dead';
  if (pct > 60) return 'ok';
  if (pct > 30) return 'warn';
  return 'crit';
}

export class Race {
  constructor(opts) {
    this.opts = opts;
    this.track = opts.track;
    this.circuit = opts.circuit;
    this.mode = opts.mode;
    this.driver = opts.driver;
    this.upgrades = { ...DEFAULT_UPGRADES, ...(opts.upgrades || {}) };
    this.audio = opts.audio;
    this.audio?.setMusicTrack?.(this.circuit?.id || 'title');
    this.onFinish = opts.onFinish;
    this.onPauseRequest = opts.onPauseRequest || null;
    this.trackIndex = opts.trackIndex ?? 0;
    this.circuitIndex = this.track.circuitIndex;
    this.trackInCircuit = this.track.trackInCircuit;
    this.globalIndex = this.circuitIndex * 5 + this.trackInCircuit;
    this.championId = opts.championId;
    const opps = (opts.opponents && opts.opponents.length ? opts.opponents : DRIVERS.filter((d) => d.id !== this.driver.id)).slice(0, 5);
    if (!this.championId || this.championId === this.driver.id || !opps.some((d) => d.id === this.championId)) {
      this.championId = opps[this.trackInCircuit % opps.length].id;
    }
    this.opponents = opps;
    this.gridSlot = clamp(opts.gridSlot ?? 4, 0, 5);
    this.laps = 3;
    this.recordAtStart = opts.record ?? this.track.defaultRecord;
    this.recordBroken = false;
    this.paused = false;
    this.phase = 'countdown';
    this.time = 0;
    this.raceTime = 0;
    this.lapTimes = [];
    this.bestLap = Infinity;
    this.lapStartTime = 0;
    this.countdown = 3.9;
    this._lastCountLabel = null;
    this.finishTimer = 0;
    this.wreckTimer = 0;
    this.elimCounter = 0;
    this.finishedCount = 0;
    this.bannerTimer = 0;
    this.tickerTimer = 0;
    this.tickerQueue = [];
    this.hudSlowTimer = 0;
    this.raceOrderKey = '';
    this.cameraMode = (opts.viewMode === 'cockpit') ? 'cockpit' : 'chase';
    this.hitSfxTimer = 0;
    this._lastDamageSfx = -1;
    this._lastEmptyMsg = -10;
    this._lastLockMsg = -10;
    this._lastMineMsg = -10;
    this._armorMsgAt = {};
    this.shake = 0;
    this.nitroActive = false;
    this.nitroFlash = 0;
    this.inPit = false;
    this.pitArmed = true;
    this.pitRepair = 0;
    this.pitAmmo = 0;
    this.pitStartArmor = null;
    this.pitStartAmmo = null;
    this.pitNitroStart = 0;
    this.pitDoneRepair = false;
    this.pitDoneAmmo = false;
    this.wallCooldown = 0;
    this.collisionCooldown = 0;
    this.steerInput = 0;
    this.lateralVel = 0;
    this.lockTarget = null;
    this.selectedWeapon = 0;
    this.weaponCooldowns = { gun: 0, energy: 0, missile: 0, mine: 0 };
    this.input = { throttle: false, brake: false, left: false, right: false, fire: false, nitro: false };
    this.damageFlash = { front: 0, rear: 0, left: 0, right: 0 };
    this.vignetteFlash = 0;
    this.critWarned = { front: false, rear: false, left: false, right: false };
    this.kills = { drivers: [], drones: 0, champion: false };
    this.missiles = [];
    this.mines = [];
    this.drones = [];
    // Object pools: spent missiles and mines are recycled, never reallocated.
    this.missilePool = [];
    this.minePool = [];
    this.poolStats = { missileCreated: 0, missileReused: 0, mineCreated: 0, mineReused: 0 };
    this.lodCounts = { high: 0, low: 0, impostor: 0 };
    this.renderer = opts.renderer || null;
    this.impostorAtlas = null;
    this._weaponClicks = [];
    this.frameCount = 0;
    this.nitroTrailTimer = 0;
    this.sprayTimer = 0;
    this.camInit = false;
    this.camLook = new THREE.Vector3();
    this.camUp = new THREE.Vector3(0, 1, 0);

    // Player stats & ammo.
    this.stats = computePlayerStats(this.driver, this.mode, this.upgrades);
    this.ammoMax = {
      gun: this.stats.weapons.gun.ammo,
      energy: this.stats.weapons.energy.ammo,
      missile: this.stats.weapons.missile.ammo,
      mine: this.stats.weapons.mine.ammo,
    };
    this.ammo = { ...this.ammoMax };
    this.nitroMax = this.stats.nitroCap;
    this.nitro = this.nitroMax;

    // Three.js scene & camera.
    const aspect = opts.aspect || (typeof window !== 'undefined' ? window.innerWidth / window.innerHeight : 16 / 9);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.15, 7000);
    this.world = buildRaceScene(this.track, this.circuit, opts.envMap || null, {
      reflectionUniforms: opts.reflectionUniforms || null,
      sssUniforms: opts.sssUniforms || null,
      highQuality: opts.highQuality !== false,
    });
    this.scene = this.world.scene;
    this.effects = new Effects(this.scene);
    if (opts.viewportHeight) this.effects.setViewportHeight(opts.viewportHeight);

    this._initProjectileArt();
    this._createRacers();
    this._createDrones();
    this._setupImpostors();
    this._initHud();
    this._bindInput();
    this._computeOrder();
    this._refreshWeaponNames();
    // Place everybody on the grid and initialise the camera.
    this._poseGrid(0);
    this._resetCamera();
    this.el.hud?.classList.toggle('cockpit', this.cameraMode === 'cockpit');
    this._applyCountdownLabel();
    this._updateHudSlow();
    this._updateHudFast(0);
  }

  // ------------------------------------------------------------------ Setup
  _createRacers() {
    this.racers = [];
    const slots = [];
    for (let i = 0; i < 6; i++) slots.push(i === this.gridSlot ? null : i);
    const oppQueue = this.opponents.slice();
    let oi = 0;
    for (let slot = 0; slot < 6; slot++) {
      if (slot === this.gridSlot) {
        this.player = this._makeRacer(this.driver, true, slot);
        this.racers.push(this.player);
      } else {
        const od = oppQueue[oi++] || DRIVERS[(oi + 1) % DRIVERS.length];
        this.racers.push(this._makeRacer(od, false, slot));
      }
    }
    this.aiRacers = this.racers.filter((r) => !r.isPlayer);
  }

  _makeRacer(driver, isPlayer, slot) {
    const row = Math.floor(slot / 2);
    const lane = slot % 2 === 0 ? -2.7 : 2.7;
    const startS = -(8.5 + row * 6.6);
    const model = createCarModel(driver, { glow: true, tame: true });
    this.scene.add(model.group);
    const isChampion = !isPlayer && driver.id === this.championId;
    let stats = null;
    let ai = null;
    let armorMax;
    if (isPlayer) {
      stats = this.stats;
      armorMax = stats.maxArmor;
    } else {
      armorMax = 88 + this.circuitIndex * 7.5 + this.trackInCircuit * 1.8 + Math.round(driver.skill * 9) + (isChampion ? 9 : 0);
      ai = {
        topSpeed: computeAiTopSpeed(driver, this.circuitIndex, this.trackInCircuit, this.globalIndex, isChampion),
        accel: 0.93 + driver.skill * 0.14,
        handling: 0.9 + driver.skill * 0.2,
        skill: driver.skill,
        lane: lane,
        targetLane: lane,
        laneTimer: randRange(1.0, 2.6),
        attackTimer: randRange(1.5, 3.4),
        missileTimer: randRange(3.5, 7.5),
        mineCooldown: randRange(3, 7),
        burst: 0,
        burstTimer: randRange(2.5, 6.0),
      };
    }
    return {
      isPlayer, isDrone: false, driver, carModel: model, slot, isChampion,
      s: startS, d: lane, speed: 0, lateralVel: 0, yaw: 0, slip: 0,
      armor: { max: armorMax, zones: { front: armorMax, rear: armorMax, left: armorMax, right: armorMax } },
      maxArmor: armorMax, stats, ai,
      alive: true, finished: false, completedLaps: 0, finishPos: null, finishTime: null, finishOrder: null,
      elimOrder: 0, position: slot + 1, inPit: false, pitTimer: 0, pitHeal: 0, pitCooldown: 0,
      killsDriver: 0, killsDrone: 0, killsChampion: 0, wreck: null,
      lapStart: 0, bestLap: Infinity, lapTimes: [],
      hitBy: null,
    };
  }

  _createDrones() {
    const hw = this.track.halfWidth;
    for (let i = 0; i < 3; i++) {
      const s = 72 + i * 128 + Math.random() * 22;
      const lane = (i % 2 === 0 ? -1 : 1) * hw * (0.2 + Math.random() * 0.24);
      const model = createDroneModel(i);
      this.scene.add(model.group);
      const d = {
        isDrone: true, id: `drone-${i}`, s, d: lane, speed: 22 + i * 2.6, armor: 46, maxArmor: 46,
        alive: true, model, baseLane: lane, phase: Math.random() * Math.PI * 2, ramCooldown: 0,
      };
      this.drones.push(d);
      this._poseDrone(d, 0);
    }
  }

  _initProjectileArt() {
    // Shared missile geometry/materials.
    const bodyGeo = new THREE.CylinderGeometry(0.13, 0.13, 1.15, 8);
    bodyGeo.rotateX(Math.PI / 2);
    const tipGeo = new THREE.ConeGeometry(0.15, 0.46, 8);
    tipGeo.rotateX(Math.PI / 2);
    tipGeo.translate(0, 0, 0.8);
    const finGeo = new THREE.BoxGeometry(0.42, 0.045, 0.32);
    const glowGeo = new THREE.SphereGeometry(0.27, 10, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#cfd4de', metalness: 0.9, roughness: 0.24, envMapIntensity: 1.2 });
    const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a1f').multiplyScalar(2.2) });
    const finMat = new THREE.MeshStandardMaterial({ color: '#191c24', metalness: 0.5, roughness: 0.4 });
    this.missileArt = { bodyGeo, tipGeo, finGeo, glowGeo, bodyMat, tipMat, finMat };

    const mineBodyGeo = new THREE.CylinderGeometry(0.72, 0.88, 0.24, 14);
    const mineRingGeo = new THREE.TorusGeometry(0.93, 0.055, 6, 26);
    mineRingGeo.rotateX(Math.PI / 2);
    const mineDomeGeo = new THREE.SphereGeometry(0.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const mineBodyMat = new THREE.MeshStandardMaterial({ color: '#22262e', metalness: 0.72, roughness: 0.38, envMapIntensity: 0.8 });
    const mineGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a1f').multiplyScalar(2.7) });
    this.mineArt = { mineBodyGeo, mineRingGeo, mineDomeGeo, mineBodyMat, mineGlowMat };
  }

  _disposeProjectileArt() {
    const arts = [this.missileArt, this.mineArt];
    for (const a of arts) {
      if (!a) continue;
      for (const v of Object.values(a)) {
        if (v && v.isBufferGeometry) v.dispose();
        if (v && v.isMaterial) v.dispose();
      }
    }
  }

  _makeMissileMesh(color) {
    const a = this.missileArt;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(a.bodyGeo, a.bodyMat));
    g.add(new THREE.Mesh(a.tipGeo, a.tipMat));
    const fin1 = new THREE.Mesh(a.finGeo, a.finMat);
    const fin2 = new THREE.Mesh(a.finGeo, a.finMat);
    fin2.rotation.z = Math.PI / 2;
    fin1.position.z = -0.45; fin2.position.z = -0.45;
    g.add(fin1, fin2);
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color || '#ffb347').multiplyScalar(2.8), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Mesh(a.glowGeo, glowMat);
    glow.position.z = -0.72;
    glow.scale.set(0.8, 0.8, 1.9);
    g.add(glow);
    g.userData.glowMat = glowMat;
    return g;
  }

  _makeMineMesh() {
    const a = this.mineArt;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(a.mineBodyGeo, a.mineBodyMat));
    const ring = new THREE.Mesh(a.mineRingGeo, a.mineGlowMat);
    ring.position.y = 0.04;
    g.add(ring);
    const dome = new THREE.Mesh(a.mineDomeGeo, a.mineGlowMat);
    dome.position.y = 0.11;
    dome.scale.set(1, 0.8, 1);
    g.add(dome);
    return g;
  }

  _acquireMissileMesh(color) {
    let g = this.missilePool.pop();
    if (g) this.poolStats.missileReused++;
    else { this.poolStats.missileCreated++; g = this._makeMissileMesh(color); }
    g.userData.glowMat.color.set(color || '#ffb347').multiplyScalar(2.8);
    g.visible = true;
    this.scene.add(g);
    return g;
  }

  _releaseMissileMesh(g) {
    this.scene.remove(g);
    g.visible = false;
    if (this.missilePool.length < MISSILE_POOL_MAX) this.missilePool.push(g);
    else g.userData.glowMat?.dispose();
  }

  _acquireMineMesh() {
    let g = this.minePool.pop();
    if (g) this.poolStats.mineReused++;
    else { this.poolStats.mineCreated++; g = this._makeMineMesh(); }
    g.visible = true;
    this.scene.add(g);
    return g;
  }

  _releaseMineMesh(g) {
    this.scene.remove(g);
    g.visible = false;
    if (this.minePool.length < MINE_POOL_MAX) this.minePool.push(g);
  }

  // ------------------------------------------------------------------ LOD + impostors
  _setupImpostors() {
    if (!this.renderer) return;
    this.impostorAtlas = bakeCarImpostorAtlas(this.renderer, {
      envMap: this.world?.scene?.environment || null,
      cars: this.racers.map((r) => ({ driver: r.driver, low: r.carModel.low })),
    });
    if (!this.impostorAtlas) return;
    for (const r of this.racers) attachCarImpostor(r.carModel, this.impostorAtlas);
  }

  lodTierFor(dist, isPlayer = false, hasImpostor = true) {
    if (isPlayer) return 'high';
    if (dist < CAR_LOD_NEAR) return 'high';
    if (dist < CAR_LOD_FAR) return 'low';
    return hasImpostor ? 'impostor' : 'low';
  }

  _updateCarLod() {
    const camPos = this.camera.position;
    const camQuat = this.camera.quaternion;
    const counts = { high: 0, low: 0, impostor: 0 };
    for (const r of this.racers) {
      const m = r.carModel;
      if (!m) continue;
      const tier = this.lodTierFor(camPos.distanceTo(m.group.position), r.isPlayer, Boolean(m.impostor));
      if (m.lodTier !== tier) setCarLOD(m, tier);
      counts[tier]++;
      if (tier === 'impostor' && m.impostor) {
        _tmpQ.copy(m.group.quaternion).invert().multiply(camQuat);
        m.impostor.quaternion.copy(_tmpQ);
      }
    }
    for (const d of this.drones) {
      const m = d.model;
      if (!m || !m.group) continue;
      const dist = camPos.distanceTo(m.group.position);
      const tier = dist < DRONE_LOD_NEAR ? 'high' : dist < DRONE_LOD_FAR ? 'low' : (m.impostor ? 'impostor' : 'low');
      if (m.lodTier !== tier) setCarLOD(m, tier);
      counts[tier]++;
    }
    this.lodCounts = counts;
  }

  // ------------------------------------------------------------------ HUD setup
  _initHud() {
    const byId = (id) => document.getElementById(id);
    const el = {
      hud: byId('hud'), root: byId('screen-race'),
      pos: byId('hud-pos'), posSuffix: byId('hud-pos-suffix'), posTotal: byId('hud-pos-total'),
      lap: byId('hud-lap'), time: byId('hud-time'), best: byId('hud-best'),
      trackName: byId('hud-track-name'), modeTag: byId('hud-mode-tag'),
      minimapPath: byId('minimap-path'), minimapGlow: byId('minimap-glow'), minimapDots: byId('minimap-dots'),
      standings: byId('hud-standings'),
      armorTotal: byId('armor-total'),
      banner: byId('race-banner'), bannerTitle: byId('banner-title'), bannerSub: byId('banner-sub'),
      ticker: byId('hud-ticker'), tickerText: byId('hud-ticker-text'),
      reticle: byId('lock-reticle'), lockLabel: byId('lock-label'), lockDist: byId('lock-dist'),
      speed: byId('hud-speed'), gear: byId('hud-gear'), nitroFill: byId('hud-nitro-fill'), nitroPct: byId('hud-nitro-pct'),
      speedFill: byId('hud-speed-fill'), speedCluster: byId('speed-cluster'), camMode: byId('hud-cam-mode'),
      cockpitWheel: byId('cockpit-wheel'),
      pitOverlay: byId('pit-overlay'), pitRepairFill: byId('pit-repair-fill'), pitAmmoFill: byId('pit-ammo-fill'),
      pitRepairPct: byId('pit-repair-pct'), pitAmmoPct: byId('pit-ammo-pct'), pitHint: byId('hud-pit-hint'), pitTitle: byId('pit-title'),
      surface: byId('hud-surface'), controlsHint: byId('hud-controls-hint'),
      vignette: byId('damage-vignette'), cockpitFrame: byId('cockpit-frame'), speedLines: byId('speed-lines'),
      armorZones: {}, dmgDirs: {},
    };
    el.weaponSlots = [...document.querySelectorAll('.weapon-slot')].map((slotEl) => ({
      el: slotEl,
      ammo: slotEl.querySelector('.weapon-ammo'),
      name: slotEl.querySelector('.weapon-name'),
      id: slotEl.dataset.weapon,
    }));
    document.querySelectorAll('.armor-zone').forEach((z) => {
      el.armorZones[z.dataset.zone] = { root: z, val: z.querySelector('.armor-zone-val') };
    });
    document.querySelectorAll('.dmg-dir').forEach((d) => { el.dmgDirs[d.dataset.dir] = d; });
    this.el = el;

    if (el.trackName) el.trackName.textContent = this.track.trackName;
    if (el.modeTag) el.modeTag.textContent = this.mode === 'rally' ? 'RALLY' : 'TOURNAMENT';
    if (el.posTotal) el.posTotal.textContent = `/ ${this.racers.length}`;
    if (el.camMode) el.camMode.textContent = this.cameraMode === 'cockpit' ? 'COCKPIT CAM' : 'CHASE CAM';
    if (el.best) el.best.textContent = '--:--.---';
    if (el.time) el.time.textContent = '00:00.000';

    // Minimap paths & dots.
    const map = this.track.minimap;
    if (el.minimapPath) el.minimapPath.setAttribute('d', map.path);
    if (el.minimapGlow) el.minimapGlow.setAttribute('d', map.path);
    if (el.minimapDots) {
      el.minimapDots.innerHTML = '';
      this.minimapDots = new Map();
      const NS = 'http://www.w3.org/2000/svg';
      // Start/finish tick.
      const startP = this.track.samples[0].pos;
      const startTick = document.createElementNS(NS, 'circle');
      startTick.setAttribute('cx', map.mapX(startP.x).toFixed(1));
      startTick.setAttribute('cy', map.mapY(startP.z).toFixed(1));
      startTick.setAttribute('r', '2.2');
      startTick.setAttribute('class', 'mm-start');
      el.minimapDots.appendChild(startTick);
      for (const d of this.drones) {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('r', '2.1');
        c.setAttribute('class', 'mm-dot mm-drone');
        el.minimapDots.appendChild(c);
        this.minimapDots.set(d.id, c);
      }
      for (const r of this.racers) {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('r', r.isPlayer ? '4.2' : '3.1');
        c.setAttribute('fill', r.driver.color);
        c.setAttribute('class', `mm-dot${r.isPlayer ? ' mm-player' : ''}`);
        el.minimapDots.appendChild(c);
        this.minimapDots.set(r.isPlayer ? 'player' : r.driver.id, c);
      }
    }

    // Standings rows.
    if (el.standings) {
      el.standings.innerHTML = '';
      this.racerRows = new Map();
      for (const r of this.racers) {
        const row = document.createElement('div');
        row.className = `standing-row${r.isPlayer ? ' me' : ''}`;
        row.innerHTML = `
          <span class="st-pos"></span>
          <span class="st-chip" style="background:${r.driver.color}"></span>
          <span class="st-info">
            <span class="st-name">${r.driver.name}${r.isChampion ? ' <i class="st-crown" title="Track Champion">★</i>' : ''}</span>
            <span class="st-car">${r.driver.car}${r.isPlayer ? ' · YOU' : ''}</span>
          </span>
          <span class="st-status"></span>`;
        el.standings.appendChild(row);
        this.racerRows.set(r, { row, pos: row.querySelector('.st-pos'), status: row.querySelector('.st-status') });
      }
    }

    // Weapon slot clicks.
    el.weaponSlots.forEach((slot, idx) => {
      const fn = () => {
        if (this.phase !== 'ended' && !this.paused) this.selectWeapon(idx);
      };
      slot.el.addEventListener('click', fn);
      this._weaponClicks.push([slot.el, fn]);
    });
  }

  _refreshWeaponNames() {
    if (!this.el || !this.el.weaponSlots) return;
    const catFor = { gun: 'guns', energy: 'energy', missile: 'missiles', mine: 'hazards' };
    this.el.weaponSlots.forEach((slot, idx) => {
      const wName = WEAPON_DEFS[idx].name;
      let name = wName;
      if (this.mode === 'tournament') {
        const cat = catFor[WEAPON_DEFS[idx].id];
        const lvl = this.upgrades[cat] || 0;
        if (lvl > 0) name = UPGRADE_MAP[cat].tiers[lvl].name;
      }
      if (slot.name) slot.name.textContent = name.toUpperCase();
    });
  }

  // ------------------------------------------------------------------ Input
  _bindInput() {
    this._boundKeyDown = (e) => this._onKeyDown(e);
    this._boundKeyUp = (e) => this._onKeyUp(e);
    this._boundBlur = () => this._clearInput();
    window.addEventListener('keydown', this._boundKeyDown);
    window.addEventListener('keyup', this._boundKeyUp);
    window.addEventListener('blur', this._boundBlur);
  }

  _clearInput() {
    for (const k of Object.keys(this.input)) this.input[k] = false;
  }

  _onKeyDown(e) {
    if (this.phase === 'ended' || this.paused) return;
    const code = e.code;
    if ((code === 'KeyP' || code === 'Escape') && this.onPauseRequest) {
      e.preventDefault();
      this.onPauseRequest(code);
      return;
    }
    if (e.repeat) {
      if (KEY_TO_ACTION[code]) e.preventDefault();
      return;
    }
    if (code === 'KeyC') {
      e.preventDefault();
      this.toggleCamera();
      return;
    }
    if (code === 'KeyQ') { e.preventDefault(); this.cycleWeapon(-1); return; }
    if (code === 'KeyE') { e.preventDefault(); this.cycleWeapon(1); return; }
    if (code.startsWith('Digit')) {
      const n = parseInt(code.slice(5), 10);
      if (n >= 1 && n <= 4) { e.preventDefault(); this.selectWeapon(n - 1); return; }
    }
    const action = KEY_TO_ACTION[code];
    if (action) {
      e.preventDefault();
      this.input[action] = true;
    }
  }

  _onKeyUp(e) {
    const action = KEY_TO_ACTION[e.code];
    if (action) this.input[action] = false;
  }

  setPaused(paused) {
    this.paused = paused;
    if (paused) {
      this._clearInput();
      this.audio?.stopEngine();
    }
  }

  resize(w, h) {
    if (!this.camera) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.effects.setViewportHeight(h);
  }

  selectWeapon(indexOrId, silent = false) {
    let idx = indexOrId;
    if (typeof indexOrId === 'string') idx = WEAPON_DEFS.findIndex((w) => w.id === indexOrId);
    if (idx == null || idx < 0 || idx >= WEAPON_DEFS.length) return;
    if (this.selectedWeapon !== idx && !silent) this.audio?.uiClick();
    this.selectedWeapon = idx;
    if (this.el && this.el.weaponSlots) {
      this.el.weaponSlots.forEach((slot, i) => slot.el.classList.toggle('selected', i === idx));
    }
  }

  cycleWeapon(dir) {
    const n = WEAPON_DEFS.length;
    const next = (this.selectedWeapon + dir + n) % n;
    this.selectWeapon(next);
  }

  _autoSwitchFromEmpty() {
    const n = WEAPON_DEFS.length;
    for (let k = 1; k < n; k++) {
      const idx = (this.selectedWeapon + k) % n;
      if (this.ammo[WEAPON_DEFS[idx].id] > 0) {
        this.selectWeapon(idx, true);
        return true;
      }
    }
    return false;
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    if (this.el.camMode) this.el.camMode.textContent = this.cameraMode === 'cockpit' ? 'COCKPIT CAM' : 'CHASE CAM';
    if (this.el.hud) this.el.hud.classList.toggle('cockpit', this.cameraMode === 'cockpit');
    // Chase camera snaps smoothly; cockpit is locked to the chassis.
    this.camInit = this.cameraMode === 'chase' ? false : this.camInit;
    if (this.player?.alive) this.player.carModel.group.visible = this.cameraMode === 'chase';
    if (this.cameraMode === 'chase' && this.player?.alive) this.camInit = false;
  }

  // ------------------------------------------------------------------ Countdown
  _applyCountdownLabel() {
    const label = Math.ceil(this.countdown);
    this._lastCountLabel = label;
    let title, sub, reds;
    if (label >= 4) {
      title = 'GET READY';
      sub = this.mode === 'rally' ? 'RALLY · 3 LAPS · FINISH TOP 3' : 'TOURNAMENT · 3 LAPS · FINISH TOP 3';
      reds = 0;
    } else if (label === 3) {
      title = '3';
      sub = `${this.track.trackName} · ${this.laps} LAPS`;
      reds = 1;
    } else if (label === 2) {
      title = '2';
      sub = 'HOLD THE LINE';
      reds = 2;
    } else {
      title = '1';
      sub = 'WEAPONS HOT';
      reds = 3;
    }
    this._showBanner(title, sub, label >= 4 ? 'ready' : 'count', label >= 4 ? 0.95 : 1.05);
    this.world.setStartLights(reds, false);
    if (label < 4 && label >= 1) this.audio?.countdownBeep(false);
  }

  _updateCountdown(dt) {
    this.countdown -= dt;
    if (this.countdown <= 0) {
      this._startRace();
      return;
    }
    const label = Math.ceil(this.countdown);
    if (label !== this._lastCountLabel) this._applyCountdownLabel();
    this._tickUiTimers(dt);
    this._poseGrid(dt);
    this._updateCamera(dt);
    this.world.update(dt, this.time, this.camera);
    this._updateCarLod();
    this.effects.update(dt, this.camera);
    this._updateHudFast(dt);
    this.audio?.updateEngine(true, 0, this.input.throttle ? 1 : 0, false, false, 0);
  }

  _startRace() {
    this.phase = 'racing';
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.world.setStartLights(0, true);
    this._showBanner('BURN!', 'GO GO GO', 'go', 1.0);
    this.audio?.countdownBeep(true);
    this.audio?.setMusicIntensity(1.0);
    this.el.root?.classList.add('racing');
    this.el.hud?.classList.remove('wrecked');
    this._pushTicker('3 LAPS · TOP 3 ADVANCE · PIT RIGHT TO REPAIR', 'info');
  }

  // ------------------------------------------------------------------ Main update
  update(dt, time) {
    if (this.phase === 'ended' || this.paused) return;
    dt = Math.min(dt, 0.05);
    this.time = time;

    if (this.phase === 'countdown') {
      this._updateCountdown(dt);
      return;
    }

    this.raceTime += dt;
    this._tickSimTimers(dt);
    this._tickUiTimers(dt);

    if (this.phase === 'racing') {
      this._updatePlayer(dt);
      this._updateLockTarget();
      if (this.phase === 'racing') this._handleFire(dt);
    }

    this._updateAI(dt);
    this._updateDrones(dt);
    this._updateMissiles(dt);
    this._updateMines(dt);
    this._handleCollisions(dt);
    this._updateWrecks(dt);
    this._computeOrder();

    if (this.phase === 'finishing') {
      this._updateCoast(dt);
      this.finishTimer -= dt;
      if (this.finishTimer <= 0) {
        this._endRace();
        return;
      }
    } else if (this.phase === 'wrecked') {
      this.wreckTimer -= dt;
      if (this.wreckTimer <= 0) {
        this._endRace();
        return;
      }
    }

    this._updateCamera(dt);
    this.world.update(dt, time, this.camera);
    this._updateCarLod();
    this.effects.update(dt, this.camera);
    this._updateHudFast(dt);
    this.hudSlowTimer -= dt;
    if (this.hudSlowTimer <= 0) {
      this.hudSlowTimer = 0.075;
      this._updateHudSlow();
    }
    this.audio?.updateEngine(this.player.alive && this.phase !== 'ended', this.player.speed / this.stats.topSpeed, this.input.throttle ? 1 : 0, this.nitroActive, this.inPit, 0);
  }

  _tickSimTimers(dt) {
    for (const k of Object.keys(this.weaponCooldowns)) this.weaponCooldowns[k] = Math.max(0, this.weaponCooldowns[k] - dt);
    this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    this.hitSfxTimer = Math.max(0, this.hitSfxTimer - dt);
  }

  _tickUiTimers(dt) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0 && this.el?.banner) this.el.banner.classList.remove('show');
    }
    if (this.tickerTimer > 0) {
      this.tickerTimer -= dt;
      if (this.tickerTimer <= 0 && this.el?.ticker) {
        this.el.ticker.classList.remove('show');
        this.tickerTimer = 0;
      }
    }
    if (this.tickerTimer <= 0 && this.tickerQueue.length) {
      const item = this.tickerQueue.shift();
      if (this.el?.ticker && this.el.tickerText) {
        this.el.tickerText.textContent = item.text;
        this.el.ticker.className = `hud-ticker show${item.tone ? ` ${item.tone}` : ''}`;
        this.tickerTimer = 2.1;
      }
    }
    for (const k of Object.keys(this.damageFlash)) this.damageFlash[k] = Math.max(0, this.damageFlash[k] - dt * 2.4);
    this.vignetteFlash = Math.max(0, this.vignetteFlash - dt * 2.0);
  }

  _pushTicker(text, tone = '') {
    if (!text) return;
    // Avoid stacking duplicate messages (repeated armor readouts, chains of the same warning).
    if (this.tickerQueue.some((i) => i.text === text)) return;
    if (this.tickerTimer > 0 && this.el?.tickerText?.textContent === text) return;
    if (this.tickerQueue.length > 3) this.tickerQueue.shift();
    this.tickerQueue.push({ text, tone });
  }

  _showBanner(title, sub, cls = '', duration = 1.2) {
    if (!this.el?.banner) return;
    this.el.bannerTitle.textContent = title;
    this.el.bannerSub.textContent = sub || '';
    this.el.banner.className = `race-banner show${cls ? ` ${cls}` : ''}`;
    this.bannerTimer = duration;
  }

  // ------------------------------------------------------------------ Pit stops
  _enterPit() {
    if (this.inPit) return;
    this.inPit = true;
    this.pitRepair = 0;
    this.pitAmmo = 0;
    this.pitDoneRepair = false;
    this.pitDoneAmmo = false;
    this.pitStartArmor = { ...this.player.armor.zones };
    this.pitStartAmmo = { ...this.ammo };
    this.pitNitroStart = this.nitro;
    this.nitroActive = false;
    this.audio?.pitEnter();
    this._pushTicker('PIT LANE · LIFT OFF TO FINISH REPAIRS · HOLD THROTTLE TO EXIT FAST', 'info');
  }

  _exitPit(reason = 'zone') {
    if (!this.inPit) return;
    this.inPit = false;
    this.pitArmed = false;
    // Settle fractional service progress into clean whole numbers.
    for (const w of AMMO_KEYS) this.ammo[w] = clamp(Math.round(this.ammo[w]), 0, this.ammoMax[w]);
    this.nitro = clamp(this.nitro, 0, this.nitroMax);
    for (const z of ['front', 'rear', 'left', 'right']) {
      this.player.armor.zones[z] = clamp(this.player.armor.zones[z], 1, this.player.armor.max);
    }
    this.player.lateralVel = Math.max(0.5, this.player.lateralVel);
    if (reason === 'zone') {
      // Leaving at the end of the lane.
    }
  }

  _applyPitProgress(prevRepair, prevAmmo) {
    const p = this.player;
    if (this.pitRepair > prevRepair) {
      const d = this.pitRepair - prevRepair;
      for (const z of ['front', 'rear', 'left', 'right']) {
        p.armor.zones[z] += (p.armor.max - this.pitStartArmor[z]) * d;
        this.critWarned[z] = false;
      }
      if (this.pitRepair >= 1 && !this.pitDoneRepair) {
        this.pitDoneRepair = true;
        this._pushTicker('ARMOR RESTORED TO 100%', 'good');
        this.audio?.pitComplete();
      }
    }
    if (this.pitAmmo > prevAmmo) {
      const d = this.pitAmmo - prevAmmo;
      for (const w of AMMO_KEYS) this.ammo[w] += (this.ammoMax[w] - this.pitStartAmmo[w]) * d;
      this.nitro += (this.nitroMax - this.pitNitroStart) * d;
      if (this.pitAmmo >= 1) {
        for (const w of AMMO_KEYS) this.ammo[w] = this.ammoMax[w];
        this.nitro = this.nitroMax;
      }
      if (this.pitAmmo >= 1 && !this.pitDoneAmmo) {
        this.pitDoneAmmo = true;
        this._pushTicker('WEAPONS RELOADED · NITRO FULL', 'good');
      }
    }
  }

  // ------------------------------------------------------------------ Player update
  _updatePlayer(dt) {
    const p = this.player;
    if (!p.alive) return;
    const tr = this.track;
    const hw = tr.halfWidth;
    let f = tr.frameAt(p.s);
    const tNow = f.t;
    const surface = tr.surfaceAt(tNow);
    const surf = SURFACES[surface];
    const input = this.input;

    // Armor regeneration from the Regenerative Mesh upgrade.
    if (this.stats.regen > 0) {
      for (const z of ['front', 'rear', 'left', 'right']) {
        p.armor.zones[z] = Math.min(p.armor.max, p.armor.zones[z] + this.stats.regen * dt);
        if (p.armor.zones[z] / p.armor.max > 0.3) this.critWarned[z] = false;
      }
    }

    // Pit lane logic.
    const inPitZone = tNow >= tr.pitStart - 0.004 && tNow <= tr.pitEnd + 0.004;
    if (!inPitZone) this.pitArmed = true;
    if (!this.inPit && inPitZone && p.d > hw * 0.42 && p.speed > 24 && this.pitArmed) this._enterPit();
    if (this.inPit && (tNow > tr.pitEnd + 0.004 || tNow < tr.pitStart - 0.03)) this._exitPit('zone');

    if (this.inPit) {
      this._updatePitMovement(dt, f, input);
    } else {
      const throttle = input.throttle && !input.brake;
      const braking = input.brake;
      const healthAvg = (p.armor.zones.front + p.armor.zones.rear + p.armor.zones.left + p.armor.zones.right) / (4 * p.armor.max);
      const damagePenalty = 0.9 + 0.1 * healthAvg;
      const wantNitro = input.nitro && throttle && this.nitro > 0 && !braking;
      if (wantNitro && !this.nitroActive) {
        this.audio?.nitro();
      }
      this.nitroActive = wantNitro;
      const top = this.stats.topSpeed * surf.speed;
      const maxSpeed = top * (wantNitro ? this.stats.nitroPower : 1) * damagePenalty;

      if (throttle) {
        p.speed += (28.5 * this.stats.accel * (wantNitro ? 1.85 : 1) * (1 - 0.52 * Math.min(1, p.speed / maxSpeed))) * dt;
      } else if (braking) {
        p.speed -= 66 * dt;
      } else {
        p.speed -= (9 + surf.drag * 115 + p.speed * 0.06) * dt;
      }
      if (wantNitro) {
        this.nitro = Math.max(0, this.nitro - dt);
        this.nitroTrailTimer -= dt;
        if (this.nitroTrailTimer <= 0) {
          this.nitroTrailTimer = 0.03;
          const rear = new THREE.Vector3().copy(f.pos).addScaledVector(f.right, p.d).addScaledVector(f.tangent, -4.4).addScaledVector(f.up, 0.65);
          this.effects.nitroTrail(rear, f.tangent, '#4fd6ff');
        }
        if (this.nitro <= 0) {
          this.nitroActive = false;
          this._pushTicker('NITRO EMPTY — RELOAD AT THE PIT', 'warn');
        }
      }
      if (p.speed > maxSpeed) p.speed = Math.max(maxSpeed, p.speed - 48 * dt);
      p.speed = clamp(p.speed, 0, Math.max(maxSpeed, p.speed));

      // Steering & lateral inertia. +1 steers right (+d, screen right): D goes right, A goes left.
      const steerTarget = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.steerInput += (steerTarget - this.steerInput) * Math.min(1, dt * (20 + 5 * surf.grip));

      // Car heading, in radians off the track tangent. The nose only turns while the car rolls, and the
      // steering lock shrinks with speed: a slow car turns tightly, a fast car stays calm.
      const speedK = Math.min(1, p.speed / 70);
      const rolling = Math.min(1, p.speed / 6);
      const maxYaw = (0.355 - 0.15 * speedK) * this.stats.handling * (wantNitro ? 0.88 : 1);
      const targetYaw = this.steerInput * maxYaw * rolling;
      const yawResponse = 19 + 4 * surf.grip;
      p.yaw += (targetYaw - p.yaw) * Math.min(1, dt * yawResponse);

      // Tire grip: the contact patch pulls the sideways velocity toward "rolling along the nose".
      // The gap between the two is the slip. Good grip cancels slip fast (planted); ice, oil and water
      // let it persist, so the car keeps sliding after the nose has turned (drift). At a standstill the
      // heading cannot turn and the sideways velocity is zero, so the car never slides on the spot.
      const rollLat = p.speed * Math.sin(p.yaw);
      const gripRate = 5 + 11 * surf.grip;
      p.lateralVel += (rollLat - p.lateralVel) * Math.min(1, dt * gripRate);
      p.slip = p.lateralVel - rollLat;

      // Centrifugal push toward the outside of the corner: small on asphalt, wide on slick surfaces.
      // Positive curvature is a left turn, so the outward slide pushes toward +d (right).
      const slide = f.curvature * p.speed * p.speed * 0.03 * (1.15 - surf.grip * 0.9);
      p.d += (p.lateralVel + slide) * dt;

      // Cornering scrub: a hard corner at speed scrubs off pace like real tires, and sliding scrubs more.
      const scrub = Math.abs(p.slip) * 0.5 + Math.abs(p.yaw) * p.speed * 1.15;
      if (p.speed > 12) p.speed = Math.max(0, p.speed - scrub * dt);

      const limit = hw - 1.55;
      if (Math.abs(p.d) > limit) {
        const side = Math.sign(p.d);
        p.d = side * limit;
        // A hard impact hurts, and so does grinding along the barrier with the wheel turned into it.
        const grinding = steerTarget * side > 0 && p.speed > 18;
        if ((Math.abs(p.lateralVel) > 4 || grinding) && this.wallCooldown <= 0) {
          this.wallCooldown = 0.42;
          const zone = side < 0 ? 'left' : 'right';
          p.speed *= 0.86;
          this.camShake(0.35);
          const hitPos = _tmpV.copy(f.pos).addScaledVector(f.right, side * (hw - 0.3)).addScaledVector(f.up, 0.8);
          this.effects.sparks(hitPos, f.right.clone().multiplyScalar(-side), '#ffd27a', 12, 1.0);
          this._damageRacer(p, 1.9, zone, null, 'wall');
          if (this.nitroActive) this.nitroActive = false;
        }
        p.lateralVel = 0;
        p.yaw *= 0.35;
      }
    }

    // Forward progress & lap counting.
    p.s += p.speed * dt;
    if (this.phase === 'racing') {
      let guard = 0;
      while (p.completedLaps < this.laps && p.s >= (p.completedLaps + 1) * tr.length && guard++ < 3) {
        p.completedLaps++;
        const lapTime = this.raceTime - this.lapStartTime;
        this.lapStartTime = this.raceTime;
        this.lapTimes.push(lapTime);
        p.lapTimes.push(lapTime);
        const isBest = lapTime < p.bestLap;
        if (isBest) p.bestLap = lapTime;
        if (lapTime < this.bestLap) this.bestLap = lapTime;
        const rec = !this.recordBroken && lapTime < this.recordAtStart;
        if (rec) {
          this.recordBroken = true;
          this._pushTicker(this.mode === 'tournament' ? `NEW LAP RECORD ${formatTime(lapTime)} · +$${SCORING.recordMoney}` : `NEW LAP RECORD ${formatTime(lapTime)}`, 'record');
          this.audio?.recordFanfare();
        }
        if (p.completedLaps >= this.laps) {
          this._finishPlayer(lapTime);
          break;
        }
        const nextLap = p.completedLaps + 1;
        if (!rec) {
          this._showBanner(`LAP ${nextLap}`, isBest ? `FASTEST LAP ${formatTime(lapTime)}` : `LAP TIME ${formatTime(lapTime)}`, 'lap', 1.35);
          this.audio?.lapChime();
        } else {
          this._showBanner(`LAP ${nextLap}`, `NEW RECORD ${formatTime(lapTime)}`, 'lap record', 1.45);
        }
      }
    }

    const f2 = tr.frameAt(p.s);
    // Wheel spray / roost on wet and loose surfaces, plus tire haze under hard driving.
    this.sprayTimer -= dt;
    if (this.sprayTimer <= 0 && p.speed > 16) {
      const spraySpec = {
        water: ['#d5f2ff', 6, 1.0], ice: ['#e6f7ff', 5, 0.8], mud: ['#b58552', 7, 1.1], oil: ['#8f93a6', 4, 0.6],
      }[surface];
      this.sprayTimer = spraySpec ? 0.04 : 0.06;
      const rear = _tmpV2.copy(f2.pos).addScaledVector(f2.right, p.d).addScaledVector(f2.tangent, -2.9).addScaledVector(f2.up, 0.12);
      const vel = _tmpV.copy(f2.tangent).multiplyScalar(p.speed * 0.16);
      if (spraySpec) {
        const power = clamp(p.speed / this.stats.topSpeed, 0.2, 1.3) * spraySpec[2];
        this.effects.spray(rear, vel, spraySpec[0], spraySpec[1], power);
      } else if (p.speed > this.stats.topSpeed * 0.72 && (this.nitroActive || Math.abs(this.steerInput) > 0.6)) {
        this.effects.smoke(rear, vel, '#7b8088', 2, 0.7);
      }
    }
    this._poseRacer(p, dt, f2, this.steerInput);
  }

  _updatePitMovement(dt, f, input) {
    const p = this.player;
    const tr = this.track;
    const hw = tr.halfWidth;
    this.nitroActive = false;
    this.lateralVel = 0;
    p.lateralVel = 0;
    p.yaw += (0 - p.yaw) * Math.min(1, dt * 6);
    p.slip = 0;
    this.steerInput += (0 - this.steerInput) * Math.min(1, dt * 6);
    p.d += ((hw - 2.45) - p.d) * Math.min(1, dt * 4.5);
    const targetSpeed = input.brake ? 8 : (input.throttle ? 46 : 20);
    p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 2.2);
    // Pit service progression.
    const prevR = this.pitRepair;
    const prevA = this.pitAmmo;
    this.pitRepair = Math.min(1, this.pitRepair + dt / 3.0);
    this.pitAmmo = Math.min(1, this.pitAmmo + dt / 2.4);
    this._applyPitProgress(prevR, prevA);
  }

  _finishPlayer(lapTime) {
    const p = this.player;
    if (p.finished) return;
    p.finished = true;
    p.finishTime = this.raceTime;
    p.finishPos = ++this.finishedCount;
    p.finishOrder = p.finishPos;
    this.nitroActive = false;
    this.inPit = false;
    this.lockTarget = null;
    this.input.fire = false;
    this.input.throttle = false;
    this.input.brake = false;
    this.input.nitro = false;
    this.input.left = false;
    this.input.right = false;
    this.phase = 'finishing';
    this.finishTimer = 1.8;
    this._computeOrder();
    const pos = p.position;
    const podium = pos <= 3 && p.alive;
    this._showBanner('FINISH', `${getOrdinal(pos).toUpperCase()} PLACE · ${formatTime(p.finishTime)}`, pos === 1 ? 'finish win' : (podium ? 'finish podium' : 'finish lose'), 1.9);
    this.audio?.finish(podium);
    this.audio?.stopEngine();
    if (this.el.reticle) this.el.reticle.classList.remove('show');
    if (this.el.pitOverlay) this.el.pitOverlay.classList.remove('active');
    const wpos = this.track.worldPos(p.s, p.d, 1.0);
    this.effects.ring(wpos, podium ? '#ffd25a' : '#9aa4b8', 9, 0.7);
  }

  _updateCoast(dt) {
    const p = this.player;
    if (!p.alive) return;
    const tr = this.track;
    p.speed += (30 - p.speed) * Math.min(1, dt * 0.9);
    p.s += p.speed * dt;
    p.lateralVel *= Math.max(0, 1 - dt * 2.2);
    p.yaw += (0 - p.yaw) * Math.min(1, dt * 5);
    p.slip = p.lateralVel;
    p.d = clamp(p.d + p.lateralVel * dt, -(tr.halfWidth - 1.55), tr.halfWidth - 1.55);
    this.steerInput += (0 - this.steerInput) * Math.min(1, dt * 4);
    const f = tr.frameAt(p.s);
    this._poseRacer(p, dt, f, 0);
  }

  // ------------------------------------------------------------------ Aiming & firing
  _entityPoint(target, height = 1.0) {
    const f = this.track.frameAt(target.s);
    return f.pos.clone().addScaledVector(f.right, target.d).addScaledVector(f.up, height);
  }

  // Forward distance along the loop from `from` to `to`, in [0, track length).
  // Drones wrap their s every lap, so their s values must never be subtracted directly.
  _trackGap(from, to) {
    const L = this.track.length;
    const gap = (to - from) % L;
    return gap < 0 ? gap + L : gap;
  }

  // Signed distance along the loop, in (-L/2, L/2]. Positive means `to` is ahead of `from`.
  _shortGap(from, to) {
    const L = this.track.length;
    let gap = (to - from) % L;
    if (gap > L / 2) gap -= L;
    else if (gap < -L / 2) gap += L;
    return gap;
  }

  _updateLockTarget() {
    const p = this.player;
    if (this.phase !== 'racing' || !p.alive || p.finished || this.inPit) {
      this.lockTarget = null;
      return;
    }
    const def = WEAPON_DEFS[this.selectedWeapon];
    const wId = def.id;
    if (wId === 'mine') {
      this.lockTarget = null;
      return;
    }
    let range = wId === 'gun' ? 66 : (wId === 'energy' ? 84 : 104);
    if (wId === 'missile') range += (this.stats.weapons.missile.homing - 46) * 0.25;
    let best = null;
    let bestScore = Infinity;
    for (const r of this.racers) {
      if (r === p || !r.alive || r.finished) continue;
      const gap = r.s - p.s;
      if (gap < 2.5 || gap > range) continue;
      const lat = Math.abs(r.d - p.d);
      if (lat > this.track.halfWidth * 1.35) continue;
      const score = gap + lat * 1.5;
      if (score < bestScore) { bestScore = score; best = r; }
    }
    // Drones compete for the lock on the same terms as rivals, judged by how far ahead they are on the loop.
    for (const d of this.drones) {
      if (!d.alive) continue;
      const gap = this._trackGap(p.s, d.s);
      if (gap < 3 || gap > range) continue;
      const lat = Math.abs(d.d - p.d);
      if (lat > this.track.halfWidth) continue;
      // Small penalty: at equal distance a rival stays the preferred target.
      const score = gap + lat * 1.5 + 6;
      if (score < bestScore) { bestScore = score; best = d; }
    }
    this.lockTarget = best;
  }

  _handleFire(dt) {
    const p = this.player;
    if (!this.input.fire || !p.alive || p.finished || this.inPit) return;
    const def = WEAPON_DEFS[this.selectedWeapon];
    const wId = def.id;
    if (this.weaponCooldowns[wId] > 0) return;
    if (this.ammo[wId] <= 0) {
      if (this._autoSwitchFromEmpty()) return;
      if (this.raceTime - this._lastEmptyMsg > 2.5) {
        this._lastEmptyMsg = this.raceTime;
        this._pushTicker('OUT OF AMMO — PULL INTO THE PIT TO RELOAD', 'warn');
      }
      return;
    }
    const cfg = this.stats.weapons[wId];
    const f = this.track.frameAt(p.s);
    const muzzle = new THREE.Vector3().copy(f.pos).addScaledVector(f.right, p.d).addScaledVector(f.tangent, 2.8).addScaledVector(f.up, 0.95);
    const target = this.lockTarget;
    const targetPos = target ? this._entityPoint(target, 1.0) : null;
    const targetGap = target ? (target.isDrone ? this._trackGap(p.s, target.s) : target.s - p.s) : 0;

    if (wId === 'mine') {
      this.ammo.mine--;
      this.weaponCooldowns.mine = 0.7;
      this.audio?.mineDrop();
      this._spawnMine(p, cfg.dmg * 27);
      const rear = new THREE.Vector3().copy(f.pos).addScaledVector(f.right, p.d).addScaledVector(f.tangent, -3.6).addScaledVector(f.up, 0.4);
      this.effects.sparks(rear, new THREE.Vector3(0, 1, 0), '#ff8a3c', 4, 0.45);
      return;
    }

    if (wId === 'missile') {
      if (!target) {
        if (this.raceTime - this._lastLockMsg > 1.8) {
          this._lastLockMsg = this.raceTime;
          this._pushTicker('MISSILE NEEDS A LOCK — NO TARGET IN RANGE', 'warn');
          this.weaponCooldowns.missile = 0.35;
        }
        return;
      }
      this.ammo.missile--;
      this.weaponCooldowns.missile = 0.95;
      this.audio?.missile();
      this._spawnMissile(p, target, {
        speed: 108, accel: cfg.homing, ttl: 5.4, damage: cfg.dmg * 22, isPlayer: true, color: this.driver.color2 || this.driver.color,
      });
      this.effects.muzzle(muzzle, f.tangent, '#ffd27a', 1.4);
      return;
    }

    if (wId === 'gun') {
      this.ammo.gun--;
      this.weaponCooldowns.gun = cfg.cooldown;
      this.audio?.gun();
      const muzzleColor = '#ffd27a';
      this.effects.muzzle(muzzle, f.tangent, muzzleColor, 0.9);
      let endPoint;
      let hit = false;
      if (target) {
        const hitChance = targetGap > 58 ? 0.82 : 0.94;
        hit = Math.random() < hitChance;
        endPoint = targetPos.clone();
        if (!hit) {
          endPoint.x += randRange(-2.4, 2.4);
          endPoint.y += randRange(-0.8, 1.2);
          endPoint.z += randRange(-1.5, 1.5);
        }
        this.effects.tracer(muzzle, endPoint, muzzleColor, 0.065, 3.0);
        if (hit) {
          this._applyPlayerHit(target, cfg.dmg * 2.15, 'front', 'gun', endPoint);
        }
      } else {
        endPoint = muzzle.clone().addScaledVector(f.tangent, 42).addScaledVector(f.up, -0.2);
        this.effects.tracer(muzzle, endPoint, muzzleColor, 0.06, 2.6);
      }
      return;
    }

    // Energy weapon.
    this.ammo.energy--;
    this.weaponCooldowns.energy = cfg.cooldown;
    this.audio?.laser();
    const beamColor = '#3fe8ff';
    const mDir = f.tangent.clone();
    this.effects.muzzle(muzzle, mDir, beamColor, 1.2);
    let endPoint;
    if (target) {
      const hitChance = targetGap > 72 ? 0.86 : 0.96;
      const hit = Math.random() < hitChance;
      endPoint = targetPos.clone();
      if (!hit) {
        endPoint.x += randRange(-2.2, 2.2);
        endPoint.y += randRange(-0.7, 1.2);
        endPoint.z += randRange(-1.4, 1.4);
      }
      this.effects.beam(muzzle, endPoint, beamColor, 0.12, 0.16, 3.6);
      if (hit) {
        this._applyPlayerHit(target, cfg.dmg * 8.4, 'front', 'energy', endPoint, beamColor);
      }
    } else {
      endPoint = muzzle.clone().addScaledVector(f.tangent, 56).addScaledVector(f.up, -0.35);
      this.effects.beam(muzzle, endPoint, beamColor, 0.11, 0.16, 3.2);
    }
  }

  _applyPlayerHit(target, amount, zone, weaponId, point, sparkColor = '#ffd27a') {
    if (!target || !target.alive) return;
    if (target.isDrone) {
      this.effects.sparks(point, new THREE.Vector3(0, 1, 0), sparkColor, 5, 0.6);
      this._damageDrone(target, amount, this.player, weaponId);
    } else {
      const dir = this.track.frameAt(target.s).tangent.clone().multiplyScalar(-1);
      this.effects.sparks(point, dir, sparkColor, 4, 0.55);
      this._damageRacer(target, amount, zone, this.player, weaponId);
    }
    if (this.hitSfxTimer <= 0) {
      this.hitSfxTimer = 0.09;
      this.audio?.hitMarker();
    }
  }

  // ------------------------------------------------------------------ Missiles, mines, drones
  _spawnMissile(owner, target, opts = {}) {
    const color = opts.color || owner.driver.color2 || '#ffb347';
    const mesh = this._acquireMissileMesh(color);
    this.missiles.push({
      owner, target, s: owner.s + 3.1, d: owner.d,
      speed: Math.max(opts.speed || 108, owner.speed + 46), baseSpeed: opts.speed || 108,
      vd: owner.lateralVel * 0.3, accel: opts.accel || 48, ttl: opts.ttl || 5.2, age: 0,
      damage: opts.damage || 18, isPlayer: !!opts.isPlayer, color, mesh, trailTimer: 0,
    });
  }

  _updateMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt;
      m.ttl -= dt;
      let t = m.target;
      if (t) {
        const gone = t.isDrone ? !t.alive : (!t.alive || t.finished || t.inPit);
        if (gone) { m.target = null; t = null; }
      }
      if (t) {
        const maxVd = m.isPlayer ? 32 : 28;
        const desired = clamp((t.d - m.d) * 6.5, -maxVd, maxVd);
        const maxDelta = m.accel * dt;
        m.vd += clamp(desired - m.vd, -maxDelta, maxDelta);
        m.speed = Math.max(m.baseSpeed, (t.speed || 0) + 48);
      } else {
        m.vd *= Math.max(0, 1 - dt * 2.0);
      }
      m.s += m.speed * dt;
      m.d += m.vd * dt;

      let exploded = false;
      if (t) {
        const gap = t.isDrone ? this._shortGap(m.s, t.s) : t.s - m.s;
        const lat = Math.abs(t.d - m.d);
        const hitRadius = t.isDrone ? 2.8 : 2.7;
        if (gap <= 1.7 && gap > -3.2) {
          if (lat < hitRadius) {
            const pos = this._entityPoint(t, 1.0);
            this.effects.explosion(pos, m.color, t.isDrone ? 0.75 : 0.9);
            this.audio?.explosion(t.isPlayer ? 0.85 : 0.75);
            this.camShake(clamp(0.55 - this.camera.position.distanceTo(pos) / 90, 0.05, 0.55));
            if (t.isDrone) {
              this._damageDrone(t, m.damage, m.owner, 'missile');
            } else {
              const zone = (m.owner && m.owner.s < t.s) ? 'rear' : 'front';
              this._damageRacer(t, m.damage, zone, m.owner, 'missile');
            }
            exploded = true;
          } else if (gap < -2.4) {
            // Passed the target: juked.
            m.target = null;
            m.ttl = Math.min(m.ttl, 0.35);
            if (m.isPlayer) this._pushTicker('MISSILE MISSED — TARGET JUKED IT', 'warn');
          }
        }
      }

      if (exploded || m.ttl <= 0) {
        if (!exploded && m.ttl <= 0) {
          const pos = this._entityPoint(m, 0.95);
          this.effects.smallExplosion(pos, m.color, 0.55);
        }
        this._releaseMissileMesh(m.mesh);
        this.missiles.splice(i, 1);
        continue;
      }

      // Pose & trail.
      const f = this.track.frameAt(m.s);
      m.mesh.position.copy(f.pos).addScaledVector(f.right, m.d).addScaledVector(f.up, 0.95);
      frameBasis(_tmpM, f);
      _tmpQ.setFromRotationMatrix(_tmpM);
      // Local +X is the driver's left, so a rightward drift (positive vd) needs a negative yaw.
      const yaw = Math.atan2(-m.vd, Math.max(1, m.speed));
      _tmpQ2.setFromAxisAngle(UP, yaw);
      m.mesh.quaternion.copy(_tmpQ).multiply(_tmpQ2);
      m.trailTimer -= dt;
      if (m.trailTimer <= 0) {
        m.trailTimer = 0.035;
        const tail = _tmpV.copy(m.mesh.position).addScaledVector(f.tangent, -1.25);
        this.effects.nitroTrail(tail, f.tangent, m.color);
      }
    }
  }

  _spawnMine(owner, damage) {
    const s = owner.s - 4.3;
    const mesh = this._acquireMineMesh();
    this.mines.push({ owner, s, d: owner.d, age: 0, arm: 0.55, ttl: 26, damage, mesh, phase: Math.random() * 6.28 });
    if (!owner.isPlayer) {
      const gap = s - this.player.s;
      if (gap > 0 && gap < 30 && this.raceTime - this._lastMineMsg > 2.0) {
        this._lastMineMsg = this.raceTime;
        this._pushTicker('MINE ON THE ROAD AHEAD — STEER CLEAR', 'warn');
      }
    }
  }

  _updateMines(dt) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.age += dt;
      m.ttl -= dt;
      let triggered = false;
      if (m.age > m.arm) {
        for (const r of this.racers) {
          if (r === m.owner || !r.alive || r.finished || r.inPit) continue;
          const ds = r.s - m.s;
          if (ds > -1.6 && ds < 2.9 && Math.abs(r.d - m.d) < 2.7) {
            const pos = this.track.worldPos(m.s, m.d, 0.7);
            this.effects.explosion(pos, '#ff8a3c', 0.95);
            this.audio?.explosion(0.85);
            this.camShake(clamp(0.65 - this.camera.position.distanceTo(pos) / 80, 0.06, 0.6));
            if (r.isPlayer) {
              r.speed *= 0.72;
              this._pushTicker('MINE HIT — WATCH THE ROAD', 'danger');
            } else {
              r.speed *= 0.6;
            }
            this._damageRacer(r, m.damage, 'front', m.owner, 'mine');
            triggered = true;
            break;
          }
        }
      }
      if (triggered || m.ttl <= 0) {
        this._releaseMineMesh(m.mesh);
        this.mines.splice(i, 1);
        continue;
      }
      const f = this.track.frameAt(m.s);
      m.mesh.position.copy(f.pos).addScaledVector(f.right, m.d).addScaledVector(f.up, 0.34);
      m.mesh.quaternion.copy(_tmpQ.setFromRotationMatrix(frameBasis(_tmpM, f)));
      m.mesh.rotateY(m.phase + m.age * 1.8);
      const pulse = 0.86 + 0.12 * Math.sin(m.age * 9 + m.phase);
      m.mesh.scale.setScalar(m.age < 0.55 ? 0.55 + (m.age / 0.55) * 0.45 : pulse);
    }
  }

  _poseDrone(d, dt) {
    const f = this.track.frameAt(d.s);
    const bob = Math.sin(this.time * 3.0 + d.phase) * 0.05;
    d.model.group.position.copy(f.pos).addScaledVector(f.right, d.d).addScaledVector(f.up, 0.03 + bob);
    frameBasis(_tmpM, f);
    _tmpQ.setFromRotationMatrix(_tmpM);
    d.model.group.quaternion.copy(_tmpQ);
    d.model.group.rotateY(Math.sin(this.time * 0.9 + d.phase) * 0.08);
    const spin = (d.speed * dt) / 0.48;
    for (const w of d.model.wheels || []) w.mesh.rotation.x -= spin;
    if (d.model.beaconMat) {
      const p = 1.6 + 1.0 * (0.5 + 0.5 * Math.sin(this.time * 8 + d.phase));
      d.model.beaconMat.color.set('#ffb21a').multiplyScalar(p);
    }
  }

  _updateDrones(dt) {
    const hw = this.track.halfWidth;
    for (const d of this.drones) {
      if (!d.alive) continue;
      d.ramCooldown = Math.max(0, d.ramCooldown - dt);
      // Drones loop the circuit, so their s stays wrapped to one lap while racers keep absolute s.
      d.s = (d.s + d.speed * dt) % this.track.length;
      // Meander slowly inside its lane.
      const targetD = d.baseLane + Math.sin(this.time * 0.45 + d.phase) * hw * 0.12;
      d.d += (targetD - d.d) * Math.min(1, dt * 0.7);
      this._poseDrone(d, dt);
      this._dronesRamming(d);
    }
  }

  _dronesRamming(d) {
    if (d.ramCooldown > 0) return;
    for (const r of this.racers) {
      if (!r.alive || r.inPit || r.finished) continue;
      const gap = this._shortGap(d.s, r.s);
      if (Math.abs(gap) < 3.6 && Math.abs(d.d - r.d) < 2.5) {
        d.ramCooldown = 0.85;
        const side = Math.sign(r.d - d.d) || 1;
        d.d += side * 1.0;
        r.d = clamp(r.d + side * 0.8, -(this.track.halfWidth - 1.55), this.track.halfWidth - 1.55);
        r.speed *= 0.86;
        const pos = this._entityPoint(d, 0.8);
        this.effects.sparks(pos, new THREE.Vector3(0, 1, 0), '#ffd27a', 12, 1.0);
        this.camShake(r.isPlayer ? 0.4 : 0.12);
        this._damageRacer(r, 3.2, gap > 0 ? 'front' : 'rear', d, 'ram');
        this._damageDrone(d, 24, r, 'ram');
        break;
      }
    }
  }

  // ------------------------------------------------------------------ AI
  _updateAI(dt) {
    const tr = this.track;
    const hw = tr.halfWidth;
    const p = this.player;
    for (const r of this.aiRacers) {
      if (!r.alive) continue;
      const ai = r.ai;
      const f = tr.frameAt(r.s);
      const tNow = f.t;
      const surface = tr.surfaceAt(tNow);
      const surf = SURFACES[surface];

      ai.laneTimer -= dt;
      ai.attackTimer -= dt;
      ai.missileTimer -= dt;
      ai.mineCooldown -= dt;
      ai.pitCooldown -= dt;
      ai.burstTimer -= dt;
      if (ai.burstTimer <= 0 && !r.finished) {
        ai.burstTimer = randRange(5.5, 11.0);
        ai.burst = 1.5;
      }
      if (ai.burst > 0) ai.burst -= dt;

      const aheadCurv = tr.curvatureAtS(r.s + r.speed * 0.45 + 8);
      const curve = Math.min(1, Math.abs(aheadCurv) * 36);
      let rb = 0;
      if (!r.finished && p.alive && !p.finished) {
        const gap = p.s - r.s;
        rb = clamp(gap / 55, -1, 1);
      }
      let pace = 1 + (rb > 0 ? rb * 0.055 : rb * 0.04);
      if (ai.burst > 0) pace *= 1.07;
      let targetSpeed = ai.topSpeed * (1 - 0.26 * curve) * surf.speed * pace;
      if (r.finished) {
        targetSpeed = ai.topSpeed * 0.6;
        r.inPit = false;
      }

      // Pit decisions.
      const hpPct = (r.armor.zones.front + r.armor.zones.rear + r.armor.zones.left + r.armor.zones.right) / (4 * r.armor.max);
      if (!r.finished) {
        if (r.inPit) {
          r.pitTimer -= dt;
          targetSpeed = 24;
          ai.targetLane = hw - 2.45;
          const outOfZone = tNow > tr.pitEnd + 0.002 || tNow < tr.pitStart - 0.03;
          if (r.pitTimer <= 0 || outOfZone) {
            r.inPit = false;
            ai.pitCooldown = 14;
            ai.targetLane = randRange(-hw * 0.42, hw * 0.42);
            for (const z of ['front', 'rear', 'left', 'right']) {
              r.armor.zones[z] = Math.min(r.armor.max, r.armor.zones[z] + (r.armor.max - r.armor.zones[z]) * r.pitHeal);
            }
          }
        } else if (hpPct < 0.46 && ai.pitCooldown <= 0 && tNow > tr.pitStart - 0.004 && tNow < tr.pitStart + 0.035) {
          r.inPit = true;
          r.pitTimer = randRange(2.9, 3.7);
          r.pitHeal = 0.92;
          ai.targetLane = hw - 2.45;
        }
      }

      if (r.inPit) {
        r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 2.0);
      } else if (r.speed < targetSpeed) {
        r.speed += 25.5 * ai.accel * (1 - 0.48 * Math.min(1, r.speed / Math.max(1, targetSpeed))) * dt;
        if (r.speed > targetSpeed) r.speed = targetSpeed;
      } else {
        r.speed -= Math.min(42 * dt, r.speed - targetSpeed);
      }
      r.speed = Math.max(0, r.speed);

      // Lane choice.
      if (!r.inPit) {
        if (ai.laneTimer <= 0) {
          ai.laneTimer = randRange(1.8, 3.6);
          let newLane = randRange(-hw * 0.48, hw * 0.48);
          // Try to avoid crowding near the player or other cars.
          const near = this.racers.find((o) => o !== r && o.alive && Math.abs(o.s - r.s) < 8 && Math.abs(o.d - newLane) < 3.0);
          if (near) newLane = near.d > 0 ? randRange(-hw * 0.5, -hw * 0.12) : randRange(hw * 0.12, hw * 0.5);
          ai.targetLane = newLane;
        }
      }
      ai.targetLane = clamp(ai.targetLane, -(hw - 2.1), hw - 2.1);
      const latMax = 11.2 * ai.handling * surf.grip * (r.inPit ? 0.8 : 1);
      const steer = clamp((ai.targetLane - r.d) * 0.9, -1, 1);
      r.lateralVel += (steer * latMax - r.lateralVel) * Math.min(1, dt * (3.2 + surf.grip * 4.6));
      r.d += r.lateralVel * dt;
      const limit = hw - 1.55;
      if (Math.abs(r.d) > limit) {
        r.d = Math.sign(r.d) * limit;
        r.lateralVel = 0;
        r.speed *= 0.97;
      }

      r.s += r.speed * dt;

      // Lap / race finish.
      if (!r.finished) {
        let guard = 0;
        while (r.completedLaps < this.laps && r.s >= (r.completedLaps + 1) * tr.length && guard++ < 3) {
          r.completedLaps++;
          if (r.completedLaps >= this.laps) {
            r.finished = true;
            r.finishPos = ++this.finishedCount;
            r.finishTime = this.raceTime;
            r.finishOrder = r.finishPos;
            if (r.finishPos === 1 && this.phase === 'racing') {
              this._pushTicker(`${r.driver.name} TAKES THE FLAG`, 'info');
            }
          }
        }
      }

      // Attacks.
      if (!r.finished && !r.inPit && this.phase === 'racing' && this.raceTime > 2.2 && ai.attackTimer <= 0) {
        this._aiAttack(r);
        const rate = (2.8 + Math.random() * 2.0) * (r.isChampion ? 0.84 : 1) * Math.max(0.74, 1 - this.circuitIndex * 0.045);
        ai.attackTimer = rate;
      }

      const f2 = tr.frameAt(r.s);
      this._poseRacer(r, dt, f2, steer);
    }
  }

  _pickAiTarget(source) {
    let best = null;
    let bestScore = 0;
    for (const t of this.racers) {
      if (t === source || !t.alive || t.finished || t.inPit) continue;
      const gap = t.s - source.s;
      const agap = Math.abs(gap);
      if (agap < 5 || agap > 68) continue;
      let w = t.isPlayer ? 1.16 : 0.95;
      if (t.isChampion && !source.isChampion) w *= 1.16;
      if (gap < 0) w *= 0.58;
      const score = w * (1 - agap / 90) * randRange(0.75, 1.25);
      if (score > bestScore) { bestScore = score; best = t; }
    }
    for (const d of this.drones) {
      if (!d.alive) continue;
      const agap = Math.abs(this._shortGap(source.s, d.s));
      if (agap < 6 || agap > 42) continue;
      const score = 0.24 * (1 - agap / 55) * randRange(0.7, 1.2);
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  _aiAttack(source) {
    const ai = source.ai;
    const tr = this.track;
    const hw = tr.halfWidth;

    // Rear hazards: drop a mine if someone is tailgating.
    if (ai.mineCooldown <= 0) {
      let chaser = null;
      let closest = 30;
      for (const t of this.racers) {
        if (t === source || !t.alive || t.finished || t.inPit) continue;
        const behind = source.s - t.s;
        if (behind > 4 && behind < closest && Math.abs(t.d - source.d) < hw * 0.9) {
          closest = behind;
          chaser = t;
        }
      }
      if (chaser && Math.random() < 0.5) {
        const dmg = 12.5 + this.circuitIndex * 0.8 + (source.isChampion ? 2.2 : 0) + ai.skill * 1.5;
        this._spawnMine(source, dmg);
        ai.mineCooldown = randRange(7, 12);
        return;
      }
    }

    const target = this._pickAiTarget(source);
    if (!target) return;
    const gap = target.isDrone ? this._shortGap(source.s, target.s) : target.s - source.s;
    const agap = Math.abs(gap);
    const fs = tr.frameAt(source.s);
    const muzzle = new THREE.Vector3().copy(fs.pos).addScaledVector(fs.right, source.d).addScaledVector(fs.tangent, 2.6).addScaledVector(fs.up, 0.95);
    const tPos = this._entityPoint(target, target.isDrone ? 0.85 : 1.0);

    // Homing missile at targets ahead.
    if (gap > 10 && gap < 76 && ai.missileTimer <= 0 && Math.random() < 0.3) {
      const dmg = 12 + this.circuitIndex * 0.95 + (source.isChampion ? 3 : 0) + ai.skill * 2;
      this._spawnMissile(source, target, {
        speed: 105, accel: 43, ttl: 4.4, damage: dmg, isPlayer: false, color: source.driver.color2 || source.driver.color,
      });
      ai.missileTimer = randRange(9.5, 15);
      if (target.isPlayer) {
        this._pushTicker('MISSILE INBOUND — STEER TO EVADE', 'danger');
        this.audio?.pitEnter();
      }
      return;
    }

    if (agap < 52) {
      const isEnergy = Math.random() < 0.3;
      const base = 3.3 + this.circuitIndex * 0.34 + ai.skill * 1.0 + (source.isChampion ? 0.6 : 0);
      const dmg = base * (isEnergy ? 1.35 : 1.0) * randRange(0.9, 1.12);
      const color = isEnergy ? source.driver.color : '#ffcf6a';
      const dir = _tmpV2.copy(tPos).sub(muzzle).normalize();
      this.effects.muzzle(muzzle, dir, color, 0.8);
      if (Math.random() < 0.82) {
        if (isEnergy) this.effects.beam(muzzle, tPos, source.driver.color, 0.085, 0.13, 2.8);
        else this.effects.tracer(muzzle, tPos, color, 0.075, 2.7);
        const zone = gap > 0 ? 'front' : 'rear';
        if (target.isDrone) this._damageDrone(target, dmg, source, isEnergy ? 'energy' : 'gun');
        else this._damageRacer(target, dmg, zone, source, isEnergy ? 'energy' : 'gun');
      } else {
        const miss = tPos.clone();
        miss.x += randRange(-3.2, 3.2);
        miss.y += randRange(-1.0, 1.4);
        miss.z += randRange(-2.2, 2.2);
        if (isEnergy) this.effects.beam(muzzle, miss, source.driver.color, 0.075, 0.13, 2.4);
        else this.effects.tracer(muzzle, miss, color, 0.07, 2.4);
      }
    }
  }

  // ------------------------------------------------------------------ Collisions & damage
  _handleCollisions(dt) {
    const p = this.player;
    if (!p.alive || p.inPit || p.finished || this.phase !== 'racing') return;
    if (this.collisionCooldown > 0) return;
    for (const aiR of this.aiRacers) {
      if (!aiR.alive || aiR.inPit || aiR.finished) continue;
      const ds = aiR.s - p.s;
      if (Math.abs(ds) < 4.4 && Math.abs(aiR.d - p.d) < 2.3) {
        this.collisionCooldown = 0.75;
        const side = Math.sign(p.d - aiR.d) || (Math.random() < 0.5 ? -1 : 1);
        const limit = this.track.halfWidth - 1.55;
        p.d = clamp(p.d + side * 0.85, -limit, limit);
        aiR.d = clamp(aiR.d - side * 0.85, -limit, limit);
        p.lateralVel += side * 4.5;
        aiR.lateralVel -= side * 4.5;
        // Decide dominant impact direction for armor zones.
        let playerZone, aiZone;
        if (ds > 0.6) { playerZone = 'front'; aiZone = 'rear'; }
        else if (ds < -0.6) { playerZone = 'rear'; aiZone = 'front'; }
        // side > 0 means the player is to the right of the rival, so the player's left side takes the hit.
        else { playerZone = side < 0 ? 'right' : 'left'; aiZone = side < 0 ? 'left' : 'right'; }
        p.speed *= 0.82;
        aiR.speed *= 0.88;
        const mid = this.track.frameAt((p.s + aiR.s) / 2);
        const pos = mid.pos.clone().addScaledVector(mid.right, (p.d + aiR.d) / 2).addScaledVector(mid.up, 0.8);
        this.effects.sparks(pos, mid.right.clone(), '#ffd27a', 12, 1.0);
        this.camShake(0.38);
        this.audio?.damage();
        this._damageRacer(p, 3.0, playerZone, aiR, 'ram');
        if (p.alive && aiR.alive) this._damageRacer(aiR, 4.6, aiZone, p, 'ram');
        break;
      }
    }
  }

  _damageRacer(target, amount, zone, source, weaponId) {
    if (!target || target.isDrone || !target.alive || amount <= 0) return;
    const zones = target.armor && target.armor.zones;
    if (!zones) return;
    const z = (zone && zones[zone] !== undefined) ? zone : 'front';
    zones[z] = Math.max(0, zones[z] - amount);
    target.hitBy = source || null;
    const pct = zones[z] / target.armor.max;

    if (target.isPlayer) {
      this.damageFlash[z] = Math.max(this.damageFlash[z], Math.min(1, 0.55 + amount / 22));
      this.vignetteFlash = Math.min(0.85, this.vignetteFlash + amount / 40);
      this.camShake(clamp(amount / 42, 0.06, 0.55));
      if (this.raceTime - this._lastDamageSfx > 0.13) {
        this._lastDamageSfx = this.raceTime;
        this.audio?.damage();
      }
      if (pct <= 0.3 && pct > 0 && !this.critWarned[z]) {
        this.critWarned[z] = true;
        this._pushTicker(`${z.toUpperCase()} ARMOR CRITICAL — PIT SOON`, 'danger');
      }
    } else if (source && source.isPlayer && amount >= 10 && target.alive) {
      // Feedback for heavy player hits, throttled so one target does not flood the ticker.
      if (weaponId === 'missile' || weaponId === 'mine') {
        const last = this._armorMsgAt[target.driver.id] ?? -10;
        if (this.raceTime - last > 2.2) {
          this._armorMsgAt[target.driver.id] = this.raceTime;
          this._pushTicker(`${target.driver.name} · ${Math.round(pct * 100)}% ${z.toUpperCase()} ARMOR`, pct <= 0.3 ? 'good' : '');
        }
      }
    }

    if (target.armor.zones[z] <= 0) {
      this._destroyRacer(target, source, weaponId);
    }
  }

  _damageDrone(drone, amount, source, weaponId) {
    if (!drone.alive || amount <= 0) return;
    drone.armor = Math.max(0, drone.armor - amount);
    if (drone.armor <= 0) this._destroyDrone(drone, source);
  }

  _destroyDrone(drone, source) {
    if (!drone.alive) return;
    drone.alive = false;
    const pos = drone.model.group.position.clone();
    pos.y += 0.8;
    this.effects.explosion(pos, '#ffb21a', 0.82);
    this.audio?.explosion(0.62);
    this.camShake(clamp(0.38 - this.camera.position.distanceTo(pos) / 110, 0.03, 0.32));
    drone.model.group.visible = false;
    if (source) {
      if (source.isPlayer) {
        this.kills.drones++;
        this._pushTicker(`DRONE SCRAPPED  +$${SCORING.droneKillMoney}`, 'gold');
      } else if (!source.isDrone) {
        source.killsDrone = (source.killsDrone || 0) + 1;
      }
    }
  }

  _destroyRacer(target, source, cause) {
    if (!target.alive) return;
    target.alive = false;
    target.speed = 0;
    target.lateralVel = 0;
    target.inPit = false;
    target.elimOrder = ++this.elimCounter;
    target.eliminatedBy = source && source.driver ? source.driver.name : 'WRECK';

    // Kill credit.
    if (source) {
      if (source.isPlayer) {
        if (target.isChampion) this.kills.champion = true;
        this.kills.drivers.push({ id: target.driver.id, name: target.driver.name, car: target.driver.car, champion: target.isChampion });
        this._pushTicker(
          target.isChampion
            ? `CHAMPION ${target.driver.name} DESTROYED  +$${SCORING.championKillMoney}`
            : `${target.driver.name} WRECKED  +$${SCORING.driverKillMoney}`,
          'gold',
        );
      } else if (!source.isDrone) {
        if (target.isChampion) source.killsChampion = (source.killsChampion || 0) + 1;
        else source.killsDriver = (source.killsDriver || 0) + 1;
        if (!target.isPlayer) this._pushTicker(`${source.driver.name} WRECKED ${target.driver.name}`, '');
      }
    }

    const tr = this.track;
    const f = tr.frameAt(target.s);
    const basePos = f.pos.clone().addScaledVector(f.right, target.d).addScaledVector(f.up, 0.03);
    const baseQuat = new THREE.Quaternion().setFromRotationMatrix(frameBasis(new THREE.Matrix4(), f));
    const pos = basePos.clone().addScaledVector(f.up, 0.95);
    // The wreck stays on the track where it exploded, upright and still;
    // _updateWrecks pins the car to basePos/baseQuat from this same update on.
    target.wreck = { age: 0, basePos, baseQuat, up: f.up.clone(), smokeTimer: 0.04 };
    target.carModel.group.visible = true;
    target.carModel.flames.visible = false;
    if (target.carModel.underglow) target.carModel.underglow.visible = false;

    const scale = target.isPlayer ? 1.5 : 1.2;
    this.effects.explosion(pos, target.driver.color, scale);
    this.audio?.explosion(target.isPlayer ? 1.35 : 0.95);
    this.camShake(clamp(1.3 - this.camera.position.distanceTo(pos) / 65, 0.12, 0.95) * (target.isPlayer ? 1.2 : 1.0));

    if (target.isPlayer) {
      this.phase = 'wrecked';
      this.wreckTimer = 2.35;
      this.wreckCamAngle = Math.random() * Math.PI * 2;
      this.wreckLookPos = pos.clone();
      this.hudFreezeTime = this.raceTime;
      this._clearInput();
      this.nitroActive = false;
      this.inPit = false;
      this.lockTarget = null;
      this.el.pitOverlay?.classList.remove('active');
      this.el.reticle?.classList.remove('show');
      this.el.hud?.classList.add('wrecked');
      this._showBanner('WRECKED', source && source.driver ? `TAKEN OUT BY ${source.driver.name}` : 'THE DEATHDROME CLAIMS ANOTHER', 'wrecked', 2.35);
      this.audio?.finish(false);
      this.audio?.stopEngine();
    }
  }

  _updateWrecks(dt) {
    for (const r of this.racers) {
      if (r.alive || !r.wreck) continue;
      const w = r.wreck;
      w.age += dt;
      // Wrecked cars stay where they exploded: no slide, hop or spin.
      const root = r.carModel.group;
      root.position.copy(w.basePos);
      root.quaternion.copy(w.baseQuat);
      if (w.age < 6.5) {
        w.smokeTimer -= dt;
        if (w.smokeTimer <= 0) {
          w.smokeTimer = randRange(0.07, 0.14);
          const pos = root.position.clone().addScaledVector(w.up, 0.8);
          this.effects.burst(pos, {
            count: 2, colors: [r.driver.color, '#ff8a3c', '#ffd27a'], speed: [0.6, 3.2], size: [0.55, 1.35],
            life: [0.35, 0.85], gravity: 2.0, drag: 1.2, brightness: 2.5, upBias: 1.0, sizeEnd: 0.1,
          });
        }
      }
    }
  }

  // ------------------------------------------------------------------ Order & finishing
  _computeOrder() {
    const list = this.racers.slice();
    list.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishPos || 99) - (b.finishPos || 99);
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (!a.alive && !b.alive) return (a.elimOrder || 99) - (b.elimOrder || 99);
      return b.s - a.s;
    });
    list.forEach((r, i) => { r.position = i + 1; });
    this.order = list;
  }

  _endRace() {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this._computeOrder();
    const p = this.player;
    const result = {
      mode: this.mode,
      trackId: this.track.trackId,
      trackName: this.track.trackName,
      circuitName: this.circuit.name,
      circuitIndex: this.circuitIndex,
      trackInCircuit: this.trackInCircuit,
      globalIndex: this.globalIndex,
      driverId: this.driver.id,
      driverName: this.driver.name,
      carName: this.driver.car,
      position: p.position,
      fieldSize: this.racers.length,
      destroyed: !p.alive,
      finished: p.finished,
      time: p.finished ? p.finishTime : null,
      bestLap: Number.isFinite(this.bestLap) ? this.bestLap : null,
      lapTimes: this.lapTimes.slice(),
      recordAtStart: this.recordAtStart,
      recordBroken: this.recordBroken,
      totalLaps: this.laps,
      kills: {
        drivers: this.kills.drivers.slice(),
        droneCount: this.kills.drones,
        champion: this.kills.champion,
      },
      racers: this.order.map((r) => ({
        driverId: r.driver.id,
        name: r.driver.name,
        car: r.driver.car,
        position: r.position,
        destroyed: !r.alive,
        finished: r.finished,
        time: r.finishTime ?? null,
        isPlayer: r.isPlayer,
        isChampion: r.isChampion,
        killsDriver: r.isPlayer ? this.kills.drivers.filter((k) => !k.champion).length : r.killsDriver,
        killsChampion: r.isPlayer ? (this.kills.champion ? 1 : 0) : r.killsChampion,
        killsDrone: r.isPlayer ? this.kills.drones : r.killsDrone,
      })),
    };
    this.result = result;
    this.audio?.stopEngine();
    this.audio?.setMusicIntensity(0.12);
    this.el.reticle?.classList.remove('show');
    this.el.pitOverlay?.classList.remove('active');
    this._clearInput();
    const cb = this.onFinish;
    this.onFinish = null;
    if (cb) cb(result);
  }

  // ------------------------------------------------------------------ Pose helpers
  _poseGrid(dt) {
    for (const r of this.racers) {
      const f = this.track.frameAt(r.s);
      this._poseRacer(r, dt, f, 0);
    }
  }

  _poseRacer(r, dt, frame, steerVal) {
    const m = r.carModel;
    m.group.position.copy(frame.pos).addScaledVector(frame.right, r.d).addScaledVector(frame.up, 0.03);
    frameBasis(_tmpM, frame);
    _tmpQ.setFromRotationMatrix(_tmpM);
    // Positive steer means steering right (+d). Local +X is the driver's left, so yaw is negative.
    // The player's nose follows the tire model: heading plus a little extra angle while the car slides (drift look).
    const heading = r.isPlayer
      ? (r.yaw || 0) + Math.atan2(r.slip || 0, Math.max(8, r.speed)) * 0.5
      : steerVal * 0.15 + r.lateralVel * 0.007;
    const yaw = clamp(-heading, -0.42, 0.42);
    if (Math.abs(yaw) > 0.0001) {
      _tmpQ2.setFromAxisAngle(UP, yaw);
      _tmpQ.multiply(_tmpQ2);
    }
    m.group.quaternion.copy(_tmpQ);
    m.group.visible = !(r.isPlayer && this.cameraMode === 'cockpit' && r.alive);
    m.body.rotation.z = clamp(-(steerVal * 0.045 + r.lateralVel * 0.006), -0.12, 0.12);
    m.body.rotation.x = -Math.min(0.045, r.speed * 0.0006);
    animateCarWheels(m, r.speed, dt, steerVal);
    if (r.isPlayer) {
      const active = r.alive && (this.phase === 'racing' || this.phase === 'finishing') && (this.input.throttle || this.nitroActive) && (r.speed > 1 || this.nitroActive) && !this.inPit;
      setCarFlames(m, active, this.nitroActive, this.nitroActive ? 1 : 0.4);
      if (m.underglow) {
        m.underglow.visible = true;
        m.underglow.material.opacity = 0.32 + 0.08 * Math.sin(this.time * 5 + r.s * 0.03) + (this.nitroActive ? 0.2 : 0);
      }
    } else {
      const active = r.alive && !r.inPit && r.speed / (r.ai?.topSpeed || 68) > 0.42;
      setCarFlames(m, active, false, 0.32);
    }
  }

  // ------------------------------------------------------------------ Camera
  _camShake(amount) {
    this.shake = Math.max(this.shake, amount);
  }

  _resetCamera() {
    const p = this.player;
    const f = this.track.frameAt(p.s);
    const back = 10.6;
    this.camera.position.copy(f.pos).addScaledVector(f.right, p.d * 0.7).addScaledVector(f.tangent, -back).addScaledVector(f.up, 4.25);
    const ahead = this.track.frameAt(p.s + 10);
    this.camLook.copy(ahead.pos).addScaledVector(ahead.right, p.d * 0.85).addScaledVector(ahead.up, 1.55);
    this.camUp.copy(f.up);
    this.camera.up.copy(this.camUp).normalize();
    this.camera.lookAt(this.camLook);
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();
    this.camInit = true;
  }

  camShake(amount) {
    this._camShake(amount);
  }

  _updateCamera(dt) {
    const cam = this.camera;
    const tr = this.track;
    const p = this.player;
    // Wreck orbit camera.
    if (!p.alive || this.phase === 'wrecked') {
      this.wreckCamAngle = (this.wreckCamAngle || 0) + dt * 0.42;
      const center = this.wreckLookPos || p.carModel.group.position;
      const r = 11.5;
      cam.position.set(center.x + Math.cos(this.wreckCamAngle) * r, center.y + 5.2, center.z + Math.sin(this.wreckCamAngle) * r);
      cam.up.set(0, 1, 0);
      cam.lookAt(center.x, center.y + 0.4, center.z);
      cam.fov += (58 - cam.fov) * Math.min(1, dt * 3);
      cam.updateProjectionMatrix();
      this.shake = Math.max(0, this.shake - dt * 2.4);
      return;
    }
    const f = tr.frameAt(p.s);
    const speedRatio = clamp(p.speed / this.stats.topSpeed, 0, 1.4);
    let targetFov;
    if (this.cameraMode === 'cockpit') {
      cam.position.copy(f.pos).addScaledVector(f.right, p.d).addScaledVector(f.up, 1.34).addScaledVector(f.tangent, 0.32);
      cam.up.copy(f.up);
      const ahead = tr.frameAt(p.s + 17 + speedRatio * 5);
      this.camLook.copy(ahead.pos).addScaledVector(ahead.right, p.d * 0.82).addScaledVector(ahead.up, 1.22);
      cam.lookAt(this.camLook);
      targetFov = 73 + speedRatio * 8 + (this.nitroActive ? 6 : 0) - (this.inPit ? 4 : 0);
    } else {
      const back = 10.5 + speedRatio * 1.7;
      const height = 4.2 + speedRatio * 0.4;
      const desired = _tmpV.copy(f.pos).addScaledVector(f.right, p.d * 0.72).addScaledVector(f.tangent, -back).addScaledVector(f.up, height);
      const ahead = tr.frameAt(p.s + 10 + speedRatio * 7);
      const look = _tmpV2.copy(ahead.pos).addScaledVector(ahead.right, p.d * 0.86).addScaledVector(ahead.up, 1.55);
      // Follow the track frame directly. Lerping toward a fast-moving target leaves the camera
      // many units behind at speed, which puts rivals between the lens and the player's car.
      cam.position.copy(desired);
      this.camLook.copy(look);
      this.camUp.copy(f.up);
      this.camInit = true;
      cam.up.copy(this.camUp);
      cam.lookAt(this.camLook);
      targetFov = 66 + speedRatio * 11 + (this.nitroActive ? 7 : 0) - (this.inPit ? 5 : 0);
    }
    // Rumble + impact shake.
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const rumble = Math.sin(this.time * 58) * 0.012 * speedRatio + (this.nitroActive ? Math.sin(this.time * 71) * 0.02 : 0);
    const shakeAmt = this.shake * 0.34;
    if (rumble || shakeAmt > 0.001) {
      cam.position.x += (Math.random() - 0.5) * shakeAmt + rumble;
      cam.position.y += (Math.random() - 0.5) * shakeAmt + rumble * 0.7;
      cam.position.z += (Math.random() - 0.5) * shakeAmt;
    }
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 4.5);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ HUD
  _projectReticle() {
    const el = this.el;
    if (!el.reticle) return;
    const t = this.lockTarget;
    if (!t || !t.alive || this.phase !== 'racing' || !this.player.alive) {
      el.reticle.classList.remove('show');
      return;
    }
    const p = this.player;
    const wp = this._entityPoint(t, 1.05);
    const v = _tmpV.copy(wp).project(this.camera);
    if (v.z > 1 || v.z < -1) {
      el.reticle.classList.remove('show');
      return;
    }
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    el.reticle.style.left = `${x.toFixed(1)}px`;
    el.reticle.style.top = `${y.toFixed(1)}px`;
    el.reticle.classList.add('show', 'locked');
    el.reticle.classList.toggle('champion', Boolean(t.isChampion));
    el.reticle.classList.toggle('drone', Boolean(t.isDrone));
    if (el.lockLabel) el.lockLabel.textContent = t.isDrone ? 'DRONE' : `${t.driver.name}${t.isChampion ? ' ★' : ''}`;
    if (el.lockDist) {
      const dist = t.isDrone ? this._trackGap(p.s, t.s) : t.s - p.s;
      el.lockDist.textContent = `${Math.max(0, Math.round(dist))}M`;
    }
  }

  _updateHudFast(dt) {
    const el = this.el;
    if (!el) return;
    const p = this.player;
    const speedKmh = Math.round(p.speed * 4.22);
    const speedRatio = clamp(p.speed / this.stats.topSpeed, 0, 1.3);
    if (el.speed) el.speed.textContent = String(speedKmh).padStart(3, '0');
    if (el.speedFill) el.speedFill.style.width = `${Math.min(100, Math.round(speedRatio * 100))}%`;
    if (el.gear) {
      let gear = 'N';
      if (this.inPit) gear = 'PIT';
      else if (this.nitroActive) gear = 'N2O';
      else if (p.speed > 1) {
        gear = speedRatio < 0.26 ? '1' : speedRatio < 0.48 ? '2' : speedRatio < 0.7 ? '3' : speedRatio < 0.9 ? '4' : '5';
      }
      el.gear.textContent = gear;
    }
    const nitroPct = clamp(this.nitro / this.nitroMax, 0, 1);
    if (el.nitroFill) el.nitroFill.style.width = `${Math.round(nitroPct * 100)}%`;
    if (el.nitroPct) el.nitroPct.textContent = `${Math.round(nitroPct * 100)}%`;
    el.nitroFill?.parentElement?.classList.toggle('low', nitroPct < 0.25);
    if (el.speedCluster) {
      el.speedCluster.classList.toggle('locked', Boolean(this.lockTarget));
      el.speedCluster.classList.toggle('nitro', this.nitroActive);
      el.speedCluster.classList.toggle('pitting', this.inPit);
    }
    if (el.hud) {
      el.hud.classList.toggle('nitro-on', this.nitroActive);
      el.hud.classList.toggle('cockpit', this.cameraMode === 'cockpit');
    }
    if (el.cockpitWheel) {
      el.cockpitWheel.style.transform = `rotate(${(this.steerInput * 62).toFixed(1)}deg)`;
    }
    this._projectReticle();

    // Directional hit flashes & damage vignette.
    for (const dir of ['front', 'rear', 'left', 'right']) {
      const node = el.dmgDirs[dir];
      if (node) node.style.opacity = Math.min(1, this.damageFlash[dir]).toFixed(2);
    }
    if (el.vignette) {
      const z = p.armor.zones;
      const lowest = Math.min(z.front, z.rear, z.left, z.right) / p.armor.max;
      const base = p.alive ? clamp((0.34 - lowest) / 0.34, 0, 1) * 0.45 : 0.4;
      el.vignette.style.opacity = clamp(base + this.vignetteFlash, 0, 0.92).toFixed(2);
    }
    el.hud?.classList.toggle('critical-hull', p.alive && Math.min(p.armor.zones.front, p.armor.zones.rear, p.armor.zones.left, p.armor.zones.right) / p.armor.max <= 0.3);

    // Pit overlay bars.
    if (el.pitOverlay) {
      const active = this.inPit && p.alive && this.phase === 'racing';
      el.pitOverlay.classList.toggle('active', active);
      if (active) {
        if (el.pitRepairFill) el.pitRepairFill.style.width = `${Math.round(this.pitRepair * 100)}%`;
        if (el.pitAmmoFill) el.pitAmmoFill.style.width = `${Math.round(this.pitAmmo * 100)}%`;
        if (el.pitRepairPct) el.pitRepairPct.textContent = `${Math.round(this.pitRepair * 100)}%`;
        if (el.pitAmmoPct) el.pitAmmoPct.textContent = `${Math.round(this.pitAmmo * 100)}%`;
        if (el.pitTitle) {
          if (this.pitRepair >= 1 && this.pitAmmo >= 1) el.pitTitle.textContent = 'SERVICE COMPLETE — HOLD THROTTLE TO EXIT';
          else el.pitTitle.textContent = 'PIT SERVICE · LIFT OFF TO FINISH · HOLD THROTTLE TO EXIT FAST';
        }
      }
    }
    if (el.controlsHint) {
      const show = this.phase === 'racing' && this.raceTime < 14 && !this.inPit && window.innerWidth > 900;
      el.controlsHint.classList.toggle('show', show);
    }
  }

  _updateHudSlow() {
    const el = this.el;
    if (!el || !this.player) return;
    const p = this.player;
    const tr = this.track;
    if (el.pos) el.pos.textContent = String(p.position);
    if (el.posSuffix) el.posSuffix.textContent = ordinalSuffix(p.position);
    if (el.lap) {
      let lapTxt = `${Math.min(this.laps, p.completedLaps + 1)}/${this.laps}`;
      if (p.finished) lapTxt = 'FIN';
      else if (!p.alive) lapTxt = 'OUT';
      el.lap.textContent = lapTxt;
    }
    if (el.time) {
      const t = p.finished ? p.finishTime : (this.phase === 'wrecked' && this.hudFreezeTime != null ? this.hudFreezeTime : this.raceTime);
      el.time.textContent = formatTime(t);
    }
    if (el.best) el.best.textContent = formatTime(this.bestLap);

    // Minimap dots.
    if (this.minimapDots) {
      const map = tr.minimap;
      const N = tr.sampleCount;
      const dotPos = (entity, dot) => {
        if (!dot) return;
        const smp = tr.samples[((Math.floor(((entity.s / tr.length) % 1 + 1) % 1 * N)) % N + N) % N];
        dot.setAttribute('cx', map.mapX(smp.pos.x).toFixed(1));
        dot.setAttribute('cy', map.mapY(smp.pos.z).toFixed(1));
        dot.classList.toggle('out', !entity.alive);
      };
      for (const r of this.racers) dotPos(r, this.minimapDots.get(r.isPlayer ? 'player' : r.driver.id));
      for (const d of this.drones) dotPos(d, this.minimapDots.get(d.id));
    }

    // Standings.
    if (this.el.standings && this.order) {
      const order = this.order;
      order.forEach((r, i) => {
        const row = this.racerRows.get(r);
        if (!row) return;
        if (this.el.standings.children[i] !== row.row) this.el.standings.insertBefore(row.row, this.el.standings.children[i] || null);
        row.pos.textContent = String(i + 1);
        row.row.classList.toggle('me', r.isPlayer);
        row.row.classList.toggle('out', !r.alive);
        row.row.classList.toggle('champ', r.isChampion);
        let status;
        if (!r.alive) status = 'WRECKED';
        else if (r.finished) status = 'FINISH';
        else if (r.inPit) status = 'PIT';
        else if (i === 0) status = 'LEADER';
        else {
          const ahead = order[i - 1];
          const gap = Math.max(0, ahead.s - r.s);
          status = `+${Math.round(gap)}m`;
        }
        row.status.textContent = status;
      });
    }

    // Armor zones.
    const zones = p.armor.zones;
    for (const z of ['front', 'rear', 'left', 'right']) {
      const zEl = el.armorZones[z];
      if (!zEl) continue;
      const pct = p.alive ? clamp((zones[z] / p.armor.max) * 100, 0, 100) : 0;
      zEl.root.style.setProperty('--pct', pct.toFixed(0));
      zEl.root.classList.remove('ok', 'warn', 'crit', 'dead');
      zEl.root.classList.add(zoneClass(pct));
      if (zEl.val) zEl.val.textContent = String(Math.ceil(pct));
    }
    if (el.armorTotal) {
      const avg = p.alive ? ((zones.front + zones.rear + zones.left + zones.right) / (4 * p.armor.max)) * 100 : 0;
      el.armorTotal.textContent = `${Math.round(avg)}%`;
    }

    // Weapons.
    if (el.weaponSlots) {
      el.weaponSlots.forEach((slot, i) => {
        const wId = WEAPON_DEFS[i].id;
        if (slot.ammo) slot.ammo.textContent = String(Math.ceil(this.ammo[wId]));
        slot.el.classList.toggle('selected', i === this.selectedWeapon);
        slot.el.classList.toggle('empty', this.ammo[wId] <= 0);
      });
    }

    // Surface warning & pit hint.
    if (el.surface) {
      let showSurface = false;
      if (p.alive && this.phase !== 'countdown' && !p.finished) {
        const t = ((p.s / tr.length) % 1 + 1) % 1;
        const type = tr.surfaceAt(t);
        if (type !== 'asphalt') {
          const s = SURFACES[type];
          el.surface.textContent = `SURFACE // ${s.label} — ${s.desc.toUpperCase()}`;
          el.surface.dataset.surface = type;
          showSurface = true;
        }
      }
      el.surface.classList.toggle('show', showSurface);
    }
    if (el.pitHint) {
      const t = ((p.s / tr.length) % 1 + 1) % 1;
      const show = this.phase === 'racing' && p.alive && !this.inPit && t > tr.pitStart - 0.058 && t < tr.pitStart + 0.004;
      el.pitHint.classList.toggle('show', show);
    }
  }

  // ------------------------------------------------------------------ Cleanup
  dispose() {
    window.removeEventListener('keydown', this._boundKeyDown);
    window.removeEventListener('keyup', this._boundKeyUp);
    window.removeEventListener('blur', this._boundBlur);
    for (const [elm, fn] of this._weaponClicks) elm.removeEventListener('click', fn);
    this._weaponClicks = [];
    this.audio?.stopEngine();
    for (const m of this.missiles) {
      this.scene.remove(m.mesh);
      m.mesh.userData.glowMat?.dispose();
    }
    for (const m of this.mines) this.scene.remove(m.mesh);
    for (const g of this._missilePool) { this.scene.remove(g); g.userData.glowMat?.dispose(); }
    for (const g of this._minePool) this.scene.remove(g);
    this.missilePool = [];
    this.minePool = [];
    this.impostorAtlas?.dispose();
    this.impostorAtlas = null;
    this.missiles = [];
    this.mines = [];
    for (const r of this.racers || []) {
      this.scene.remove(r.carModel.group);
      disposeModelGroup(r.carModel.group);
    }
    for (const d of this.drones || []) {
      this.scene.remove(d.model.group);
      disposeModelGroup(d.model.group);
    }
    this.racers = [];
    this.aiRacers = [];
    this.drones = [];
    this.effects?.dispose();
    this._disposeProjectileArt();
    this.world?.dispose();
    const el = this.el || {};
    el.reticle?.classList.remove('show');
    el.pitOverlay?.classList.remove('active');
    el.hud?.classList.remove('cockpit', 'nitro-on', 'wrecked', 'critical-hull', 'racing');
    el.root?.classList.remove('racing');
    if (el.vignette) el.vignette.style.opacity = '0';
    if (el.surface) el.surface.classList.remove('show');
    if (el.controlsHint) el.controlsHint.classList.remove('show');
    if (el.pitHint) el.pitHint.classList.remove('show');
    if (el.banner) el.banner.classList.remove('show');
    if (el.ticker) el.ticker.classList.remove('show');
    document.querySelectorAll('.dmg-dir').forEach((node) => { node.style.opacity = '0'; });
  }
}
