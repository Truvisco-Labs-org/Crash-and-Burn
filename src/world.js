// Builds the full 3D race environment for a track: sky, banked road, barriers,
// pit lane, gantries, billboards, theme scenery, lighting and ambient particles.

import * as THREE from 'three';
import { GROUND_Y, createRoadTextures, createGroundTextures, createBarrierTextures, makeCheckerTexture, createWindowTextures, makePaintTexture, makeContainerTexture, makeRockTexture, makeSignMaterial, makeBillboardMaterial, makeParticleTexture, mulberry32, hashString } from './worldArt.js';
import { frameBasis } from './track.js';
import { createNoiseTexture, GLSL_NOISE } from './gfx/noise.js';
import { patchPlanarReflection, patchSubsurface } from './gfx/materials.js';
import { batchStaticWorld } from './gfx/worldBatch.js';

const UP = new THREE.Vector3(0, 1, 0);
const _camDir = new THREE.Vector3();
const _focus = new THREE.Vector3();
export { GROUND_Y };

export const THEMES = {
  dusk: {
    sky: {
      top: '#0b0820', horizon: '#ff5a2c', bottom: '#2a1019', sun: '#ffd891', sunMul: 2.8,
      sunDir: [-0.32, 0.11, -1], sunSize: 0.9972, sunGlow: 2.6, clouds: '#ff8b64', cloudAmount: 0.65, stars: 0.32, aurora: 0,
    },
    fog: ['#3a1a2b', 0.0016],
    exposure: 1.06,
    hemi: ['#ffb480', '#1b0d1d', 1.1],
    sunLight: ['#ffb36b', 2.9, [70, 95, 30]],
    rimLight: ['#3b82ff', 0.9, [-70, 45, -80]],
    ground: { kind: 'urban', metalness: 0.2, roughness: 0.82, emissive: 0, env: 0.55, scroll: [0, 0] },
    mountains: { kind: 'spires', color: '#2a1228', count: 16 },
    dust: { mode: 'dust', color: '#ffc080', count: 220, size: 0.14, opacity: 0.5, speed: 0.45 },
    envIntensity: 0.7,
  },
  canyon: {
    sky: {
      top: '#1b0e22', horizon: '#ff7a3a', bottom: '#3a1c1a', sun: '#ffe0a0', sunMul: 2.6,
      sunDir: [0.38, 0.2, -1], sunSize: 0.9976, sunGlow: 2.3, clouds: '#ffab6e', cloudAmount: 0.48, stars: 0.18, aurora: 0,
    },
    fog: ['#5a2d26', 0.0016],
    exposure: 1.06,
    hemi: ['#ffc58e', '#24120f', 1.2],
    sunLight: ['#ffb66e', 3.2, [-80, 85, 40]],
    rimLight: ['#7a5cff', 0.65, [70, 40, -70]],
    ground: { kind: 'canyon', metalness: 0.05, roughness: 0.96, emissive: 0, env: 0.35, scroll: [0, 0] },
    mountains: { kind: 'mesas', color: '#59281f', count: 18 },
    dust: { mode: 'dust', color: '#ffc48a', count: 280, size: 0.16, opacity: 0.48, speed: 0.7 },
    envIntensity: 0.65,
  },
  storm: {
    sky: {
      top: '#040b18', horizon: '#14516a', bottom: '#04121d', sun: '#a9e6ff', sunMul: 1.2,
      sunDir: [0.25, 0.32, -1], sunSize: 0.9990, sunGlow: 0.9, clouds: '#1f607c', cloudAmount: 0.9, stars: 0.05, aurora: 0,
    },
    fog: ['#0b2939', 0.0020],
    exposure: 1.08,
    hemi: ['#7fbfe0', '#06111a', 1.15],
    sunLight: ['#9ed8ff', 2.2, [-50, 90, 35]],
    rimLight: ['#22e6ff', 1.0, [65, 35, -70]],
    ground: { kind: 'ocean', metalness: 0.12, roughness: 0.3, emissive: 0, env: 0.6, scroll: [0.018, 0.006] },
    mountains: { kind: 'mesas', color: '#0e2938', count: 14 },
    dust: { mode: 'rain', color: '#bfe9ff', count: 720, size: 0.1, opacity: 0.55, speed: 36 },
    envIntensity: 0.85,
    lightning: true,
  },
  lava: {
    sky: {
      top: '#120507', horizon: '#a32612', bottom: '#220907', sun: '#ffb25a', sunMul: 2.6,
      sunDir: [0.2, 0.05, -1], sunSize: 0.9978, sunGlow: 2.8, clouds: '#4b1712', cloudAmount: 0.8, stars: 0.05, aurora: 0,
    },
    fog: ['#2c0d0b', 0.0022],
    exposure: 1.08,
    hemi: ['#ff8b58', '#1d0908', 1.05],
    sunLight: ['#ff8d4d', 2.8, [40, 80, 20]],
    rimLight: ['#ff2a1a', 1.0, [-60, 35, -60]],
    ground: { kind: 'lava', metalness: 0.15, roughness: 0.85, emissive: 1.35, env: 0.35, scroll: [0.002, 0.001] },
    mountains: { kind: 'volcano', color: '#1c0d0d', count: 10 },
    dust: { mode: 'embers', color: '#ff8a3c', count: 340, size: 0.13, opacity: 0.85, speed: 2.6 },
    envIntensity: 0.65,
  },
  ice: {
    sky: {
      top: '#030a18', horizon: '#0b3b56', bottom: '#04131f', sun: '#d8f4ff', sunMul: 1.6,
      sunDir: [-0.35, 0.3, -1], sunSize: 0.9986, sunGlow: 1.4, clouds: '#225f7e', cloudAmount: 0.35, stars: 0.9, aurora: 1.0,
    },
    fog: ['#0a2537', 0.0018],
    exposure: 1.1,
    hemi: ['#98d9ff', '#081522', 1.25],
    sunLight: ['#c8ecff', 2.5, [55, 90, 25]],
    rimLight: ['#5dffc0', 0.9, [-65, 35, -65]],
    ground: { kind: 'ice', metalness: 0.35, roughness: 0.3, emissive: 0, env: 1.05, scroll: [0, 0] },
    mountains: { kind: 'spires', color: '#1d3b53', count: 20, snow: 0.85 },
    dust: { mode: 'snow', color: '#e6f8ff', count: 520, size: 0.17, opacity: 0.75, speed: 3.2 },
    envIntensity: 0.85,
  },
  orbital: {
    sky: {
      top: '#02030b', horizon: '#1b0b3a', bottom: '#04030d', sun: '#ff8bd0', sunMul: 2.2,
      sunDir: [-0.5, 0.16, -1], sunSize: 0.9974, sunGlow: 2.4, clouds: '#3a146a', cloudAmount: 0.5, stars: 1.25, aurora: 0,
    },
    fog: ['#080516', 0.0012],
    exposure: 1.1,
    hemi: ['#9a8cff', '#0a0716', 1.1],
    sunLight: ['#f0c8ff', 2.5, [60, 85, 30]],
    rimLight: ['#ff3d9a', 1.3, [-65, 35, -65]],
    ground: { kind: 'orbital', metalness: 0.2, roughness: 0.5, emissive: 1.0, env: 0.22, scroll: [0.004, 0.004] },
    mountains: { kind: 'none', color: '#150b2d', count: 0 },
    dust: { mode: 'dust', color: '#ff9bd6', count: 200, size: 0.13, opacity: 0.55, speed: 0.35 },
    envIntensity: 0.75,
    orbital: true,
  },
};

const BILLBOARDS = [
  { title: 'DEATHDROME', sub: 'WORLD CHAMPIONSHIP', tag: 'SEASON 2044 // LIVE FROM ORBIT' },
  { title: 'KILL TOYS', sub: "FLOYD'S AUTO SHOP", tag: 'IF IT DOESN\'T EXPLODE, BRING IT BACK' },
  { title: "CRASH 'N' BURN", sub: 'REDLINE 2044', tag: 'A FAN-MADE TRIBUTE TO THE 1993 CLASSIC' },
  { title: 'NITRO COLA', sub: 'TWO HEARTS. ONE ENGINE.', tag: 'NOW WITH 40% MORE ENGINE' },
  { title: 'VORTEX', sub: 'CATCH ME IF YOU CAN AFFORD TO', tag: 'DRUGER // #01' },
];

// Oriented props use local +X on the driver's left (see frameBasis in track.js).
function frameQuaternion(frame) {
  return new THREE.Quaternion().setFromRotationMatrix(frameBasis(new THREE.Matrix4(), frame));
}

