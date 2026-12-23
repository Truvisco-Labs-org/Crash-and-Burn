// Rock and heavy metal band synthesized live with the Web Audio API.
// No audio files: distorted guitars, a clean rockabilly guitar with slapback
// echo, bass, a full drum kit, honky-tonk piano and a rock organ are built
// from oscillators, noise, waveshapers and generated speaker/room impulse
// responses. The heavy metal songs add a tight palm-muted power-chord chug
// and a tight double-kick drum hit. The songs live in src/songs.js.

import { SONGS } from './songs.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const QUAL = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
};

const DRUM_KEYS = ['kick', 'snare', 'hat', 'ride', 'crash', 'clap', 'tom'];

// Token alphabets the compiler accepts for each part.
const TOKENS = {
  gtr: /^[OSMDPosmdp.]$/,
  gtrClean: /^[CSRcsr.]$/,
  bass: /^[rtfseoRTFSEO.]$/,
  piano: /^[rtfseoRTFSEO.]$/,
  organ: /^[C.]$/,
  drums: {
    kick: /^[XxgtT.]$/, snare: /^[Xxg.]$/, hat: /^[Xxo.]$/, ride: /^[Xx.]$/,
    crash: /^[Xx.]$/, clap: /^[Xx.]$/, tom: /^[hml.]$/,
  },
};

