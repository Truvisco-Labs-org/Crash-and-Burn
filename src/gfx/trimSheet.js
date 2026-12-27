// Trim sheet + sign atlas.
//   createTrimSheet()        one shared neutral 4x4 detail atlas for batched props
//                            (brushed steel, panels, concrete, paint, rubber, ...).
//                            Props keep their own colour as vertex colour, so one
//                            material covers every plain prop in a chunk.
//   packSignAtlas(entries)   packs the canvas sign/billboard textures of a scene
//                            into a single atlas texture so all sign planes batch.
//   remapUVToRect(geo, rect) moves a 0..1 geometry UV into an atlas rectangle.

import * as THREE from 'three';

export const TRIM_GRID = 4;
export const TRIM_CELLS = { flat: 0, brushed: 1, panels: 2, concrete: 3, paint: 4, rubber: 5, hazard: 6, grate: 7 };

let cachedTrim = null;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawTrimCell(ctx, cell, x, y, size) {
  const rnd = seeded(1000 + cell * 97);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  ctx.fillStyle = '#f3f3f1';
  ctx.fillRect(x, y, size, size);
  if (cell === TRIM_CELLS.flat) {
    // Plain surface with a barely-there grain so flat neon parts stay clean.
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.035)';
      ctx.fillRect(x + rnd() * size, y + rnd() * size, 2 + rnd() * 5, 2 + rnd() * 5);
    }
  } else if (cell === TRIM_CELLS.brushed) {
    for (let i = 0; i < 90; i++) {
      const yy = y + rnd() * size;
      ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.05 + rnd() * 0.08})` : `rgba(0,0,0,${0.03 + rnd() * 0.06})`;
      ctx.lineWidth = 1 + rnd() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.lineTo(x + size, yy + (rnd() - 0.5) * 3);
      ctx.stroke();
    }
  } else if (cell === TRIM_CELLS.panels) {
    const step = size / 2;
    for (let py = 0; py < 2; py++) {
      for (let px = 0; px < 2; px++) {
        const shade = 0.92 + rnd() * 0.1;
        ctx.fillStyle = `rgba(${Math.round(243 * shade)},${Math.round(243 * shade)},${Math.round(241 * shade)},0.55)`;
        ctx.fillRect(x + px * step, y + py * step, step, step);
      }
    }
    for (let i = 0; i <= 2; i++) {
      const d = i * step;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + d - 1.5, y, 3, size);
      ctx.fillRect(x, y + d - 1.5, size, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x + d + 1.5, y, 1.5, size);
      ctx.fillRect(x, y + d + 1.5, size, 1.5);
    }
    for (let py = 0; py < 2; py++) {
      for (let px = 0; px < 2; px++) {
        for (const [ox, oy] of [[14, 14], [step - 14, 14], [14, step - 14], [step - 14, step - 14]]) {
          const cx = x + px * step + ox, cy = y + py * step + oy;
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath(); ctx.arc(cx - 1, cy - 1, 1.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  } else if (cell === TRIM_CELLS.concrete) {
    for (let i = 0; i < 900; i++) {
      const g = rnd();
      ctx.fillStyle = g > 0.5 ? `rgba(255,255,255,${0.04 + rnd() * 0.08})` : `rgba(0,0,0,${0.03 + rnd() * 0.08})`;
      const s = 1 + rnd() * 3;
      ctx.fillRect(x + rnd() * size, y + rnd() * size, s, s);
    }
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = 'rgba(0,0,0,0.10)';
      ctx.lineWidth = 1 + rnd();
      ctx.beginPath();
      let cx = x + rnd() * size, cy = y + rnd() * size;
      ctx.moveTo(cx, cy);
      for (let k = 0; k < 5; k++) { cx += (rnd() - 0.5) * 34; cy += (rnd() - 0.3) * 28; ctx.lineTo(cx, cy); }
      ctx.stroke();
    }
  } else if (cell === TRIM_CELLS.paint) {
    const g = ctx.createLinearGradient(x, y, x, y + size);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, size, size);
    for (let i = 0; i < 14; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.04 + rnd() * 0.05})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const sx = x + rnd() * size, sy = y + rnd() * size;
      ctx.moveTo(sx, sy); ctx.lineTo(sx + (rnd() - 0.5) * 60, sy + (rnd() - 0.5) * 22); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.13)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
  } else if (cell === TRIM_CELLS.rubber) {
    const img = ctx.getImageData(x, y, size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const d = (rnd() - 0.5) * 26;
      img.data[i] = Math.max(0, Math.min(255, img.data[i] + d));
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + d));
      img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + d));
    }
    ctx.putImageData(img, x, y);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fillRect(x, y + (i / 8) * size, size, 3);
    }
  } else if (cell === TRIM_CELLS.hazard) {
    // Diagonal hazard stripes: yellow and black over a neutral base.
    ctx.fillStyle = '#ffc61a';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#16171c';
    for (let i = -size; i < size * 2; i += 64) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + 32, y);
      ctx.lineTo(x + i + 32 - size, y + size);
      ctx.lineTo(x + i - size, y + size);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rnd() * 0.06})`;
      ctx.fillRect(x + rnd() * size, y + rnd() * size, 2 + rnd() * 6, 2 + rnd() * 4);
    }
  } else if (cell === TRIM_CELLS.grate) {
    ctx.strokeStyle = 'rgba(0,0,0,0.30)';
    ctx.lineWidth = 5;
    for (let i = 0; i <= size; i += 16) {
      ctx.beginPath(); ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + i); ctx.lineTo(x + size, y + i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 4; i <= size; i += 16) {
      ctx.beginPath(); ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + size); ctx.stroke();
    }
  } else {
    // Remaining cells (8..15): tinted neutral variants (warm, cool, rust, frost...).
    const k = cell - 8;
    const tint = ['#f0ece4', '#e6ebf0', '#ede6df', '#e4ecec', '#efe9e9', '#eaeaf0', '#eee9df', '#e8eef0'][k] || '#f0f0f0';
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, size, size);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(x + rnd() * size, y + rnd() * size, 3 + rnd() * 10, 1 + rnd() * 2);
    }
  }
  ctx.restore();
}