function addInstances(scene, geometry, material, list, name = '') {
  if (!list.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, list.length);
  if (name) mesh.name = name;
  const dummy = new THREE.Object3D();
  list.forEach((item, i) => {
    dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
    dummy.rotation.set(item.rot ? item.rot[0] : 0, item.rot ? item.rot[1] : 0, item.rot ? item.rot[2] : 0);
    dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  // Tight bounding sphere over every instance so frustum culling can drop the
  // whole draw when none of its instances are on screen.
  mesh.computeBoundingSphere();
  mesh.frustumCulled = true;
  // Far scenery (mountain rings, skyline) never enters the soft-shadow frustum.
  if (!/mountain|skyline/.test(name)) mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function ribbonGeometry(track, latA, latB, yOffset = 0.05, opts = {}) {
  const { predicate = null, tStart = null, tEnd = null, uvScale = 10, vRepeat = 1 } = opts;
  const N = track.sampleCount;
  const pos = [];
  const uv = [];
  const idx = [];
  let startIdx = 0;
  let endIdx = N;
  if (tStart != null && tEnd != null) {
    startIdx = Math.max(0, Math.floor(tStart * N));
    endIdx = Math.min(N, Math.ceil(tEnd * N));
  }
  let vBase = 0;
  const getLat = (lat, t) => (typeof lat === 'function' ? lat(t) : lat);
  for (let i = startIdx; i < endIdx; i++) {
    const next = (i + 1) % N;
    const j = i - startIdx;
    if (predicate && !predicate(j, i, next)) continue;
    const a = track.samples[i];
    const b = track.samples[next];
    const ta = i / N;
    const tb = (i + 1) / N;
    const aLatA = getLat(latA, ta);
    const aLatB = getLat(latB, ta);
    const bLatA = getLat(latA, tb);
    const bLatB = getLat(latB, tb);
    const aA = a.pos.clone().addScaledVector(a.right, aLatA).addScaledVector(a.up, yOffset);
    const aB = a.pos.clone().addScaledVector(a.right, aLatB).addScaledVector(a.up, yOffset);
    const bA = b.pos.clone().addScaledVector(b.right, bLatA).addScaledVector(b.up, yOffset);
    const bB = b.pos.clone().addScaledVector(b.right, bLatB).addScaledVector(b.up, yOffset);
    const base = pos.length / 3;
    pos.push(aA.x, aA.y, aA.z, aB.x, aB.y, aB.z, bB.x, bB.y, bB.z, bA.x, bA.y, bA.z);
    const u0 = (i * track.ds) / uvScale;
    const u1 = ((i + 1) * track.ds) / uvScale;
    uv.push(u0, vBase * vRepeat, u0, (vBase + 1) * vRepeat, u1, (vBase + 1) * vRepeat, u1, vBase * vRepeat);
    // Winding faces up: right x tangent = up.
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    vBase++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function barrierGeometry(track, side) {
  const N = track.sampleCount;
  const lat = side * (track.halfWidth + 0.35);
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i < N; i++) {
    const a = track.samples[i];
    const b = track.samples[(i + 1) % N];
    const aBottom = a.pos.clone().addScaledVector(a.right, lat).addScaledVector(a.up, -0.4);
    const aTop = a.pos.clone().addScaledVector(a.right, lat).addScaledVector(a.up, 1.28);
    const bBottom = b.pos.clone().addScaledVector(b.right, lat).addScaledVector(b.up, -0.4);
    const bTop = b.pos.clone().addScaledVector(b.right, lat).addScaledVector(b.up, 1.28);
    const base = pos.length / 3;
    pos.push(aBottom.x, aBottom.y, aBottom.z, aTop.x, aTop.y, aTop.z, bTop.x, bTop.y, bTop.z, bBottom.x, bBottom.y, bBottom.z);
    const u0 = (i * track.ds) / 12;
    const u1 = ((i + 1) * track.ds) / 12;
    uv.push(u0, 0, u0, 1, u1, 1, u1, 0);
    // Winding normals face outward: tangent x up = right.
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function disposeScene(scene) {
  const mats = new Set();
  const geos = new Set();
  const texs = new Set();
  scene.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      list.forEach((m) => {
        mats.add(m);
        for (const key of ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'clearcoatNormalMap', 'aoMap']) {
          if (m[key]) texs.add(m[key]);
        }
        if (m.uniforms) {
          for (const u of Object.values(m.uniforms)) {
            if (u && u.value && u.value.isTexture) texs.add(u.value);
          }
        }
      });
    }
  });
  // Textures flagged shared (for example the module-level shaft noise) outlive a scene.
  texs.forEach((t) => { if (t.userData && t.userData.shared) return; try { t.dispose(); } catch (e) { /* noop */ } });
  mats.forEach((m) => { try { m.dispose(); } catch (e) { /* noop */ } });
  geos.forEach((g) => { try { g.dispose(); } catch (e) { /* noop */ } });
}

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------

function makePlanetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3a176e');
  g.addColorStop(0.3, '#ff5b8a');
  g.addColorStop(0.52, '#ff9b4a');
  g.addColorStop(0.72, '#7a3ad6');
  g.addColorStop(1, '#1a0b3d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  const rand = mulberry32(303);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,220,150,0.16)' : 'rgba(40,10,90,0.24)';
    ctx.beginPath();
    const y = rand() * 256;
    ctx.ellipse(rand() * 512, y, 80 + rand() * 190, 5 + rand() * 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = 'rgba(20,6,40,0.35)';
    ctx.lineWidth = 2 + rand() * 5;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const y = (i / 14) * 256 + Math.sin(x * 0.03 + i) * 7;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createSky(scene, theme, circuit, state) {
  const cfg = theme.sky;
  const uniforms = {
    uTop: { value: new THREE.Color(cfg.top) },
    uHorizon: { value: new THREE.Color(cfg.horizon) },
    uBottom: { value: new THREE.Color(cfg.bottom) },
    uSunColor: { value: new THREE.Color(cfg.sun).multiplyScalar(cfg.sunMul) },
    uSunDir: { value: new THREE.Vector3(...cfg.sunDir).normalize() },
    uSunSize: { value: cfg.sunSize },
    uSunGlow: { value: cfg.sunGlow },
    uCloudColor: { value: new THREE.Color(cfg.clouds) },
    uCloudAmount: { value: cfg.cloudAmount },
    uStars: { value: cfg.stars },
    uAurora: { value: cfg.aurora },
    uTime: { value: 0 },
    uFlash: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform vec3 uCloudColor;
      uniform float uSunSize;
      uniform float uSunGlow;
      uniform float uCloudAmount;
      uniform float uStars;
      uniform float uAurora;
      uniform float uTime;
      uniform float uFlash;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(17.1, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;

        vec3 col = mix(uHorizon, uTop, smoothstep(-0.02, 0.58, h));
        col = mix(col, uBottom, smoothstep(0.02, -0.5, h));
        col += uHorizon * 0.28 * exp(-abs(h) * 9.0);

        // Sun disc + layered atmospheric glow.
        float sd = max(dot(d, uSunDir), 0.0);
        float disc = smoothstep(uSunSize - 0.0007, uSunSize + 0.0007, sd);
        // Retro sun slits across the lower half.
        float slitPhase = fract((d.y - uSunDir.y) * 150.0 + 0.25);
        float slit = mix(1.0, step(0.22, slitPhase), smoothstep(uSunDir.y + 0.035, uSunDir.y - 0.12, d.y));
        col += uSunColor * (disc * uSunGlow * 0.72 * slit + pow(sd, 22.0) * 0.65 + pow(sd, 5.0) * 0.22);

        // Cloud bands hugging the horizon.
        float az = atan(d.z, d.x);
        float n = fbm(vec2(az * 2.6 + uTime * 0.006, h * 10.0 + 2.0));
        float band = smoothstep(0.015, 0.09, h) * (1.0 - smoothstep(0.16, 0.42, h));
        float clouds = smoothstep(0.48, 0.78, n + 0.08 * sin(az * 5.0 + uTime * 0.03)) * band * uCloudAmount;
        col = mix(col, uCloudColor, clouds * 0.7);

        // Stars.
        if (uStars > 0.001) {
          vec2 suv = vec2(atan(d.z, d.x) * 90.0, asin(clamp(d.y, -1.0, 1.0)) * 160.0);
          vec2 id = floor(suv);
          vec2 f = fract(suv) - 0.5;
          float rnd = hash21(id);
          vec2 off = (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.5;
          float star = step(0.982, rnd) * smoothstep(0.2, 0.0, length(f - off));
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.0 + rnd * 40.0);
          col += vec3(0.75, 0.86, 1.0) * star * uStars * 1.7 * twinkle * smoothstep(0.02, 0.22, d.y);
        }

        // Aurora curtains.
        if (uAurora > 0.001) {
          float hh = h;
          float w1 = sin(az * 2.1 + hh * 7.5 + uTime * 0.11) * 0.5 + 0.5;
          float w2 = sin(az * 4.3 - hh * 11.0 - uTime * 0.07 + 1.3) * 0.5 + 0.5;
          float w3 = sin(az * 7.0 + hh * 16.0 + uTime * 0.05) * 0.5 + 0.5;
          float mask = smoothstep(0.1, 0.25, hh) * (1.0 - smoothstep(0.42, 0.72, hh));
          float a = pow(w1, 3.0) * mask * uAurora;
          float b = pow(w2, 4.0) * mask * uAurora;
          float c = pow(w3, 5.0) * mask * uAurora;
          col += vec3(0.08, 0.95, 0.55) * a * 0.72 + vec3(0.35, 0.28, 0.98) * b * 0.55 + vec3(0.25, 0.85, 0.85) * c * 0.35;
        }

        col = mix(col, vec3(0.72, 0.84, 1.0), clamp(uFlash, 0.0, 1.0) * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(3200, 40, 24), material);
  sphere.renderOrder = -100;
  sphere.frustumCulled = false;
  const group = new THREE.Group();
  group.add(sphere);

  if (theme.orbital) {
    const planetMat = new THREE.MeshBasicMaterial({ map: makePlanetTexture(), fog: false });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(370, 40, 24), planetMat);
    planet.position.set(-760, 460, -2000);
    planet.rotation.z = 0.35;
    planet.renderOrder = -90;
    group.add(planet);
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(circuit.accent).multiplyScalar(1.4), transparent: true, opacity: 0.62, side: THREE.DoubleSide, fog: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(560, 14, 8, 120), ringMat);
    ring.position.copy(planet.position);
    ring.rotation.set(1.18, 0.1, 0.45);
    ring.renderOrder = -89;
    group.add(ring);
    state.planet = planet;
    state.planetRing = ring;

    // A colossal station arc far in the distance.
    const arcMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(circuit.accent2).multiplyScalar(1.25), transparent: true, opacity: 0.35, fog: false, depthWrite: false });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1500, 22, 6, 140, Math.PI * 0.86), arcMat);
    arc.position.set(250, -300, -700);
    arc.rotation.set(1.32, 0.1, 0.7);
    arc.renderOrder = -88;
    group.add(arc);
    state.stationArc = arc;
  }

  scene.add(group);
  return { group, uniforms, material };
}

// ---------------------------------------------------------------------------
// Road, barriers, pillars, pit lane, gantries
// ---------------------------------------------------------------------------

// Build a material from a baked surface ({ map, normalMap, roughnessMap }).
// With a roughness map present, the scalar roughness is 1.0 so the map alone sets gloss.
function surfaceMaterial(Ctor, surf, { normalScale = 0.8, roughness = 1.0, emissiveFromMap = null, ...rest } = {}) {
  return new Ctor({
    map: surf.map,
    normalMap: surf.normalMap || null,
    roughnessMap: surf.roughnessMap || null,
    roughness: surf.roughnessMap ? 1.0 : roughness,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    ...(emissiveFromMap ? { emissive: new THREE.Color(emissiveFromMap), emissiveMap: surf.map } : {}),
    ...rest,
  });
}

