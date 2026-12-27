// Shared procedural noise: a GLSL chunk for shaders, a CPU value-noise helper for
// the HDRI sky generator, and a tileable RGBA noise DataTexture for material detail.

import * as THREE from 'three';

// ------------------------------------------------------------------ GLSL
export const GLSL_NOISE = /* glsl */`
  float cnbHash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float cnbNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = cnbHash21(i);
    float b = cnbHash21(i + vec2(1.0, 0.0));
    float c = cnbHash21(i + vec2(0.0, 1.0));
    float d = cnbHash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float cnbFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * cnbNoise(p);
      p = rot * p * 2.03 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return v;
  }
  float cnbWorley(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = vec2(cnbHash21(i + g), cnbHash21(i + g + 19.7));
        vec2 r = g + o - f;
        d = min(d, dot(r, r));
      }
    }
    return sqrt(d);
  }
  float cnbRidged(vec2 p) {
    float n = cnbFbm(p);
    return 1.0 - abs(n * 2.0 - 1.0);
  }
`;

// ------------------------------------------------------------------ CPU noise
function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function valueNoise2(x, y, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const tx = fx * fx * (3 - 2 * fx), ty = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty;
}

// Fractal Brownian motion on the CPU (used by the HDRI sky baker).
export function fbm2(x, y, octaves = 4, seed = 1) {
  let sum = 0, amp = 0.5, norm = 0, fx = x, fy = y;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2(fx, fy, seed + i * 131);
    norm += amp;
    amp *= 0.5;
    // Rotate each octave to hide the lattice.
    const nx = fx * 1.62 - fy * 1.18 + 3.7;
    const ny = fx * 1.18 + fy * 1.62 - 2.3;
    fx = nx; fy = ny;
  }
  return sum / norm;
}

export function worley2(x, y, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let best = 1e9;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox, cy = iy + oy;
      const px = cx + hash2(cx, cy, seed);
      const py = cy + hash2(cx, cy, seed + 57);
      const dx = px - x, dy = py - y;
      best = Math.min(best, dx * dx + dy * dy);
    }
  }
  return Math.sqrt(best);
}

// RGBA noise texture: R = fbm, G = cellular (worley), B = ridged fbm, A = white noise.
export function createNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const r = fbm2(u * 6, v * 6, 5, 11);
      const g = Math.min(1, worley2(u * 12, v * 12, 23) * 0.95);
      const b = 1 - Math.abs(fbm2(u * 5 + 9.3, v * 5 - 4.1, 4, 37) * 2 - 1);
      const a = hash2(x, y, 71);
      const o = (y * size + x) * 4;
      data[o] = Math.round(Math.max(0, Math.min(1, r)) * 255);
      data[o + 1] = Math.round(Math.max(0, Math.min(1, g)) * 255);
      data[o + 2] = Math.round(Math.max(0, Math.min(1, b)) * 255);
      data[o + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.name = 'procedural-noise';
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
