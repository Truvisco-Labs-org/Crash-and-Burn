// Procedural canvas art for signs, road surfaces, buildings and particles.
// Keeping textures as generated CanvasTextures means the game ships with zero
// external image dependencies beyond the six driver portraits.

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

export function createRoadTextures() {
  const textures = {};
  const mk = (draw) => makeCanvasTexture(256, 256, draw, { repeat: [1, 1] });

  textures.asphalt = mk((ctx, w, h) => {
    const rand = mulberry32(11);
    ctx.fillStyle = '#282b33';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `rgba(${20 + rand() * 28},${22 + rand() * 30},${28 + rand() * 34},0.4)`;
      ctx.fillRect(rand() * w, rand() * h, 28 + rand() * 80, 14 + rand() * 40);
    }
    speckle(ctx, w, h, rand, 2400, ['rgba(255,255,255,0.08)', 'rgba(0,0,0,0.35)', 'rgba(160,170,190,0.12)', 'rgba(90,95,110,0.25)'], 1, 3.4);
    ctx.strokeStyle = 'rgba(8,9,12,0.6)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      let x = rand() * w;
      let y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (rand() - 0.5) * 36;
        y += 12 + rand() * 24;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 5; i++) ctx.fillRect(0, rand() * h, w, 2 + rand() * 6);
  });

  textures.water = mk((ctx, w, h) => {
    const rand = mulberry32(23);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a4354');
    g.addColorStop(0.5, '#0d5a6c');
    g.addColorStop(1, '#083847');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      const y = rand() * h;
      const amp = 3 + rand() * 7;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(160,245,255,0.5)' : 'rgba(42,175,200,0.45)';
      ctx.lineWidth = 1 + rand() * 2.2;
      ctx.beginPath();
      for (let x = -10; x <= w + 10; x += 8) {
        const yy = y + Math.sin((x / w) * Math.PI * (2 + i % 3) + i) * amp;
        if (x === -10) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    speckle(ctx, w, h, rand, 120, ['rgba(255,255,255,0.5)', 'rgba(120,240,255,0.5)'], 1, 3);
  });

  textures.mud = mk((ctx, w, h) => {
    const rand = mulberry32(37);
    ctx.fillStyle = '#4b3320';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 38; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(32,20,12,0.5)' : 'rgba(122,84,48,0.4)';
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 10 + rand() * 42, 5 + rand() * 20, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(24,15,9,0.55)';
    for (let i = 0; i < 9; i++) {
      ctx.lineWidth = 2 + rand() * 4;
      const x = rand() * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (rand() - 0.5) * 40, h * 0.3, x + (rand() - 0.5) * 40, h * 0.7, x + (rand() - 0.5) * 30, h);
      ctx.stroke();
    }
    speckle(ctx, w, h, rand, 700, ['rgba(150,110,70,0.4)', 'rgba(20,12,8,0.5)'], 1, 4);
  });

  textures.ice = mk((ctx, w, h) => {
    const rand = mulberry32(41);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#a7d6e6');
    g.addColorStop(0.45, '#d6f1fa');
    g.addColorStop(1, '#88c3d8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.25)' : 'rgba(70,155,190,0.18)';
      ctx.save();
      ctx.translate(rand() * w, rand() * h);
      ctx.rotate(-0.5 + rand());
      ctx.fillRect(-60, -8, 120 + rand() * 100, 10 + rand() * 24);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 22; i++) {
      let x = rand() * w;
      let y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rand() - 0.5) * 50;
        y += (rand() - 0.5) * 50;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });

  textures.oil = mk((ctx, w, h) => {
    const rand = mulberry32(53);
    ctx.fillStyle = '#0b0a11';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 11; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 35 + rand() * 70;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 2 ? 'rgba(110,70,200,0.5)' : 'rgba(28,160,190,0.42)');
      g.addColorStop(0.5, i % 2 ? 'rgba(190,55,150,0.22)' : 'rgba(70,80,220,0.2)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.5, r * 0.7, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    speckle(ctx, w, h, rand, 180, ['rgba(190,210,255,0.35)', 'rgba(255,120,220,0.25)'], 1, 3);
  });

  textures.steel = mk((ctx, w, h) => {
    const rand = mulberry32(61);
    ctx.fillStyle = '#3d444f';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fillRect(0, y + 2, w, 1);
    }
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, 0, 2, h);
      for (let y = 8; y < h; y += 32) {
        ctx.fillStyle = 'rgba(220,230,245,0.55)';
        ctx.fillRect(x + 8, y, 3, 3);
        ctx.fillRect(x + 52, y, 3, 3);
      }
    }
    ctx.save();
    ctx.globalAlpha = 0.85;
    for (let x = -30; x < w + 30; x += 42) {
      ctx.fillStyle = '#e8b526';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 16, 0);
      ctx.lineTo(x - 4, 14);
      ctx.lineTo(x - 20, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8b526';
      ctx.beginPath();
      ctx.moveTo(x, h - 14);
      ctx.lineTo(x + 16, h - 14);
      ctx.lineTo(x + 30, h);
      ctx.lineTo(x + 14, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    speckle(ctx, w, h, rand, 300, ['rgba(255,255,255,0.12)', 'rgba(0,0,0,0.3)'], 1, 2.5);
  });

  textures.glass = mk((ctx, w, h) => {
    const rand = mulberry32(71);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0d3442');
    g.addColorStop(0.5, '#1a5f75');
    g.addColorStop(1, '#0c2d3a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(110,240,255,0.55)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = `rgba(190,250,255,${0.2 + rand() * 0.3})`;
      ctx.lineWidth = 3 + rand() * 6;
      const x = rand() * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 80 + rand() * 80, h);
      ctx.stroke();
    }
    speckle(ctx, w, h, rand, 180, ['rgba(255,255,255,0.35)', 'rgba(80,230,255,0.3)'], 1, 3);
  });

  return textures;
}