function addRoad(scene, track, circuit, state, gfx = {}) {
  // Bake only the surfaces this circuit can use: asphalt plus its two surface zones.
  const surfaceKeys = ['asphalt', ...circuit.surfacePool];
  const tex = createRoadTextures(surfaceKeys);
  const N = track.sampleCount;
  const hw = track.halfWidth;
  const buckets = {};
  for (const key of surfaceKeys) buckets[key] = { pos: [], uv: [], idx: [] };

  for (let i = 0; i < N; i++) {
    const a = track.samples[i];
    const b = track.samples[(i + 1) % N];
    const type = track.surfaceAt((i + 0.5) / N);
    const B = buckets[type];
    const aL = a.pos.clone().addScaledVector(a.right, -hw);
    const aR = a.pos.clone().addScaledVector(a.right, hw);
    const bL = b.pos.clone().addScaledVector(b.right, -hw);
    const bR = b.pos.clone().addScaledVector(b.right, hw);
    const base = B.pos.length / 3;
    B.pos.push(aL.x, aL.y, aL.z, aR.x, aR.y, aR.z, bR.x, bR.y, bR.z, bL.x, bL.y, bL.z);
    const u0 = (i * track.ds) / 9;
    const u1 = ((i + 1) * track.ds) / 9;
    B.uv.push(u0, 0, u0, 1, u1, 1, u1, 0);
    B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); // faces up
  }

  // Material recipes per road surface. Every surface takes its gloss from a baked
  // roughness map, so the scalar roughness stays at 1.0 (see surfaceMaterial).
  const materialSpecs = {
    asphalt: [THREE.MeshStandardMaterial, { normalScale: 0.9, metalness: 0.0, envMapIntensity: 0.55 }],
    water: [THREE.MeshPhysicalMaterial, { normalScale: 0.85, metalness: 0.3, transparent: true, opacity: 0.88, envMapIntensity: 1.6, emissiveFromMap: '#0b4b5c', emissiveIntensity: 0.4, clearcoat: 1, clearcoatRoughness: 0.05 }],
    mud: [THREE.MeshStandardMaterial, { normalScale: 1.0, metalness: 0.02, envMapIntensity: 0.35 }],
    ice: [THREE.MeshPhysicalMaterial, { normalScale: 0.75, metalness: 0.1, transparent: true, opacity: 0.9, envMapIntensity: 1.7, clearcoat: 1, clearcoatRoughness: 0.04 }],
    oil: [THREE.MeshPhysicalMaterial, { normalScale: 0.6, metalness: 0.5, envMapIntensity: 2.0, clearcoat: 1, clearcoatRoughness: 0.03 }],
    steel: [THREE.MeshStandardMaterial, { normalScale: 0.9, metalness: 0.85, envMapIntensity: 1.2 }],
    glass: [THREE.MeshPhysicalMaterial, { normalScale: 0.7, metalness: 0.2, transparent: true, opacity: 0.62, envMapIntensity: 1.9, clearcoat: 1, clearcoatRoughness: 0.03, emissiveFromMap: '#155a6e', emissiveIntensity: 0.55 }],
  };
  // Planar-reflection weights per road surface. Wetness comes from the baked
  // roughness map, so mirror-smooth tracks and puddled asphalt catch the sky,
  // neon and rivals while dry, rough tarmac stays mostly diffuse.
  const reflectSpecs = {
    asphalt: { strength: 0.46, wetMin: 0.08, wetLo: 0.1, wetHi: 0.55, fresnel: 0.78, distortion: 0.04, ripple: 0.012, puddle: 0.82 },
    water: { strength: 0.82, wetMin: 0.72, wetLo: 0.2, wetHi: 0.8, fresnel: 0.55, distortion: 0.03, ripple: 0.02 },
    mud: { strength: 0.42, wetMin: 0.15, wetLo: 0.35, wetHi: 0.85, fresnel: 0.6, distortion: 0.05, ripple: 0.016 },
    ice: { strength: 0.62, wetMin: 0.55, wetLo: 0.3, wetHi: 0.85, fresnel: 0.5, distortion: 0.03, ripple: 0.008 },
    oil: { strength: 0.72, wetMin: 0.7, wetLo: 0.35, wetHi: 0.9, fresnel: 0.5, distortion: 0.02, ripple: 0.006 },
    steel: { strength: 0.45, wetMin: 0.35, wetLo: 0.35, wetHi: 0.9, fresnel: 0.55, distortion: 0.04, ripple: 0.004 },
    glass: { strength: 0.78, wetMin: 0.72, wetLo: 0.2, wetHi: 0.75, fresnel: 0.5, distortion: 0.02, ripple: 0.006 },
  };
  // Translucent surfaces scatter sunlight through their thickness (SSS).
  const sssSpecs = {
    water: { color: [0.08, 0.62, 0.85], intensity: 0.55, power: 3.0, distortion: 0.5, wrap: 0.7, scale: 1.1 },
    ice: { color: [0.45, 0.85, 1.0], intensity: 0.8, power: 2.4, distortion: 0.55, wrap: 0.8, scale: 1.0 },
    glass: { color: [0.3, 0.85, 1.0], intensity: 0.55, power: 3.0, distortion: 0.5, wrap: 0.7, scale: 0.9 },
  };
  const materials = {};
  for (const key of surfaceKeys) {
    if (!tex[key]) continue;
    const mat = surfaceMaterial(materialSpecs[key][0], tex[key], materialSpecs[key][1]);
    if (gfx.reflectionUniforms && reflectSpecs[key]) patchPlanarReflection(mat, gfx.reflectionUniforms, reflectSpecs[key]);
    if (gfx.sssUniforms && sssSpecs[key]) patchSubsurface(mat, gfx.sssUniforms, sssSpecs[key]);
    materials[key] = mat;
  }

  for (const [type, B] of Object.entries(buckets)) {
    if (!B.pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setIndex(B.idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, materials[type]);
    mesh.name = `road-${type}`;
    mesh.renderOrder = type === 'glass' || type === 'water' ? 1 : 0;
    mesh.receiveShadow = true;
    state.reflectMeshes.push(mesh);
    scene.add(mesh);
  }

  // Scrolling glossy textures: colour, normal and roughness maps move together.
  const scrollSurface = (surf, sx, sy) => {
    if (!surf) return;
    for (const t of [surf.map, surf.normalMap, surf.roughnessMap]) if (t) state.scroll.push({ tex: t, sx, sy });
  };
  scrollSurface(tex.water, 0.032, 0.012);
  scrollSurface(tex.glass, 0.018, 0.004);
  scrollSurface(tex.oil, 0.002, 0.01);

  // Lane paint: worn canvas strips with chipped alpha.
  const whiteMat = new THREE.MeshBasicMaterial({ map: makePaintTexture('#e9e4d6'), transparent: true, opacity: 0.9, depthWrite: false });
  const amberMat = new THREE.MeshBasicMaterial({ map: makePaintTexture('#ffc24a'), transparent: true, opacity: 0.86, depthWrite: false });
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(ribbonGeometry(track, side * (hw - 0.62) - 0.09, side * (hw - 0.62) + 0.09, 0.055, { uvScale: 8 }), whiteMat);
    scene.add(edge);
    const pitEdge = new THREE.Mesh(ribbonGeometry(track, side * (hw - 4.5) - 0.08, side * (hw - 4.5) + 0.08, 0.056, { uvScale: 8, tStart: track.pitStart - 0.012, tEnd: track.pitEnd + 0.006 }), whiteMat);
    if (side === 1) scene.add(pitEdge);
  }
  const center = new THREE.Mesh(
    ribbonGeometry(track, -0.08, 0.08, 0.055, {
      uvScale: 8,
      predicate: (j, i) => Math.floor((i * track.ds) / 6.5) % 2 === 0,
    }),
    amberMat,
  );
  scene.add(center);

  // Barrier walls and neon top strips.
  const barrierTex = createBarrierTextures(circuit.accent);
  const barrierMat = surfaceMaterial(THREE.MeshStandardMaterial, barrierTex, { normalScale: 0.7, metalness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(circuit.accent).multiplyScalar(2.1), side: THREE.DoubleSide });
  const neonInnerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(circuit.accent2).multiplyScalar(1.7), side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(barrierGeometry(track, side), barrierMat);
    wall.receiveShadow = true;
    scene.add(wall);
    const strip = new THREE.Mesh(ribbonGeometry(track, side * (hw + 0.35) - 0.15, side * (hw + 0.35) + 0.15, 1.33, { uvScale: 8 }), neonMat);
    scene.add(strip);
    // Lower reflectors every few metres.
    const dash = new THREE.Mesh(
      ribbonGeometry(track, side * (hw + 0.37) - 0.05, side * (hw + 0.37) + 0.05, 0.92, {
        uvScale: 8,
        predicate: (j, i) => Math.floor((i * track.ds) / 9) % 2 === 0,
      }),
      neonInnerMat,
    );
    scene.add(dash);
  }

  // Support pillars down to the ground.
  const pillarGeo = new THREE.BoxGeometry(1, 1, 1);
  pillarGeo.translate(0, 0.5, 0);
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#0f1117', roughness: 0.62, metalness: 0.5, envMapIntensity: 0.4 });
  const pillars = [];
  for (let i = 4; i < N; i += 14) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const p = s.pos.clone().addScaledVector(s.right, side * (hw + 1.2));
      const top = p.y - 0.55;
      const h = top - GROUND_Y;
      if (h > 1.4) pillars.push({ pos: [p.x, GROUND_Y, p.z], scale: [1.3, h, 1.3] });
    }
  }
  addInstances(scene, pillarGeo, pillarMat, pillars, 'pillars');

  // Start/finish checker line, laid on the banked frame at t=0.
  const f0 = track.frameAt(0);
  const checkerMat = new THREE.MeshStandardMaterial({ map: makeCheckerTexture(14, 3), roughness: 0.6, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const lineGeo = new THREE.PlaneGeometry(hw * 2 - 0.7, 3.6);
  lineGeo.rotateX(-Math.PI / 2);
  const startLine = new THREE.Mesh(lineGeo, checkerMat);
  startLine.matrixAutoUpdate = false;
  startLine.receiveShadow = true;
  frameBasis(startLine.matrix, f0).setPosition(f0.pos.clone().addScaledVector(f0.up, 0.075));
  scene.add(startLine);
}

// ---------------------------------------------------------------------------
// Volumetric light shafts: additive cones with a procedural dust-noise shader
// that fade toward the ground and at silhouette edges.
// ---------------------------------------------------------------------------

let shaftNoiseTexture = null;
function getShaftNoise() {
  if (!shaftNoiseTexture) {
    shaftNoiseTexture = createNoiseTexture(256);
    // Shared by the showroom and every race, so scene disposal must keep it alive.
    shaftNoiseTexture.userData.shared = true;
  }
  return shaftNoiseTexture;
}

// Free the VSM shadow map and its blur target, and reset them so the next shadow
// render allocates them at the new resolution.
export function resizeShadowMap(light, size) {
  const sh = light.shadow;
  if (sh.mapSize.x === size && sh.mapSize.y === size) return;
  sh.mapSize.set(size, size);
  sh.map?.dispose(); sh.map = null;
  sh.mapPass?.dispose(); sh.mapPass = null;
}

export function makeVolumetricShaft(color = '#ffe2b0', { height = 8, radiusTop = 0.32, radiusBottom = 2.6, opacity = 0.22 } = {}) {
  // Truncated cone: a narrow top at the lamp that widens toward the open bottom.
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 24, 6, true);
  geo.translate(0, -height / 2, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uNoise: { value: getShaftNoise() },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform sampler2D uNoise;
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      ${GLSL_NOISE}
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float body = abs(dot(normalize(vWorldNormal), V));
        // uv.y = 1 at the lamp apex, 0 at the open end.
        float grad = smoothstep(0.0, 0.8, vUv.y) * (1.0 - 0.65 * smoothstep(0.88, 1.0, vUv.y));
        float dist = length(cameraPosition - vWorldPos);
        float farFade = 1.0 - smoothstep(45.0, 130.0, dist);
        float dust = texture2D(uNoise, vec2(vUv.x * 3.0 + uTime * 0.018, vUv.y * 1.6 - uTime * 0.06)).r;
        dust = 0.4 + 0.6 * dust;
        float wisps = 0.55 + 0.45 * cnbFbm(vec2(vUv.x * 5.0, vUv.y * 2.5 - uTime * 0.12));
        float a = pow(body, 1.25) * grad * dust * wisps * uOpacity * farFade;
        gl_FragColor = vec4(uColor.rgb * a * 1.9, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

function addGantry(scene, track, t, opts = {}) {
  const f = track.frameAt(t * track.length);
  const group = new THREE.Group();
  group.position.copy(f.pos);
  group.quaternion.copy(frameQuaternion(f));
  const span = opts.span || track.halfWidth + 1.8;
  const height = opts.height || 8.2;
  const accent = opts.accent || '#ff7a2a';
  const darkMat = new THREE.MeshStandardMaterial({ color: '#12151d', roughness: 0.45, metalness: 0.72, envMapIntensity: 0.8 });
  const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.9) });

  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.85, height + 1.0, 1.15), darkMat);
    tower.position.set(side * span, height / 2 - 0.5, 0);
    tower.castShadow = true;
    group.add(tower);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, height - 1.4, 0.14), accentMat);
    trim.position.set(side * (span - 0.5), height / 2, -0.58);
    group.add(trim);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 1.9), darkMat);
    foot.position.set(side * span, 0.0, 0);
    foot.castShadow = true;
    group.add(foot);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.1, 0.95, 1.15), darkMat);
  beam.position.set(0, height, 0);
  beam.castShadow = true;
  group.add(beam);
  const underTrim = new THREE.Mesh(new THREE.BoxGeometry(span * 2 - 1.2, 0.12, 0.15), accentMat);
  underTrim.position.set(0, height - 0.54, -0.58);
  group.add(underTrim);

  const signMat = makeSignMaterial({
    title: opts.title || 'CRASH \'N\' BURN',
    sub: opts.sub || '',
    accent,
    accent2: opts.accent2 || '#ffd35a',
    tag: opts.tag || '',
    texW: 1024,
    texH: opts.tallSign ? 256 : 200,
  });
  const signW = opts.signW || Math.min(span * 1.45, 15.5);
  const signH = opts.signH || (opts.tallSign ? 2.5 : 2.0);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
  sign.rotation.y = Math.PI;
  sign.position.set(0, height - (opts.signOffset || 1.0), -0.64);
  group.add(sign);

  let bulbs = null;
  if (opts.lights) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(7.0, 1.05, 0.5), darkMat);
    housing.position.set(0, height - 3.1, -0.6);
    housing.castShadow = true;
    group.add(housing);
    bulbs = [];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#3a0c10') });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), mat);
      bulb.position.set(-2.6 + i * 1.3, height - 3.1, -0.9);
      group.add(bulb);
      bulbs.push(mat);
      // Volumetric shaft falling from each start light toward the grid.
      const shaft = makeVolumetricShaft('#ffe4b8', { height: 6.4, radiusTop: 0.22, radiusBottom: 1.9, opacity: 0.16 });
      shaft.position.set(-2.6 + i * 1.3, height - 3.25, -0.9);
      group.add(shaft);
      opts.shafts?.push(shaft);
    }
  }
  scene.add(group);
  return { group, bulbs };
}