// Parse a chord symbol like "D", "D7", "Em", "Bb", "F#m", "A5".
// The guitar root sits in E2..D#3 so power chords stay in the guitar's range.
export function parseChord(sym) {
  const m = /^([A-G][#b]?)(.*)$/.exec(sym);
  if (!m || !(m[1] in PC) || !(m[2] in QUAL)) throw new Error(`Unknown chord "${sym}"`);
  const pc = PC[m[1]];
  const intervals = QUAL[m[2]];
  const root = 40 + ((pc - 4 + 12) % 12);
  return {
    sym, root, intervals,
    third: intervals.includes(3) ? 3 : 4,
    notes: intervals.map((i) => root + i),
  };
}

// Chord-relative bass / piano note offsets.
function chordOffset(token, ch) {
  switch (token) {
    case 'r': return 0;
    case 't': return ch.third;
    case 'f': return 7;
    case 's': return 9;
    case 'e': return 10;
    case 'o': return 12;
    default: return null;
  }
}

// Turn a song into a flat list of events, one array per sixteenth-note step.
// Every pattern is validated here: a wrong pattern length, an unknown token,
// a bad chord name or a note without a duration throws a clear error naming
// the song, part and bar.
export function compileSong(song) {
  const steps = [];
  const push = (i, ev) => { (steps[i] || (steps[i] = [])).push(ev); };
  const pat = (p, b, label) => {
    if (p == null) return '';
    const s = Array.isArray(p) ? p[b % p.length] : p;
    if (typeof s !== 'string' || s.length !== 16) throw new Error(`${song.id}: ${label} bar ${b} must have 16 steps, got "${s}"`);
    return s;
  };
  const check = (p, re, label, b) => {
    for (const ch of p) if (!re.test(ch)) throw new Error(`${song.id}: ${label} bar ${b} has unknown token "${ch}": "${p}"`);
  };
  const chord = (sym, b) => {
    try { return parseChord(sym); } catch (e) { throw new Error(`${song.id}: bar ${b}: ${e.message}`); }
  };
  let cursor = 0;
  for (const sec of song.sections) {
    const base = cursor;
    const bars = sec.chords.length;
    const secLen = bars * 16;
    for (let b = 0; b < bars; b++) {
      const list = sec.chords[b].trim().split(/\s+/).map((sym) => chord(sym, b));
      const chordAt = (st) => list[Math.min(list.length - 1, Math.floor((st * list.length) / 16))];
      const g = base + b * 16;
      const gtr = pat(sec.gtr, b, 'gtr');
      const bassP = pat(sec.bass, b, 'bass');
      const pianoP = pat(sec.piano, b, 'piano');
      const organP = pat(sec.organ, b, 'organ');
      check(gtr, song.clean ? TOKENS.gtrClean : TOKENS.gtr, 'gtr', b);
      check(bassP, TOKENS.bass, 'bass', b);
      check(pianoP, TOKENS.piano, 'piano', b);
      check(organP, TOKENS.organ, 'organ', b);
      // A part that a section does not use compiles to an empty pattern.
      for (let st = 0; st < gtr.length; st++) {
        if (gtr[st] !== '.') push(g + st, { k: 'gtr', ch: chordAt(st), tok: gtr[st] });
      }
      for (let st = 0; st < bassP.length; st++) {
        if (bassP[st] === '.') continue;
        let next = 0;
        for (let j = st + 1; j < 16; j++) if (bassP[j] !== '.') { next = j - st; break; }
        push(g + st, { k: 'bass', ch: chordAt(st), tok: bassP[st], gate: next || Math.min(8, 16 - st) });
      }
      for (let st = 0; st < pianoP.length; st++) {
        if (pianoP[st] !== '.') push(g + st, { k: 'piano', ch: chordAt(st), tok: pianoP[st] });
      }
      for (let st = 0; st < organP.length; st++) {
        if (organP[st] !== 'C') continue;
        let e = st + 1;
        while (e < 16 && organP[e] === '.') e++;
        push(g + st, { k: 'organ', ch: chordAt(st), durSteps: Math.max(1, e - st) });
      }
      for (const key of DRUM_KEYS) {
        const p = pat(sec.drums?.[key], b, `drum ${key}`);
        check(p, TOKENS.drums[key], `drum ${key}`, b);
        for (let st = 0; st < p.length; st++) {
          if (p[st] !== '.') push(g + st, { k: 'drum', drum: key, tok: p[st] });
        }
      }
    }
    for (const key of ['lick', 'lead', 'lead2']) {
      for (const [s, midi, dur, o] of sec[key] || []) {
        if (!Number.isInteger(s) || s < 0 || s >= secLen) throw new Error(`${song.id}: ${key} step ${s} is outside its section (0..${secLen - 1})`);
        if (!Number.isFinite(midi) || !(dur > 0)) throw new Error(`${song.id}: ${key} event at step ${s} needs a numeric midi note and a positive duration`);
        push(base + s, { k: key, midi, durSteps: dur, o: o || null });
      }
    }
    cursor += secLen;
  }
  return { steps, total: cursor };
}

// ------------------------------------------------------------------ Impulse responses

function makeNoiseBuffer(ctx, seconds = 2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// Short speaker-cabinet impulse: a dark, resonant burst that takes the fizz off
// the distortion and gives it a boxy guitar-amp colour.
function makeCabIR(ctx) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 0.05);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const aLp = 1 - Math.exp(-2 * Math.PI * 4000 / sr);
    const aHp = 1 - Math.exp(-2 * Math.PI * 120 / sr);
    let lp = 0, hp = 0;
    for (let i = 0; i < len; i++) {
      const n = Math.random() * 2 - 1;
      lp += aLp * (n - lp);
      hp += aHp * (lp - hp);
      const env = Math.pow(1 - i / len, 2.2) * (ch === 0 ? 1 : 0.93);
      d[i] = (lp - hp) * env + (i < 3 ? n * 0.4 : 0);
    }
  }
  return buf;
}

// Small, warm room for drums, organ and leads.
function makeRoomIR(ctx, seconds = 1.5, decay = 3.8) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const pre = Math.floor(sr * 0.01);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const aLp = 1 - Math.exp(-2 * Math.PI * 3000 / sr);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const n = Math.random() * 2 - 1;
      lp += aLp * (n - lp);
      const t = i / len;
      d[i] = i < pre ? 0 : lp * Math.pow(1 - (i - pre) / (len - pre), decay);
    }
  }
  return buf;
}

// ------------------------------------------------------------------ The band

