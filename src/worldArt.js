// Procedural art for road surfaces, buildings, signs, vehicles and the showroom stage.
// Keeping textures as generated canvases means the game ships with zero
// external image dependencies beyond the six driver portraits.
//
// Realism: each surface is baked from tileable noise fields into up to three maps:
//   map           colour (sRGB CanvasTexture)
//   normalMap     tangent-space bumps built from the height field (DataTexture)
//   roughnessMap  gloss variation: wet patches, rubbered tire tracks, rust (DataTexture)
// Normal and roughness maps are linear data, so they use DataTexture (no sRGB).

import * as THREE from 'three';

export const GROUND_Y = -7;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeCanvasTexture(w, h, draw, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts.clampS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts.clampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.anisotropy = opts.aniso ?? 4;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  tex.needsUpdate = true;
  return tex;
}

function speckle(ctx, w, h, rand, count, colors, minSize = 1, maxSize = 3) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const s = minSize + rand() * (maxSize - minSize);
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function makeRadialDotTexture() {
  return makeCanvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { clampS: true, clampT: true });
}

// ---------------------------------------------------------------------------
// Tileable noise fields and surface baking
// ---------------------------------------------------------------------------

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const mixNum = (a, b, t) => a + (b - a) * t;
// Ridge value: 1 along the zero-crossing of a noise field (cracks, veins, creases).
const ridge = (f, i) => 1 - Math.abs(f[i] * 2 - 1);

function hexRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