export function makeGroundTexture(kind, accent = '#ff7a2a', accent2 = '#ffd35a') {
  const draw = (ctx, w, h) => {
    const rand = mulberry32(kind.length * 113 + 7);
    if (kind === 'urban') {
      ctx.fillStyle = '#16121a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(42,32,44,0.5)' : 'rgba(8,7,12,0.6)';
        ctx.fillRect(rand() * w, rand() * h, 20 + rand() * 90, 14 + rand() * 70);
      }
      ctx.strokeStyle = 'rgba(3,3,6,0.65)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        let x = rand() * w, y = rand() * h;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (rand() - 0.5) * 70; y += (rand() - 0.5) * 70; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      speckle(ctx, w, h, rand, 900, ['rgba(255,255,255,0.04)', 'rgba(0,0,0,0.35)', 'rgba(255,130,60,0.07)'], 1, 3);
    } else if (kind === 'canyon') {
      ctx.fillStyle = '#3a2018';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 55; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(108,55,32,0.5)' : 'rgba(23,13,11,0.5)';
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h, 25 + rand() * 80, 10 + rand() * 32, rand() * 3, 0, Math.PI * 6.3);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(15,9,8,0.65)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        let x = rand() * w, y = rand() * h;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (rand() - 0.5) * 80; y += 15 + rand() * 30; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      speckle(ctx, w, h, rand, 600, ['rgba(220,130,70,0.18)', 'rgba(0,0,0,0.35)'], 1, 4);
    } else if (kind === 'ocean') {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#052a35');
      g.addColorStop(0.5, '#083d4c');
      g.addColorStop(1, '#05242f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 54; i++) {
        const y = rand() * h;
        ctx.strokeStyle = i % 4 === 0 ? 'rgba(120,240,255,0.32)' : 'rgba(30,130,155,0.34)';
        ctx.lineWidth = 1 + rand() * 2.5;
        ctx.beginPath();
        for (let x = -10; x <= w + 10; x += 10) {
          const yy = y + Math.sin((x / w) * Math.PI * (2 + i % 4) + i * 1.7) * (4 + rand() * 5);
          if (x === -10) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
    } else if (kind === 'lava') {
      ctx.fillStyle = '#09080a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(28,22,22,0.8)' : 'rgba(15,12,13,0.8)';
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h, 18 + rand() * 55, 12 + rand() * 35, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 18; i++) {
        let x = rand() * w, y = rand() * h;
        ctx.strokeStyle = i % 3 === 0 ? '#ffd36a' : '#ff5a1f';
        ctx.lineWidth = 2 + rand() * 4;
        ctx.shadowColor = '#ff5a1f';
        ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 7; k++) {
          x += (rand() - 0.5) * 85;
          y += (rand() - 0.5) * 85;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    } else if (kind === 'ice') {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#18394d');
      g.addColorStop(0.5, '#2a5f79');
      g.addColorStop(1, '#132e42');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(195,240,255,0.14)' : 'rgba(10,25,40,0.28)';
        ctx.save();
        ctx.translate(rand() * w, rand() * h);
        ctx.rotate(rand() * Math.PI);
        ctx.fillRect(-90, -18, 140 + rand() * 140, 16 + rand() * 50);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(215,248,255,0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 20; i++) {
        let x = rand() * w, y = rand() * h;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (rand() - 0.5) * 90; y += (rand() - 0.5) * 90; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    } else {
      // orbital grid
      ctx.fillStyle = '#070810';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.43;
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = accent2;
      ctx.lineWidth = 4;
      for (let i = 0; i <= w; i += 256) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  };
  return makeCanvasTexture(512, 512, draw, { repeat: [16, 16] });
}

export function makeBarrierTexture(accent = '#ff7a2a') {
  return makeCanvasTexture(512, 72, (ctx, w, h) => {
    const rand = mulberry32(89);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1a1d26');
    g.addColorStop(1, '#0b0d12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 4, w, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, h - 12, w, 12);
    for (let x = 0; x < w; x += 128) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x, 8, 4, h - 12);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x + 4, 8, 2, h - 12);
      // hazard accent chevrons
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = accent;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(x + 62 + k * 16, 12);
        ctx.lineTo(x + 74 + k * 16, 12);
        ctx.lineTo(x + 56 + k * 16, h - 16);
        ctx.lineTo(x + 44 + k * 16, h - 16);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#d7dbe4';
      ctx.beginPath(); ctx.arc(x + 14, 20, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 14, h - 20, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(180,190,210,0.2)';
      ctx.fillRect(x + 96, 16, 20, 5);
      ctx.fillRect(x + 96, h - 24, 20, 5);
    }
    speckle(ctx, w, h, rand, 180, ['rgba(255,255,255,0.07)', 'rgba(0,0,0,0.25)'], 1, 3);
  }, { repeat: [1, 1] });
}

export function makeCheckerTexture(cols = 12, rows = 2) {
  return makeCanvasTexture(cols * 16, rows * 16, (ctx, w, h) => {
    const cw = w / cols;
    const ch = h / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#101116' : '#f4f1e8';
        ctx.fillRect(x * cw, y * ch, cw, ch);
      }
    }
  }, { clampS: true, clampT: true });
}