// Shared 1024x1024 atlas: 4x4 cells of 256 px. Each cell's linear luminance is
// measured and stored as a gain, so a vertex colour equal to the original prop
// colour reproduces the original average brightness.
export function createTrimSheet() {
  if (cachedTrim) return cachedTrim;
  const size = 1024;
  const cell = size / TRIM_GRID;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (let c = 0; c < TRIM_GRID * TRIM_GRID; c++) {
    drawTrimCell(ctx, c, (c % TRIM_GRID) * cell, Math.floor(c / TRIM_GRID) * cell, cell);
  }
  const gains = new Array(TRIM_GRID * TRIM_GRID).fill(1);
  try {
    const data = ctx.getImageData(0, 0, size, size).data;
    for (let c = 0; c < gains.length; c++) {
      const cx = (c % TRIM_GRID) * cell;
      const cy = Math.floor(c / TRIM_GRID) * cell;
      let sum = 0;
      let n = 0;
      for (let y = cy; y < cy + cell; y += 8) {
        for (let x = cx; x < cx + cell; x += 8) {
          const o = (y * size + x) * 4;
          const lin = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
          sum += (lin(data[o]) + lin(data[o + 1]) + lin(data[o + 2])) / 3;
          n++;
        }
      }
      gains[c] = Math.min(1.6, Math.max(0.5, 1 / Math.max(0.05, sum / n)));
    }
  } catch (e) { /* keep neutral gains */ }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.userData.shared = true;
  cachedTrim = { texture, grid: TRIM_GRID, gains, cellUV: 1 / TRIM_GRID };
  return cachedTrim;
}

// UV rectangle (three.js convention: v=0 is the bottom of the image) of a trim cell.
export function trimCellRect(cell) {
  const g = TRIM_GRID;
  const cx = cell % g;
  const cy = Math.floor(cell / g);
  return { u0: cx / g, v0: 1 - (cy + 1) / g, u1: (cx + 1) / g, v1: 1 - cy / g };
}

// Remap a geometry's UVs into the given atlas rect. Contract: input UVs are in
// 0..1 (the batcher only accepts such geometry). Values are clamped, never
// wrapped: an exact 1.0 must stay on the rect's far edge instead of collapsing
// onto 0. A small inset keeps bilinear filtering off the neighbouring atlas
// cell (trim sheet) or the packing gutter (sign atlas).
export function remapUVToRect(geo, rect) {
  const uv = geo.attributes.uv;
  if (!uv) return;
  const inset = 0.0006;
  const u0 = rect.u0 + inset, u1 = rect.u1 - inset;
  const v0 = rect.v0 + inset, v1 = rect.v1 - inset;
  const du = u1 - u0;
  const dv = v1 - v0;
  for (let i = 0; i < uv.count; i++) {
    const fu = Math.min(1, Math.max(0, uv.getX(i)));
    const fv = Math.min(1, Math.max(0, uv.getY(i)));
    uv.setXY(i, u0 + fu * du, v0 + fv * dv);
  }
  uv.needsUpdate = true;
}

// entries: [{ key, canvas }] -> { texture, rects: Map(key -> { u0, v0, u1, v1 }),
// width, height, count }. Shelf packing, sorted by height, 4 px gutter. If the
// full-size canvases do not fit a 2048 atlas, every tile is downscaled a little
// (0.8x, then 0.65x) before falling back to a 4096 atlas.
export function packSignAtlas(entries, pad = 4) {
  const layout = (atlasSize, scale) => {
    const sorted = entries.slice().sort((a, b) => b.canvas.height - a.canvas.height || b.canvas.width - a.canvas.width);
    const rects = new Map();
    let x = pad, y = pad, shelf = 0;
    for (const e of sorted) {
      const w = Math.round(e.canvas.width * scale), h = Math.round(e.canvas.height * scale);
      if (x + w + pad > atlasSize) { x = pad; y += shelf + pad; shelf = 0; }
      if (y + h + pad > atlasSize || w + pad * 2 > atlasSize) return null;
      rects.set(e.key, { x, y, w, h });
      x += w + pad;
      shelf = Math.max(shelf, h);
    }
    return rects;
  };
  let size = 2048;
  let scale = 1;
  let placed = layout(size, scale);
  for (const s of [0.8, 0.65]) {
    if (placed) break;
    scale = s;
    placed = layout(size, scale);
  }
  if (!placed) { size = 4096; scale = 1; placed = layout(size, scale); }
  if (!placed) return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  const rects = new Map();
  for (const e of entries) {
    const r = placed.get(e.key);
    if (!r) continue;
    ctx.drawImage(e.canvas, r.x, r.y, r.w, r.h);
    rects.set(e.key, {
      u0: r.x / size, v0: 1 - (r.y + r.h) / size, u1: (r.x + r.w) / size, v1: 1 - r.y / size,
      x: r.x, y: r.y, w: r.w, h: r.h,
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return { texture, rects, width: size, height: size, count: rects.size };
}