function addPitComplex(scene, track, circuit, state) {
  const hw = track.halfWidth;
  const N = track.sampleCount;
  const green = '#9dff6a';
  addGantry(scene, track, track.pitStart - 0.008, {
    title: "FLOYD'S PIT",
    sub: 'KEEP RIGHT · REPAIR · RELOAD · EXIT FAST',
    accent: green,
    accent2: '#f1ffe0',
    height: 7.4,
    span: hw + 2.0,
    signW: 13.5,
    signH: 2.0,
    tag: 'PIT LANE  >>',
  });

  const darkMat = new THREE.MeshStandardMaterial({ color: '#171b22', roughness: 0.5, metalness: 0.5, envMapIntensity: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1f242e', roughness: 0.42, metalness: 0.65, envMapIntensity: 0.8 });
  const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(green).multiplyScalar(2.0) });
  const toolMat = new THREE.MeshStandardMaterial({ color: '#d29a1e', roughness: 0.5, metalness: 0.45 });
  state.pitLights = lightMat;

  // Pit lane surface (outer strip of the road).
  const laneMat = new THREE.MeshStandardMaterial({ color: '#1c2027', roughness: 0.62, metalness: 0.3, envMapIntensity: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const lane = new THREE.Mesh(ribbonGeometry(track, hw - 4.45, hw - 0.25, 0.06, { uvScale: 8, tStart: track.pitStart - 0.01, tEnd: track.pitEnd + 0.006 }), laneMat);
  scene.add(lane);
  const laneStripe = new THREE.Mesh(ribbonGeometry(track, hw - 4.55, hw - 4.28, 0.075, { uvScale: 8, tStart: track.pitStart - 0.01, tEnd: track.pitEnd + 0.006 }), lightMat);
  scene.add(laneStripe);

  const bayT = [];
  const iStart = Math.floor((track.pitStart - 0.004) * N);
  const iEnd = Math.ceil((track.pitEnd + 0.002) * N);
  for (let i = iStart; i < iEnd; i += 8) bayT.push(i);

  bayT.forEach((idx, k) => {
    const s = track.samples[idx % N];
    const g = new THREE.Group();
    g.position.copy(s.pos);
    g.quaternion.copy(frameQuaternion(s));
    // frameQuaternion's local +X points to the driver's left, so the bays use
    // negative local X to sit on the right-hand side with the pit lane.
    const x = -(hw + 3.25);
    // Canopy roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.32, 5.8), roofMat);
    roof.position.set(x, 4.2, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);
    const roofLip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 5.8), lightMat);
    roofLip.position.set(x + 2.42, 4.12, 0);
    g.add(roofLip);
    // Posts
    for (const z of [-2.5, 2.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.4, 0.26), darkMat);
      post.position.set(x - 2.2, 1.9, z);
      post.castShadow = true;
      g.add(post);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.0, 5.6), darkMat);
    back.position.set(x - 2.5, 1.8, 0);
    back.castShadow = true;
    g.add(back);
    // Volumetric work-light shaft under the canopy, spilling onto the pit lane.
    const shaft = makeVolumetricShaft(green, { height: 3.9, radiusTop: 0.3, radiusBottom: 1.9, opacity: 0.15 });
    shaft.position.set(x + 0.5, 4.02, 0);
    g.add(shaft);
    state.shafts.push(shaft);
    // Tool cabinet + glowing screen
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 1.8), toolMat);
    cab.position.set(x - 1.65, 0.55, (k % 2 ? -1 : 1) * 1.0);
    g.add(cab);
    const screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(circuit.accent2).multiplyScalar(1.5) });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), screenMat);
    screen.position.set(x - 2.32, 2.75, 0);
    screen.rotation.y = Math.PI / 2;
    g.add(screen);
    // Bay number plate on the front edge, facing approaching cars.
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), makeSignMaterial({ title: `PIT 0${k + 1}`, accent: green, accent2: '#ffffff', texW: 512, texH: 128, dark: '#0b1410', titleScale: 1.15 }));
    plate.position.set(x + 1.2, 3.75, -2.94);
    plate.rotation.y = Math.PI;
    g.add(plate);
    scene.add(g);
  });
}

// ---------------------------------------------------------------------------
// Theme scenery
// ---------------------------------------------------------------------------

function addBillboards(scene, track, circuit, rand) {
  const placements = [0.10, 0.275, 0.47, 0.715, 0.905];
  placements.forEach((t, i) => {
    const bb = BILLBOARDS[i % BILLBOARDS.length];
    const side = i % 2 === 0 ? 1 : -1;
    const f = track.frameAt(t * track.length);
    const lat = side * (track.halfWidth + 10.5 + (i % 2) * 2);
    const g = new THREE.Group();
    g.position.copy(f.pos).addScaledVector(f.right, lat).addScaledVector(f.up, 4.8);
    g.quaternion.copy(frameQuaternion(f));
    // Local +X points to the driver's left, so local outward is -side.
    const lx = -side;
    // Face toward the road.
    const mat = makeBillboardMaterial({ ...bb, accent: circuit.accent, accent2: circuit.accent2 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 5.25), mat);
    board.rotation.y = -lx * Math.PI / 2;
    board.castShadow = true;
    g.add(board);
    // Neon frame
    const frameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(circuit.accent).multiplyScalar(1.7) });
    for (const dy of [-2.72, 2.72]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 10.7), frameMat);
      bar.position.set(lx * 0.06, dy, 0);
      g.add(bar);
    }
    // Support poles down to the ground (in local track-frame space the ground is far below).
    const poleMat = new THREE.MeshStandardMaterial({ color: '#11141b', metalness: 0.6, roughness: 0.55 });
    const worldY = g.position.y;
    const drop = Math.max(5, worldY - GROUND_Y);
    const poleLen = drop - 2.3;
    for (const z of [-3.4, 3.4]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.36, poleLen, 0.36), poleMat);
      pole.position.set(lx * 0.35, -2.55 - poleLen / 2, z);
      pole.castShadow = true;
      g.add(pole);
    }
    scene.add(g);
  });
}