export function makeWindowTexture(accent = '#ffb36b', variant = 0) {
  const palette = variant === 0
    ? ['#ffd28a', '#ffb36b', '#ff7a4a', '#ffe8bf']
    : ['#9be8ff', '#63c7ff', '#ff7bd0', '#d7f4ff'];
  return makeCanvasTexture(128, 256, (ctx, w, h) => {
    const rand = mulberry32(101 + variant * 17);
    ctx.fillStyle = variant === 0 ? '#14121c' : '#0b1220';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, 0, w, 5);
    const cols = 4, rows = 8;
    const cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = rand() < 0.58;
        const x = c * cw + 5, y = r * ch + 7, ww = cw - 10, wh = ch - 13;
        if (lit) {
          ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
          ctx.globalAlpha = 0.55 + rand() * 0.45;
        } else {
          ctx.fillStyle = '#06070c';
          ctx.globalAlpha = 1;
        }
        ctx.fillRect(x, y, ww, wh);
        if (lit) {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = '#000';
          ctx.fillRect(x + ww * 0.45, y, 2, wh);
          ctx.fillRect(x, y + wh * 0.5, ww, 2);
          ctx.globalAlpha = 1;
        }
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, h - 10, w, 10);
    speckle(ctx, w, h, rand, 120, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.2)'], 1, 3);
  });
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

export function makeParticleTexture() {
  return makeRadialDotTexture();
}

export { roundRect };