function shadeHex(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r * 255 * f)},${Math.round(g * 255 * f)},${Math.round(b * 255 * f)})`;
}

function randField(count, seed) {
  const out = new Float32Array(count);
  let s = (seed >>> 0) || 1;
  for (let i = 0; i < count; i++) { s = (s * 1664525 + 1013904223) >>> 0; out[i] = s / 4294967296; }
  return out;
}

// Tileable value noise on a cellsX x cellsY lattice, smoothly upsampled to w x h.
function noiseField(w, h, cellsX, cellsY, seed) {
  const grid = new Float32Array(cellsX * cellsY);
  let s = (seed >>> 0) || 1;
  for (let i = 0; i < grid.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; grid[i] = s / 4294967296; }
  const out = new Float32Array(w * h);
  const sx = cellsX / w, sy = cellsY / h;
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) * sy, iy = Math.floor(fy), ty0 = fy - iy, ty = ty0 * ty0 * (3 - 2 * ty0);
    const r0 = (iy % cellsY) * cellsX, r1 = ((iy + 1) % cellsY) * cellsX;
    for (let x = 0; x < w; x++) {
      const fx = (x + 0.5) * sx, ix = Math.floor(fx), tx0 = fx - ix, tx = tx0 * tx0 * (3 - 2 * tx0);
      const c0 = ix % cellsX, c1 = (ix + 1) % cellsX;
      const a = grid[r0 + c0], b = grid[r0 + c1], c = grid[r1 + c0], d = grid[r1 + c1];
      out[y * w + x] = a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty;
    }
  }
  return out;
}

// Fractal sum of tileable value noise. layers: [[cellsX, cellsY, amp], ...]
function fbmField(w, h, seed, layers) {
  const acc = new Float32Array(w * h);
  let total = 0;
  for (let k = 0; k < layers.length; k++) {
    const [cx, cy, amp] = layers[k];
    const f = noiseField(w, h, cx, cy, seed + k * 7919);
    for (let i = 0; i < acc.length; i++) acc[i] += f[i] * amp;
    total += amp;
  }
  const inv = 1 / total;
  for (let i = 0; i < acc.length; i++) acc[i] *= inv;
  return acc;
}

function dataTexture(data, w, h, srgb, aniso) {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Tangent-space normal map from a height field (rows written bottom-up to match
// the flipped CanvasTexture albedo).
function normalTexture(height, w, h, strength, aniso) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = ((y - 1 + h) % h) * w, yp = ((y + 1) % h) * w, yc = y * w;
    const dy0 = (h - 1 - y) * w;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w, xp = (x + 1) % w;
      const dx = (height[yc + xp] - height[yc + xm]) * strength;
      const dy = (height[yp + x] - height[ym + x]) * strength;
      const nx = -dx, ny = dy;
      const il = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const o = (dy0 + x) * 4;
      data[o] = (nx * il * 0.5 + 0.5) * 255;
      data[o + 1] = (ny * il * 0.5 + 0.5) * 255;
      data[o + 2] = (il * 0.5 + 0.5) * 255;
      data[o + 3] = 255;
    }
  }
  return dataTexture(data, w, h, false, aniso);
}

function roughTexture(rough, w, h, aniso) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const src = y * w, dst = (h - 1 - y) * w;
    for (let x = 0; x < w; x++) {
      const v = clamp01(rough[src + x]) * 255;
      const o = (dst + x) * 4;
      data[o] = v; data[o + 1] = v; data[o + 2] = v; data[o + 3] = 255;
    }
  }
  return dataTexture(data, w, h, false, aniso);
}

// Bake one surface: shade(x, y, u, v, i, px) fills px.r/g/b (0..255), px.h (height)
// and px.rough (0..1). Optional after(ctx, w, h) draws vector details on the albedo.
function bakeSurface(w, h, shade, opts = {}) {
  const { after = null, normalStrength = 2, noNormal = false, noRough = false, noColor = false, aniso = 8 } = opts;
  let canvas = null, ctx = null, img = null, data = null;
  if (!noColor) {
    canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    ctx = canvas.getContext('2d');
    img = ctx.createImageData(w, h);
    data = img.data;
  }
  const height = noNormal ? null : new Float32Array(w * h);
  const rough = noRough ? null : new Float32Array(w * h);
  const px = { r: 0, g: 0, b: 0, a: 255, h: 0.5, rough: 0.8 };
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      px.a = 255; px.h = 0.5; px.rough = 0.8;
      shade(x, y, x / w, v, y * w + x, px);
      const i = y * w + x;
      if (height) height[i] = px.h;
      if (rough) rough[i] = px.rough;
      if (!data) continue;
      const o = i * 4;
      data[o] = px.r < 0 ? 0 : px.r > 255 ? 255 : px.r;
      data[o + 1] = px.g < 0 ? 0 : px.g > 255 ? 255 : px.g;
      data[o + 2] = px.b < 0 ? 0 : px.b > 255 ? 255 : px.b;
      data[o + 3] = px.a;
    }
  }
  if (ctx) {
    ctx.putImageData(img, 0, 0);
    if (after) after(ctx, w, h);
  }
  const res = {};
  if (data) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = aniso;
    res.map = map;
  }
  if (height) res.normalMap = normalTexture(height, w, h, normalStrength, aniso);
  if (rough) res.roughnessMap = roughTexture(rough, w, h, aniso);
  return res;
}

// ---------------------------------------------------------------------------
// Road surfaces: asphalt, water, mud, ice, oil, steel, glass
// ---------------------------------------------------------------------------

export function createRoadTextures(keys = null) {
  const textures = {};
  const S = 512;
  const want = (key) => !keys || keys.includes(key);

  // ---- Asphalt (1024): aggregate stones, rubbered wheel tracks, tar cracks.
  if (want('asphalt')) {
    const A = 1024;
    const big = fbmField(A, A, 1101, [[3, 3, 0.5], [7, 7, 0.3], [15, 15, 0.2]]);
    const med = fbmField(A, A, 1102, [[24, 24, 0.6], [52, 52, 0.4]]);
    const grit = noiseField(A, A, 300, 300, 1103);
    const stones = noiseField(A, A, 120, 120, 1104);
    const crackF = fbmField(A, A, 1105, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const hairF = fbmField(A, A, 1106, [[12, 12, 0.5], [25, 25, 0.3], [51, 51, 0.2]]);
    const grainPx = randField(A * A, 1107);
    textures.asphalt = bakeSurface(A, A, (x, y, u, v, i, px) => {
      const track = Math.exp(-(((v - 0.285) / 0.06) ** 2)) + Math.exp(-(((v - 0.715) / 0.06) ** 2));
      const wear = track > 1 ? 1 : track;
      let g = 0.125 + big[i] * 0.11 + (med[i] - 0.5) * 0.09;
      // aggregate stones: light chips and dark pits
      const st = grit[i] - 0.5;
      g += st * (st > 0 ? 0.30 : 0.18) * (1 - 0.55 * wear);
      const chip = stones[i] > 0.80 ? (stones[i] - 0.80) * 2.6 : stones[i] < 0.22 ? -(0.22 - stones[i]) * 1.8 : 0;
      g += chip * 0.55 * (1 - 0.5 * wear);
      g += (grainPx[i] - 0.5) * 0.07 * (1 - 0.5 * wear);
      // tar cracks
      const crack = Math.max(sstep(0.958, 0.998, ridge(crackF, i)), sstep(0.975, 1.0, ridge(hairF, i)) * 0.72);
      g *= 1 - 0.74 * crack;
      g *= 1 - 0.13 * wear;
      const warm = (big[i] - 0.5) * 0.035 + (med[i] - 0.5) * 0.02;
      px.r = (g + warm) * 240; px.g = g * 250; px.b = (g - warm * 0.8) * 283;
      px.h = 0.5 + st * 0.55 * (1 - 0.5 * wear) + (stones[i] - 0.5) * 0.5 - crack * 0.95 + (grainPx[i] - 0.5) * 0.30 * (1 - 0.5 * wear) + (big[i] - 0.5) * 0.16;
      px.rough = 0.88 - 0.26 * wear + (med[i] - 0.5) * 0.20 + crack * 0.08;
    }, { normalStrength: 3.2 });
  }

  // ---- Water: wind ripples, bright crests and sparse foam.
  if (want('water')) {
    const big = fbmField(S, S, 2101, [[5, 7, 0.5], [11, 17, 0.3], [24, 33, 0.2]]);
    const ripple = fbmField(S, S, 2102, [[26, 26, 0.5], [52, 52, 0.3], [104, 104, 0.2]]);
    const fine = noiseField(S, S, 128, 128, 2103);
    const foamF = fbmField(S, S, 2104, [[10, 14, 0.6], [24, 30, 0.4]]);
    const glint = randField(S * S, 2105);
    textures.water = bakeSurface(S, S, (x, y, u, v, i, px) => {
      const crest = sstep(0.56, 0.78, big[i]);
      const foam = sstep(0.70, 0.84, foamF[i]) * sstep(0.4, 0.8, big[i]);
      const g0 = 0.16 + big[i] * 0.26 + (ripple[i] - 0.5) * 0.18;
      let r = g0 * 0.12, g = g0 * 0.68 + crest * 0.10, b = g0 * 1.0 + crest * 0.16;
      const ridgeL = sstep(0.62, 0.82, ripple[i]);
      r += ridgeL * 0.14; g += ridgeL * 0.24; b += ridgeL * 0.24;
      const sp = glint[i] > 0.992 ? (glint[i] - 0.992) * 90 : 0;
      r += sp * 0.6 + foam * 0.42; g += sp * 0.6 + foam * 0.44; b += sp * 0.6 + foam * 0.46;
      px.r = r * 255; px.g = g * 255; px.b = b * 255;
      px.h = 0.5 + (big[i] - 0.5) * 0.8 + (ripple[i] - 0.5) * 0.55 + (fine[i] - 0.5) * 0.2;
      px.rough = 0.10 + crest * 0.10 + foam * 0.35 + (fine[i] - 0.5) * 0.05;
    }, { normalStrength: 4.2 });
  }

  // ---- Mud: ruts, drying cracks, pebbles and mirror-flat puddles in low spots.
  if (want('mud')) {
    const big = fbmField(S, S, 3101, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const wetF = fbmField(S, S, 3102, [[4, 6, 0.45], [9, 13, 0.35], [20, 28, 0.2]]);
    const peb = noiseField(S, S, 150, 150, 3103);
    const fine = fbmField(S, S, 3104, [[40, 40, 0.6], [96, 96, 0.4]]);
    const crackF = fbmField(S, S, 3105, [[8, 8, 0.55], [19, 19, 0.45]]);
    const grain = randField(S * S, 3106);
    textures.mud = bakeSurface(S, S, (x, y, u, v, i, px) => {
      const rut = Math.exp(-(((v - 0.285) / 0.06) ** 2)) + Math.exp(-(((v - 0.715) / 0.06) ** 2));
      const rutW = rut > 1 ? 1 : rut;
      const pud = sstep(0.47, 0.42, wetF[i]);
      const damp = sstep(0.53, 0.45, wetF[i]) - pud;
      const t = clamp01(big[i] * 0.6 + (fine[i] - 0.5) * 0.5 + 0.2);
      let r = 0.20 + t * 0.30, g = 0.125 + t * 0.20, b = 0.07 + t * 0.115;
      if (peb[i] > 0.84) { const p = (peb[i] - 0.84) * 3.5; r += p * 0.38; g += p * 0.32; b += p * 0.22; }
      else if (peb[i] < 0.14) { const p = (0.14 - peb[i]) * 2.4; r -= p * 0.2; g -= p * 0.15; b -= p * 0.1; }
      const crack = sstep(0.93, 0.995, ridge(crackF, i)) * (1 - damp) * (1 - pud);
      r *= 1 - 0.7 * crack; g *= 1 - 0.7 * crack; b *= 1 - 0.7 * crack;
      const wet = clamp01(rutW * 0.75 + damp);
      r *= 1 - 0.42 * wet; g *= 1 - 0.42 * wet; b *= 1 - 0.40 * wet;
      r = mixNum(r, 0.045, pud); g = mixNum(g, 0.034, pud); b = mixNum(b, 0.022, pud);
      const gr = (grain[i] - 0.5) * 0.05 * (1 - pud) * (1 - 0.5 * rutW);
      px.r = (r + gr) * 255; px.g = (g + gr) * 255; px.b = (b + gr) * 255;
      px.h = 0.5 + (big[i] - 0.5) * 0.35 + (fine[i] - 0.5) * 0.4 * (1 - pud) + (peb[i] - 0.5) * 0.45 * (1 - pud) - rutW * 0.45 * (1 - pud) - crack * 0.5 - pud * 0.3;
      px.rough = 0.94 - pud * 0.86 - damp * 0.5 - rutW * 0.35;
    }, { normalStrength: 4.5 });
  }

  // ---- Ice: deep teal to pale sky, fracture lines, frost patches, skate scratches.
  if (want('ice')) {
    const big = fbmField(S, S, 4101, [[3, 3, 0.5], [7, 7, 0.3], [15, 15, 0.2]]);
    const depth = fbmField(S, S, 4102, [[5, 5, 0.6], [11, 11, 0.4]]);
    const crackF = fbmField(S, S, 4103, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const fineCrack = fbmField(S, S, 4104, [[14, 14, 0.55], [29, 29, 0.45]]);
    const frost = fbmField(S, S, 4105, [[8, 8, 0.5], [17, 17, 0.3], [34, 34, 0.2]]);
    const scratch = noiseField(S, S, 5, 90, 4106);
    const bubble = noiseField(S, S, 110, 110, 4107);
    textures.ice = bakeSurface(S, S, (x, y, u, v, i, px) => {
      const t = clamp01(big[i] * 0.7 + depth[i] * 0.45 - 0.1);
      let r = mixNum(0.42, 0.76, t), g = mixNum(0.68, 0.90, t), b = mixNum(0.82, 0.97, t);
      const bub = bubble[i] > 0.9 ? (bubble[i] - 0.9) * 4 : 0;
      r += bub * 0.3; g += bub * 0.3; b += bub * 0.3;
      const fr = sstep(0.58, 0.82, frost[i]);
      r = mixNum(r, 0.88, fr * 0.55); g = mixNum(g, 0.95, fr * 0.55); b = mixNum(b, 0.99, fr * 0.55);
      const c1 = sstep(0.93, 0.997, ridge(crackF, i));
      const c2 = sstep(0.955, 0.998, ridge(fineCrack, i)) * 0.8;
      const cr = Math.max(c1, c2);
      r = mixNum(r, 1.0, cr * 0.9); g = mixNum(g, 1.0, cr * 0.92); b = mixNum(b, 1.0, cr * 0.95);
      const sc = sstep(0.74, 0.96, scratch[i]) * (1 - cr) * 0.55;
      r = mixNum(r, 0.97, sc); g = mixNum(g, 0.99, sc); b = mixNum(b, 1.0, sc);
      px.r = r * 255; px.g = g * 255; px.b = b * 255;
      px.h = 0.5 + (frost[i] - 0.5) * 0.25 + (big[i] - 0.5) * 0.2 - cr * 0.8 - sc * 0.3 + (depth[i] - 0.5) * 0.15;
      px.rough = 0.07 + fr * 0.45 + cr * 0.18 + sc * 0.22 + (big[i] - 0.5) * 0.08;
    }, { normalStrength: 3.2 });
  }

  // ---- Oil: black slick with rainbow sheen patches and wet glints.
  if (want('oil')) {
    const big = fbmField(S, S, 5101, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const sheen = fbmField(S, S, 5102, [[3, 5, 0.5], [8, 12, 0.5]]);
    const swirl = fbmField(S, S, 5103, [[6, 6, 0.5], [13, 13, 0.3], [27, 27, 0.2]]);
    const ripple = fbmField(S, S, 5104, [[18, 24, 0.6], [41, 55, 0.4]]);
    const glint = randField(S * S, 5105);
    textures.oil = bakeSurface(S, S, (x, y, u, v, i, px) => {
      const base = 0.035 + big[i] * 0.085;
      let r = base, g = base * 0.95, b = base * 1.22;
      const sh = sstep(0.50, 0.72, sheen[i]) * (0.35 + 0.65 * sstep(0.35, 0.75, ripple[i]));
      const ph = swirl[i] * 9.0 + big[i] * 7.0 + ripple[i] * 3.0;
      const rr = 0.5 + 0.5 * Math.sin(ph), rg = 0.5 + 0.5 * Math.sin(ph + 2.094), rb = 0.5 + 0.5 * Math.sin(ph + 4.188);
      r += rr * sh * 0.30; g += rg * sh * 0.30; b += rb * sh * 0.34;
      const gl = glint[i] > 0.994 ? (glint[i] - 0.994) * 120 : 0;
      r += gl * 0.7; g += gl * 0.75; b += gl * 0.8;
      px.r = r * 255; px.g = g * 255; px.b = b * 255;
      px.h = 0.5 + (ripple[i] - 0.5) * 0.55 + (swirl[i] - 0.5) * 0.35;
      px.rough = 0.06 + (0.5 - sh) * 0.06 + (ripple[i] - 0.5) * 0.05;
    }, { normalStrength: 2.4 });
  }

  // ---- Steel: brushed plates, seams, bolts, rust, chipped hazard bands.
  if (want('steel')) {
    const brush = noiseField(S, S, 2, 96, 6101);
    const brush2 = noiseField(S, S, 5, 160, 6102);
    const big = fbmField(S, S, 6103, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const rustF = fbmField(S, S, 6104, [[6, 6, 0.5], [14, 14, 0.3], [31, 31, 0.2]]);
    const wearF = fbmField(S, S, 6105, [[10, 10, 0.5], [23, 23, 0.3], [47, 47, 0.2]]);
    const scratchF = noiseField(S, S, 4, 110, 6106);
    textures.steel = bakeSurface(S, S, (x, y, u, v, i, px) => {
      const lx = x % 128, ly = y % 128;
      const seam = lx < 2 || ly < 2;
      const seamHi = (lx >= 2 && lx < 4) || (ly >= 2 && ly < 4);
      const edge = Math.min(lx < 64 ? lx : 128 - lx, ly < 64 ? ly : 128 - ly);
      let g = 0.34 + (brush[i] - 0.5) * 0.20 + (brush2[i] - 0.5) * 0.14 + (big[i] - 0.5) * 0.10;
      let r = g * 0.90, gg = g * 0.97, b = g * 1.10;
      let hh = 0.5 + (brush[i] - 0.5) * 0.25 + (brush2[i] - 0.5) * 0.18 + (big[i] - 0.5) * 0.12;
      let ro = 0.31 + (brush[i] - 0.5) * 0.14;
      // rust creeping from seams and edges
      const rust = clamp01(sstep(0.60, 0.80, rustF[i]) * (0.3 + 0.7 * clamp01(1 - edge / 26) + 0.35 * sstep(0.7, 0.95, v))) * (seam ? 0 : 1);
      if (rust > 0) {
        r = mixNum(r, 0.46, rust * 0.8); gg = mixNum(gg, 0.27, rust * 0.8); b = mixNum(b, 0.13, rust * 0.8);
        ro += rust * 0.5; hh -= rust * 0.12;
      }
      // painted hazard bands along both edges, chipped down to bare metal
      const inBand = v < 0.14 || v > 0.86;
      let paint = 0;
      if (inBand) {
        const bandD = v < 0.14 ? v / 0.14 : (1 - v) / 0.14;
        if (((x + y) % 72) < 36 && wearF[i] < 0.62 - 0.22 * bandD) {
          paint = 1;
          const grime = 0.72 + 0.28 * brush[i];
          r = mixNum(r, 0.84 * grime, 0.92); gg = mixNum(gg, 0.63 * grime, 0.92); b = mixNum(b, 0.11 * grime, 0.92);
          ro = mixNum(ro, 0.55, 1); hh += 0.1;
        }
      }
      // scratched wear
      const scr = sstep(0.88, 0.98, scratchF[i]);
      if (scr > 0) { r += scr * 0.25; gg += scr * 0.25; b += scr * 0.27; hh -= scr * 0.1; ro += scr * 0.2; }
      // bolts at the plate corners
      const cx = lx < 64 ? 22 : 106, cy = ly < 64 ? 22 : 106;
      const bdx = lx - cx, bdy = ly - cy, bd = Math.sqrt(bdx * bdx + bdy * bdy);
      if (bd < 7) {
        if (bd < 4.6) {
          const hl = (bdx + bdy < 0 ? 0.20 : -0.10) * (1 - bd / 4.6);
          r += 0.10 + hl; gg += 0.10 + hl; b += 0.11 + hl;
          hh += 0.5 * (1 - bd / 4.6);
        } else {
          const ring = 1 - Math.abs(bd - 5.6) / 1.4;
          r -= 0.22 * ring; gg -= 0.22 * ring; b -= 0.22 * ring;
          hh -= 0.25 * ring;
        }
      }
      // plate seams
      if (seamHi) { r += 0.07; gg += 0.07; b += 0.08; hh += 0.15; }
      if (seam) { r *= 0.42; gg *= 0.42; b *= 0.45; hh -= 0.7; ro += 0.2; }
      px.r = r * 255; px.g = gg * 255; px.b = b * 255;
      px.h = hh; px.rough = ro;
    }, { normalStrength: 2.8 });
  }

  // ---- Glass: teal panels with glowing seams and reflected sky streaks.
  if (want('glass')) {
    const big = fbmField(S, S, 7101, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const streak = noiseField(S, S, 3, 40, 7102);
    const streak2 = noiseField(S, S, 40, 3, 7103);
    const dust = randField(S * S, 7104);
    const ripple = fbmField(S, S, 7105, [[16, 16, 0.6], [36, 36, 0.4]]);
    textures.glass = bakeSurface(S, S, (x, y, u, v, i, px) => {
      const lx = x % 128, ly = y % 128;
      const seam = lx < 2 || ly < 2;
      const seamGlow = (lx >= 2 && lx < 4) || (ly >= 2 && ly < 4);
      const t = clamp01(big[i] * 0.7 + ripple[i] * 0.4 - 0.05);
      let r = mixNum(0.04, 0.11, t), g = mixNum(0.20, 0.44, t), b = mixNum(0.26, 0.54, t);
      const st = sstep(0.60, 0.82, streak[i]) * 0.22 + sstep(0.72, 0.95, streak2[i]) * 0.08;
      r += st * 0.55; g += st * 0.85; b += st * 0.95;
      if (dust[i] > 0.996) { r += 0.2; g += 0.25; b += 0.25; }
      if (seamGlow) { r = 0.22; g = 0.80; b = 0.95; }
      if (seam) { r *= 0.35; g *= 0.35; b *= 0.4; }
      px.r = r * 255; px.g = g * 255; px.b = b * 255;
      px.h = 0.5 + (ripple[i] - 0.5) * 0.5 + (big[i] - 0.5) * 0.3 - (seam ? 0.6 : 0) + (seamGlow ? 0.2 : 0);
      px.rough = 0.07 + (ripple[i] - 0.5) * 0.08 + (seam ? 0.3 : 0) - (seamGlow ? 0.04 : 0);
    }, { normalStrength: 1.8 });
  }

  return textures;
}

// ---------------------------------------------------------------------------
// Ground surfaces (one 1024 tile per theme, repeated 16 times across the plane)
// ---------------------------------------------------------------------------

export function createGroundTextures(kind, accent = '#ff7a2a', accent2 = '#ffd35a') {
  const A = 1024;

  if (kind === 'urban') {
    // Stained concrete pads with joints, aggregate grain and hairline cracks.
    const big = fbmField(A, A, 8101, [[3, 3, 0.5], [7, 7, 0.3], [15, 15, 0.2]]);
    const med = fbmField(A, A, 8102, [[20, 20, 0.6], [46, 46, 0.4]]);
    const grit = noiseField(A, A, 220, 220, 8103);
    const crackF = fbmField(A, A, 8104, [[5, 5, 0.5], [11, 11, 0.3], [23, 23, 0.2]]);
    const stainF = fbmField(A, A, 8105, [[7, 7, 0.6], [15, 15, 0.4]]);
    const grainPx = randField(A * A, 8106);
    return bakeSurface(A, A, (x, y, u, v, i, px) => {
      const lx = x % 512, ly = y % 512;
      const joint = lx < 3 || ly < 3;
      const jointHi = (lx >= 3 && lx < 6) || (ly >= 3 && ly < 6);
      let g = 0.075 + big[i] * 0.075 + (med[i] - 0.5) * 0.05 + (grit[i] - 0.5) * 0.07 + (grainPx[i] - 0.5) * 0.035;
      const crack = sstep(0.955, 0.998, ridge(crackF, i));
      g *= 1 - 0.7 * crack;
      const stain = sstep(0.62, 0.8, stainF[i]);
      g *= 1 - 0.35 * stain;
      if (joint) g *= 0.35;
      if (jointHi) g += 0.05;
      const warm = (big[i] - 0.5) * 0.03;
      px.r = (g + warm) * 255; px.g = g * 250; px.b = (g - warm) * 270;
      px.h = 0.5 + (grit[i] - 0.5) * 0.4 + (grainPx[i] - 0.5) * 0.25 - crack * 0.8 - (joint ? 0.6 : 0) + (jointHi ? 0.15 : 0) + stain * 0.06;
      px.rough = 0.86 - stain * 0.25 + crack * 0.07;
    }, { normalStrength: 2.6 });
  }

  if (kind === 'canyon') {
    // Wavy sandstone strata, erosion crevices and loose pebbles.
    const big = fbmField(A, A, 8201, [[3, 4, 0.5], [7, 9, 0.3], [15, 19, 0.2]]);
    const strata = fbmField(A, A, 8202, [[2, 3, 0.6], [5, 7, 0.4]]);
    const grain = noiseField(A, A, 90, 90, 8203);
    const fine = fbmField(A, A, 8204, [[24, 24, 0.6], [56, 56, 0.4]]);
    const crev = fbmField(A, A, 8205, [[5, 5, 0.5], [11, 11, 0.3], [23, 23, 0.2]]);
    const peb = noiseField(A, A, 190, 190, 8206);
    const grainPx = randField(A * A, 8207);
    return bakeSurface(A, A, (x, y, u, v, i, px) => {
      const phase = v * 14 + (strata[i] - 0.5) * 1.6 + (big[i] - 0.5) * 0.5;
      const band = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
      const band2 = 0.5 + 0.5 * Math.sin(phase * Math.PI * 6.0 + 1.3);
      const t = clamp01(band * 0.55 + band2 * 0.2 + (fine[i] - 0.5) * 0.4 + 0.08);
      let r = mixNum(0.20, 0.50, t), g = mixNum(0.105, 0.27, t), b = mixNum(0.07, 0.145, t);
      const cr = sstep(0.93, 0.997, ridge(crev, i));
      r *= 1 - 0.72 * cr; g *= 1 - 0.72 * cr; b *= 1 - 0.72 * cr;
      if (peb[i] > 0.86) { const p = (peb[i] - 0.86) * 3.2; r += p * 0.32; g += p * 0.24; b += p * 0.16; }
      const gr = (grain[i] - 0.5) * 0.07 + (grainPx[i] - 0.5) * 0.04;
      px.r = (r + gr) * 255; px.g = (g + gr * 0.8) * 255; px.b = (b + gr * 0.6) * 255;
      px.h = 0.5 + (band - 0.5) * 0.35 + (fine[i] - 0.5) * 0.45 + (grain[i] - 0.5) * 0.2 + (peb[i] - 0.5) * 0.3 - cr * 0.8;
      px.rough = 0.96 - cr * 0.05;
    }, { normalStrength: 3.4 });
  }

  if (kind === 'ocean') {
    // Choppy open water with wind-blown foam streaks.
    const big = fbmField(A, A, 8301, [[4, 6, 0.5], [9, 13, 0.3], [19, 27, 0.2]]);
    const ripple = fbmField(A, A, 8302, [[34, 34, 0.5], [70, 70, 0.3], [140, 140, 0.2]]);
    const foamF = fbmField(A, A, 8303, [[7, 9, 0.55], [17, 21, 0.45]]);
    const glint = randField(A * A, 8304);
    return bakeSurface(A, A, (x, y, u, v, i, px) => {
      const crest = sstep(0.58, 0.8, big[i]);
      const foam = sstep(0.72, 0.88, foamF[i]) * 0.55;
      const g0 = 0.08 + big[i] * 0.20 + (ripple[i] - 0.5) * 0.14;
      let r = g0 * 0.10 + crest * 0.03 + foam * 0.30;
      let g = g0 * 0.68 + crest * 0.10 + foam * 0.34;
      let b = g0 * 1.02 + crest * 0.15 + foam * 0.36;
      const sp = glint[i] > 0.994 ? (glint[i] - 0.994) * 110 : 0;
      r += sp * 0.6; g += sp * 0.65; b += sp * 0.7;
      px.r = r * 255; px.g = g * 255; px.b = b * 255;
      px.h = 0.5 + (big[i] - 0.5) * 0.8 + (ripple[i] - 0.5) * 0.6;
      px.rough = 0.09 + crest * 0.14 + foam * 0.38;
    }, { normalStrength: 4.6 });
  }

  if (kind === 'lava') {
    // Cooled basalt plates split by glowing fissures (the map doubles as emissiveMap).
    const big = fbmField(A, A, 8401, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const crackF = fbmField(A, A, 8402, [[3, 3, 0.5], [7, 7, 0.3], [15, 15, 0.2]]);
    const veinF = fbmField(A, A, 8403, [[10, 10, 0.5], [22, 22, 0.3], [47, 47, 0.2]]);
    const ash = noiseField(A, A, 160, 160, 8404);
    const ember = randField(A * A, 8405);
    return bakeSurface(A, A, (x, y, u, v, i, px) => {
      const plate = big[i];
      const g = 0.045 + plate * 0.075 + (ash[i] - 0.5) * 0.045 + (ember[i] - 0.5) * 0.025;
      const c1 = sstep(0.915, 0.992, ridge(crackF, i));
      const c2 = sstep(0.945, 0.998, ridge(veinF, i)) * 0.8;
      const crack = Math.max(c1, c2);
      const hot = clamp01(crack * (0.75 + 0.5 * (veinF[i] - 0.5) + 0.3 * (plate - 0.5)));
      let r = g * 1.05, gg = g * 0.95, b = g * 0.92;
      if (ember[i] > 0.997) { r += 0.6; gg += 0.28; b += 0.06; }
      r = mixNum(r, 1.0, hot); gg = mixNum(gg, 0.62 + 0.3 * hot, hot); b = mixNum(b, 0.10 + 0.35 * hot * hot, hot);
      const halo = sstep(0.80, 0.95, ridge(crackF, i)) * (1 - hot) * 0.5;
      r += halo * 0.65; gg += halo * 0.22; b += halo * 0.03;
      px.r = r * 255; px.g = gg * 255; px.b = b * 255;
      px.h = 0.5 + (plate - 0.5) * 0.5 + (ash[i] - 0.5) * 0.3 - crack * 0.9;
      px.rough = 0.88 - hot * 0.4 + (plate - 0.5) * 0.1;
    }, { normalStrength: 3.0 });
  }

  if (kind === 'ice') {
    // Frozen lake: deep blue ice, bright fracture lines and wind-blown snow.
    const big = fbmField(A, A, 8501, [[3, 3, 0.5], [7, 7, 0.3], [15, 15, 0.2]]);
    const depth = fbmField(A, A, 8502, [[4, 4, 0.6], [9, 9, 0.4]]);
    const crackF = fbmField(A, A, 8503, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
    const fineCrack = fbmField(A, A, 8504, [[13, 13, 0.55], [27, 27, 0.45]]);
    const drift = noiseField(A, A, 4, 26, 8505);
    const snowF = fbmField(A, A, 8601, [[6, 6, 0.5], [13, 13, 0.3], [29, 29, 0.2]]);
    return bakeSurface(A, A, (x, y, u, v, i, px) => {
      const t = clamp01(depth[i] * 0.7 + big[i] * 0.4 - 0.05);
      let r = mixNum(0.08, 0.22, t), g = mixNum(0.22, 0.44, t), b = mixNum(0.32, 0.55, t);
      const driftH = sstep(0.58, 0.8, drift[i]);
      const snow = clamp01(sstep(0.55, 0.8, snowF[i]) * 0.85 + driftH * 0.35);
      r = mixNum(r, 0.80, snow); g = mixNum(g, 0.90, snow); b = mixNum(b, 0.95, snow);
      const c1 = sstep(0.93, 0.997, ridge(crackF, i));
      const c2 = sstep(0.955, 0.998, ridge(fineCrack, i)) * 0.8;
      const cr = Math.max(c1, c2);
      r = mixNum(r, 0.88, cr * 0.85); g = mixNum(g, 0.96, cr * 0.85); b = mixNum(b, 1.0, cr * 0.9);
      px.r = r * 255; px.g = g * 255; px.b = b * 255;
      px.h = 0.5 + (snow - 0.3) * 0.3 + (drift[i] - 0.5) * 0.25 - cr * 0.8 + (big[i] - 0.5) * 0.2;
      px.rough = 0.07 + snow * 0.55 + cr * 0.14 + (big[i] - 0.5) * 0.06;
    }, { normalStrength: 3.2 });
  }

  // ---- orbital: dark deck plates with an accent light grid (map doubles as emissiveMap).
  const acc = hexRgb(accent), acc2 = hexRgb(accent2);
  const big = fbmField(A, A, 8701, [[4, 4, 0.5], [9, 9, 0.3], [19, 19, 0.2]]);
  const brush = noiseField(A, A, 3, 60, 8702);
  const dust = fbmField(A, A, 8703, [[14, 14, 0.5], [33, 33, 0.3], [71, 71, 0.2]]);
  const grainPx = randField(A * A, 8704);
  return bakeSurface(A, A, (x, y, u, v, i, px) => {
    const lx = x % 128, ly = y % 128;
    const seam = lx < 2 || ly < 2;
    const seamGlow = (lx >= 2 && lx < 4) || (ly >= 2 && ly < 4);
    const major = x % 512 < 3 || y % 512 < 3;
    const majorGlow = (x % 512 >= 3 && x % 512 < 6) || (y % 512 >= 3 && y % 512 < 6);
    const g = 0.028 + big[i] * 0.035 + (brush[i] - 0.5) * 0.03 + (grainPx[i] - 0.5) * 0.012;
    let r = g, gg = g, b = g * 1.25;
    const du = sstep(0.6, 0.85, dust[i]) * 0.03;
    r += du; gg += du; b += du * 1.1;
    const glow = seamGlow ? 0.8 : majorGlow ? 1.0 : 0;
    if (glow) {
      const c = majorGlow ? acc2 : acc;
      r = mixNum(r, c[0] * 0.85, glow); gg = mixNum(gg, c[1] * 0.85, glow); b = mixNum(b, c[2] * 0.85, glow);
    }
    if (seam || major) { r *= 0.4; gg *= 0.4; b *= 0.45; }
    px.r = r * 255; px.g = gg * 255; px.b = b * 255;
    px.h = 0.5 + (brush[i] - 0.5) * 0.3 + (big[i] - 0.5) * 0.2 - (seam || major ? 0.7 : 0) + (glow ? 0.15 : 0);
    px.rough = 0.46 + (brush[i] - 0.5) * 0.18 + dust[i] * 0.10 - glow * 0.16 + ((seam || major) ? 0.22 : 0);
  }, { normalStrength: 2.2 });
}

// ---------------------------------------------------------------------------
// Barrier wall: riveted steel plates, rust, grime drips and chipped chevrons
// ---------------------------------------------------------------------------

export function createBarrierTextures(accent = '#ff7a2a') {
  const W = 1024, H = 160;
  const big = fbmField(W, H, 9101, [[3, 2, 0.5], [8, 3, 0.3], [19, 4, 0.2]]);
  const grime = noiseField(W, H, 44, 3, 9102);
  const rustF = fbmField(W, H, 9103, [[6, 3, 0.5], [15, 5, 0.3], [34, 6, 0.2]]);
  const brush = noiseField(W, H, 6, 10, 9104);
  const scratchF = noiseField(W, H, 5, 28, 9105);
  return bakeSurface(W, H, (x, y, u, v, i, px) => {
    const lx = x % 128;
    const seam = lx < 3 || y < 3 || y > H - 4;
    const seamHi = lx >= 3 && lx < 6;
    let g = 0.085 + (v < 0.5 ? (0.5 - v) * 0.05 : -(v - 0.5) * 0.04) + (big[i] - 0.5) * 0.05 + (brush[i] - 0.5) * 0.05;
    const drip = sstep(0.52, 0.8, grime[i]) * (0.55 + 0.45 * (1 - v));
    g *= 1 - 0.35 * drip;
    let r = g * 0.95, gg = g * 0.98, b = g * 1.1;
    const edgeRust = clamp01((v - 0.55) / 0.45) * 0.8 + clamp01(1 - Math.min(lx < 64 ? lx : 128 - lx, 40) / 40) * 0.35;
    const rust = clamp01(sstep(0.58, 0.82, rustF[i]) * (0.35 + edgeRust));
    if (rust > 0) {
      r = mixNum(r, 0.40, rust * 0.8); gg = mixNum(gg, 0.23, rust * 0.8); b = mixNum(b, 0.11, rust * 0.8);
    }
    const scr = sstep(0.90, 0.985, scratchF[i]) * 0.5;
    r += scr * 0.25; gg += scr * 0.25; b += scr * 0.27;
    let hh = 0.5 + (brush[i] - 0.5) * 0.25 + (big[i] - 0.5) * 0.2 + scr * 0.05;
    let ro = 0.42 + rust * 0.45 + drip * 0.2 + scr * 0.2 + (brush[i] - 0.5) * 0.12;
    // bolts beside each seam
    const bdx = lx < 64 ? lx - 14 : lx - 114;
    const bdy = Math.abs(y - 24) < Math.abs(y - (H - 24)) ? y - 24 : y - (H - 24);
    const bd = Math.sqrt(bdx * bdx + bdy * bdy);
    if (bd < 6.5) {
      if (bd < 4.2) {
        const hl = (bdx + bdy < 0 ? 0.2 : -0.1) * (1 - bd / 4.2);
        r += 0.10 + hl; gg += 0.10 + hl; b += 0.11 + hl;
        hh += 0.45 * (1 - bd / 4.2);
      } else {
        const ring = 1 - Math.abs(bd - 5.3) / 1.2;
        r -= 0.12 * ring; gg -= 0.12 * ring; b -= 0.12 * ring;
        hh -= 0.2 * ring;
      }
    }
    if (seamHi) { r += 0.07; gg += 0.07; b += 0.08; hh += 0.15; }
    if (seam) { r *= 0.42; gg *= 0.42; b *= 0.45; hh -= 0.6; ro += 0.1; }
    px.r = r * 255; px.g = gg * 255; px.b = b * 255;
    px.h = hh; px.rough = ro;
  }, {
    normalStrength: 2.4,
    after: (ctx, w, h) => {
      const rand = mulberry32(9107);
      // accent chevrons, then chipped back to dark steel
      ctx.fillStyle = accent;
      for (let x = 0; x < w; x += 128) {
        for (let k = 0; k < 3; k++) {
          const x0 = x + 62 + k * 19;
          ctx.beginPath();
          ctx.moveTo(x0, 26); ctx.lineTo(x0 + 13, 26); ctx.lineTo(x0 - 7, h - 26); ctx.lineTo(x0 - 20, h - 26);
          ctx.closePath();
          ctx.fill();
        }
      }
      for (let i = 0; i < 420; i++) {
        const panel = Math.floor(rand() * 8) * 128;
        const x = panel + 34 + rand() * 80;
        const y = 24 + rand() * (h - 48);
        ctx.globalAlpha = 0.4 + rand() * 0.5;
        ctx.fillStyle = rand() < 0.55 ? '#262b35' : '#3a2a1e';
        ctx.beginPath();
        ctx.ellipse(x, y, 0.8 + rand() * 2.6, 0.8 + rand() * 2.2, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  });
}

// ---------------------------------------------------------------------------
// Start/finish checker, building windows, lane paint, shipping containers
// ---------------------------------------------------------------------------

export function makeCheckerTexture(cols = 12, rows = 2) {
  const tile = 48;
  return makeCanvasTexture(cols * tile, rows * tile, (ctx, w, h) => {
    const rand = mulberry32(5101);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const dark = (x + y) % 2;
        ctx.fillStyle = dark ? '#121318' : '#e9e5d8';
        ctx.fillRect(x * tile, y * tile, tile, tile);
        // rubber marks and grime on each tile
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(60,56,50,0.10)';
        ctx.fillRect(x * tile + rand() * 20, y * tile + rand() * 20, tile * 0.6, tile * 0.4);
      }
    }
    ctx.fillStyle = 'rgba(20,18,22,0.18)';
    for (let i = 0; i < 40; i++) ctx.fillRect(rand() * w, rand() * h, 10 + rand() * 40, 1 + rand() * 3);
    speckle(ctx, w, h, rand, 500, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.12)', 'rgba(80,70,60,0.25)'], 1, 3);
  }, { clampS: true, clampT: true });
}

// Returns { map, emissiveMap }: dark facade with lit/unlit windows, and a glow-only
// copy of the lit windows so the emissive output is independent from the albedo.
export function createWindowTextures(variant = 0) {
  const W = 384, H = 768;
  const palette = variant === 0
    ? ['#ffd28a', '#ffb36b', '#ff7a4a', '#ffe8bf']
    : ['#9be8ff', '#63c7ff', '#ff7bd0', '#d7f4ff'];
  const mapC = document.createElement('canvas'); mapC.width = W; mapC.height = H;
  const glowC = document.createElement('canvas'); glowC.width = W; glowC.height = H;
  const m = mapC.getContext('2d');
  const gl = glowC.getContext('2d');
  const rand = mulberry32(101 + variant * 17);
  // facade: dark concrete with floor ledges
  const base = m.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, variant === 0 ? '#15131d' : '#0c1322');
  base.addColorStop(1, variant === 0 ? '#0d0c13' : '#070c17');
  m.fillStyle = base; m.fillRect(0, 0, W, H);
  gl.fillStyle = '#000'; gl.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    m.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.10)';
    m.fillRect(rand() * W, rand() * H, 8 + rand() * 50, 6 + rand() * 34);
  }
  const cols = 4, rows = 8;
  const cw = W / cols, ch = H / rows;
  for (let r = 0; r < rows; r++) {
    const ly = r * ch;
    m.fillStyle = 'rgba(0,0,0,0.42)'; m.fillRect(0, ly, W, 5);
    m.fillStyle = 'rgba(255,255,255,0.07)'; m.fillRect(0, ly + 5, W, 2);
    for (let c = 0; c < cols; c++) {
      // pilaster shading at the column edges
      m.fillStyle = 'rgba(0,0,0,0.30)'; m.fillRect(c * cw, ly, 3, ch);
      m.fillStyle = 'rgba(255,255,255,0.04)'; m.fillRect(c * cw + cw - 2, ly, 2, ch);
      const x = c * cw + 20, y = ly + 12, ww = cw - 40, wh = ch - 30;
      const lit = rand() < 0.58;
      m.fillStyle = '#04050a'; m.fillRect(x - 4, y - 4, ww + 8, wh + 8);
      m.fillStyle = 'rgba(255,255,255,0.10)'; m.fillRect(x - 4, y + wh + 4, ww + 8, 3);
      if (lit) {
        const col = palette[Math.floor(rand() * palette.length)];
        const bright = 0.5 + rand() * 0.5;
        const lg = m.createLinearGradient(x, y, x, y + wh);
        lg.addColorStop(0, col); lg.addColorStop(1, shadeHex(col, 0.45));
        m.globalAlpha = Math.min(1, bright + 0.15); m.fillStyle = lg; m.fillRect(x, y, ww, wh); m.globalAlpha = 1;
        // blinds across the top part
        if (rand() < 0.6) {
          const bh = wh * (0.18 + rand() * 0.4);
          m.fillStyle = 'rgba(0,0,0,0.30)';
          for (let s = 0; s < bh; s += 5) m.fillRect(x, y + s, ww, 2);
          m.fillStyle = 'rgba(0,0,0,0.22)'; m.fillRect(x, y, ww, bh);
        }
        // interior silhouettes
        if (rand() < 0.5) {
          m.fillStyle = 'rgba(0,0,0,0.35)';
          const sw = ww * (0.2 + rand() * 0.3);
          m.fillRect(x + rand() * (ww - sw), y + wh * 0.55, sw, wh * 0.45);
        }
        const gg = gl.createLinearGradient(x, y, x, y + wh);
        gg.addColorStop(0, col); gg.addColorStop(1, shadeHex(col, 0.5));
        gl.globalAlpha = 0.35 + bright * 0.55; gl.fillStyle = gg; gl.fillRect(x, y, ww, wh); gl.globalAlpha = 1;
        if (rand() < 0.45) { gl.fillStyle = '#000'; gl.fillRect(x + ww * 0.48, y, 4, wh); }
      } else {
        const dg = m.createLinearGradient(x, y, x + ww, y + wh);
        dg.addColorStop(0, '#0c1420'); dg.addColorStop(0.5, '#0a1019'); dg.addColorStop(1, '#060a10');
        m.fillStyle = dg; m.fillRect(x, y, ww, wh);
        m.save(); m.beginPath(); m.rect(x, y, ww, wh); m.clip();
        m.fillStyle = 'rgba(150,190,230,0.08)';
        m.beginPath(); m.moveTo(x, y + wh * 0.5); m.lineTo(x + ww, y); m.lineTo(x + ww, y + wh * 0.3); m.lineTo(x, y + wh * 0.95); m.closePath(); m.fill();
        m.restore();
      }
      // mullions
      m.fillStyle = 'rgba(4,6,10,0.85)'; m.fillRect(x + ww * 0.5 - 2, y, 4, wh); m.fillRect(x, y + wh * 0.42, ww, 3);
      // grime streak under the sill
      if (rand() < 0.5) { m.fillStyle = 'rgba(0,0,0,0.22)'; m.fillRect(x + rand() * ww * 0.6, y + wh + 8, 4 + rand() * 10, 8 + rand() * 22); }
      // AC unit
      if (rand() < 0.3) { m.fillStyle = '#1c2030'; m.fillRect(x + ww - 18, y + wh + 8, 16, 9); m.fillStyle = 'rgba(0,0,0,0.5)'; m.fillRect(x + ww - 15, y + wh + 10, 10, 5); }
    }
  }
  // weather stains: vertical streaks
  for (let i = 0; i < 40; i++) {
    m.fillStyle = 'rgba(0,0,0,0.10)';
    m.fillRect(rand() * W, rand() * H * 0.5, 2 + rand() * 6, 40 + rand() * 200);
  }
  const mk = (canvas) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  return { map: mk(mapC), emissiveMap: mk(glowC) };
}

// Worn lane paint: a colour strip with chipped alpha so the asphalt shows through.
export function makePaintTexture(color = '#ece8dc') {
  return makeCanvasTexture(256, 64, (ctx, w, h) => {
    const rand = mulberry32(hashString(color) & 0xffff);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
      ctx.fillRect(rand() * w, rand() * h, 10 + rand() * 50, 2 + rand() * 8);
    }
    ctx.fillStyle = 'rgba(20,20,24,0.35)';
    for (let i = 0; i < 40; i++) {
      const edge = rand() < 0.5 ? 0 : h - 4;
      ctx.fillRect(rand() * w, edge + rand() * 4, 6 + rand() * 18, 2 + rand() * 4);
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (let i = 0; i < 70; i++) {
      ctx.globalAlpha = 0.45 + rand() * 0.5;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 1 + rand() * 5, 1 + rand() * 3, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 14; i++) ctx.fillRect(rand() * w, rand() * h, 8 + rand() * 30, 1 + rand() * 1.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }, { clampT: true, aniso: 8 });
}

// Rock face for cliffs, mesas and boulders: wavy strata bands, cracks, grit and an
// optional snow cap on the top edge (the top row of the canvas maps to the top of the mesh).
export function makeRockTexture(base = '#5a3324', opts = {}) {
  const { snow = 0 } = opts;
  const W = 256, H = 256;
  return makeCanvasTexture(W, H, (ctx, w, h) => {
    const rand = mulberry32(hashString(base) * 31 + 77);
    const [br, bg, bb] = hexRgb(base);
    // dark base shows through between bands as bedding shadows
    ctx.fillStyle = shadeHex(base, 0.5);
    ctx.fillRect(0, 0, w, h);
    const bands = 10 + Math.floor(rand() * 5);
    for (let b = 0; b < bands; b++) {
      const y0 = (b / bands) * h, y1 = ((b + 1) / bands) * h;
      const f = 0.66 + rand() * 0.62;
      const k = 1 + Math.floor(rand() * 2), ph = rand() * 6.28, ph2 = rand() * 6.28;
      const amp = 3 + rand() * 6;
      const wave = (x) => Math.sin((x / w) * Math.PI * 2 * k + ph) * amp + Math.sin((x / w) * Math.PI * 2 * (k + 1) + ph2) * amp * 0.5;
      ctx.fillStyle = `rgb(${Math.round(br * 255 * f)},${Math.round(bg * 255 * f)},${Math.round(bb * 255 * f)})`;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) ctx.lineTo(x, y0 + wave(x) - 2);
      for (let x = w; x >= 0; x -= 4) ctx.lineTo(x, y1 + wave(x) + 2);
      ctx.closePath();
      ctx.fill();
    }
    // vertical water streaks and cracks
    for (let i = 0; i < 16; i++) {
      let x = rand() * w, y = rand() * h;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1 + rand() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const len = 18 + rand() * 70;
      for (let s = 0; s < 5; s++) { x += (rand() - 0.5) * 14; y += len / 5; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    speckle(ctx, w, h, rand, 900, ['rgba(255,255,255,0.07)', 'rgba(0,0,0,0.16)', 'rgba(0,0,0,0.08)'], 1, 3);
    if (snow > 0) {
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.58);
      g.addColorStop(0, `rgba(232,246,255,${0.94 * snow})`);
      g.addColorStop(0.45, `rgba(214,238,252,${0.58 * snow})`);
      g.addColorStop(1, 'rgba(210,235,250,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h * 0.58);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(226,243,255,${(0.25 + rand() * 0.5) * snow})`;
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h * 0.42, 8 + rand() * 18, 3 + rand() * 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, { aniso: 4 });
}