export class RockBand {
  constructor(ctx, destination, noiseBuf = null) {
    this.ctx = ctx;
    this.noiseBuf = noiseBuf || makeNoiseBuffer(ctx, 2);
    this.curves = new Map();
    this.song = null;
    this.steps = [];
    this.loopSteps = 0;
    this.bpm = 120;
    this.stepDur = 0.125;

    // Glue compressor and output trim for the music bus.
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -17;
    this.comp.knee.value = 14;
    this.comp.ratio.value = 3.2;
    this.comp.attack.value = 0.007;
    this.comp.release.value = 0.17;
    this.makeup = ctx.createGain();
    this.makeup.gain.value = 1.15;
    this.fade = ctx.createGain();
    this.fade.gain.value = 1;
    this.comp.connect(this.makeup);
    this.makeup.connect(this.fade);
    this.fade.connect(destination);

    // Room reverb.
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = makeRoomIR(ctx, 1.5, 3.8);
    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.45;
    this.reverb.connect(this.reverbReturn);
    this.reverbReturn.connect(this.comp);

    // Slapback echo (rockabilly guitar and lead).
    this.echo = ctx.createDelay(1.0);
    this.echo.delayTime.value = 0.14;
    this.echoFb = ctx.createGain();
    this.echoFb.gain.value = 0.2;
    this.echoLp = ctx.createBiquadFilter();
    this.echoLp.type = 'lowpass';
    this.echoLp.frequency.value = 2400;
    this.echoReturn = ctx.createGain();
    this.echoReturn.gain.value = 0.5;
    this.echo.connect(this.echoLp);
    this.echoLp.connect(this.echoReturn);
    this.echoReturn.connect(this.comp);
    this.echoLp.connect(this.echoFb);
    this.echoFb.connect(this.echo);
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 1;
    this.echoSend.connect(this.echo);
    const cleanRev = ctx.createGain();
    cleanRev.gain.value = 0.1;
    cleanRev.connect(this.reverb);

    // Clean guitar bus (rockabilly rhythm, licks and riffs).
    this.cleanBus = ctx.createGain();
    this.cleanBus.gain.value = 1.3;
    this.cleanBus.connect(this.comp);
    this.cleanBus.connect(this.echoSend);
    this.cleanBus.connect(cleanRev);

    // Distorted guitars: pre-cab bus -> speaker cab IR -> compressor.
    this.cab = ctx.createConvolver();
    this.cab.buffer = makeCabIR(ctx);
    this.cabIn = ctx.createGain();
    this.cabOut = ctx.createGain();
    this.cabOut.gain.value = 2.8;
    this.cabIn.connect(this.cab);
    this.cab.connect(this.cabOut);
    this.cabOut.connect(this.comp);
    const cabRev = ctx.createGain();
    cabRev.gain.value = 0.07;
    this.cabOut.connect(cabRev);
    cabRev.connect(this.reverb);
  }

