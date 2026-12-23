// Procedural 3D track builder. A track is a closed Catmull-Rom loop sampled into
// evenly spaced frames. Each frame stores position, tangent, banked right/up vectors,
// curvature and surface type. Racing happens in track space (s = distance, d = lateral)
// which keeps cars glued to the road like the guided arcade racer that inspired it.

import * as THREE from 'three';
import { CIRCUITS, SURFACES, getTrackInfo } from './data.js';

const UP = new THREE.Vector3(0, 1, 0);
const N_SAMPLES = 560;
const _basisLeft = new THREE.Vector3();

// Rotation basis for oriented props and vehicles: (left, up, tangent).
// A frame's (right, up, tangent) is left-handed because right = tangent x up,
// so model +X sits on the driver's left.
export function frameBasis(matrix, frame) {
  return matrix.makeBasis(_basisLeft.copy(frame.right).negate(), frame.up, frame.tangent);
}

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothArray(arr, radius, passes = 2) {
  const n = arr.length;
  let cur = arr.slice();
  for (let p = 0; p < passes; p++) {
    const next = new Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      let count = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += cur[(i + k + n * 4) % n];
        count++;
      }
      next[i] = sum / count;
    }
    cur = next;
  }
  return cur;
}

function buildMinimap(samples, width = 200, height = 104, padding = 9) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.pos.x);
    maxX = Math.max(maxX, s.pos.x);
    minZ = Math.min(minZ, s.pos.z);
    maxZ = Math.max(maxZ, s.pos.z);
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanZ);
  const offX = (width - spanX * scale) / 2 - minX * scale;
  const offZ = (height - spanZ * scale) / 2 - minZ * scale;
  const mapX = (x) => x * scale + offX;
  const mapY = (z) => z * scale + offZ;
  const pts = [];
  for (let i = 0; i < samples.length; i += 7) {
    const s = samples[i];
    pts.push(`${mapX(s.pos.x).toFixed(1)},${mapY(s.pos.z).toFixed(1)}`);
  }
  const path = `M${pts.join(' L')} Z`;
  return { path, mapX, mapY, width, height, scale };
}

