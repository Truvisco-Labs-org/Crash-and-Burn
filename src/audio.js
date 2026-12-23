// Fully synthesized Web Audio: an original rock and heavy metal soundtrack
// (see src/soundtrack.js, src/songs.js and src/songs-metal.js), engine,
// weapons, UI feedback and explosions. No audio files are required.

import { RockBand } from './soundtrack.js';

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.musicOn = true;
    this.sfxOn = true;
    this.musicIntensity = 0;
    this.trackId = 'title';
    this.band = null;
    this.step = 0;
    this.nextNoteTime = 0;
    this.musicTimer = null;
    this.engine = null;
    this.lastEngineUpdate = 0;
    this.lastGun = 0;
  }

  init() {
    if (this.ctx) {
      this.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.82;
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -15;
      this.compressor.knee.value = 22;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.2;
      this.master.connect(this.compressor);
      this.compressor.connect(ctx.destination);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? this._musicLevel() : 0;
      this.musicBus.connect(this.master);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? 0.75 : 0;
      this.sfxBus.connect(this.master);

      // Noise buffer (drums, weapons, explosions).
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      // The rock and heavy metal band: guitars, bass, drums, piano and organ.
      this.band = new RockBand(ctx, this.musicBus, this.noiseBuf);
      this.band.setSong(this.trackId);

      this.initEngine();
      this.ready = true;
      this.nextNoteTime = ctx.currentTime + 0.08;
      this.musicTimer = setInterval(() => this.scheduler(), 45);
      this.resume();
    } catch (e) {
      console.warn('Audio init failed', e);
      this.ctx = null;
    }
  }

  resume() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _musicLevel() {
    return 0.5 * (0.55 + this.musicIntensity * 0.45);
  }

  setSettings({ music, sfx }) {
    if (typeof music === 'boolean') this.musicOn = music;
    if (typeof sfx === 'boolean') this.sfxOn = sfx;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(this.musicOn ? this._musicLevel() : 0, now, 0.08);
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? 0.75 : 0, now, 0.05);
  }

  setMusicIntensity(v) {
    this.musicIntensity = v;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(this.musicOn ? this._musicLevel() : 0, this.ctx.currentTime, 0.2);
  }

  // Switch the soundtrack: 'title' or a circuit id (see src/songs.js).
  setMusicTrack(id) {
    const track = id || 'title';
    if (this.trackId === track && this.band && this.band.song) return;
    this.trackId = track;
    if (!this.ctx || !this.band) return;
    let changed = false;
    try {
      changed = this.band.setSong(track);
    } catch (e) {
      // A broken song book entry must never stop a race from starting.
      console.warn(`Soundtrack "${track}" failed to load`, e);
      try { changed = !this.band.song && this.band.setSong('title'); } catch (e2) { console.warn('Title song failed to load', e2); }
    }
    if (!changed) return;
    const now = this.ctx.currentTime;
    this.step = 0;
    this.nextNoteTime = now + (this.ctx.state === 'running' ? 0.2 : 0.08);
  }

  // ------------------------------------------------------------------ Music
  scheduler() {
    const ctx = this.ctx;
    if (!ctx || !this.ready || !this.band) return;
    if (ctx.state !== 'running') {
      this.nextNoteTime = ctx.currentTime + 0.06;
      return;
    }
    // After a background tab or a hitch, skip ahead instead of bursting notes.
    if (this.nextNoteTime < ctx.currentTime - 0.25) this.nextNoteTime = ctx.currentTime + 0.05;
    while (this.nextNoteTime < ctx.currentTime + 0.16) {
      if (this.musicOn) this.band.scheduleStep(this.step, this.nextNoteTime);
      this.nextNoteTime += this.band.stepDur;
      this.step = (this.step + 1) % this.band.loopSteps;
    }
  }

  // ------------------------------------------------------------------ Engine
  initEngine() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain);
    gain.connect(this.sfxBus);

    const make = (type, gainVal, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type; o.detune.value = detune;
      const g = ctx.createGain(); g.gain.value = gainVal;
      o.connect(g); g.connect(filter);
      o.start();
      return o;
    };
    const osc1 = make('sawtooth', 0.34);
    const osc2 = make('square', 0.2, -8);
    const osc3 = make('sawtooth', 0.14, 14);

    // Road / tire noise layer.
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuf; noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass'; noiseFilter.frequency.value = 650; noiseFilter.Q.value = 0.8;
    const noiseGain = ctx.createGain(); noiseGain.gain.value = 0;
    noise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(this.sfxBus);
    noise.start();

    this.engine = { osc1, osc2, osc3, filter, gain, noise, noiseFilter, noiseGain };
  }

  updateEngine(active, speedRatio = 0, throttle = 0, nitro = false, inPit = false, offset = 0) {
    if (!this.ctx || !this.engine) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (now - this.lastEngineUpdate < 0.04 && active) return;
    this.lastEngineUpdate = now;
    const e = this.engine;
    if (!active) {
      e.gain.gain.setTargetAtTime(0, now, 0.08);
      e.noiseGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const sr = Math.max(0, Math.min(1.25, speedRatio));
    const base = 52 + sr * 116 + (nitro ? 22 : 0) + (throttle ? 7 : 0) - (inPit ? 16 : 0) + (offset % 5);
    e.osc1.frequency.setTargetAtTime(base, now, 0.045);
    e.osc2.frequency.setTargetAtTime(base * 0.5, now, 0.045);
    e.osc3.frequency.setTargetAtTime(base * 1.505, now, 0.045);
    e.filter.frequency.setTargetAtTime(340 + sr * 1100 + (throttle ? 260 : 0) + (nitro ? 650 : 0), now, 0.06);
    const targetGain = (this.sfxOn ? 1 : 0) * (0.085 + sr * 0.075 + (throttle ? 0.055 : 0) + (nitro ? 0.045 : 0));
    e.gain.gain.setTargetAtTime(targetGain, now, 0.06);
    e.noiseGain.gain.setTargetAtTime((this.sfxOn ? 1 : 0) * (0.008 + sr * 0.024 + (nitro ? 0.02 : 0)), now, 0.08);
    e.noiseFilter.frequency.setTargetAtTime(480 + sr * 720, now, 0.08);
  }

  stopEngine() {
    if (!this.ctx || !this.engine) return;
    const now = this.ctx.currentTime;
    this.engine.gain.gain.setTargetAtTime(0, now, 0.06);
    this.engine.noiseGain.gain.setTargetAtTime(0, now, 0.06);
  }

  // ------------------------------------------------------------------ SFX helpers
  tone(type, f0, f1, dur, vol, opts = {}) {
    if (!this.ctx || !this.sfxOn) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (opts.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (opts.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filter; f.frequency.value = opts.filterFreq || 1000; f.Q.value = opts.q || 0.8;
      node.connect(f); node = f;
    }
    node.connect(g); g.connect(this.sfxBus);
    osc.start(t); osc.stop(t + dur + 0.03);
  }

  noise(dur, vol, opts = {}) {
    if (!this.ctx || !this.sfxOn) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = opts.type || 'lowpass';
    f.frequency.setValueAtTime(opts.f0 || 1200, t);
    if (opts.f1) f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.f1), t + dur);
    f.Q.value = opts.q || 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (opts.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t, Math.random()); src.stop(t + dur + 0.03);
  }

  // ------------------------------------------------------------------ SFX API
  uiClick() { this.tone('square', 760, 560, 0.055, 0.06); }
  uiHover() { this.tone('sine', 920, 820, 0.035, 0.025); }
  uiConfirm() {
    this.tone('square', 520, 520, 0.075, 0.075);
    this.tone('square', 780, 780, 0.11, 0.075, { delay: 0.07 });
  }
  uiBack() { this.tone('square', 430, 300, 0.09, 0.06); }
  error() { this.tone('sawtooth', 190, 130, 0.18, 0.08, { filter: 'lowpass', filterFreq: 600 }); }

  countdownBeep(final = false) {
    this.tone('square', final ? 880 : 470, final ? 880 : 470, final ? 0.5 : 0.16, final ? 0.12 : 0.1);
    this.tone('sine', final ? 1320 : 705, final ? 1320 : 705, final ? 0.55 : 0.16, final ? 0.07 : 0.06);
  }

  gun() {
    const now = this.ctx ? this.ctx.currentTime : 0;
    if (now - this.lastGun < 0.045) return;
    this.lastGun = now;
    this.noise(0.06, 0.1, { type: 'bandpass', f0: 1700, f1: 700, q: 0.9 });
    this.tone('square', 150, 70, 0.055, 0.06);
  }

  laser() {
    this.tone('sawtooth', 1500, 260, 0.19, 0.1, { filter: 'bandpass', filterFreq: 1400, q: 1.8 });
    this.noise(0.16, 0.06, { type: 'highpass', f0: 2400 });
  }

  missile() {
    this.noise(0.55, 0.16, { type: 'bandpass', f0: 420, f1: 1900, q: 0.8, attack: 0.03 });
    this.tone('sawtooth', 190, 85, 0.5, 0.1, { filter: 'lowpass', filterFreq: 800 });
  }

  mineDrop() {
    this.tone('square', 620, 420, 0.09, 0.07);
    this.tone('sine', 120, 60, 0.14, 0.1, { delay: 0.04 });
  }

  hitMarker() {
    this.tone('square', 1750, 1350, 0.035, 0.045);
  }

  damage() {
    this.tone('sawtooth', 105, 70, 0.16, 0.12, { filter: 'lowpass', filterFreq: 500 });
    this.noise(0.12, 0.09, { type: 'bandpass', f0: 520, q: 0.7 });
  }

  explosion(scale = 1) {
    const s = Math.min(1.5, Math.max(0.5, scale));
    this.noise(0.7, 0.34 * s, { type: 'lowpass', f0: 1600, f1: 90, q: 0.6, attack: 0.002 });
    this.tone('sine', 95, 28, 0.6, 0.32 * s);
    this.noise(0.25, 0.16 * s, { type: 'bandpass', f0: 2600, f1: 900, q: 1.2 });
  }

  nitro() {
    this.noise(0.6, 0.15, { type: 'bandpass', f0: 500, f1: 3600, q: 1.2, attack: 0.05 });
    this.tone('sawtooth', 95, 280, 0.5, 0.09, { filter: 'lowpass', filterFreq: 900 });
  }

  pitEnter() {
    this.tone('triangle', 520, 420, 0.12, 0.07);
    this.tone('triangle', 640, 520, 0.12, 0.07, { delay: 0.1 });
  }

  pitComplete() {
    this.tone('triangle', 880, 880, 0.14, 0.08);
    this.tone('triangle', 1320, 1320, 0.24, 0.08, { delay: 0.1 });
  }

  lapChime() {
    [660, 880, 1320].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.075, { delay: i * 0.095 }));
  }

  recordFanfare() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone('square', f, f, 0.18, 0.06, { delay: i * 0.09 }));
    this.tone('sawtooth', 523, 523, 0.6, 0.045, { delay: 0.45, filter: 'lowpass', filterFreq: 1800 });
  }

  purchase() {
    this.tone('triangle', 1180, 1180, 0.11, 0.08);
    this.tone('triangle', 1570, 1570, 0.11, 0.08, { delay: 0.07 });
    this.tone('triangle', 2090, 2090, 0.24, 0.08, { delay: 0.14 });
    this.noise(0.12, 0.06, { type: 'highpass', f0: 4200 });
  }

  finish(win = true) {
    if (win) {
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => {
        this.tone('square', f, f, i === 5 ? 0.5 : 0.16, 0.07, { delay: i * 0.11 });
      });
    } else {
      [392, 349, 294, 220].forEach((f, i) => this.tone('sawtooth', f, f * 0.97, 0.3, 0.07, { delay: i * 0.16, filter: 'lowpass', filterFreq: 1000 }));
    }
  }
}