function addMountainRing(scene, track, circuit, theme, rand) {
  const cfg = theme.mountains;
  if (!cfg || cfg.kind === 'none') return;
  const group = new THREE.Group();
  if (cfg.kind === 'spires') {
    const geo = new THREE.ConeGeometry(1, 1, 5);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ map: makeRockTexture(cfg.color, { snow: cfg.snow || 0 }), roughness: 1, metalness: 0, flatShading: true });
    const list = [];
    for (let i = 0; i < cfg.count * 2; i++) {
      const a = (i / (cfg.count * 2)) * Math.PI * 2 + rand() * 0.2;
      const rad = 470 + rand() * 240;
      const h = 80 + rand() * 130;
      const r = 35 + rand() * 55;
      list.push({ pos: [Math.cos(a) * rad, GROUND_Y - 2, Math.sin(a) * rad], rot: [0, rand() * 6, 0], scale: [r, h, r * (0.8 + rand() * 0.5)] });
    }
    addInstances(group, geo, mat, list, 'mountain-spires');
  } else if (cfg.kind === 'mesas') {
    const geo = new THREE.CylinderGeometry(0.8, 1.05, 1, 7, 2);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ map: makeRockTexture(cfg.color), roughness: 1, flatShading: true });
    const list = [];
    for (let i = 0; i < cfg.count; i++) {
      const a = (i / cfg.count) * Math.PI * 2 + rand() * 0.18;
      const rad = 470 + rand() * 230;
      const h = 75 + rand() * 120;
      const r = 55 + rand() * 75;
      list.push({ pos: [Math.cos(a) * rad, GROUND_Y - 2, Math.sin(a) * rad], rot: [0, rand() * 6, 0], scale: [r, h, r * (0.75 + rand() * 0.6)] });
    }
    addInstances(group, geo, mat, list, 'mountain-mesas');
  } else if (cfg.kind === 'volcano') {
    const mat = new THREE.MeshStandardMaterial({ map: makeRockTexture(cfg.color), roughness: 1, flatShading: true });
    for (let i = 0; i < cfg.count; i++) {
      const a = (i / cfg.count) * Math.PI * 2 + rand() * 0.2;
      const rad = 470 + rand() * 210;
      const h = 85 + rand() * 120;
      const r = 65 + rand() * 80;
      const topR = r * 0.18;
      const geo = new THREE.CylinderGeometry(topR, r, h, 9, 1, true);
      const cone = new THREE.Mesh(geo, mat);
      cone.position.set(Math.cos(a) * rad, GROUND_Y - 3 + h / 2, Math.sin(a) * rad);
      group.add(cone);
      const crater = new THREE.Mesh(new THREE.CircleGeometry(topR * 0.92, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a24').multiplyScalar(2.0), side: THREE.DoubleSide }));
      crater.rotation.x = -Math.PI / 2;
      crater.position.set(cone.position.x, GROUND_Y - 3 + h + 0.2, cone.position.z);
      group.add(crater);
    }
  }
  scene.add(group);
}

function addCityProps(scene, track, circuit, rand, state) {
  const N = track.sampleCount;
  const hw = track.halfWidth;
  const warmWindow = createWindowTextures(0);
  const coolWindow = createWindowTextures(1);
  const roofMat = new THREE.MeshStandardMaterial({ color: '#11131b', roughness: 0.85, metalness: 0.2 });
  const sideWarm = new THREE.MeshStandardMaterial({ map: warmWindow.map, emissiveMap: warmWindow.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.45, roughness: 0.66, metalness: 0.3, envMapIntensity: 0.5 });
  const sideCool = new THREE.MeshStandardMaterial({ map: coolWindow.map, emissiveMap: coolWindow.emissiveMap, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.35, roughness: 0.66, metalness: 0.3, envMapIntensity: 0.5 });
  const warmList = [];
  const coolList = [];
  for (let i = 8; i < N; i += 9) {
    const f = track.samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.13) continue;
      const w = 8 + rand() * 9;
      const d = 8 + rand() * 9;
      const h = 20 + rand() * 46;
      const off = hw + 9 + Math.hypot(w, d) * 0.52 + rand() * 20;
      const p = f.pos.clone().addScaledVector(f.right, side * off);
      const item = { pos: [p.x, GROUND_Y - 0.4, p.z], rot: [0, rand() * 0.7 - 0.35, 0], scale: [w, h, d] };
      (rand() > 0.45 ? warmList : coolList).push(item);
    }
  }
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  unitBox.translate(0, 0.5, 0);
  const faceMatsWarm = [sideWarm, sideWarm, roofMat, roofMat, sideWarm, sideWarm];
  const faceMatsCool = [sideCool, sideCool, roofMat, roofMat, sideCool, sideCool];
  addInstances(scene, unitBox, faceMatsWarm, warmList, 'city-warm');
  addInstances(scene, unitBox, faceMatsCool, coolList, 'city-cool');

  // Distant skyline: the same facade window maps tiled 2 x 2 so far towers show many small windows.
  const skyMap = warmWindow.map.clone();
  const skyGlow = warmWindow.emissiveMap.clone();
  for (const t of [skyMap, skyGlow]) { t.repeat.set(2, 2); t.needsUpdate = true; }
  const skyMat = new THREE.MeshStandardMaterial({ map: skyMap, emissiveMap: skyGlow, emissive: new THREE.Color('#ffd2a8'), emissiveIntensity: 0.9, roughness: 0.9, metalness: 0.1, envMapIntensity: 0.4 });
  const skyRoof = new THREE.MeshStandardMaterial({ color: '#1c1124', roughness: 0.9, metalness: 0.1 });
  const farList = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + rand() * 0.15;
    const rad = 430 + rand() * 250;
    const h = 55 + rand() * 130;
    farList.push({ pos: [Math.cos(a) * rad, GROUND_Y - 2, Math.sin(a) * rad], rot: [0, rand() * 3, 0], scale: [20 + rand() * 20, h, 20 + rand() * 20] });
  }
  addInstances(scene, unitBox, [skyMat, skyMat, skyRoof, skyRoof, skyMat, skyMat], farList, 'skyline');

  // Shipping containers.
  const containerGeo = new THREE.BoxGeometry(1, 1, 1);
  containerGeo.translate(0, 0.5, 0);
  const palette = ['#1f6f78', '#a83d2c', '#8a6b21', '#2d3c5e'];
  const buckets = palette.map(() => []);
  for (let i = 0; i < 26; i++) {
    const f = track.samples[Math.floor(rand() * N)];
    const side = rand() > 0.5 ? 1 : -1;
    const off = hw + 8.2 + rand() * 9;
    const p = f.pos.clone().addScaledVector(f.right, side * off);
    const rot = rand() * Math.PI;
    const item = { pos: [p.x, GROUND_Y, p.z], rot: [0, rot, 0], scale: [2.6, 2.65, 6.2] };
    buckets[i % palette.length].push(item);
    if (rand() > 0.62) {
      buckets[(i + 1) % palette.length].push({ pos: [p.x, GROUND_Y + 2.65, p.z], rot: [0, rot + 0.15, 0], scale: [2.6, 2.65, 6.2] });
    }
  }
  buckets.forEach((list, idx) => {
    const mat = new THREE.MeshStandardMaterial({ map: makeContainerTexture(palette[idx]), roughness: 0.62, metalness: 0.42, envMapIntensity: 0.5 });
    addInstances(scene, containerGeo, mat, list, 'containers');
  });

  // Cranes.
  const craneMat = new THREE.MeshStandardMaterial({ color: '#8a4a1d', roughness: 0.58, metalness: 0.5, envMapIntensity: 0.5 });
  const cableMat = new THREE.MeshBasicMaterial({ color: '#101014' });
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3a2a').multiplyScalar(2.4) });
  [0.16, 0.415, 0.69, 0.925].forEach((t, i) => {
    const f = track.frameAt(t * track.length);
    const side = i % 2 ? -1 : 1;
    const p = f.pos.clone().addScaledVector(f.right, side * (hw + 25));
    const g = new THREE.Group();
    g.position.set(p.x, GROUND_Y, p.z);
    g.rotation.y = rand() * Math.PI;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.5, 32, 1.5), craneMat);
    tower.position.y = 16;
    g.add(tower);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 3.0), craneMat);
    cab.position.y = 31.2;
    g.add(cab);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(24, 1.1, 1.3), craneMat);
    jib.position.set(8.5, 32.4, 0);
    g.add(jib);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 2.2), craneMat);
    counter.position.set(-5.3, 30.8, 0);
    g.add(counter);
    const cable = new THREE.Mesh(new THREE.BoxGeometry(0.12, 12, 0.12), cableMat);
    cable.position.set(16, 26, 0);
    g.add(cable);
    const hookBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.4), new THREE.MeshStandardMaterial({ color: i % 2 ? '#a83d2c' : '#1f6f78', roughness: 0.65, metalness: 0.35 }));
    hookBox.position.set(16, 19.4, 0);
    g.add(hookBox);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), beaconMat);
    beacon.position.set(8.5, 33.3, 0);
    g.add(beacon);
    scene.add(g);
  });
}

function addCanyonProps(scene, track, circuit, rand, state) {
  const N = track.sampleCount;
  const hw = track.halfWidth;
  const mesaMats = [
    new THREE.MeshStandardMaterial({ map: makeRockTexture('#7c3a25'), roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ map: makeRockTexture('#57271c'), roughness: 1, flatShading: true }),
    new THREE.MeshStandardMaterial({ map: makeRockTexture('#b06032'), roughness: 1, flatShading: true }),
  ];
  const mesaGeo = new THREE.CylinderGeometry(0.82, 1.1, 1, 7, 2);
  mesaGeo.translate(0, 0.5, 0);
  const mesaList = [[], [], []];
  for (let i = 6; i < N; i += 7) {
    const f = track.samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.2) continue;
      const radius = 9 + rand() * 19;
      const h = 22 + rand() * 42;
      const off = hw + 14 + radius * 1.08 + rand() * 22;
      const p = f.pos.clone().addScaledVector(f.right, side * off);
      mesaList[Math.floor(rand() * 3)].push({ pos: [p.x, GROUND_Y - 1.5, p.z], rot: [0, rand() * 6.28, 0], scale: [radius, h, radius * (0.75 + rand() * 0.5)] });
    }
  }
  mesaList.forEach((list, i) => addInstances(scene, mesaGeo, mesaMats[i], list, 'mesas'));

  // Sharp rock spires closer to the circuit.
  const spireGeo = new THREE.ConeGeometry(1, 1, 5);
  spireGeo.translate(0, 0.5, 0);
  const spireMat = new THREE.MeshStandardMaterial({ map: makeRockTexture('#48211a'), roughness: 1, flatShading: true });
  const spires = [];
  for (let i = 0; i < 70; i++) {
    const f = track.samples[Math.floor(rand() * N)];
    const side = rand() > 0.5 ? 1 : -1;
    const r = 1.8 + rand() * 3.4;
    const h = 7 + rand() * 15;
    const off = hw + 7 + r + rand() * 16;
    const p = f.pos.clone().addScaledVector(f.right, side * off);
    spires.push({ pos: [p.x, GROUND_Y - 0.6, p.z], rot: [0, rand() * 6.28, 0], scale: [r, h, r] });
  }
  addInstances(scene, spireGeo, spireMat, spires, 'spires');

  // A few rusted outpost shacks and fuel tanks.
  const shackMat = new THREE.MeshStandardMaterial({ color: '#3a2b29', roughness: 0.8, metalness: 0.45 });
  const tankMat = new THREE.MeshStandardMaterial({ color: '#a35b27', roughness: 0.5, metalness: 0.55, envMapIntensity: 0.6 });
  const shackGeo = new THREE.BoxGeometry(1, 1, 1);
  shackGeo.translate(0, 0.5, 0);
  const tankGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
  tankGeo.translate(0, 0.5, 0);
  const shacks = [], tanks = [];
  [0.08, 0.36, 0.61, 0.88].forEach((t, i) => {
    const f = track.frameAt(t * track.length);
    const side = i % 2 ? 1 : -1;
    const base = f.pos.clone().addScaledVector(f.right, side * (hw + 10 + rand() * 4));
    shacks.push({ pos: [base.x, GROUND_Y, base.z], rot: [0, rand() * 3, 0], scale: [7, 5.5, 8] });
    const tankP = f.pos.clone().addScaledVector(f.right, side * (hw + 18 + rand() * 4));
    tanks.push({ pos: [tankP.x, GROUND_Y, tankP.z], scale: [3.2, 7, 3.2] });
  });
  addInstances(scene, shackGeo, shackMat, shacks, 'shacks');
  addInstances(scene, tankGeo, tankMat, tanks, 'tanks');
}