// Corrugated shipping container side: ribs, rails, grime, rust and stencil marks.
export function makeContainerTexture(color = '#1f6f78') {
  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    const rand = mulberry32(hashString(color) & 0xffff);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 18) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x, 16, 5, h - 32);
      ctx.fillStyle = 'rgba(0,0,0,0.26)'; ctx.fillRect(x + 9, 16, 6, h - 32);
      ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(x + 15, 16, 3, h - 32);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(0, 0, w, 16); ctx.fillRect(0, h - 16, w, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, 16, w, 3); ctx.fillRect(0, h - 19, w, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fillRect(0, 0, 12, h); ctx.fillRect(w - 12, 0, 12, h);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 40, 1 + rand() * 3);
    }
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `rgba(${86 + rand() * 30},${50 + rand() * 20},${24 + rand() * 12},${0.25 + rand() * 0.3})`;
      ctx.fillRect(rand() * w, 16 + rand() * 40, 3 + rand() * 8, 20 + rand() * 70);
      if (rand() < 0.5) ctx.fillRect(rand() * w, h - 26 - rand() * 20, 4 + rand() * 14, 4 + rand() * 10);
    }
    ctx.fillStyle = 'rgba(240,238,228,0.55)';
    ctx.fillRect(40, 44, 46, 12); ctx.fillRect(40, 62, 28, 5);
    ctx.fillRect(w - 120, 44, 60, 12); ctx.fillRect(w - 104, 62, 32, 5);
  }, { aniso: 8 });
}

