// Procedural HDRI sky baker. Each circuit theme is baked into a floating-point
// equirectangular radiance map (sun disc far above 1.0, sky gradient, clouds,
// stars, aurora, ground bounce) and filtered through PMREM so the race scene gets
// true high-dynamic-range image-based lighting and reflections that match its sky.

import * as THREE from 'three';
import { THEMES } from '../world.js';
import { fbm2 } from './noise.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mixNum = (a, b, t) => a + (b - a) * t;

const cache = new Map();

export function getHdriEnvironment(renderer, circuit) {
  const key = circuit.id || `${circuit.theme}-${circuit.accent}`;
  if (cache.has(key)) return cache.get(key);
  const env = bakeHdriEnvironment(renderer, circuit);
  cache.set(key, env);
  return env;
}

function bakeHdriEnvironment(renderer, circuit) {
  const theme = THEMES[circuit.theme] || THEMES.dusk;
  const sky = theme.sky;
  const W = 512, H = 256;

  const top = new THREE.Color(sky.top);
  const horizon = new THREE.Color(sky.horizon);
  const bottom = new THREE.Color(sky.bottom);
  const sun = new THREE.Color(sky.sun).multiplyScalar(sky.sunMul);
  const cloud = new THREE.Color(sky.clouds);
  const ground = new THREE.Color(theme.fog[0]).multiplyScalar(0.5);
  const accent = new THREE.Color(circuit.accent);
  const accent2 = new THREE.Color(circuit.accent2);
  const sunDir = new THREE.Vector3(...sky.sunDir).normalize();

  const data = new Uint16Array(W * H * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  const tTop = [top.r, top.g, top.b];
  const tHor = [horizon.r, horizon.g, horizon.b];
  const tBot = [bottom.r, bottom.g, bottom.b];
  const tSun = [sun.r, sun.g, sun.b];
  const tCloud = [cloud.r, cloud.g, cloud.b];
  const tGround = [ground.r, ground.g, ground.b];

  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    const el = (v - 0.5) * Math.PI;
    const ce = Math.cos(el);
    const dy = Math.sin(el);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const phi = (u - 0.5) * Math.PI * 2;
      const dx = ce * Math.cos(phi);
      const dz = ce * Math.sin(phi);
      const h = dy;

      // Base sky gradient: top -> horizon -> bottom.
      const kUp = sstep(-0.02, 0.58, h);
      const kDown = sstep(0.02, -0.5, h);
      let r = mixNum(tHor[0], tTop[0], kUp);
      let g = mixNum(tHor[1], tTop[1], kUp);
      let b = mixNum(tHor[2], tTop[2], kUp);
      r = mixNum(r, tBot[0], kDown); g = mixNum(g, tBot[1], kDown); b = mixNum(b, tBot[2], kDown);
      const haze = 0.28 * Math.exp(-Math.abs(h) * 9.0);
      r += tHor[0] * haze; g += tHor[1] * haze; b += tHor[2] * haze;

      // Sun disc (HDR: many times brighter than the sky) + corona + wide scatter.
      const sdRaw = dx * sunDir.x + dy * sunDir.y + dz * sunDir.z;
      const sd = Math.max(sdRaw, 0);
      const disc = sstep(sky.sunSize - 0.0009, sky.sunSize + 0.0009, sd);
      const slitPhase = ((dy - sunDir.y) * 150.0 + 0.25) % 1;
      const slitT = sstep(sunDir.y + 0.035, sunDir.y - 0.12, dy);
      const slit = mixNum(1, slitPhase < 0.22 ? 0 : 1, slitT);
      const solar = disc * sky.sunMul * 12.0 * slit + Math.pow(sd, 22) * 1.6 + Math.pow(sd, 5) * 0.45;
      r += tSun[0] * solar; g += tSun[1] * solar; b += tSun[2] * solar;

      // Cloud bands hugging the horizon, broken by fbm noise.
      const az = Math.atan2(dz, dx);
      const n = fbm2(az * 2.6, h * 10.0 + 2.0, 4, 101);
      const band = sstep(0.015, 0.09, h) * (1 - sstep(0.16, 0.42, h));
      const clouds = sstep(0.48, 0.78, n + 0.08 * Math.sin(az * 5.0)) * band * sky.cloudAmount;
      const cl = clouds * 0.7;
      r = mixNum(r, tCloud[0] * 1.15, cl); g = mixNum(g, tCloud[1] * 1.15, cl); b = mixNum(b, tCloud[2] * 1.15, cl);

      // Stars.
      if (sky.stars > 0.001 && h > 0.02) {
        const sx = u * 260, sy = v * 130;
        const cell = fbm2(Math.floor(sx), Math.floor(sy), 1, 7);
        const star = cell > 0.992 ? (cell - 0.992) * 125 : 0;
        const s = star * sky.stars * 2.4 * sstep(0.02, 0.22, h);
        r += 0.75 * s; g += 0.86 * s; b += 1.0 * s;
      }

      // Aurora curtains.
      if (sky.aurora > 0.001) {
        const w1 = Math.sin(az * 2.1 + h * 7.5) * 0.5 + 0.5;
        const w2 = Math.sin(az * 4.3 - h * 11.0 + 1.3) * 0.5 + 0.5;
        const mask = sstep(0.1, 0.25, h) * (1 - sstep(0.42, 0.72, h)) * sky.aurora;
        const a = Math.pow(w1, 3) * mask, bb = Math.pow(w2, 4) * mask;
        r += 0.08 * a * 0.72 + 0.35 * bb * 0.55;
        g += 0.95 * a * 0.72 + 0.28 * bb * 0.55;
        b += 0.55 * a * 0.72 + 0.98 * bb * 0.55;
      }

      // Orbital arena: tint the horizon with the circuit colours.
      if (theme.orbital) {
        const rim = Math.exp(-Math.abs(h) * 7.0);
        r += (accent.r * 0.35 + accent2.r * 0.2) * rim;
        g += (accent.g * 0.35 + accent2.g * 0.2) * rim;
        b += (accent.b * 0.35 + accent2.b * 0.2) * rim;
      }

      // Ground hemisphere: dim bounce so the lower half also lights the cars.
      if (h < 0) {
        const kg = sstep(0.0, -0.22, h);
        r = mixNum(r, tGround[0], kg); g = mixNum(g, tGround[1], kg); b = mixNum(b, tGround[2], kg);
      }

      const o = (y * W + x) * 4;
      data[o] = toHalf(Math.max(0, Math.min(64, r)));
      data[o + 1] = toHalf(Math.max(0, Math.min(64, g)));
      data[o + 2] = toHalf(Math.max(0, Math.min(64, b)));
      data[o + 3] = toHalf(1);
    }
  }

  const hdr = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  hdr.name = `hdri-${circuit.id || circuit.theme}`;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  hdr.colorSpace = THREE.LinearSRGBColorSpace;
  hdr.minFilter = THREE.LinearFilter;
  hdr.magFilter = THREE.LinearFilter;
  hdr.generateMipmaps = false;
  hdr.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(hdr);
  pmrem.dispose();
  hdr.dispose();
  target.texture.name = hdr.name;
  target.texture.userData.isHdriSky = true;
  return { tex: target.texture, dispose: () => target.dispose() };
}