function addStormProps(scene, track, circuit, rand, state) {
  const N = track.sampleCount;
  const hw = track.halfWidth;
  const containerGeo = new THREE.BoxGeometry(1, 1, 1);
  containerGeo.translate(0, 0.5, 0);
  const palette = ['#1f6f78', '#a83d2c', '#8a6b21', '#3c4f77'];
  const buckets = palette.map(() => []);
  for (let i = 0; i < 36; i++) {
    const f = track.samples[Math.floor(rand() * N)];
    const side = rand() > 0.5 ? 1 : -1;
    const off = hw + 10.5 + rand() * 20;
    const p = f.pos.clone().addScaledVector(f.right, side * off);
    const rot = rand() * Math.PI;
    const y = GROUND_Y + 0.6 + (rand() > 0.7 ? 2.65 : 0);
    buckets[i % palette.length].push({ pos: [p.x, y, p.z], rot: [0, rot, 0], scale: [2.7, 2.65, 6.3] });
  }
  buckets.forEach((list, idx) => {
    const mat = new THREE.MeshStandardMaterial({ map: makeContainerTexture(palette[idx]), roughness: 0.62, metalness: 0.42, envMapIntensity: 0.55 });
    addInstances(scene, containerGeo, mat, list, 'storm-containers');
  });

  // Cargo ships anchored next to the breakwater.
  const hullMats = [
    new THREE.MeshStandardMaterial({ color: '#3b1e24', roughness: 0.55, metalness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: '#1d3040', roughness: 0.55, metalness: 0.45 }),
  ];
  const deckMat = new THREE.MeshStandardMaterial({ color: '#5b616b', roughness: 0.65, metalness: 0.4 });
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7ff3ff').multiplyScalar(1.8) });
  const cargoMats = palette.map((c) => new THREE.MeshStandardMaterial({ map: makeContainerTexture(c), roughness: 0.62, metalness: 0.42, envMapIntensity: 0.55 }));
  [0.17, 0.47, 0.77].forEach((t, i) => {
    const f = track.frameAt(t * track.length);
    const side = i % 2 ? -1 : 1;
    const p = f.pos.clone().addScaledVector(f.right, side * (hw + 27));
    const g = new THREE.Group();
    g.position.set(p.x, GROUND_Y, p.z);
    g.quaternion.copy(frameQuaternion(f));
    g.rotateY(rand() * 0.3 - 0.15);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.2, 30), hullMats[i % 2]);
    hull.position.y = 1.6;
    g.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(3.2, 7, 4), hullMats[i % 2]);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 1.6, 18.4);
    bow.scale.set(0.72, 1, 1.24);
    g.add(bow);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.35, 29.4), deckMat);
    deck.position.y = 3.85;
    g.add(deck);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.0, 6.4, 6.0), deckMat);
    bridge.position.set(0, 7.0, -8.5);
    g.add(bridge);
    const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.4, 6.8), hullMats[(i + 1) % 2]);
    bridgeTop.position.set(0, 10.4, -8.5);
    g.add(bridgeTop);
    const win = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.75, 0.15), winMat);
    win.position.set(0, 8.6, -5.44);
    g.add(win);
    for (let k = 0; k < 5; k++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 4.4), cargoMats[(i + k) % palette.length]);
      c.position.set(k % 2 ? -1.6 : 1.5, 5.0 + (k > 2 ? 2.0 : 0), 0.5 + (k % 3) * 5.6 - 3.5);
      g.add(c);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.0, 6), deckMat);
    mast.position.set(0, 12.8, -9.5);
    g.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a3a').multiplyScalar(2.4) }));
    beacon.position.set(0, 15.4, -9.5);
    g.add(beacon);
    scene.add(g);

    // Radar tower near the ship.
    const towerP = f.pos.clone().addScaledVector(f.right, side * (hw + 10.5));
    const tg = new THREE.Group();
    tg.position.set(towerP.x, GROUND_Y, towerP.z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.5, 3.2), deckMat);
    base.position.y = 2.2;
    tg.add(base);
    const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 15, 6), deckMat);
    mast2.position.y = 11.5;
    tg.add(mast2);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.35, 14), deckMat);
    dish.rotation.x = Math.PI / 2;
    dish.position.y = 16.5;
    tg.add(dish);
    const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fefff').multiplyScalar(2.2) });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), lightMat);
    lamp.position.y = 19.2;
    tg.add(lamp);
    state.beacons.push({ mat: lightMat, base: lightMat.color.clone(), phase: rand() * 6, speed: 2.4 });
    scene.add(tg);
  });

  // Buoys just beyond the barrier.
  const buoyList = [];
  const buoyMat = new THREE.MeshStandardMaterial({ color: '#e35a2a', roughness: 0.5, metalness: 0.3, emissive: new THREE.Color('#e35a2a'), emissiveIntensity: 0.5 });
  for (let i = 0; i < 34; i++) {
    const f = track.samples[Math.floor((i / 34) * N)];
    const side = i % 2 ? 1 : -1;
    const p = f.pos.clone().addScaledVector(f.right, side * (hw + 5.2));
    buoyList.push({ pos: [p.x, GROUND_Y + 0.7 + Math.sin(i) * 0.25, p.z], scale: [0.5, 0.9, 0.5] });
  }
  const buoyGeo = new THREE.CylinderGeometry(1, 1.3, 1, 7);
  addInstances(scene, buoyGeo, buoyMat, buoyList, 'buoys');
}

function addLavaProps(scene, track, circuit, rand, state) {
  const N = track.sampleCount;
  const hw = track.halfWidth;
  const basaltMat = new THREE.MeshStandardMaterial({ map: makeRockTexture('#171113'), roughness: 0.96, metalness: 0.1, flatShading: true });
  const spireGeo = new THREE.ConeGeometry(1, 1, 6);
  spireGeo.translate(0, 0.5, 0);
  const spires = [];
  for (let i = 0; i < 90; i++) {
    const f = track.samples[Math.floor(rand() * N)];
    const side = rand() > 0.5 ? 1 : -1;
    const r = 2.4 + rand() * 5.5;
    const h = 9 + rand() * 26;
    const off = hw + 11 + r + rand() * 26;
    const p = f.pos.clone().addScaledVector(f.right, side * off);
    spires.push({ pos: [p.x, GROUND_Y - 0.6, p.z], rot: [0, rand() * 6, 0], scale: [r, h, r * (0.7 + rand() * 0.5)] });
  }
  addInstances(scene, spireGeo, basaltMat, spires, 'basalt-spires');

  // Volcanoes.
  const craterMats = [];
  [0.12, 0.3, 0.48, 0.67, 0.85].forEach((t, i) => {
    const f = track.frameAt(t * track.length);
    const side = i % 2 ? -1 : 1;
    const r = 30 + rand() * 22;
    const h = 42 + rand() * 34;
    const p = f.pos.clone().addScaledVector(f.right, side * (hw + 36 + r * 1.1 + rand() * 26));
    const topR = r * 0.2;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(topR, r, h, 9, 1, true), basaltMat);
    cone.position.set(p.x, GROUND_Y - 2 + h / 2, p.z);
    scene.add(cone);
    const craterMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a24').multiplyScalar(2.2), side: THREE.DoubleSide });
    const crater = new THREE.Mesh(new THREE.CircleGeometry(topR * 0.92, 18), craterMat);
    crater.rotation.x = -Math.PI / 2;
    crater.position.set(p.x, GROUND_Y - 2 + h + 0.25, p.z);
    scene.add(crater);
    craterMats.push({ mat: craterMat, base: craterMat.color.clone(), phase: rand() * 5, speed: 0.9 + rand() * 0.5 });
    // A glowing cone flare inside the crater.
    const glow = new THREE.Mesh(new THREE.ConeGeometry(topR * 0.55, h * 0.3, 7, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb347').multiplyScalar(1.5), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.set(p.x, GROUND_Y - 2 + h + h * 0.15, p.z);
    scene.add(glow);
  });
  state.beacons.push(...craterMats);

  // Foundry towers with hot bands.
  const towerMat = new THREE.MeshStandardMaterial({ color: '#1d1a1f', roughness: 0.5, metalness: 0.65, envMapIntensity: 0.6 });
  const hotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a28').multiplyScalar(2.1) });
  for (let i = 0; i < 9; i++) {
    const f = track.samples[Math.floor(((i + 0.5) / 9) * N)];
    const side = i % 2 ? -1 : 1;
    const off = hw + 12 + rand() * 12;
    const p = f.pos.clone().addScaledVector(f.right, side * off);
    const g = new THREE.Group();
    g.position.set(p.x, GROUND_Y, p.z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 9, 5.2), towerMat);
    base.position.y = 4.5;
    g.add(base);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 18, 9), towerMat);
    stack.position.y = 17.5;
    g.add(stack);
    for (const yy of [12.5, 20.5, 25.5]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.73 - (yy - 12) * 0.035, 1.86 - (yy - 12) * 0.035, 0.4, 9), hotMat);
      band.position.y = yy;
      g.add(band);
    }
    const topGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.5, 9), hotMat);
    topGlow.position.y = 26.7;
    g.add(topGlow);
    scene.add(g);
  }
}