function fitFont(ctx, text, maxWidth, startSize, family, weight = '700') {
  let size = startSize;
  do {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  } while (size > 14);
  return size;
}

export function drawSignCanvas(ctx, w, h, opts) {
  const {
    title = '',
    sub = '',
    accent = '#ff7a2a',
    accent2 = '#ffd35a',
    tag = '',
    dark = '#07090d',
    titleScale = 1,
  } = opts;
  ctx.clearRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, dark);
  g.addColorStop(1, '#11141c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Diagonal speed stripes
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(5, w * 0.012);
  for (let x = -h; x < w + h; x += Math.max(24, w * 0.045)) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h * 0.7, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Top/bottom trims
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, Math.max(4, h * 0.045));
  ctx.fillStyle = accent2;
  ctx.fillRect(0, h - Math.max(3, h * 0.03), w, Math.max(3, h * 0.03));
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, Math.max(8, w * 0.018), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  const padL = Math.max(22, w * 0.06);
  const padR = Math.max(18, w * 0.04);
  const availW = w - padL - padR;
  const hasSub = Boolean(sub);
  const titleArea = hasSub ? h * 0.62 : h * 0.84;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const family = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';
  const titleSize = fitFont(ctx, title, availW, Math.round(titleArea * 0.94 * titleScale), family) * titleScale;
  const titleY = hasSub ? h * 0.39 : h * 0.5;
  ctx.save();
  ctx.font = `400 ${titleSize}px ${family}`;
  ctx.fillStyle = '#f6f3ea';
  ctx.shadowColor = accent;
  ctx.shadowBlur = Math.max(8, h * 0.06);
  ctx.fillText(title, padL, titleY);
  ctx.restore();

  if (hasSub) {
    const subFam = '"Chakra Petch", "Rajdhani", Arial, sans-serif';
    const subSize = fitFont(ctx, sub, availW, Math.round(h * 0.19), subFam, '600');
    ctx.font = `600 ${subSize}px ${subFam}`;
    ctx.fillStyle = accent2;
    ctx.fillText(sub, padL, h * 0.79);
  }
  if (tag) {
    const tagFam = '"Share Tech Mono", monospace';
    const ts = Math.round(h * 0.14);
    ctx.font = `400 ${ts}px ${tagFam}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(244,241,234,0.72)';
    ctx.fillText(tag, w - padR, h * 0.16);
  }
}

export function makeSignMaterial(opts = {}) {
  const w = opts.texW || 1024;
  const h = opts.texH || 224;
  const tex = makeCanvasTexture(w, h, (ctx, cw, ch) => drawSignCanvas(ctx, cw, ch, opts), { clampS: true, clampT: true });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: Boolean(opts.transparent), side: THREE.DoubleSide });
}

export function makeBillboardMaterial(opts = {}) {
  const w = 768, h = 384;
  const { title, sub, tag, accent = '#ff7a2a', accent2 = '#ffd35a' } = opts;
  const tex = makeCanvasTexture(w, h, (ctx, cw, ch) => {
    ctx.clearRect(0, 0, cw, ch);
    const g = ctx.createLinearGradient(0, 0, cw, ch);
    g.addColorStop(0, '#080a0f');
    g.addColorStop(1, opts.bg || '#17131f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
    // border
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, cw - 16, ch - 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, cw - 40, ch - 40);
    // huge faded number / stripes
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 20;
    for (let x = -ch; x < cw + ch; x += 85) {
      ctx.beginPath(); ctx.moveTo(x, ch); ctx.lineTo(x + 240, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const fam = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';
    const tSize = fitFont(ctx, title, cw - 96, 170, fam);
    ctx.font = `400 ${tSize}px ${fam}`;
    ctx.fillStyle = '#fff8e8';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 26;
    ctx.fillText(title, 48, 130);
    ctx.shadowBlur = 0;
    if (sub) {
      const sSize = fitFont(ctx, sub, cw - 96, 78, fam);
      ctx.font = `400 ${sSize}px ${fam}`;
      ctx.fillStyle = accent2;
      ctx.fillText(sub, 48, 252);
    }
    if (tag) {
      ctx.font = '600 22px "Chakra Petch", Arial, sans-serif';
      ctx.fillStyle = 'rgba(244,241,234,0.78)';
      ctx.fillText(tag, 50, ch - 52);
    }
    ctx.fillStyle = accent;
    ctx.fillRect(48, ch - 36, 160, 6);
  }, { clampS: true, clampT: true });
  return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
}

// ---------------------------------------------------------------------------
// Vehicle surfaces: paint, carbon, glass, metal, wheels, lamps, exhaust
// ---------------------------------------------------------------------------

// Read a grayscale canvas into a Float32Array (0..1, canvas row order).
function canvasGray(canvas) {
  const w = canvas.width, h = canvas.height;
  const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = d[i * 4] / 255;
  return out;
}

function grayCanvas(w, h, fill = '#808080') {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = fill; x.fillRect(0, 0, w, h);
  return [c, x];
}

// Texture set from separately painted canvases: colour, height (normal) and roughness.
function canvasSurface(colorC, roughC, heightC, opts = {}) {
  const { normalStrength = 2, aniso = 8, clamp: doClamp = false } = opts;
  const w = colorC.width, h = colorC.height;
  const wrap = doClamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  const map = new THREE.CanvasTexture(colorC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = wrap; map.wrapT = wrap; map.anisotropy = aniso;
  const res = { map };
  if (heightC) {
    res.normalMap = normalTexture(canvasGray(heightC), w, h, normalStrength, aniso);
    res.normalMap.wrapS = wrap; res.normalMap.wrapT = wrap;
  }
  if (roughC) {
    res.roughnessMap = roughTexture(canvasGray(roughC), w, h, aniso);
    res.roughnessMap.wrapS = wrap; res.roughnessMap.wrapT = wrap;
  }
  return res;
}

function glowTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

// Lens set: one draw(ctx, mode) routine paints the colour ('c'), glow ('g'), height ('h')
// and roughness ('r') canvases; the glow canvas becomes a clamped emissive map.
function lensSurface(W, H, draw, normalStrength) {
  const [colC, col] = grayCanvas(W, H);
  const [glowC, gl] = grayCanvas(W, H, '#000');
  const [hgtC, hg] = grayCanvas(W, H);
  const [rghC, rg] = grayCanvas(W, H);
  draw(col, 'c'); draw(gl, 'g'); draw(hg, 'h'); draw(rg, 'r');
  const surf = canvasSurface(colC, rghC, hgtC, { normalStrength, clamp: true });
  surf.emissiveMap = glowTexture(glowC);
  return surf;
}

// Set the repeat of every map in a baked surface (emissiveMap exists only on lens sets).
function setRepeat(surf, rx, ry = rx) {
  for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) {
    if (surf[k]) surf[k].repeat.set(rx, ry);
  }
}

// Brushed metal disc sample: concentric lathe rings and angular streak noise, from
// centre (0.5, 0.5). Used by wheel faces and the showroom turntable deck.
function discBrush(u, v, noise, { count, ringCount, wobble, lobes, twist }) {
  const dx = u - 0.5, dy = v - 0.5;
  const rad = Math.sqrt(dx * dx + dy * dy) * 2;
  const ang = Math.atan2(dy, dx);
  const rings = 0.5 + 0.5 * Math.sin(rad * Math.PI * 2 * ringCount + Math.sin(ang * lobes) * wobble);
  const ai = ((ang / (Math.PI * 2) + 0.5) * count + rad * twist) % count;
  const a0 = Math.floor(ai), af = ai - a0, as = af * af * (3 - 2 * af);
  const streak = noise[a0 % count] * (1 - as) + noise[(a0 + 1) % count] * as;
  return { rad, rings, streak };
}

// Car paint: metallic flake, road film, run-off streaks and stone chips on the tone
// map, orange-peel normal, and a gloss map centred on 0.5. Materials multiply the
// gloss map by a scalar, so races can stay duller than the showroom.
function bakePaintMaps() {
  const S = 512;
  const cloud = fbmField(S, S, 7101, [[3, 3, 0.55], [7, 7, 0.3], [15, 15, 0.15]]);
  const fine = fbmField(S, S, 7102, [[36, 36, 0.55], [84, 84, 0.45]]);
  const grain = noiseField(S, S, 240, 240, 7103);
  const wipeH = noiseField(S, S, 3, 70, 7104);
  const wipeV = noiseField(S, S, 70, 3, 7105);
  const swirl = noiseField(S, S, 26, 26, 7106);
  const dust = fbmField(S, S, 7107, [[5, 5, 0.6], [13, 13, 0.4]]);
  const streak = noiseField(S, S, 5, 96, 7108);
  const flake = randField(S * S, 7109);
  const chips = randField(S * S, 7110);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    const wl = sstep(0.965, 0.995, ridge(wipeH, i)) + sstep(0.97, 0.995, ridge(wipeV, i)) * 0.8;
    const sw = sstep(0.975, 0.998, ridge(swirl, i));
    const scuff = sstep(0.72, 0.92, dust[i]);
    const film = sstep(0.54, 0.88, cloud[i] * 0.55 + dust[i] * 0.45);
    const run = sstep(0.62, 0.9, streak[i]) * 0.45;
    const fl = flake[i];
    const spark = fl > 0.935 ? (fl - 0.935) / 0.065 : 0;
    const darkFl = fl < 0.06 ? 1 - fl / 0.06 : 0;
    const chip = chips[i] > 0.9978 ? 1 : 0;
    const dirt = clamp01(film * 0.55 + run * 0.6 + scuff * 0.35);
    let tone = 0.875 + (cloud[i] - 0.5) * 0.06 + (fine[i] - 0.5) * 0.035 + (grain[i] - 0.5) * 0.02
      + spark * 0.15 - darkFl * 0.11 - scuff * 0.04 - wl * 0.03 + dirt * 0.07;
    tone = clamp01(tone) * (1 - chip * 0.58);
    px.r = clamp01(tone * (1 + dirt * 0.03)) * 255;
    px.g = clamp01(tone * (1 - dirt * 0.03)) * 255;
    px.b = clamp01(tone * (1 - dirt * 0.13)) * 255;
    px.h = 0.5 + (fine[i] - 0.5) * 0.07 + (grain[i] - 0.5) * 0.04 + (cloud[i] - 0.5) * 0.03
      + (spark - darkFl) * 0.02 - chip * 0.3 - wl * 0.01;
    px.rough = clamp01(0.44 + (cloud[i] - 0.5) * 0.32 + (fine[i] - 0.5) * 0.1 + scuff * 0.28 + wl * 0.26 + sw * 0.24 + dirt * 0.26 - spark * 0.08);
  }, { normalStrength: 1.1 });
}

// Carbon fibre: 2x2 twill weave with fibre striations and resin gloss variation.
function bakeCarbonMaps() {
  const S = 256, cell = 16;
  const cloud = fbmField(S, S, 7201, [[4, 4, 0.6], [10, 10, 0.4]]);
  const dust = fbmField(S, S, 7202, [[6, 6, 0.55], [16, 16, 0.45]]);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    const lx = (x % cell) / cell, ly = (y % cell) / cell;
    const over = (((cx + cy) & 3) < 2);
    const across = over ? ly : lx, along = over ? lx : ly;
    const prof = Math.pow(Math.sin(Math.PI * across), 0.7);
    const fib = 0.5 + 0.5 * Math.sin(across * Math.PI * 10 + Math.sin(along * Math.PI * 2) * 0.8 + cx * 0.9 + cy * 1.3);
    const seam = 1 - sstep(0.0, 0.09, Math.min(across, 1 - across));
    const scuff = sstep(0.7, 0.92, dust[i]);
    let tone = (over ? 0.105 : 0.058) * (0.72 + fib * 0.42 + prof * 0.34) + (cloud[i] - 0.5) * 0.02 + scuff * 0.075;
    tone *= 1 - seam * 0.35;
    const r = clamp01(tone) * 255;
    px.r = r; px.g = r * 1.02; px.b = r * 1.12;
    px.h = 0.3 + prof * 0.46 + fib * 0.1 - seam * 0.18 + (cloud[i] - 0.5) * 0.05;
    px.rough = clamp01((over ? 0.32 : 0.52) + (fib - 0.5) * 0.14 + (cloud[i] - 0.5) * 0.24 + scuff * 0.34 + seam * 0.2);
  }, { normalStrength: 2.4 });
}

// Side glass: dark tint with a thin dust film, smudges, water spots and wipe lines
// on the gloss map, roller-wave distortion on the normal map.
function bakeGlassMaps() {
  const S = 512;
  const smudge = fbmField(S, S, 7301, [[2, 2, 0.5], [5, 5, 0.3], [11, 11, 0.2]]);
  const dust = fbmField(S, S, 7302, [[4, 4, 0.55], [9, 9, 0.45]]);
  const spots = noiseField(S, S, 30, 30, 7303);
  const wipeH = noiseField(S, S, 70, 4, 7304);
  const wipeV = noiseField(S, S, 4, 40, 7305);
  const fine = noiseField(S, S, 150, 150, 7306);
  const wave = fbmField(S, S, 7307, [[3, 3, 0.6], [8, 8, 0.4]]);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    const dustF = sstep(0.52, 0.86, dust[i] * 0.72 + smudge[i] * 0.28);
    const ring = sstep(0.60, 0.64, spots[i]) * (1 - sstep(0.64, 0.70, spots[i]));
    const drop = sstep(0.70, 0.76, spots[i]);
    const wipe = sstep(0.958, 0.995, ridge(wipeH, i)) * 0.7 + sstep(0.965, 0.995, ridge(wipeV, i)) * 0.4;
    const lum = clamp01(0.07 + dustF * 0.17 + ring * 0.11 + drop * 0.06 - wipe * 0.04 + (fine[i] - 0.5) * 0.025);
    px.r = lum * 0.8 * 255; px.g = lum * 0.92 * 255; px.b = lum * 1.06 * 255;
    px.h = 0.5 + (wave[i] - 0.5) * 0.26 + drop * 0.07 + ring * 0.04;
    px.rough = clamp01(0.035 + dustF * 0.28 + ring * 0.22 + drop * 0.09 + (smudge[i] - 0.5) * 0.05 + wipe * 0.07);
  }, { normalStrength: 0.8 });
}

// Windshield: darker tinted glass with a ceramic frit border (solid edge plus a dot
// matrix fade), a shaded top band, dust and cleaner wiper-swept arcs.
function bakeWindshieldMaps() {
  const W = 512, H = 256;
  const smudge = fbmField(W, H, 7311, [[2, 3, 0.5], [5, 7, 0.3], [11, 14, 0.2]]);
  const dust = fbmField(W, H, 7312, [[4, 3, 0.55], [9, 6, 0.45]]);
  const spots = noiseField(W, H, 30, 16, 7313);
  const fine = noiseField(W, H, 150, 80, 7314);
  const wave = fbmField(W, H, 7315, [[3, 2, 0.6], [8, 6, 0.4]]);
  const asp = W / H;
  return bakeSurface(W, H, (x, y, u, v, i, px) => {
    const edge = Math.min(x, W - 1 - x, y, H - 1 - y);
    const solid = 1 - sstep(5, 10, edge);
    const dots = (edge < 30 && ((x + y) & 1) === 0) ? 1 - sstep(10, 30, edge) : 0;
    const frit = clamp01(Math.max(solid, dots * 0.92));
    // Two wiper sweeps leave cleaner arcs across the lower half.
    const a1 = Math.abs(Math.hypot((u - 0.32) * asp, v - 0.06) - 0.5);
    const a2 = Math.abs(Math.hypot((u - 0.68) * asp, v - 0.06) - 0.5);
    const swept = (1 - sstep(0.025, 0.075, Math.min(a1, a2))) * sstep(0.02, 0.1, v) * (1 - sstep(0.62, 0.72, v));
    const dustF = sstep(0.5, 0.86, dust[i] * 0.72 + smudge[i] * 0.28) * (1 - swept * 0.8);
    const ring = sstep(0.60, 0.64, spots[i]) * (1 - sstep(0.64, 0.70, spots[i]));
    const topBand = 1 - sstep(0.0, 0.22, v);
    let lum = clamp01(0.065 + dustF * 0.17 + ring * 0.09 + (fine[i] - 0.5) * 0.025 + swept * 0.025) * (1 - topBand * 0.35);
    lum = mixNum(lum, 0.012, frit);
    px.r = lum * 0.8 * 255; px.g = lum * 0.92 * 255; px.b = lum * 1.06 * 255;
    px.h = 0.5 + (wave[i] - 0.5) * 0.24 + ring * 0.03 - frit * 0.12;
    px.rough = clamp01(mixNum(0.035 + dustF * 0.26 + ring * 0.2 + (smudge[i] - 0.5) * 0.04, 0.55, frit));
  }, { normalStrength: 0.7 });
}

// Chrome and bare metal: brushed streaks, hairline scratches, tarnish and water haze.
function bakeMetalMaps() {
  const S = 256;
  const cloud = fbmField(S, S, 7401, [[3, 3, 0.5], [8, 8, 0.3], [18, 18, 0.2]]);
  const brushedH = noiseField(S, S, 3, 90, 7402);
  const brushedV = noiseField(S, S, 90, 3, 7403);
  const scratch = noiseField(S, S, 14, 70, 7404);
  const tarnish = fbmField(S, S, 7405, [[5, 5, 0.6], [12, 12, 0.4]]);
  const grain = noiseField(S, S, 150, 150, 7406);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    const br = (brushedH[i] - 0.5) * 0.55 + (brushedV[i] - 0.5) * 0.25;
    const sc = sstep(0.955, 0.995, ridge(scratch, i)) * 0.8;
    const tar = sstep(0.55, 0.9, tarnish[i]);
    const tone = clamp01(0.94 + (cloud[i] - 0.5) * 0.07 + br * 0.09 + sc * 0.08 - tar * 0.07 + (grain[i] - 0.5) * 0.02);
    const c = tone * 255;
    px.r = c; px.g = c; px.b = c * 1.01;
    px.h = 0.5 + br * 0.35 + sc * 0.2 + (grain[i] - 0.5) * 0.1;
    px.rough = clamp01(0.5 + (cloud[i] - 0.5) * 0.3 + br * 0.34 + tar * 0.36 + sc * 0.3);
  }, { normalStrength: 1.6 });
}

// Rim face: lathe rings, radial brushing, brake dust near the hub and curb scuffs.
function bakeRimMaps() {
  const S = 256;
  const angNoise = randField(720, 7502);
  const dust = fbmField(S, S, 7503, [[3, 3, 0.6], [7, 7, 0.4]]);
  const scuff = noiseField(S, S, 16, 16, 7504);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    const { rad, rings, streak } = discBrush(u, v, angNoise, { count: 720, ringCount: 34, wobble: 0.6, lobes: 3, twist: 26 });
    const dustAmt = sstep(0.42, 0.86, dust[i] * 0.72 + (1 - clamp01(rad)) * 0.32);
    const scuffAmt = sstep(0.8, 0.94, rad) * sstep(0.52, 0.82, scuff[i]);
    const recess = 0.52 + 0.48 * sstep(0.42, 0.7, rad);
    const tone = (0.8 + (rings - 0.5) * 0.1 + (streak - 0.5) * 0.1 - dustAmt * 0.14 - scuffAmt * 0.2) * recess;
    const c = clamp01(tone) * 255;
    px.r = c; px.g = c * 0.99; px.b = c * 0.97;
    px.h = 0.5 + (rings - 0.5) * 0.24 + (streak - 0.5) * 0.14 + dustAmt * 0.05 - scuffAmt * 0.12;
    px.rough = clamp01(0.5 + (streak - 0.5) * 0.34 + (rings - 0.5) * 0.1 + dustAmt * 0.38 + scuffAmt * 0.25 + (1 - recess) * 0.2);
  }, { normalStrength: 1.8 });
}

// Brake disc face: lathe-brushed steel with cross-drilled holes, wear marks and dark
// dust near the hub. Mapped onto the cylinder cap (centre 0.5, 0.5).
function bakeBrakeMaps() {
  const S = 256;
  const angNoise = randField(540, 7512);
  const dust = fbmField(S, S, 7513, [[3, 3, 0.6], [7, 7, 0.4]]);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    const { rad, rings, streak } = discBrush(u, v, angNoise, { count: 540, ringCount: 46, wobble: 0.35, lobes: 2, twist: 18 });
    const a = Math.atan2(v - 0.5, u - 0.5);
    const holeRing = (r0, n, ph) => {
      const k = ((a / (Math.PI * 2) + 0.5) * n + ph) % 1;
      const hx = (k - 0.5) * ((Math.PI * 2) / n) * rad * S;
      const hy = (rad - r0) * (S / 2);
      return 1 - sstep(3.2, 5.2, Math.hypot(hx, hy));
    };
    const holes = Math.max(holeRing(0.42, 18, 0), holeRing(0.56, 24, 0.5));
    const wear = sstep(0.42, 0.84, dust[i]) * 0.5 + (1 - clamp01(rad)) * 0.25;
    let tone = 0.74 + (rings - 0.5) * 0.14 + (streak - 0.5) * 0.14 - wear * 0.2 - holes * 0.65;
    const hub = 1 - sstep(0.2, 0.26, rad);
    tone = mixNum(tone, 0.3, hub);
    const c = clamp01(tone) * 255;
    px.r = c; px.g = c * 0.99; px.b = c * 0.97;
    px.h = 0.5 + (rings - 0.5) * 0.18 + (streak - 0.5) * 0.1 - holes * 0.4 - hub * 0.1;
    px.rough = clamp01(0.34 + (streak - 0.5) * 0.28 + (rings - 0.5) * 0.08 + wear * 0.4 + holes * 0.4);
  }, { normalStrength: 2.2 });
}

// Plain black rubber for tire shoulders and trim.
function bakeRubberMaps() {
  const S = 128;
  const cloud = fbmField(S, S, 7601, [[4, 4, 0.6], [10, 10, 0.4]]);
  const grain = noiseField(S, S, 60, 60, 7602);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    px.h = 0.5 + (grain[i] - 0.5) * 0.32 + (cloud[i] - 0.5) * 0.12;
    px.rough = clamp01(0.86 + (cloud[i] - 0.5) * 0.24 + (grain[i] - 0.5) * 0.1);
  }, { normalStrength: 1.4, noColor: true });
}

// Tire tread: four circumferential grooves, chevron lateral grooves, sipes, dusty cuts.
// u wraps around the tire, v runs across the tread width.
function bakeTreadMaps() {
  const W = 512, H = 256, blocks = 20;
  const grain = noiseField(W, H, 180, 90, 7611);
  const worn = fbmField(W, H, 7612, [[3, 2, 0.6], [7, 4, 0.4]]);
  const grooves = [0.21, 0.40, 0.60, 0.79];
  return bakeSurface(W, H, (x, y, u, v, i, px) => {
    const half = Math.abs(v - 0.5) * 2;
    let gv = 9;
    for (const g of grooves) gv = Math.min(gv, Math.abs(v - g));
    const circ = 1 - sstep(0.013, 0.025, gv);
    const phase = ((u * blocks + half * 0.55) % 1 + 1) % 1;
    const latW = 0.055 + half * 0.028;
    const lat = (1 - sstep(latW * 0.5, latW, Math.abs(phase - 0.5))) * sstep(0.055, 0.1, Math.abs(v - 0.5));
    const sp = ((u * blocks * 2 + half * 1.4) % 1 + 1) % 1;
    const sipe = (1 - sstep(0.02, 0.045, Math.abs(sp - 0.5))) * (1 - circ) * (0.3 + half * 0.45);
    const groove = clamp01(Math.max(circ, lat, sipe * 0.75));
    const edge = sstep(0.86, 1.0, half);
    const crown = 0.63 - edge * 0.13 + (worn[i] - 0.5) * 0.06 + (grain[i] - 0.5) * 0.05;
    px.h = mixNum(crown, 0.24 + (grain[i] - 0.5) * 0.06, groove);
    const wear = 0.3 + sstep(0.35, 0.8, worn[i]) * 0.5;
    const blockTone = 0.09 + wear * 0.045 + (grain[i] - 0.5) * 0.02;
    const dirtTone = 0.175 + (grain[i] - 0.5) * 0.05;
    const c = mixNum(blockTone, dirtTone, groove);
    px.r = c * 255; px.g = c * 0.97 * 255; px.b = c * 0.92 * 255;
    px.rough = clamp01(mixNum(0.74 + (worn[i] - 0.5) * 0.14, 0.96, groove));
  }, { normalStrength: 3.2 });
}

// Raised lettering curved around a circle, upright on the top arc or the bottom arc.
function drawArcText(ctx, text, cx, cy, radius, centerAngle, bottom, fontScale = 0.185) {
  const fontPx = Math.round(radius * fontScale);
  ctx.save();
  ctx.font = `900 ${fontPx}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...text];
  const gap = fontPx * 0.16;
  const widths = chars.map((ch) => ctx.measureText(ch).width + gap);
  const total = widths.reduce((a, b) => a + b, 0);
  const span = total / radius;
  const dir = bottom ? -1 : 1;
  let a = -span / 2;
  for (let i = 0; i < chars.length; i++) {
    const w = widths[i];
    const off = a + w / 2 / radius;
    const angle = centerAngle + dir * off;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle + (bottom ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    a += w / radius;
  }
  ctx.restore();
}