export function createTrack(circuitIndex, trackInCircuit) {
  const circuit = CIRCUITS[circuitIndex];
  const info = getTrackInfo(circuitIndex * 5 + trackInCircuit);
  const seed = hashString(`${info.trackId}-${circuit.name}-${info.trackName}`);
  const rand = mulberry32(seed);

  // --- Shape the loop with radial harmonics (star-shaped, so it never self-intersects).
  const K = 48;
  const baseR = circuit.baseRadius + (trackInCircuit - 2) * 5.5 + (rand() - 0.5) * 10;
  const stretchX = 0.94 + rand() * 0.2;
  const stretchZ = 0.9 + rand() * 0.2;
  const startAngle = -Math.PI / 2 + (rand() - 0.5) * 0.7;
  const a2 = 0.075 + rand() * 0.055;
  const a3 = 0.055 + rand() * 0.07;
  const a4 = 0.02 + rand() * 0.04;
  const a5 = 0.012 + rand() * 0.03 + trackInCircuit * 0.004;
  const p2 = rand() * Math.PI * 2;
  const p3 = rand() * Math.PI * 2;
  const p4 = rand() * Math.PI * 2;
  const p5 = rand() * Math.PI * 2;
  const hillAmp = circuit.hillAmp * (0.75 + trackInCircuit * 0.08 + rand() * 0.25);
  const ph2 = rand() * Math.PI * 2;
  const ph3 = rand() * Math.PI * 2;
  const ph4 = rand() * Math.PI * 2;

  const controlPts = [];
  for (let k = 0; k < K; k++) {
    const theta = startAngle + (k / K) * Math.PI * 2;
    const rMod = 1
      + a2 * Math.sin(2 * theta + p2)
      + a3 * Math.sin(3 * theta + p3)
      + a4 * Math.sin(4 * theta + p4)
      + a5 * Math.sin(5 * theta + p5);
    const r = baseR * rMod;
    const x = Math.cos(theta) * r * stretchX;
    const z = Math.sin(theta) * r * stretchZ;
    const y = hillAmp * (
      0.52 * Math.sin(2 * theta + ph2)
      + 0.36 * Math.sin(3 * theta + ph3)
      + 0.24 * Math.sin(4 * theta + ph4)
    ) + hillAmp * 0.45;
    controlPts.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'centripetal', 0.5);
  curve.arcLengthDivisions = 1800;

  const raw = [];
  for (let i = 0; i < N_SAMPLES; i++) {
    const t = i / N_SAMPLES;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    raw.push({ pos: p, tangent: tan });
  }

  // Center the circuit on the origin for scenery and minimap use.
  const center = new THREE.Vector3();
  for (const s of raw) center.add(s.pos);
  center.multiplyScalar(1 / raw.length);
  center.y = 0;
  for (const s of raw) s.pos.sub(center);

  let length = 0;
  const cum = [0];
  for (let i = 0; i < N_SAMPLES; i++) {
    const a = raw[i].pos;
    const b = raw[(i + 1) % N_SAMPLES].pos;
    length += a.distanceTo(b);
    cum.push(length);
  }
  const ds = length / N_SAMPLES;

  // Heading curvature.
  const rawCurvature = new Array(N_SAMPLES);
  const headings = raw.map((s) => Math.atan2(s.tangent.x, s.tangent.z));
  for (let i = 0; i < N_SAMPLES; i++) {
    const a = headings[(i - 4 + N_SAMPLES) % N_SAMPLES];
    const b = headings[(i + 4) % N_SAMPLES];
    rawCurvature[i] = wrapAngle(b - a) / (8 * ds);
  }
  const curvature = smoothArray(rawCurvature, 6, 2);
  // Bank leans into the corner. A positive curvature is a left turn, which lifts
  // the right edge, so the roll angle is negative toward the right vector.
  const rawBank = curvature.map((c) => clamp(-c * circuit.bankGain, -0.34, 0.34));
  const bank = smoothArray(rawBank, 10, 2);
  const bankGain = circuit.bankGain;

  // Build banked frames.
  const samples = [];
  for (let i = 0; i < N_SAMPLES; i++) {
    const { pos, tangent } = raw[i];
    // Driver's right = tangent x up, so +d is screen right in the chase camera.
    // Note: (right, up, tangent) is left-handed; model bases use (left, up, tangent).
    const rightBase = new THREE.Vector3().crossVectors(tangent, UP).normalize();
    const upBase = new THREE.Vector3().crossVectors(rightBase, tangent).normalize();
    const b = bank[i];
    const cb = Math.cos(b);
    const sb = Math.sin(b);
    const right = rightBase.clone().multiplyScalar(cb).addScaledVector(upBase, -sb).normalize();
    const up = upBase.clone().multiplyScalar(cb).addScaledVector(rightBase, sb).normalize();
    samples.push({
      pos: pos.clone(),
      tangent: tangent.clone(),
      right,
      up,
      bank: b,
      curvature: curvature[i],
      heading: headings[i],
      t: i / N_SAMPLES,
    });
  }

  const halfWidth = circuit.width - trackInCircuit * 0.28;
  const pitStart = 0.575;
  const pitEnd = 0.665;

  // Surface zones: two or three special sections per lap, away from the start and pit.
  const pool = circuit.surfacePool;
  const zoneCount = trackInCircuit >= 2 ? 3 : 2;
  const zoneWindows = zoneCount === 2
    ? [[0.215, 0.305], [0.80, 0.895]]
    : [[0.20, 0.285], [0.39, 0.46], [0.80, 0.895]];
  const surfaceZones = [];
  for (let z = 0; z < zoneCount; z++) {
    const [w0, w1] = zoneWindows[z];
    const shift = (rand() - 0.5) * 0.025;
    const dur = (w1 - w0) * (0.82 + rand() * 0.3);
    let start = clamp(w0 + shift, 0.03, 0.94);
    let end = Math.min(0.95, start + dur);
    if (end > pitStart - 0.01 && start < pitEnd + 0.01) {
      start = Math.max(end + 0.02, 0.70);
    }
    // Pick a surface type; later tracks mix in the second surface more often.
    let type = pool[(z + trackInCircuit) % pool.length];
    if (z === 0 && trackInCircuit === 0) type = pool[0];
    if (type === 'steel') type = 'steel';
    surfaceZones.push({ start, end, type });
  }
  surfaceZones.sort((a, b) => a.start - b.start);

  function surfaceAt(t) {
    const tt = ((t % 1) + 1) % 1;
    for (const z of surfaceZones) {
      if (tt >= z.start && tt <= z.end) return z.type;
    }
    return 'asphalt';
  }

  function frameAt(s) {
    let t = (s / length) % 1;
    if (t < 0) t += 1;
    const fi = t * N_SAMPLES;
    const i0 = Math.floor(fi) % N_SAMPLES;
    const i1 = (i0 + 1) % N_SAMPLES;
    const a = fi - Math.floor(fi);
    const A = samples[i0];
    const B = samples[i1];
    return {
      t,
      i0,
      pos: A.pos.clone().lerp(B.pos, a),
      tangent: A.tangent.clone().lerp(B.tangent, a).normalize(),
      right: A.right.clone().lerp(B.right, a).normalize(),
      up: A.up.clone().lerp(B.up, a).normalize(),
      bank: lerp(A.bank, B.bank, a),
      curvature: lerp(A.curvature, B.curvature, a),
      surface: surfaceAt(t),
    };
  }

  function worldPos(s, lateral = 0, height = 0, out = new THREE.Vector3()) {
    const f = frameAt(s);
    return out.copy(f.pos).addScaledVector(f.right, lateral).addScaledVector(f.up, height);
  }

  const minimap = buildMinimap(samples);

  // Surface breakdown for the pre-race briefing.
  const coverage = {};
  for (const z of surfaceZones) {
    coverage[z.type] = (coverage[z.type] || 0) + (z.end - z.start);
  }
  const surfaceSummary = Object.entries(coverage).map(([type, frac]) => ({
    type,
    label: SURFACES[type].label,
    pct: Math.round(frac * 100),
    color: SURFACES[type].color,
    desc: SURFACES[type].desc,
  }));

  // Count meaningful corners for the briefing.
  let turnCount = 0;
  for (let i = 0; i < N_SAMPLES; i++) {
    const c = Math.abs(curvature[i]);
    const prev = Math.abs(curvature[(i - 1 + N_SAMPLES) % N_SAMPLES]);
    const next = Math.abs(curvature[(i + 1) % N_SAMPLES]);
    if (c > 0.0045 && c >= prev && c > next) {
      if (turnCount === 0) {
        turnCount++;
        continue;
      }
      turnCount++;
    }
  }

  // A beatable baseline lap record. Later circuits have faster targets.
  const defaultRecord = length / (59.5 + circuitIndex * 1.15 + trackInCircuit * 0.45) + 0.55;

  return {
    info,
    circuit,
    circuitIndex,
    trackInCircuit,
    trackId: info.trackId,
    trackName: info.trackName,
    length,
    ds,
    samples,
    sampleCount: N_SAMPLES,
    halfWidth,
    pitStart,
    pitEnd,
    surfaceZones,
    surfaceSummary,
    turnCount,
    defaultRecord,
    minimap,
    frameAt,
    worldPos,
    surfaceAt,
    curvatureAtS(s) {
      let t = (s / length) % 1;
      if (t < 0) t += 1;
      return curvature[Math.floor(t * N_SAMPLES) % N_SAMPLES];
    },
    surfaceAtS(s) {
      let t = (s / length) % 1;
      if (t < 0) t += 1;
      return surfaceAt(t);
    },
    inPitZoneS(s) {
      let t = (s / length) % 1;
      if (t < 0) t += 1;
      return t >= pitStart && t <= pitEnd;
    },
  };
}

// A tiny cache so repeat visits to briefings do not rebuild the same loop.
const trackCache = new Map();
export function getTrack(circuitIndex, trackInCircuit) {
  const key = `${circuitIndex}-${trackInCircuit}`;
  if (!trackCache.has(key)) trackCache.set(key, createTrack(circuitIndex, trackInCircuit));
  return trackCache.get(key);
}