function addIceProps(scene, track, circuit, rand, state) {
  const N = track.sampleCount;
  const hw = track.halfWidth;
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: '#8fe6ff', roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04,
    transparent: true, opacity: 0.82, emissive: new THREE.Color('#0c5b78'), emissiveIntensity: 0.75, envMapIntensity: 1.65, flatShading: true,
  });
  const crystalGeo = new THREE.ConeGeometry(1, 1, 5);
  crystalGeo.translate(0, 0.5, 0);
  const crystals = [];
  for (let i = 5; i < N; i += 6) {
    const f = track.samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.15) continue;
      const count = 1 + (rand() > 0.55 ? 1 : 0);
      for (let c = 0; c < count; c++) {
        const r = 1.3 + rand() * 2.5;
        const h = 7 + rand() * 15;
        const off = hw + 7 + r * 2 + rand() * 20 + c * 5;
        const p = f.pos.clone().addScaledVector(f.right, side * off);
        crystals.push({
          pos: [p.x, GROUND_Y - 0.3, p.z],
          rot: [(rand() - 0.5) * 0.35, rand() * 6, (rand() - 0.5) * 0.4],
          scale: [r, h, r],
        });
      }
    }
  }
  addInstances(scene, crystalGeo, crystalMat, crystals, 'ice-crystals');

  const rockMat = new THREE.MeshStandardMaterial({ map: makeRockTexture('#1b2a3c', { snow: 0.85 }), roughness: 0.96, metalness: 0.05, flatShading: true });
  const rockGeo = new THREE.ConeGeometry(1, 1, 6);
  rockGeo.translate(0, 0.5, 0);
  const rocks = [];
  for (let i = 0; i < 64; i++) {
    const f = track.samples[Math.floor(rand() * N)];
    const side = rand() > 0.5 ? 1 : -1;
    const r = 3 + rand() * 6;
    const h = 9 + rand() * 22;
    const off = hw + 15 + r + rand() * 32;
    const p = f.pos.clone().addScaledVector(f.right, side * off);
    rocks.push({ pos: [p.x, GROUND_Y - 1, p.z], rot: [0, rand() * 6, 0], scale: [r, h, r * (0.75 + rand() * 0.4)] });
  }
  addInstances(scene, rockGeo, rockMat, rocks, 'ice-rocks');

  // Frozen research towers.
  const coolWindow = createWindowTextures(1);
  const roofMat = new THREE.MeshStandardMaterial({ color: '#0e1b2a', roughness: 0.85, metalness: 0.2 });
  const sideMat = new THREE.MeshStandardMaterial({ map: coolWindow.map, emissiveMap: coolWindow.emissiveMap, emissive: new THREE.Color('#bff0ff'), emissiveIntensity: 1.1, roughness: 0.66, metalness: 0.25, envMapIntensity: 0.5 });
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  unitBox.translate(0, 0.5, 0);
  const list = [];
  for (let i = 7; i < N; i += 13) {
    const f = track.samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.25) continue;
      const w = 6 + rand() * 6, d = 6 + rand() * 6, h = 16 + rand() * 34;
      const off = hw + 11 + Math.hypot(w, d) * 0.55 + rand() * 22;
      const p = f.pos.clone().addScaledVector(f.right, side * off);
      list.push({ pos: [p.x, GROUND_Y - 0.4, p.z], rot: [0, rand() * 0.5 - 0.25, 0], scale: [w, h, d] });
    }
  }
  addInstances(scene, unitBox, [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat], list, 'frozen-towers');
}

function addOrbitalProps(scene, track, circuit, rand, state) {
  const N = track.sampleCount;
  const hw = track.halfWidth;
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  unitBox.translate(0, 0.5, 0);
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#0d0f1b', roughness: 0.26, metalness: 0.72, envMapIntensity: 1.15 });
  const trimA = new MeshMatHDR(circuit.accent, 1.9);
  const trimB = new MeshMatHDR(circuit.accent2, 1.8);
  const bodies = [];
  const trimsA = [];
  const trimsB = [];
  for (let i = 5; i < N; i += 7) {
    const f = track.samples[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.16) continue;
      const w = 4.5 + rand() * 5.5;
      const d = 4.5 + rand() * 5.5;
      const h = 15 + rand() * 38;
      const off = hw + 11 + Math.hypot(w, d) * 0.52 + rand() * 25;
      const p = f.pos.clone().addScaledVector(f.right, side * off);
      bodies.push({ pos: [p.x, GROUND_Y - 0.5, p.z], rot: [0, rand() * 0.4 - 0.2, 0], scale: [w, h, d] });
      const cap = { pos: [p.x, GROUND_Y - 0.5 + h, p.z], rot: [0, 0, 0], scale: [w * 1.03, 0.8, d * 1.03] };
      ((i + (side > 0 ? 1 : 0)) % 2 === 0 ? trimsA : trimsB).push(cap);
    }
  }
  addInstances(scene, unitBox, bodyMat, bodies, 'orbital-monoliths');
  addInstances(scene, unitBox, trimA, trimsA, 'orbital-trim-a');
  addInstances(scene, unitBox, trimB, trimsB, 'orbital-trim-b');

  // Floating holo-shards that bob and spin.
  const shardGeo = new THREE.OctahedronGeometry(1, 0);
  for (let i = 0; i < 16; i++) {
    const f = track.frameAt((i / 16) * track.length + rand() * 0.03);
    const side = i % 2 ? 1 : -1;
    const mat = i % 3 === 0 ? trimB : (i % 3 === 1 ? trimA : new MeshMatHDR('#ffffff', 1.5));
    const mesh = new THREE.Mesh(shardGeo, mat);
    const p = f.pos.clone().addScaledVector(f.right, side * (hw + 8 + rand() * 13));
    const baseY = f.pos.y + 10 + rand() * 9;
    mesh.position.set(p.x, baseY, p.z);
    mesh.scale.set(1.2 + rand() * 1.3, 2.8 + rand() * 2.8, 1.2 + rand() * 1.3);
    scene.add(mesh);
    state.shards.push({ mesh, baseY, phase: rand() * 6.28, amp: 1.2 + rand() * 1.8, speed: 0.7 + rand() * 0.9, spin: 0.4 + rand() * 0.8 });
  }

  // Floating ring gates over the track.
  for (const t of [0.34, 0.62, 0.86]) {
    const f = track.frameAt(t * track.length);
    const g = new THREE.Group();
    g.position.copy(f.pos).addScaledVector(f.up, 2.0);
    g.quaternion.copy(frameQuaternion(f));
    const mat = new MeshMatHDR(t === 0.62 ? circuit.accent : circuit.accent2, 1.6);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(hw + 3.4, 0.28, 8, 64, Math.PI), mat);
    ring.rotation.z = 0.0;
    ring.position.y = 2.0;
    g.add(ring);
    scene.add(g);
  }
}

// Tiny helper that keeps HDR neon materials concise.
function MeshMatHDR(hex, mul = 1.8) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(mul), side: THREE.DoubleSide });
}