// Tire sidewall: concentric mould ribs, a rim-protector bead, small near-black
// lettering, size and DOT codes, curb scuffs and a dust film.
function bakeSidewallMaps() {
  const S = 512, C = S / 2;
  const [colC, col] = grayCanvas(S, S, '#131317');
  const [hgtC, hgt] = grayCanvas(S, S, '#5e5e5e');
  const [rghC, rgh] = grayCanvas(S, S, '#e2e2e2');
  const rand = mulberry32(8101);
  const g = col.createRadialGradient(C, C, S * 0.12, C, C, S * 0.5);
  g.addColorStop(0, '#17171b'); g.addColorStop(0.62, '#111115'); g.addColorStop(1, '#0a0a0c');
  col.fillStyle = g; col.fillRect(0, 0, S, S);
  for (let r = 152; r <= 244; r += 4) {
    col.strokeStyle = 'rgba(255,255,255,0.028)'; col.lineWidth = 1;
    col.beginPath(); col.arc(C, C, r, 0, Math.PI * 2); col.stroke();
    col.strokeStyle = 'rgba(0,0,0,0.22)';
    col.beginPath(); col.arc(C, C, r + 1.6, 0, Math.PI * 2); col.stroke();
    hgt.strokeStyle = 'rgba(255,255,255,0.16)'; hgt.lineWidth = 1;
    hgt.beginPath(); hgt.arc(C, C, r, 0, Math.PI * 2); hgt.stroke();
  }
  // Rim-protector bead, bead ring and shoulder seam.
  for (const [rad, lw, cStyle, hStyle, rStyle] of [
    [168, 6, '#202026', '#d4d4d4', '#b6b6b6'],
    [174, 2, '#1a1a1f', '#9a9a9a', '#c8c8c8'],
    [212, 3, '#0e0e11', '#808080', '#c0c0c0'],
  ]) {
    col.strokeStyle = cStyle; col.lineWidth = lw;
    col.beginPath(); col.arc(C, C, rad, 0, Math.PI * 2); col.stroke();
    hgt.strokeStyle = hStyle; hgt.lineWidth = lw;
    hgt.beginPath(); hgt.arc(C, C, rad, 0, Math.PI * 2); hgt.stroke();
    rgh.strokeStyle = rStyle; rgh.lineWidth = lw;
    rgh.beginPath(); rgh.arc(C, C, rad, 0, Math.PI * 2); rgh.stroke();
  }
  // Curb scuffs and dust arcs.
  for (let k = 0; k < 9; k++) {
    const r0 = 178 + rand() * 52, a0 = rand() * 6.28, len = 0.2 + rand() * 0.7, lw = 2 + rand() * 5;
    col.strokeStyle = `rgba(140,130,116,${0.05 + rand() * 0.1})`; col.lineWidth = lw;
    col.beginPath(); col.arc(C, C, r0, a0, a0 + len); col.stroke();
    hgt.strokeStyle = 'rgba(40,40,40,0.5)'; hgt.lineWidth = Math.max(1.5, lw * 0.6);
    hgt.beginPath(); hgt.arc(C, C, r0, a0, a0 + len); hgt.stroke();
    rgh.strokeStyle = 'rgba(255,255,255,0.5)'; rgh.lineWidth = lw;
    rgh.beginPath(); rgh.arc(C, C, r0, a0, a0 + len); rgh.stroke();
  }
  // Fine dust film over the outer sidewall.
  const dg = col.createRadialGradient(C, C, S * 0.33, C, C, S * 0.5);
  dg.addColorStop(0, 'rgba(120,108,90,0)'); dg.addColorStop(0.7, 'rgba(120,108,90,0.07)'); dg.addColorStop(1, 'rgba(110,98,82,0.13)');
  col.fillStyle = dg; col.fillRect(0, 0, S, S);
  // Small moulded lettering: raised but near-black, like a real performance tire.
  const tr = 190;
  for (const [ctx, style] of [[col, '#34343b'], [hgt, '#dcdcdc'], [rgh, '#b0b0b0']]) {
    ctx.fillStyle = style;
    drawArcText(ctx, 'REDLINE 2044', C, C, tr, -Math.PI / 2, false, 0.095);
    drawArcText(ctx, 'RADIAL · TUBELESS', C, C, tr, Math.PI / 2, true, 0.095);
  }
  // Size code and DOT block on the lower arcs.
  for (const [ctx, style] of [[col, '#2b2b31'], [hgt, '#c0c0c0'], [rgh, '#bcbcbc']]) {
    ctx.fillStyle = style;
    drawArcText(ctx, '295/35 ZR18', C, C, tr, Math.PI * 0.78, false, 0.072);
    drawArcText(ctx, 'DOT R4X', C, C, tr, Math.PI * 0.22, true, 0.072);
  }
  // Small notch marks near the shoulder.
  for (const [ctx, style] of [[col, 'rgba(80,80,88,0.5)'], [hgt, 'rgba(200,200,200,0.55)']]) {
    ctx.strokeStyle = style; ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(C + Math.cos(a) * 202, C + Math.sin(a) * 202);
      ctx.lineTo(C + Math.cos(a) * (i % 4 === 0 ? 209 : 206), C + Math.sin(a) * (i % 4 === 0 ? 209 : 206));
      ctx.stroke();
    }
  }
  return canvasSurface(colC, rghC, hgtC, { normalStrength: 2.0 });
}