  curve(k) {
    const key = Math.round(k * 10) / 10;
    let c = this.curves.get(key);
    if (!c) {
      const n = 2048;
      c = new Float32Array(n);
      const norm = Math.tanh(key) || 1;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        // Slight asymmetry adds even harmonics, like an overdriven tube amp.
        c[i] = Math.max(-1, Math.min(1, Math.tanh(key * x + 0.07 * key * x * x) / norm));
      }
      this.curves.set(key, c);
    }
    return c;
  }

  setSong(id) {
    const song = SONGS[id] || SONGS.title;
    if (this.song === song) return false;
    const compiled = compileSong(song);
    this.song = song;
    this.bpm = song.bpm;
    this.stepDur = 60 / song.bpm / 4;
    this.echo.delayTime.value = Math.min(0.16, this.stepDur * 1.6);
    this.steps = compiled.steps;
    this.loopSteps = compiled.total;
    if (this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      this.fade.gain.cancelScheduledValues(now);
      this.fade.gain.setValueAtTime(this.fade.gain.value, now);
      this.fade.gain.linearRampToValueAtTime(0.0001, now + 0.035);
      this.fade.gain.setValueAtTime(0.0001, now + 0.12);
      this.fade.gain.linearRampToValueAtTime(1, now + 0.2);
    }
    return true;
  }

  // Schedule every event on a sixteenth-note step at absolute time t.
  scheduleStep(step, t) {
    const evs = this.steps[step];
    if (!evs) return;
    const sd = this.stepDur;
    // Swing pushes only the off-beat eighth (step 2 of each beat) later.
    const swing = this.song.swing && step % 4 === 2 ? this.song.swing * sd : 0;
    const tt = t + swing;
    const clean = Boolean(this.song.clean);
    for (const ev of evs) {
      switch (ev.k) {
        case 'gtr': this.playGtr(ev, tt, sd, clean); break;
        case 'bass': this.playBass(ev, tt, sd); break;
        case 'piano': this.playPiano(ev, tt, sd); break;
        case 'organ': this.playOrgan(ev, tt, sd); break;
        case 'drum': this.playDrum(ev, tt); break;
        case 'lick': {
          const o = ev.o || {};
          this.cleanNote(ev.midi, tt, ev.durSteps * sd * 0.9, { bend: o.bend || 0, vib: o.vib || 0 });
          break;
        }
        case 'lead': {
          const o = ev.o || {};
          this.leadNote(ev.midi, tt, ev.durSteps * sd * 0.93, { bend: o.bend || 0, vib: o.vib ?? 1 });
          break;
        }
        case 'lead2': {
          const o = ev.o || {};
          this.leadNote(ev.midi, tt, ev.durSteps * sd * 0.93, { bend: o.bend || 0, vib: o.vib ?? 1, pan: 0.36, vel: 0.78 });
          break;
        }
        default: break;
      }
    }
  }

  // ---------------------------------------------------------------- Rhythm guitar
  playGtr(ev, t, sd, clean) {
    const ch = ev.ch;
    const tok = ev.tok;
    const upper = tok.toUpperCase();
    const vel = tok === upper ? 1 : 0.78;
    if (clean) {
      if (upper === 'C') this.cleanStrum(ch, t, sd * 2.4, vel, false);
      else if (upper === 'S') this.cleanStrum(ch, t, sd * 1.15, vel, true);
      else if (upper === 'R') this.cleanNote(ch.root, t, sd * (tok === 'R' ? 1.5 : 0.9), { vel, pan: 0.26, drive: 0.7 });
      return;
    }
    switch (upper) {
      case 'O': {
        const dur = sd * 4.1;
        for (const [dir, pan, det] of [[-1, -0.62, -6], [1, 0.62, 6]]) {
          this.distVoice([ch.root, ch.root + 7, ch.root + 12], t + (dir > 0 ? sd * 0.014 : 0), dur, { vel, pan, det, drive: 1 });
        }
        break;
      }
      case 'S': {
        const dur = sd * 1.7;
        for (const [dir, pan, det] of [[-1, -0.6, -6], [1, 0.6, 6]]) {
          this.distVoice([ch.root, ch.root + 7, ch.root + 12], t + (dir > 0 ? sd * 0.012 : 0), dur, { vel, pan, det, drive: 1.05 });
        }
        break;
      }
      case 'M':
        this.distVoice([ch.root, ch.root + 7], t, sd * 1.2, { vel, pan: 0.08, det: -2, mute: true, drive: 1 });
        break;
      case 'D':
        this.distVoice([ch.root], t, sd * 1.2, { vel, pan: -0.08, det: 2, mute: true, drive: 1.1 });
        break;
      case 'P':
        // Tight palm-muted metal chug: power chord, heavy gain, short gate.
        this.distVoice([ch.root, ch.root + 7, ch.root + 12], t, sd * 1.15, { vel, pan: 0.05, det: -2, mute: true, drive: 1.25, tight: true });
        break;
      default: break;
    }
  }

  distVoice(notes, t, dur, { vel = 1, pan = 0, det = 0, mute = false, drive = 1, tight = false } = {}) {
    const ctx = this.ctx;
    const pre = ctx.createGain();
    pre.gain.value = (tight ? 2.0 : mute ? 1.7 : 2.3) * drive;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.curve(tight ? 15 : mute ? 10 : 17);
    shaper.oversample = '2x';
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = tight ? 95 : 85;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking'; body.frequency.value = 190; body.Q.value = 0.8; body.gain.value = tight ? 3 : mute ? 1 : 3;
    const bite = ctx.createBiquadFilter();
    bite.type = 'peaking'; bite.frequency.value = 2100; bite.Q.value = 0.9; bite.gain.value = tight ? 5 : mute ? 3 : 6;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(tight ? 1500 : mute ? 1700 : 5800, t);
    lp.frequency.exponentialRampToValueAtTime(tight ? 800 : mute ? 950 : 3600, t + Math.min(dur, 0.3));
    const env = ctx.createGain();
    const pn = ctx.createStereoPanner();
    pn.pan.value = pan;
    const peak = (mute ? 0.22 : 0.17) * vel;
    env.gain.setValueAtTime(0.0001, t);
    if (mute) {
      env.gain.linearRampToValueAtTime(peak, t + 0.004);
      env.gain.exponentialRampToValueAtTime(peak * (tight ? 0.22 : 0.3), t + Math.min(tight ? 0.045 : 0.06, dur * 0.6));
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    } else {
      env.gain.linearRampToValueAtTime(peak, t + 0.007);
      env.gain.setValueAtTime(peak * 0.95, t + dur * 0.7);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    const stopAt = t + dur + 0.05;
    for (const midi of notes) {
      const f = mtof(midi);
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f; o1.detune.value = det;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = f; o2.detune.value = det + 7;
      const g2 = ctx.createGain(); g2.gain.value = 0.5;
      o1.connect(pre); o2.connect(g2); g2.connect(pre);
      o1.start(t); o2.start(t); o1.stop(stopAt); o2.stop(stopAt);
    }
    pre.connect(shaper); shaper.connect(hp); hp.connect(body); body.connect(bite); bite.connect(lp); lp.connect(env); env.connect(pn); pn.connect(this.cabIn);
  }

  // ---------------------------------------------------------------- Clean / rockabilly guitar
  cleanStrum(ch, t, dur, vel = 1, short = false) {
    const notes = short ? ch.notes : ch.notes.concat([ch.root + 12]);
    notes.forEach((m, i) => this.cleanNote(m, t + i * 0.011, dur, { vel: vel * (short ? 0.95 : 1), pan: 0.24, drive: 0.85 }));
  }

  cleanNote(midi, t, dur, { vel = 1, pan = 0.2, drive = 1.15, bend = 0, vib = 0 } = {}) {
    const ctx = this.ctx;
    const f = mtof(midi);
    const pre = ctx.createGain(); pre.gain.value = 1.0;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.curve(1.6 + drive * 1.5);
    shaper.oversample = '2x';
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(Math.min(6500, f * 8 + 1500), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(520, f * 2.1), t + Math.min(Math.max(dur, 0.08), 0.28));
    const env = ctx.createGain();
    const pn = ctx.createStereoPanner(); pn.pan.value = pan;
    const peak = 0.24 * vel;
    const len = Math.max(0.08, dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.004);
    env.gain.exponentialRampToValueAtTime(peak * 0.32, t + Math.max(0.05, len * 0.35));
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const startF = bend ? f * Math.pow(2, bend / 12) : f;
    const stopAt = t + len + 0.06;
    let lfo = null, lg = null;
    if (vib) {
      lfo = ctx.createOscillator(); lfo.frequency.value = 5.8;
      lg = ctx.createGain();
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(9, t + Math.min(0.28, len * 0.5));
      lfo.connect(lg); lfo.start(t); lfo.stop(stopAt);
    }
    for (const [type, g, det] of [['sawtooth', 0.7, 0], ['triangle', 0.8, 5]]) {
      const o = ctx.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(startF, t);
      if (bend) o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.1, len * 0.4));
      o.detune.value = det + (Math.random() * 4 - 2);
      const og = ctx.createGain(); og.gain.value = g;
      if (lfo) lg.connect(o.detune);
      o.connect(og); og.connect(pre); o.start(t); o.stop(stopAt);
    }
    pre.connect(shaper); shaper.connect(lp); lp.connect(env); env.connect(pn); pn.connect(this.cleanBus);
  }

  // ---------------------------------------------------------------- Lead guitar
  leadNote(midi, t, dur, { vel = 1, pan = -0.14, bend = 0, vib = 1 } = {}) {
    const ctx = this.ctx;
    const f = mtof(midi);
    const pre = ctx.createGain(); pre.gain.value = 3.0;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.curve(22);
    shaper.oversample = '2x';
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130;
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 820; body.Q.value = 0.8; body.gain.value = 3;
    const bite = ctx.createBiquadFilter(); bite.type = 'peaking'; bite.frequency.value = 2500; bite.Q.value = 0.9; bite.gain.value = 6;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4500;
    const env = ctx.createGain();
    const pn = ctx.createStereoPanner(); pn.pan.value = pan;
    const len = Math.max(0.06, dur);
    const peak = 0.3 * vel;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.014);
    env.gain.setValueAtTime(peak * 0.92, t + Math.max(0.03, len * 0.7));
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const stopAt = t + len + 0.07;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    const o2 = ctx.createOscillator(); o2.type = 'square';
    const g2 = ctx.createGain(); g2.gain.value = 0.4;
    const startF = bend ? f * Math.pow(2, bend / 12) : f;
    for (const o of [o1, o2]) {
      o.frequency.setValueAtTime(startF, t);
      if (bend) o.frequency.exponentialRampToValueAtTime(f, t + 0.11);
      o.detune.setValueAtTime(0, t);
    }
    if (vib) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.7;
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(17, t + Math.min(0.3, len * 0.6));
      lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);
      lfo.start(t); lfo.stop(stopAt);
    }
    o1.connect(pre); o2.connect(g2); g2.connect(pre);
    pre.connect(shaper); shaper.connect(hp); hp.connect(body); body.connect(bite); bite.connect(lp); lp.connect(env); env.connect(pn);
    pn.connect(this.cabIn);
    const echo = ctx.createGain(); echo.gain.value = 0.22;
    pn.connect(echo); echo.connect(this.echoSend);
    const rev = ctx.createGain(); rev.gain.value = 0.16;
    pn.connect(rev); rev.connect(this.reverb);
    o1.start(t); o2.start(t); o1.stop(stopAt); o2.stop(stopAt);
  }

  // ---------------------------------------------------------------- Bass
  bassNote(midi, t, dur, vel = 1) {
    const ctx = this.ctx;
    const f = mtof(midi);
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = f; o2.detune.value = -4;
    const g2 = ctx.createGain(); g2.gain.value = 0.45;
    const pre = ctx.createGain(); pre.gain.value = 0.9;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4;
    const shaper = ctx.createWaveShaper(); shaper.curve = this.curve(2.4); shaper.oversample = 'none';
    const env = ctx.createGain();
    const len = Math.max(0.08, dur);
    const peak = 0.115 * vel;
    lp.frequency.setValueAtTime(1250, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + Math.min(len, 0.22));
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.006);
    env.gain.setValueAtTime(peak * 0.85, t + Math.max(0.02, len * 0.6));
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o1.connect(pre); o2.connect(g2); g2.connect(pre); pre.connect(lp); lp.connect(shaper); shaper.connect(env); env.connect(this.comp);
    o1.start(t); o2.start(t); o1.stop(t + len + 0.04); o2.stop(t + len + 0.04);
  }

  playBass(ev, t, sd) {
    const ch = ev.ch;
    const tok = ev.tok;
    const upper = tok.toUpperCase();
    const vel = tok === upper ? 1 : 0.8;
    const off = chordOffset(tok.toLowerCase(), ch);
    if (off == null) return;
    this.bassNote(ch.root - 12 + off, t, Math.max(1.05, ev.gate) * sd * 0.92, vel);
  }

  // ---------------------------------------------------------------- Honky-tonk piano
  pianoNote(midi, t, dur, { vel = 1, pan = -0.22 } = {}) {
    const ctx = this.ctx;
    const f = mtof(midi);
    const env = ctx.createGain();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(4200, 1200 + f * 3.2); lp.Q.value = 0.6;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1700; pk.Q.value = 1; pk.gain.value = 3;
    const pn = ctx.createStereoPanner(); pn.pan.value = pan;
    const len = Math.min(Math.max(0.1, dur), 0.8);
    const peak = 0.3 * vel;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.004);
    env.gain.exponentialRampToValueAtTime(peak * 0.25, t + len * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    for (const [type, ratio, g, det] of [['triangle', 1, 1, 0], ['sawtooth', 1, 0.26, 0], ['triangle', 1.008, 0.6, 14]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * ratio; o.detune.value = det;
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + len + 0.05);
    }
    lp.connect(pk); pk.connect(env); env.connect(pn); pn.connect(this.comp);
    // Felt hammer thunk.
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1800; nf.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.12 * vel, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
    n.connect(nf); nf.connect(ng); ng.connect(pn);
    n.start(t, Math.random()); n.stop(t + 0.03);
  }

  playPiano(ev, t, sd) {
    const off = chordOffset(ev.tok.toLowerCase(), ev.ch);
    if (off == null) return;
    const upper = ev.tok === ev.tok.toUpperCase();
    this.pianoNote(ev.ch.root + 12 + off, t, sd * 1.85, { vel: upper ? 1 : 0.78, pan: -0.2 });
  }

  // ---------------------------------------------------------------- Rock organ
  organChord(midis, t, dur) {
    const ctx = this.ctx;
    const pre = ctx.createGain(); pre.gain.value = 1.0;
    const shaper = ctx.createWaveShaper(); shaper.curve = this.curve(2.0); shaper.oversample = 'none';
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600;
    const env = ctx.createGain();
    const pn = ctx.createStereoPanner(); pn.pan.value = 0.3;
    const len = Math.max(0.1, dur);
    const peak = 0.105;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.03);
    env.gain.setValueAtTime(peak, t + Math.max(0.05, len - 0.08));
    env.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.06);
    const stopAt = t + len + 0.12;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 6.1;
    const lg = ctx.createGain(); lg.gain.value = 7;
    lfo.connect(lg); lfo.start(t); lfo.stop(stopAt);
    for (const midi of midis) {
      const f = mtof(midi);
      for (const [h, g] of [[1, 1], [2, 0.42], [3, 0.28], [4, 0.16]]) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * h;
        lg.connect(o.detune);
        const og = ctx.createGain(); og.gain.value = g;
        o.connect(og); og.connect(pre); o.start(t); o.stop(stopAt);
      }
    }
    pre.connect(shaper); shaper.connect(lp); lp.connect(env); env.connect(pn); pn.connect(this.comp);
    const rev = ctx.createGain(); rev.gain.value = 0.12; pn.connect(rev); rev.connect(this.reverb);
  }

  playOrgan(ev, t, sd) {
    const notes = ev.ch.notes.map((m) => m + 12);
    this.organChord(notes, t, Math.max(1, ev.durSteps) * sd * 0.97);
  }

  // ---------------------------------------------------------------- Drums
  playDrum(ev, t) {
    const tok = ev.tok;
    const vel = tok === 'X' || tok === 'H' || tok === 'M' || tok === 'L' ? 1 : tok === 'g' ? 0.42 : 0.85;
    switch (ev.drum) {
      case 'kick': {
        if (tok === 'T') this.kick(t, 1, true);
        else if (tok === 't') this.kick(t, 0.86, true);
        else this.kick(t, tok === 'g' ? 0.45 : tok === 'x' ? 0.82 : 1);
        break;
      }
      case 'snare': this.snare(t, tok === 'g' ? 0.4 : tok === 'x' ? 0.85 : 1); break;
      case 'hat': this.hat(t, vel, tok === 'o'); break;
      case 'ride': this.ride(t, tok === 'X' ? 1 : 0.85); break;
      case 'crash': this.crash(t, tok === 'X' ? 1 : 0.85); break;
      case 'clap': this.clap(t, vel); break;
      case 'tom': { const k = tok.toLowerCase(); this.tom(t, vel, k === 'h' ? 'h' : k === 'm' ? 'm' : 'l'); break; }
      default: break;
    }
  }

  kick(t, vel = 1, tight = false) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(tight ? 172 : 155, t);
    o.frequency.exponentialRampToValueAtTime(tight ? 54 : 44, t + (tight ? 0.05 : 0.09));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime((tight ? 0.56 : 0.63) * vel, t + 0.003);
    g.gain.exponentialRampToValueAtTime(tight ? 0.2 * vel : 0.28, t + (tight ? 0.05 : 0.09));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (tight ? 0.115 : 0.3));
    o.connect(g); g.connect(this.comp); o.start(t); o.stop(t + (tight ? 0.135 : 0.32));
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime((tight ? 0.14 : 0.16) * vel, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + (tight ? 0.012 : 0.018));
    n.connect(hp); hp.connect(ng); ng.connect(this.comp);
    n.start(t, Math.random()); n.stop(t + 0.03);
  }

  snare(t, vel = 1) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1750; bp.Q.value = 0.55;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.34 * vel, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.12 * vel, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    n.connect(bp); bp.connect(hp); hp.connect(g); g.connect(this.comp);
    n.start(t, Math.random()); n.stop(t + 0.22);
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.07);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(0.19 * vel, t + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(og); og.connect(this.comp); o.start(t); o.stop(t + 0.13);
    const rev = ctx.createGain(); rev.gain.value = 0.14;
    g.connect(rev); rev.connect(this.reverb);
  }

  hat(t, vel = 1, open = false) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 8200;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 10000; bp.Q.value = 1.1;
    const g = ctx.createGain();
    const peak = (open ? 0.13 : 0.115) * vel;
    const dec = open ? 0.3 : 0.045;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(this.comp);
    n.start(t, Math.random()); n.stop(t + dec + 0.02);
  }

  ride(t, vel = 1) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3600;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5400; bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.1 * vel, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(this.comp);
    n.start(t, Math.random()); n.stop(t + 0.53);
  }

  crash(t, vel = 1) {
    const ctx = this.ctx;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3800;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 6200; bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.05 * vel, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(this.comp);
    n.start(t, Math.random()); n.stop(t + 1.55);
    const rev = ctx.createGain(); rev.gain.value = 0.18;
    g.connect(rev); rev.connect(this.reverb);
  }

  tom(t, vel = 1, kind = 'm') {
    const ctx = this.ctx;
    const f0 = kind === 'h' ? 240 : kind === 'm' ? 175 : 118;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.36 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.1 * vel, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g); g.connect(this.comp); o.start(t); o.stop(t + 0.4);
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.1 * vel, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    n.connect(lp); lp.connect(ng); ng.connect(this.comp);
    n.start(t, Math.random()); n.stop(t + 0.05);
    const rev = ctx.createGain(); rev.gain.value = 0.14;
    g.connect(rev); rev.connect(this.reverb);
  }

  clap(t, vel = 1) {
    const ctx = this.ctx;
    for (const [dt, dec, gn] of [[0, 0.025, 0.6], [0.012, 0.025, 0.6], [0.026, 0.16, 1]]) {
      const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.linearRampToValueAtTime(0.15 * vel * gn, t + dt + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + dec);
      n.connect(bp); bp.connect(g); g.connect(this.comp);
      n.start(t + dt, Math.random()); n.stop(t + dt + dec + 0.03);
    }
  }
}