function addAmbientParticles(scene, theme, state) {
  const cfg = theme.dust;
  const count = cfg.count;
  const positions = new Float32Array(count * 3);
  const data = [];
  const rand = mulberry32(991);
  const box = cfg.mode === 'rain' ? 62 : 70;
  const height = 44;
  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * box;
    const y = (rand() - 0.3) * height;
    const z = (rand() - 0.5) * box;
    positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
    let vx = 0, vy = 0, vz = 0;
    if (cfg.mode === 'rain') { vx = -cfg.speed * 0.16; vy = -cfg.speed; vz = cfg.speed * 0.06; }
    else if (cfg.mode === 'snow') { vx = Math.sin(i) * 0.8 + 0.4; vy = -cfg.speed * (0.55 + rand() * 0.6); vz = Math.cos(i * 1.3) * 0.8; }
    else if (cfg.mode === 'embers') { vx = (rand() - 0.5) * 1.6; vy = cfg.speed * (0.4 + rand() * 0.9); vz = (rand() - 0.5) * 1.6; }
    else { vx = cfg.speed * (0.3 + rand() * 0.7); vy = (rand() - 0.5) * 0.25; vz = cfg.speed * (rand() - 0.5) * 0.6; }
    data.push({ vx, vy, vz, wob: rand() * 6.28 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dot = makeParticleTexture();
  const mat = new THREE.PointsMaterial({
    color: cfg.color, size: cfg.size, map: dot, transparent: true, opacity: cfg.opacity,
    depthWrite: false, sizeAttenuation: true, alphaTest: 0.01,
    blending: cfg.mode === 'rain' || cfg.mode === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending,
    fog: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  state.ambient = { points, positions, data, box, height, cfg, geo };
}

function updateAmbient(state, dt, time, camera) {
  const amb = state.ambient;
  if (!amb) return;
  const { positions, data, box, height, cfg, geo } = amb;
  const half = box / 2;
  const cam = camera.position;
  const arr = positions;
  for (let i = 0; i < data.length; i++) {
    const d = data[i];
    const ix = i * 3;
    let x = arr[ix] + (d.vx + (cfg.mode === 'snow' ? Math.sin(time * 1.3 + d.wob) * 0.7 : 0)) * dt;
    let y = arr[ix + 1] + d.vy * dt;
    let z = arr[ix + 2] + (d.vz + (cfg.mode === 'embers' ? Math.sin(time * 1.7 + d.wob) * 0.6 : 0)) * dt;
    // Wrap relative to the camera.
    let dx = x - cam.x;
    if (dx > half) x -= box; else if (dx < -half) x += box;
    let dz = z - cam.z;
    if (dz > half) z -= box; else if (dz < -half) z += box;
    let dy = y - (cam.y - 4);
    if (dy > height * 0.66) y -= height; else if (dy < -height * 0.34) y += height;
    arr[ix] = x; arr[ix + 1] = y; arr[ix + 2] = z;
  }
  geo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function buildRaceScene(track, circuit, envMap = null, opts = {}) {
  const theme = THEMES[circuit.theme] || THEMES.dusk;
  const rand = mulberry32(hashString(track.trackId + '-world'));
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(theme.fog[0], theme.fog[1]);
  if (envMap) {
    scene.environment = envMap;
    scene.environmentIntensity = theme.envIntensity;
  }
  scene.background = new THREE.Color(theme.fog[0]);

  const gfx = {
    reflectionUniforms: opts.reflectionUniforms || null,
    sssUniforms: opts.sssUniforms || null,
  };
  const state = {
    scroll: [],
    beacons: [],
    shards: [],
    time: 0,
    lightning: theme.lightning || false,
    lightningTimer: 2.5 + rand() * 3,
    flash: 0,
    rand,
    pitLights: null,
    startBulbs: null,
    reflectMeshes: [],
    shafts: [],
    gfx,
  };

  const sky = createSky(scene, theme, circuit, state);

  // Lighting. The sun casts soft shadows (variance shadow map) with a tight frustum
  // that follows the camera, so nearby cars and gantries get crisp soft-edged shadows.
  const hemi = new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2]);
  scene.add(hemi);
  // A stronger key light keeps soft cast shadows readable against the ambient fill.
  const shadowBoost = 1.32;
  const sun = new THREE.DirectionalLight(theme.sunLight[0], theme.sunLight[1] * shadowBoost);
  const sunOffset = new THREE.Vector3(...theme.sunLight[2]);
  sun.position.copy(sunOffset);
  scene.add(sun);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(opts.highQuality === false ? 512 : 1024, opts.highQuality === false ? 512 : 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 340;
  sun.shadow.camera.left = -36;
  sun.shadow.camera.right = 36;
  sun.shadow.camera.top = 36;
  sun.shadow.camera.bottom = -36;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  sun.shadow.blurSamples = 8;
  const rim = new THREE.DirectionalLight(theme.rimLight[0], theme.rimLight[1]);
  rim.position.set(...theme.rimLight[2]);
  scene.add(rim);

  // Translucency lighting: the SSS term follows the sky sun and its colour.
  if (gfx.sssUniforms) {
    gfx.sssUniforms.uSssSunDir.value.set(...theme.sky.sunDir).normalize();
    const sc = new THREE.Color(theme.sunLight[0]).lerp(new THREE.Color(theme.rimLight[0]), 0.3);
    gfx.sssUniforms.uSssSunColor.value.copy(sc).multiplyScalar(0.55);
  }
  const skySunDir = new THREE.Vector3(...theme.sky.sunDir).normalize();
  const rayColor = new THREE.Color(theme.sky.sun).lerp(new THREE.Color(theme.sky.horizon), 0.3);
  const rayStrength = Math.max(0.08, Math.min(0.62, theme.sky.sunGlow * 0.2));

  // Ground plane.
  const groundTex = createGroundTextures(theme.ground.kind, circuit.accent, circuit.accent2);
  const groundMaps = [groundTex.map, groundTex.normalMap, groundTex.roughnessMap];
  for (const t of groundMaps) if (t) t.repeat.set(16, 16);
  if (theme.ground.scroll[0] || theme.ground.scroll[1]) {
    for (const t of groundMaps) if (t) state.scroll.push({ tex: t, sx: theme.ground.scroll[0], sy: theme.ground.scroll[1] });
  }
  const groundMat = surfaceMaterial(THREE.MeshStandardMaterial, groundTex, {
    normalScale: 1.0,
    roughness: theme.ground.roughness,
    metalness: theme.ground.metalness,
    envMapIntensity: theme.ground.env || 0.5,
    emissiveFromMap: theme.ground.emissive ? '#ffffff' : null,
    emissiveIntensity: theme.ground.emissive || 0,
  });
  const groundGeo = new THREE.PlaneGeometry(3600, 3600, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = GROUND_Y;
  ground.receiveShadow = true;
  scene.add(ground);

  // Road and architecture.
  addRoad(scene, track, circuit, state, gfx);
  const startGantry = addGantry(scene, track, 0.0, {
    title: "CRASH 'N' BURN",
    sub: 'DEATHDROME 2044  //  START · FINISH',
    tag: track.trackName,
    accent: circuit.accent,
    accent2: circuit.accent2,
    height: 9.6,
    span: track.halfWidth + 2.1,
    signW: 15.2,
    signH: 2.35,
    signOffset: 1.1,
    lights: true,
    shafts: state.shafts,
  });
  state.startBulbs = startGantry.bulbs;
  addGantry(scene, track, 0.335, {
    title: 'SECTOR 2',
    sub: track.trackName,
    tag: circuit.name,
    accent: circuit.accent,
    accent2: circuit.accent2,
    height: 7.9,
    span: track.halfWidth + 1.8,
    signW: 11.5,
    signH: 1.9,
  });
  addGantry(scene, track, 0.835, {
    title: 'SECTOR 3',
    sub: 'NO MERCY ON THE LAST LAP',
    tag: `PIT EXIT ${Math.round(track.pitEnd * 100)}%`,
    accent: circuit.accent2,
    accent2: '#ffffff',
    height: 7.9,
    span: track.halfWidth + 1.8,
    signW: 11.5,
    signH: 1.9,
  });
  addPitComplex(scene, track, circuit, state);
  addBillboards(scene, track, circuit, rand);
  addMountainRing(scene, track, circuit, theme, rand);

  if (circuit.theme === 'dusk') addCityProps(scene, track, circuit, rand, state);
  else if (circuit.theme === 'canyon') addCanyonProps(scene, track, circuit, rand, state);
  else if (circuit.theme === 'storm') addStormProps(scene, track, circuit, rand, state);
  else if (circuit.theme === 'lava') addLavaProps(scene, track, circuit, rand, state);
  else if (circuit.theme === 'ice') addIceProps(scene, track, circuit, rand, state);
  else if (circuit.theme === 'orbital') addOrbitalProps(scene, track, circuit, rand, state);

  addAmbientParticles(scene, theme, state);

  // Static batching pass: plain props become trim-sheet batches per world chunk
  // with baked vertex AO and quantized attributes; canvas signs share one atlas.
  // Anything animated (sky, road reflections, beacons, bulbs, shafts, shards,
  // ambient dust) is excluded and keeps updating on its own.
  const dynamicRoots = new Set([sky.group, ground]);
  const dynamicMeshes = new Set();
  for (const s of state.shards) dynamicMeshes.add(s.mesh);
  if (state.ambient) dynamicMeshes.add(state.ambient.points);
  const dynamicMaterials = new Set();
  for (const b of state.beacons) dynamicMaterials.add(b.mat);
  if (state.startBulbs) for (const m of state.startBulbs) dynamicMaterials.add(m);
  if (state.pitLights) dynamicMaterials.add(state.pitLights);
  const batch = batchStaticWorld(scene, { dynamicRoots, dynamicMeshes, dynamicMaterials, groundY: GROUND_Y });
  state.culling = { tested: 0, occluded: 0, occluders: batch.bake.occluders, active: false };
  const baseHemi = theme.hemi[2];
  const baseSun = theme.sunLight[1] * shadowBoost;
  let lastLightsKey = '';

  function setStartLights(redCount, green) {
    if (!state.startBulbs) return;
    const key = `${redCount}-${green ? 1 : 0}`;
    if (key === lastLightsKey) return;
    lastLightsKey = key;
    state.startBulbs.forEach((mat, i) => {
      if (green) {
        mat.color.set('#39ff7a').multiplyScalar(2.8);
      } else if (i < redCount) {
        mat.color.set('#ff2233').multiplyScalar(2.8);
      } else {
        mat.color.set('#360b10');
      }
    });
  }

  function update(dt, time, camera) {
    state.time = time;
    sky.group.position.copy(camera.position);
    sky.uniforms.uTime.value = time;

    // Follow the camera with the sun's shadow frustum (centred ahead on the road).
    camera.getWorldDirection(_camDir);
    _focus.copy(camera.position).addScaledVector(_camDir, 30);
    sun.target.position.copy(_focus);
    sun.position.copy(_focus).add(sunOffset);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    if (gfx.sssUniforms) gfx.sssUniforms.uSssTime.value = time;
    if (gfx.reflectionUniforms) gfx.reflectionUniforms.uReflectionTime.value = time;
    for (const s of state.shafts) s.material.uniforms.uTime.value = time;

    if (state.lightning) {
      state.lightningTimer -= dt;
      if (state.lightningTimer <= 0) {
        state.lightningTimer = 3.2 + state.rand() * 5.2;
        state.flash = 1;
      }
      state.flash = Math.max(0, state.flash - dt * 5.0);
      const flicker = state.flash > 0 ? state.flash * (0.6 + 0.4 * Math.sin(time * 55)) : 0;
      hemi.intensity = baseHemi + flicker * 2.6;
      sun.intensity = baseSun + flicker * 4.5;
      sky.uniforms.uFlash.value = Math.max(0, flicker);
    }

    for (const s of state.scroll) {
      s.tex.offset.x = (s.tex.offset.x + s.sx * dt) % 1;
      s.tex.offset.y = (s.tex.offset.y + s.sy * dt) % 1;
    }
    for (const b of state.beacons) {
      const pulse = 0.55 + 0.45 * Math.sin(time * b.speed + b.phase);
      b.mat.color.copy(b.base).multiplyScalar(0.45 + pulse * 1.1);
    }
    for (const s of state.shards) {
      s.mesh.position.y = s.baseY + Math.sin(time * s.speed + s.phase) * s.amp;
      s.mesh.rotation.y = time * s.spin + s.phase;
      s.mesh.rotation.x = Math.sin(time * 0.5 + s.phase) * 0.35;
    }
    if (state.planet) {
      state.planet.rotation.y = time * 0.012;
      state.planetRing.rotation.z = 0.45 + Math.sin(time * 0.08) * 0.04;
    }
    if (state.stationArc) state.stationArc.rotation.z = 0.7 + Math.sin(time * 0.05) * 0.06;
    if (state.pitLights) {
      const pulse = 0.8 + 0.2 * Math.sin(time * 4.0);
      state.pitLights.color.set('#9dff6a').multiplyScalar(1.6 + pulse * 0.6);
    }

    updateAmbient(state, dt, time, camera);

    // Software occlusion culling: hide batch chunks that sit fully behind the
    // large static occluders. The occluder test is conservative (see gfx/occlusion.js).
    if (camera && batch.occluder && batch.occludees.length) {
      state.culling = batch.occluder.update(camera, batch.occludees);
    }
  }

  const api = {
    scene,
    theme,
    exposure: theme.exposure,
    update,
    setStartLights,
    dispose() {
      disposeScene(scene);
      // Free the sun's variance shadow targets (map + blur pass) with the scene.
      sun.shadow.dispose();
      sun.shadow.map = null;
      sun.shadow.mapPass = null;
    },
    state,
    reflectionHide: state.reflectMeshes,
    sun,
    stats: {
      staticSourceMeshes: batch.sourceMeshes,
      staticBatches: batch.batches,
      trimSheet: batch.trimSheet,
      signAtlas: batch.signAtlas,
      bake: batch.bake,
      batchGeometryBytes: batch.bytes,
    },
    // Screen-space sun shafts: direction is the sky shader's sun, colour and power per theme.
    sunShaft: { dir: skySunDir, color: rayColor, strength: rayStrength },
    setQuality(high) {
      resizeShadowMap(sun, high ? 1024 : 512);
    },
  };
  return api;
}