// Chassis and underbody: road dust, grime blotches and coarse grit on dark steel.
function bakeGrimeMaps() {
  const S = 256;
  const cloud = fbmField(S, S, 7651, [[3, 3, 0.55], [8, 8, 0.3], [19, 19, 0.15]]);
  const dust = fbmField(S, S, 7652, [[5, 5, 0.6], [14, 14, 0.4]]);
  const grain = noiseField(S, S, 130, 130, 7653);
  return bakeSurface(S, S, (x, y, u, v, i, px) => {
    const d = sstep(0.46, 0.86, dust[i] * 0.7 + cloud[i] * 0.3);
    const base = 0.085 + (cloud[i] - 0.5) * 0.03 + (grain[i] - 0.5) * 0.025;
    const r = mixNum(base, 0.23 + (grain[i] - 0.5) * 0.05, d * 0.7);
    px.r = r * 255; px.g = r * 0.95 * 255; px.b = r * 0.86 * 255;
    px.h = 0.5 + (grain[i] - 0.5) * 0.3 + (cloud[i] - 0.5) * 0.15 + d * 0.06;
    px.rough = clamp01(0.58 + d * 0.3 + (grain[i] - 0.5) * 0.1 + (cloud[i] - 0.5) * 0.12);
  }, { normalStrength: 1.8 });
}

// Exhaust pipe: polished steel, straw and blue heat tint, soot toward the tip (canvas bottom).
function bakeExhaustMaps() {
  const W = 64, H = 256;
  const cloud = fbmField(W, H, 7701, [[3, 4, 0.6], [6, 10, 0.4]]);
  const grain = noiseField(W, H, 20, 70, 7702);
  return bakeSurface(W, H, (x, y, u, v, i, px) => {
    const tip = y / (H - 1);
    const soot = sstep(0.32, 0.86, tip) * (0.7 + 0.3 * (0.5 + 0.5 * Math.sin(u * Math.PI * 4 + cloud[i] * 5)));
    const straw = sstep(0.14, 0.28, tip) * (1 - sstep(0.3, 0.44, tip));
    const blue = sstep(0.28, 0.4, tip) * (1 - sstep(0.46, 0.62, tip));
    const g0 = (cloud[i] - 0.5) * 0.1 + (grain[i] - 0.5) * 0.05;
    let r = 0.74 + g0, gg = 0.76 + g0, b = 0.8 + g0;
    r = mixNum(r, 0.82, straw * 0.55); gg = mixNum(gg, 0.66, straw * 0.55); b = mixNum(b, 0.44, straw * 0.55);
    r = mixNum(r, 0.4, blue * 0.6); gg = mixNum(gg, 0.5, blue * 0.6); b = mixNum(b, 0.74, blue * 0.6);
    r = mixNum(r, 0.05, soot); gg = mixNum(gg, 0.046, soot); b = mixNum(b, 0.045, soot);
    px.r = clamp01(r) * 255; px.g = clamp01(gg) * 255; px.b = clamp01(b) * 255;
    px.h = 0.5 + (grain[i] - 0.5) * 0.26 + soot * 0.1;
    px.rough = clamp01(0.22 + straw * 0.12 + blue * 0.18 + soot * 0.68 + (grain[i] - 0.5) * 0.08);
  }, { normalStrength: 1.5, aniso: 4 });
}

// Headlight lens: dark housing with two projector units, a slim daytime light blade
// and amber corner indicators, plus a separate glow map. 4:1 to match the lamp bar.
function bakeHeadLensMaps() {
  const W = 256, H = 64, TAU = Math.PI * 2;
  const draw = (ctx, mode) => {
    const cy = H * 0.5, R = H * 0.34;
    if (mode === 'c') {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#33373e'); bg.addColorStop(0.45, '#16181d'); bg.addColorStop(1, '#0a0b0e');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (let y = 3; y < H; y += 4) { ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(0, y, W, 1); }
      ctx.strokeStyle = 'rgba(196,202,212,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(2, 2, W - 4, H - 4);
    } else if (mode === 'g') {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    } else if (mode === 'h') {
      ctx.fillStyle = '#4e4e4e'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#5c5c5c'; for (let y = 3; y < H; y += 4) ctx.fillRect(0, y, W, 2);
      ctx.strokeStyle = '#c8c8c8'; ctx.lineWidth = 2; ctx.strokeRect(2, 2, W - 4, H - 4);
    } else {
      ctx.fillStyle = '#6a6a6a'; ctx.fillRect(0, 0, W, H);
    }
    for (const cx of [W * 0.27, W * 0.73]) {
      if (mode === 'c') {
        ctx.fillStyle = '#050608'; ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, TAU); ctx.fill();
        const rf = ctx.createRadialGradient(cx, cy, R * 0.25, cx, cy, R);
        rf.addColorStop(0, '#f0f3f8'); rf.addColorStop(0.4, '#a7b1bf'); rf.addColorStop(0.8, '#4d5561'); rf.addColorStop(1, '#1b1e24');
        ctx.fillStyle = rf; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
        ctx.fillStyle = '#06080b'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.68, 0, TAU); ctx.fill();
        const lg = ctx.createRadialGradient(cx - R * 0.16, cy - R * 0.16, 1, cx, cy, R * 0.64);
        lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.32, '#cfe6ff'); lg.addColorStop(0.72, '#3f5c82'); lg.addColorStop(1, '#0c1420');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(cx, cy, R * 0.64, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.2;
        for (const k of [0.34, 0.5]) { ctx.beginPath(); ctx.arc(cx, cy, R * k, 0, TAU); ctx.stroke(); }
      } else if (mode === 'g') {
        const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.64);
        core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.36, 'rgba(255,240,208,0.9)'); core.addColorStop(0.8, 'rgba(255,210,150,0.4)'); core.addColorStop(1, 'rgba(255,196,120,0.04)');
        ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, R * 0.64, 0, TAU); ctx.fill();
        const outer = ctx.createRadialGradient(cx, cy, R * 0.64, cx, cy, R);
        outer.addColorStop(0, 'rgba(255,228,180,0.42)'); outer.addColorStop(0.6, 'rgba(255,204,140,0.18)'); outer.addColorStop(1, 'rgba(255,196,128,0.03)');
        ctx.fillStyle = outer; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
      } else if (mode === 'h') {
        ctx.strokeStyle = '#dadada'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, R * 1.08, 0, TAU); ctx.stroke();
        const hgd = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.64);
        hgd.addColorStop(0, '#f2f2f2'); hgd.addColorStop(0.7, '#c6c6c6'); hgd.addColorStop(1, '#8c8c8c');
        ctx.fillStyle = hgd; ctx.beginPath(); ctx.arc(cx, cy, R * 0.64, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = '#262626'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.64, 0, TAU); ctx.fill();
      }
    }
    // Slim daytime running light blade along the lower edge.
    const dx0 = W * 0.08, dx1 = W * 0.92, dy = H * 0.82, dh = H * 0.08;
    if (mode === 'c') {
      ctx.fillStyle = '#0c0e12'; ctx.fillRect(dx0 - 2, dy - 2, dx1 - dx0 + 4, dh + 4);
      const dg = ctx.createLinearGradient(0, dy, 0, dy + dh);
      dg.addColorStop(0, '#e9f1ff'); dg.addColorStop(0.5, '#9fb5d2'); dg.addColorStop(1, '#3a4659');
      ctx.fillStyle = dg; ctx.fillRect(dx0, dy, dx1 - dx0, dh);
    } else if (mode === 'g') {
      const dg = ctx.createLinearGradient(0, dy, 0, dy + dh);
      dg.addColorStop(0, 'rgba(210,230,255,0.7)'); dg.addColorStop(1, 'rgba(150,190,255,0.35)');
      ctx.fillStyle = dg; ctx.fillRect(dx0, dy, dx1 - dx0, dh);
    } else if (mode === 'h') {
      ctx.fillStyle = '#b0b0b0'; ctx.fillRect(dx0, dy, dx1 - dx0, dh);
    } else {
      ctx.fillStyle = '#404040'; ctx.fillRect(dx0, dy, dx1 - dx0, dh);
    }
    // Amber corner indicators.
    for (const ix of [7, W - 15]) {
      if (mode === 'c') {
        const ig = ctx.createLinearGradient(0, H * 0.22, 0, H * 0.78);
        ig.addColorStop(0, '#ffc56a'); ig.addColorStop(0.5, '#c9761c'); ig.addColorStop(1, '#5a3108');
        ctx.fillStyle = ig; ctx.fillRect(ix, H * 0.22, 8, H * 0.56);
      } else if (mode === 'g') {
        ctx.fillStyle = 'rgba(255,176,80,0.5)'; ctx.fillRect(ix, H * 0.22, 8, H * 0.56);
      } else if (mode === 'h') {
        ctx.fillStyle = '#b8b8b8'; ctx.fillRect(ix, H * 0.22, 8, H * 0.56);
      } else {
        ctx.fillStyle = '#3c3c3c'; ctx.fillRect(ix, H * 0.22, 8, H * 0.56);
      }
    }
  };
  return lensSurface(W, H, draw, 2.0);
}

// Tail light bar: slim LED blades in a dark housing, 16:1 like the bar mesh.
function bakeTailLensMaps() {
  const W = 512, H = 32;
  const draw = (ctx, mode) => {
    if (mode === 'c') {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#2c1418'); bg.addColorStop(0.5, '#120a0c'); bg.addColorStop(1, '#070506');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(180,186,198,0.45)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, H - 2);
    } else if (mode === 'g') {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    } else if (mode === 'h') {
      ctx.fillStyle = '#4c4c4c'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#b8b8b8'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, H - 2);
    } else {
      ctx.fillStyle = '#707070'; ctx.fillRect(0, 0, W, H);
    }
    const n = 20, x0 = 10, cw = (W - 20) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * cw + 2, ww = cw - 4, y = H * 0.26, hh = H * 0.48;
      const k = 0.7 + 0.3 * Math.sin((i / n) * Math.PI);
      if (mode === 'c') {
        const cg = ctx.createLinearGradient(0, y, 0, y + hh);
        cg.addColorStop(0, '#ff8070'); cg.addColorStop(0.45, '#c7202c'); cg.addColorStop(1, '#5a0c13');
        ctx.fillStyle = cg; ctx.fillRect(x, y, ww, hh);
        ctx.fillStyle = 'rgba(255,224,208,0.5)'; ctx.fillRect(x + ww * 0.25, y + hh * 0.16, ww * 0.5, hh * 0.24);
      } else if (mode === 'g') {
        const core = ctx.createLinearGradient(0, y, 0, y + hh);
        core.addColorStop(0, `rgba(255,140,112,${0.85 * k})`); core.addColorStop(0.45, `rgba(255,44,56,${0.85 * k})`); core.addColorStop(1, `rgba(190,20,36,${0.55 * k})`);
        ctx.fillStyle = core; ctx.fillRect(x, y, ww, hh);
        ctx.fillStyle = `rgba(255,236,214,${0.8 * k})`; ctx.fillRect(x + ww * 0.28, y + hh * 0.22, ww * 0.44, hh * 0.3);
      } else if (mode === 'h') {
        ctx.fillStyle = '#b2b2b2'; ctx.fillRect(x, y, ww, hh);
        ctx.fillStyle = '#8a8a8a'; ctx.fillRect(x + ww / 2 - 1, y, 2, hh);
      } else {
        ctx.fillStyle = '#242424'; ctx.fillRect(x, y, ww, hh);
      }
    }
    if (mode === 'g') { ctx.fillStyle = 'rgba(255,70,60,0.35)'; ctx.fillRect(8, H / 2 - 1, W - 16, 2); }
    if (mode === 'c') { ctx.fillStyle = 'rgba(255,150,140,0.3)'; ctx.fillRect(8, H / 2 - 1, W - 16, 2); }
  };
  return lensSurface(W, H, draw, 1.8);
}

// Round tail lamp: concentric LED rings mapped onto a cylinder cap.
function bakeTailRoundMaps() {
  const S = 128, C = S / 2;
  const rings = [[49, 7], [34, 5], [18, 5]];
  const draw = (ctx, mode) => {
    if (mode === 'c') {
      const bg = ctx.createRadialGradient(C, C, 4, C, C, 62);
      bg.addColorStop(0, '#25161a'); bg.addColorStop(0.8, '#120a0c'); bg.addColorStop(1, '#070506');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(200,205,215,0.45)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(C, C, 58, 0, Math.PI * 2); ctx.stroke();
    } else if (mode === 'g') {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
    } else if (mode === 'h') {
      ctx.fillStyle = '#565656'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#7a7a7a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(C, C, 58, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = '#7a7a7a'; ctx.fillRect(0, 0, S, S);
    }
    for (const [r, lw] of rings) {
      if (mode === 'c') { ctx.strokeStyle = '#e0443e'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(C, C, r, 0, Math.PI * 2); ctx.stroke(); }
      else if (mode === 'g') { ctx.strokeStyle = '#ff3a44'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(C, C, r, 0, Math.PI * 2); ctx.stroke(); }
      else if (mode === 'h') { ctx.strokeStyle = '#b8b8b8'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(C, C, r, 0, Math.PI * 2); ctx.stroke(); }
      else { ctx.strokeStyle = '#262626'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(C, C, r, 0, Math.PI * 2); ctx.stroke(); }
    }
    if (mode === 'g') {
      ctx.strokeStyle = 'rgba(255,214,180,0.8)'; ctx.lineWidth = 3;
      for (const [r] of rings) { ctx.beginPath(); ctx.arc(C, C, r, 0, Math.PI * 2); ctx.stroke(); }
    }
  };
  return lensSurface(S, S, draw, 2.0);
}

// Door roundel: a worn white number disc with an accent ring, one per driver.
// Cached and shared like the vehicle maps; the car model keeps the material fresh.
const roundelTextures = new Map();
export function makeDoorRoundel(number, accent = '#ff7a2a', accent2 = '#ffd35a') {
  const key = `${number}|${accent}|${accent2}`;
  const cached = roundelTextures.get(key);
  if (cached) return cached;
  const S = 256;
  const tex = makeCanvasTexture(S, S, (ctx, w, h) => {
    const c = w / 2;
    const rand = mulberry32(hashString(String(number) + accent) & 0xffff);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#dfd9c8';
    ctx.beginPath(); ctx.arc(c, c, 112, 0, Math.PI * 2); ctx.fill();
    // road film, small stains and hairline scratches on the vinyl
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rand() < 0.55 ? 'rgba(60,55,48,0.11)' : 'rgba(255,255,255,0.10)';
      const a = rand() * 6.28, r = rand() * 104;
      ctx.beginPath();
      ctx.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, 2 + rand() * 9, 1 + rand() * 4, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,36,30,0.22)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const a = rand() * 6.28, r = 20 + rand() * 80;
      const x0 = c + Math.cos(a) * r, y0 = c + Math.sin(a) * r, ang = rand() * 6.28, len = 14 + rand() * 34;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); ctx.stroke();
    }
    ctx.lineWidth = 16; ctx.strokeStyle = '#14161c';
    ctx.beginPath(); ctx.arc(c, c, 112, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = accent;
    ctx.beginPath(); ctx.arc(c, c, 98, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#101218'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '400 142px "Bebas Neue", "Arial Narrow", Impact, sans-serif';
    ctx.fillText(String(number), c, c - 10);
    ctx.fillStyle = accent2;
    ctx.fillRect(c - 32, c + 54, 64, 7);
    // chipped vinyl along the rim
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) {
      const a = rand() * 6.28, r = 104 + rand() * 10;
      ctx.beginPath();
      ctx.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, 2 + rand() * 6, 1 + rand() * 3, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }, { clampS: true, clampT: true, aniso: 8 });
  tex.userData.shared = true;
  roundelTextures.set(key, tex);
  return tex;
}

// Shared vehicle texture sets, baked once per page load and reused by every car and
// drone. No scene disposes them, so each texture carries userData.shared.
let vehicleTextures = null;
export function getVehicleTextures() {
  if (vehicleTextures) return vehicleTextures;
  const t = {
    paint: bakePaintMaps(),
    carbon: bakeCarbonMaps(),
    glass: bakeGlassMaps(),
    windshield: bakeWindshieldMaps(),
    metal: bakeMetalMaps(),
    rim: bakeRimMaps(),
    brake: bakeBrakeMaps(),
    rubber: bakeRubberMaps(),
    tread: bakeTreadMaps(),
    sidewall: bakeSidewallMaps(),
    grime: bakeGrimeMaps(),
    exhaust: bakeExhaustMaps(),
    headLens: bakeHeadLensMaps(),
    tailLens: bakeTailLensMaps(),
    tailRound: bakeTailRoundMaps(),
  };
  // World-UV materials measure UVs in metres, so repeat is tiles per metre.
  setRepeat(t.paint, 0.55);
  setRepeat(t.carbon, 3.0);
  setRepeat(t.metal, 1.6);
  setRepeat(t.rubber, 2.2);
  setRepeat(t.grime, 1.1);
  const share = (o) => {
    for (const v of Object.values(o)) {
      if (v && v.isTexture) v.userData.shared = true;
      else if (v && typeof v === 'object') share(v);
    }
  };
  share(t);
  vehicleTextures = t;
  return t;
}

// ---------------------------------------------------------------------------
// Showroom stage: grid floor, brushed turntable, base drum and light pillars
// ---------------------------------------------------------------------------

export function createShowroomTextures() {
  // Polished epoxy floor with a worn neon grid: 8 cells per tile, pink line every 4 cells.
  const FS = 1024, CELL = 128;
  const fCloud = fbmField(FS, FS, 7801, [[3, 3, 0.55], [8, 8, 0.3], [19, 19, 0.15]]);
  const fAbr = fbmField(FS, FS, 7802, [[22, 22, 0.6], [55, 55, 0.4]]);
  const fDust = fbmField(FS, FS, 7803, [[5, 5, 0.55], [13, 13, 0.45]]);
  const fGrain = noiseField(FS, FS, 320, 320, 7804);
  const floor = bakeSurface(FS, FS, (x, y, u, v, i, px) => {
    const gx = x % CELL, gy = y % CELL;
    const e = Math.min(gx, CELL - gx, gy, CELL - gy);
    const thin = 1 - sstep(1.2, 2.6, e);
    const tx = x % (CELL * 4), ty = y % (CELL * 4);
    const et = Math.min(tx, CELL * 4 - tx, ty, CELL * 4 - ty);
    const thick = 1 - sstep(2.4, 4.4, et);
    const seam = 1 - sstep(0.0, 3.2, e);
    const dil = (fAbr[i] - 0.5) * 0.02 + (fGrain[i] - 0.5) * 0.012;
    let r = 0.045 + fCloud[i] * 0.035 + dil, g = 0.048 + fCloud[i] * 0.036 + dil, b = 0.078 + fCloud[i] * 0.05 + dil * 1.3;
    const dustF = sstep(0.56, 0.9, fDust[i] * 0.7 + fAbr[i] * 0.3);
    r = mixNum(r, 0.11, dustF * 0.35); g = mixNum(g, 0.115, dustF * 0.35); b = mixNum(b, 0.15, dustF * 0.35);
    if (thin > 0.01) { r = mixNum(r, 0.2, thin * 0.85); g = mixNum(g, 0.74, thin * 0.85); b = mixNum(b, 0.95, thin * 0.85); }
    if (thick > 0.01) { r = mixNum(r, 0.98, thick * 0.85); g = mixNum(g, 0.22, thick * 0.85); b = mixNum(b, 0.62, thick * 0.85); }
    const dark = 1 - seam * 0.72;
    px.r = clamp01(r * dark) * 255; px.g = clamp01(g * dark) * 255; px.b = clamp01(b * dark) * 255;
    px.h = 0.5 - seam * 0.42 + (thin + thick) * 0.08 + (fGrain[i] - 0.5) * 0.1 + (fAbr[i] - 0.5) * 0.12;
    px.rough = clamp01(0.2 + dustF * 0.34 + (fCloud[i] - 0.5) * 0.14 + (fAbr[i] - 0.5) * 0.12 + seam * 0.3 + (thin + thick) * 0.2);
  }, { normalStrength: 1.1 });
  setRepeat(floor, 14);

  // Turntable top: circular brushed deck with lathe rings, scuff arcs and a rubber edge.
  const TS = 512;
  const tCloud = fbmField(TS, TS, 7901, [[3, 3, 0.55], [9, 9, 0.3], [22, 22, 0.15]]);
  const tScuff = fbmField(TS, TS, 7902, [[6, 6, 0.55], [16, 16, 0.45]]);
  const tGrain = noiseField(TS, TS, 130, 130, 7903);
  const tStreak = randField(540, 7904);
  const turntableTop = bakeSurface(TS, TS, (x, y, u, v, i, px) => {
    const { rad, rings, streak } = discBrush(u, v, tStreak, { count: 540, ringCount: 46, wobble: 0.5, lobes: 2, twist: 40 });
    const band = sstep(0.45, 0.6, rad) * (1 - sstep(0.9, 0.97, rad));
    const scuff = band * sstep(0.62, 0.86, tScuff[i]);
    const rim = 1 - sstep(0.885, 0.9, Math.abs(rad - 0.91));
    const edge = sstep(0.955, 0.975, rad);
    const tone = 0.052 + (tCloud[i] - 0.5) * 0.028 + (rings - 0.5) * 0.024 + (streak - 0.5) * 0.032 + scuff * 0.045 + rim * 0.06 - edge * 0.03;
    const c = clamp01(tone) * 255;
    px.r = c * 0.94; px.g = c * 0.97; px.b = c * 1.08;
    px.h = 0.5 + (rings - 0.5) * 0.13 + (streak - 0.5) * 0.08 + (tGrain[i] - 0.5) * 0.06 + rim * 0.14 - edge * 0.1;
    px.rough = clamp01(0.3 + (streak - 0.5) * 0.2 + (rings - 0.5) * 0.06 + scuff * 0.3 + (tCloud[i] - 0.5) * 0.14 - rim * 0.08 + edge * 0.5);
  }, { normalStrength: 1.3 });

  // Turntable base drum side: eight bolted panels with grime rising from the floor.
  const BW = 512, BH = 64, PW = BW / 8;
  const bCloud = fbmField(BW, BH, 7951, [[4, 2, 0.6], [9, 3, 0.4]]);
  const bGrain = noiseField(BW, BH, 160, 20, 7952);
  const bStreak = noiseField(BW, BH, 70, 3, 7953);
  const turntableBase = bakeSurface(BW, BH, (x, y, u, v, i, px) => {
    const lx = x % PW;
    const seamX = 1 - sstep(0.6, 2.4, Math.min(lx, PW - lx));
    const topBand = 1 - sstep(3.5, 5.5, y);
    const botBand = 1 - sstep(3.5, 5.5, BH - 1 - y);
    const bx = lx < PW / 2 ? lx - 10 : lx - (PW - 10);
    const by = y < BH / 2 ? y - 13 : y - (BH - 14);
    const bd = Math.sqrt(bx * bx + by * by);
    const bolt = bd < 4.2 ? 1 - bd / 4.2 : 0;
    const boltRing = Math.max(0, 1 - Math.abs(bd - 5.2) / 1.1);
    const grime = sstep(0.55, 0.98, v) * (0.45 + 0.55 * bCloud[i]);
    const tone = 0.085 + (bCloud[i] - 0.5) * 0.03 + (bStreak[i] - 0.5) * 0.02 + (bGrain[i] - 0.5) * 0.012 + (topBand + botBand) * 0.05;
    let r = tone, g = tone * 1.02, b = tone * 1.14;
    r = mixNum(r, 0.12, grime * 0.5); g = mixNum(g, 0.1, grime * 0.5); b = mixNum(b, 0.08, grime * 0.5);
    const sh = 1 - seamX * 0.55 - boltRing * 0.3;
    r = r * sh + bolt * 0.1; g = g * sh + bolt * 0.1; b = b * sh + bolt * 0.11;
    px.r = clamp01(r) * 255; px.g = clamp01(g) * 255; px.b = clamp01(b) * 255;
    px.h = 0.5 - seamX * 0.42 + bolt * 0.4 - boltRing * 0.15 + (bGrain[i] - 0.5) * 0.08;
    px.rough = clamp01(0.32 + (bStreak[i] - 0.5) * 0.16 + (bCloud[i] - 0.5) * 0.2 + grime * 0.45 + seamX * 0.2 - bolt * 0.15);
  }, { normalStrength: 2.2 });

  // Light pillars: tall dark metal panels with bolts, brushed streaks and drip streaks.
  const PS = 256;
  const pCloud = fbmField(PS, PS, 7971, [[3, 3, 0.55], [9, 9, 0.3], [22, 22, 0.15]]);
  const pStreak = noiseField(PS, PS, 4, 70, 7972);
  const pDrip = noiseField(PS, PS, 40, 3, 7973);
  const pGrain = noiseField(PS, PS, 130, 130, 7974);
  const pillar = bakeSurface(PS, PS, (x, y, u, v, i, px) => {
    const lx = x % 128, ly = y % 128;
    const ex = Math.min(lx, 128 - lx), ey = Math.min(ly, 128 - ly);
    const seam = 1 - sstep(0.8, 2.6, Math.min(ex, ey));
    const bx = lx < 64 ? lx - 12 : lx - 116, by = ly < 64 ? ly - 14 : ly - 114;
    const bd = Math.sqrt(bx * bx + by * by);
    const bolt = bd < 4 ? 1 - bd / 4 : 0;
    const boltRing = Math.max(0, 1 - Math.abs(bd - 5) / 1.2);
    const drip = sstep(0.9, 0.99, ridge(pDrip, i)) * 0.5;
    const tone = 0.09 + (pCloud[i] - 0.5) * 0.035 + (pStreak[i] - 0.5) * 0.03 + (pGrain[i] - 0.5) * 0.012;
    let r = tone, g = tone * 1.02, b = tone * 1.16;
    r *= 1 - drip * 0.35; g *= 1 - drip * 0.35; b *= 1 - drip * 0.3;
    const sh = 1 - seam * 0.55 - boltRing * 0.3;
    r = r * sh + bolt * 0.1; g = g * sh + bolt * 0.1; b = b * sh + bolt * 0.12;
    px.r = clamp01(r) * 255; px.g = clamp01(g) * 255; px.b = clamp01(b) * 255;
    px.h = 0.5 - seam * 0.42 + bolt * 0.4 - boltRing * 0.15 + (pGrain[i] - 0.5) * 0.08;
    px.rough = clamp01(0.3 + (pStreak[i] - 0.5) * 0.18 + (pCloud[i] - 0.5) * 0.22 + drip * 0.25 + seam * 0.22 - bolt * 0.15);
  }, { normalStrength: 2.0 });
  setRepeat(pillar, 1, 2);

  return { floor, turntableTop, turntableBase, pillar };
}

export function makeParticleTexture() {
  return makeRadialDotTexture();
}

export { roundRect };
