// Hand-built 3D vehicles for each of the six Deathdrome drivers plus hazard drones.
// Cars are assembled from extruded side profiles, rounded boxes and cylinders so
// every silhouette is distinct without relying on external model files.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const CAR_CONFIGS = {
  fang: {
    L: 5.35, W: 2.46, baseY: 0.46, wheelbaseFront: 1.62, wheelbaseRear: -1.6, frontR: 0.5, rearR: 0.59,
    profile: [[-2.68, 0.46], [2.68, 0.46], [2.68, 0.84], [2.42, 0.99], [1.0, 1.12], [0.5, 1.72], [-0.95, 1.78], [-1.55, 1.28], [-2.58, 1.16], [-2.68, 0.9]],
    glass: { cowl: [1.0, 1.12], roof: [0.5, 1.72] },
    windowH: 0.38,
    colors: { rail: '#cfd4de', accent2: '#ffd447' },
  },
  druger: {
    L: 5.35, W: 2.14, baseY: 0.4, wheelbaseFront: 1.65, wheelbaseRear: -1.62, frontR: 0.47, rearR: 0.54,
    profile: [[-2.68, 0.4], [2.68, 0.4], [2.68, 0.58], [2.35, 0.72], [0.95, 0.88], [0.25, 1.28], [-0.85, 1.34], [-1.85, 1.02], [-2.62, 0.9], [-2.68, 0.74]],
    glass: { cowl: [0.95, 0.88], roof: [0.25, 1.28] },
    windowH: 0.27,
    colors: { rail: '#d9f7ff', accent2: '#92f8ff' },
  },
  tasman: {
    L: 5.5, W: 2.3, baseY: 0.42, wheelbaseFront: 1.68, wheelbaseRear: -1.68, frontR: 0.48, rearR: 0.55,
    profile: [[-2.75, 0.42], [2.75, 0.42], [2.75, 0.72], [2.45, 0.88], [1.15, 1.02], [0.55, 1.58], [-0.95, 1.62], [-1.85, 1.18], [-2.65, 1.08], [-2.75, 0.84]],
    glass: { cowl: [1.15, 1.02], roof: [0.55, 1.58] },
    windowH: 0.34,
    colors: { rail: '#f3e3ba', accent2: '#ffe7a6' },
  },
  max: {
    L: 5.55, W: 2.18, baseY: 0.39, wheelbaseFront: 1.68, wheelbaseRear: -1.68, frontR: 0.46, rearR: 0.55,
    profile: [[-2.78, 0.39], [2.78, 0.39], [2.78, 0.52], [2.3, 0.66], [1.05, 0.8], [0.25, 1.22], [-0.85, 1.28], [-1.9, 0.98], [-2.68, 0.88], [-2.78, 0.7]],
    glass: { cowl: [1.05, 0.8], roof: [0.25, 1.22] },
    windowH: 0.25,
    colors: { rail: '#1a0b10', accent2: '#ffb03a' },
  },
  klaw: {
    L: 5.25, W: 2.2, baseY: 0.42, wheelbaseFront: 1.6, wheelbaseRear: -1.6, frontR: 0.47, rearR: 0.54,
    profile: [[-2.62, 0.42], [2.62, 0.42], [2.62, 0.68], [2.25, 0.86], [1.0, 0.98], [0.45, 1.46], [-0.8, 1.52], [-1.65, 1.15], [-2.55, 1.06], [-2.62, 0.82]],
    glass: { cowl: [1.0, 0.98], roof: [0.45, 1.46] },
    windowH: 0.3,
    colors: { rail: '#d9c8ff', accent2: '#eadbff' },
  },
  rocker: {
    L: 5.3, W: 2.42, baseY: 0.45, wheelbaseFront: 1.63, wheelbaseRear: -1.62, frontR: 0.5, rearR: 0.59,
    profile: [[-2.65, 0.45], [2.65, 0.45], [2.65, 0.84], [2.3, 1.02], [1.0, 1.12], [0.35, 1.64], [-0.9, 1.7], [-1.95, 1.24], [-2.62, 1.16], [-2.65, 0.9]],
    glass: { cowl: [1.0, 1.12], roof: [0.35, 1.64] },
    windowH: 0.34,
    colors: { rail: '#2a3418', accent2: '#f1ff8a' },
  },
};

function profileGeometry(points, width, bevel = 0.07) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function radialTexture(dark = false) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  if (dark) {
    g.addColorStop(0, 'rgba(0,0,0,0.82)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function buildWheel(radius, width, rubber, rim, hubMat, spokeMat) {
  const pivot = new THREE.Group();
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 22, 1), rubber);
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);
  const sidewall = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.82, 0.07, 6, 20), rubber);
  sidewall.rotation.y = Math.PI / 2;
  sidewall.position.x = width * 0.42;
  wheel.add(sidewall);
  const sidewall2 = sidewall.clone();
  sidewall2.position.x = -width * 0.42;
  wheel.add(sidewall2);
  const rimDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.03, 16), rim);
  rimDisc.rotation.z = Math.PI / 2;
  wheel.add(rimDisc);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.08, 10), hubMat);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.055, radius * 1.06, 0.09), spokeMat);
    spoke.rotation.x = (i / 5) * Math.PI;
    wheel.add(spoke);
  }
  pivot.add(wheel);
  return { pivot, wheel };
}

export function createCarModel(driver, opts = {}) {
  const cfg = CAR_CONFIGS[driver.id] || CAR_CONFIGS.druger;
  const group = new THREE.Group();
  group.name = `car-${driver.id}`;
  const body = new THREE.Group();
  group.add(body);

  const glow = opts.glow !== false;
  const L = cfg.L, W = cfg.W;

  // --- Materials (fresh per car so race scenes can dispose safely).
  const paint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(driver.color).multiplyScalar(0.82), metalness: 0.3, roughness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.1, envMapIntensity: 0.45,
  });
  const paintDark = new THREE.MeshPhysicalMaterial({
    color: '#0e1015', metalness: 0.62, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1.0,
  });
  const paintSecond = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(driver.color2).multiplyScalar(0.85), metalness: 0.3, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12, envMapIntensity: 0.42,
  });
  const carbon = new THREE.MeshStandardMaterial({ color: '#121419', metalness: 0.55, roughness: 0.46, envMapIntensity: 0.8 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#07121e', metalness: 0.35, roughness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.03, envMapIntensity: 1.8 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d4d9e3', metalness: 1.0, roughness: 0.14, envMapIntensity: 1.4 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#0b0b0e', roughness: 0.94, metalness: 0.0 });
  const rim = new THREE.MeshStandardMaterial({ color: cfg.colors.rail || '#c9ced8', metalness: 0.95, roughness: 0.2, envMapIntensity: 1.3 });
  const spokeMat = new THREE.MeshStandardMaterial({ color: '#14161c', metalness: 0.75, roughness: 0.3 });
  const hubMat = new THREE.MeshStandardMaterial({ color: driver.color, metalness: 0.6, roughness: 0.3, emissive: new THREE.Color(driver.color), emissiveIntensity: 0.2 });
  const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(driver.color2 || driver.color).multiplyScalar(2.0) });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3cf').multiplyScalar(2.6) });
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2233').multiplyScalar(2.7) });

  // Race scenes use a strong low sun. A softer clearcoat response keeps paint highlights from blowing out under bloom.
  if (opts.tame) {
    paint.roughness = 0.68; paint.clearcoat = 0.16; paint.clearcoatRoughness = 0.5; paint.envMapIntensity = 0.3; paint.specularIntensity = 0.16;
    paintSecond.roughness = 0.7; paintSecond.clearcoat = 0.14; paintSecond.clearcoatRoughness = 0.5; paintSecond.envMapIntensity = 0.28; paintSecond.specularIntensity = 0.16;
  }

  // --- Main body extruded from the side profile.
  const bodyMesh = new THREE.Mesh(profileGeometry(cfg.profile, W, 0.075), paint);
  body.add(bodyMesh);

  // Lower chassis, splitter and diffuser.
  add(body, new RoundedBoxGeometry(W + 0.06, 0.2, L * 0.82, 2, 0.05), paintDark, 0, cfg.baseY - 0.02, -0.05);
  add(body, new RoundedBoxGeometry(W + 0.34, 0.1, 0.72, 2, 0.04), carbon, 0, cfg.baseY - 0.08, L / 2 - 0.26);
  add(body, new RoundedBoxGeometry(W - 0.18, 0.16, 0.5, 2, 0.04), carbon, 0, cfg.baseY - 0.02, -L / 2 + 0.1);

  // Windshield glass.
  const [cz, cy] = cfg.glass.cowl;
  const [rz, ry] = cfg.glass.roof;
  const gdz = cz - rz;
  const gdy = cy - ry;
  const gLen = Math.hypot(gdz, gdy);
  const gTheta = -Math.atan2(gdy, gdz);
  const nz = -gdy / gLen;
  const ny = gdz / gLen;
  const shield = add(
    body, new RoundedBoxGeometry(W * 0.72, 0.055, gLen * 0.96, 2, 0.02), glass,
    0, (cy + ry) / 2 + ny * 0.07, (cz + rz) / 2 + nz * 0.07, gTheta, 0, 0,
  );
  shield.name = 'windshield';

  // Side windows.
  const winH = cfg.windowH || 0.3;
  const roofLen = Math.abs(rz - rWindowRear(cfg));
  const winCenterZ = (rz + rWindowRear(cfg)) / 2;
  const winY = ry - winH * 0.52;
  for (const side of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.05, winH, roofLen * 0.86, 2, 0.03), glass, side * (W / 2 + 0.035), winY, winCenterZ, 0.08, 0, 0);
  }

  // Side accent stripe / skirt trim.
  for (const side of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.04, 0.11, L * 0.36, 2, 0.02), paintSecond, side * (W / 2 + 0.04), cfg.baseY + 0.24, -0.15);
    add(body, new RoundedBoxGeometry(0.5, 0.22, 0.14, 2, 0.04), carbon, side * (W / 2 + 0.02), cfg.baseY + 0.18, -L / 2 + 0.55);
  }

  // Headlights (front = +z).
  const noseY = cfg.profile[2][1];
  for (const side of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.56, 0.11, 0.08, 2, 0.04), headMat, side * (W * 0.31), noseY + 0.05, L / 2 + 0.035);
    add(body, new RoundedBoxGeometry(0.1, 0.06, 0.5, 2, 0.025), accentMat, side * (W / 2 + 0.03), noseY - 0.08, L / 2 - 0.35);
  }

  // Tail light bar (rear = -z), plus two round lamps.
  const tailLightY = cfg.profile[cfg.profile.length - 2][1];
  add(body, new RoundedBoxGeometry(W * 0.8, 0.11, 0.07, 2, 0.04), tailMat, 0, tailLightY - 0.05, -L / 2 - 0.035);
  for (const side of [-1, 1]) {
    add(body, new THREE.CylinderGeometry(0.13, 0.13, 0.08, 14), tailMat, side * (W * 0.34), tailLightY - 0.25, -L / 2 - 0.04, Math.PI / 2, 0, 0);
  }

  // Exhausts.
  const exhaustY = cfg.baseY + 0.11;
  const exhaustX = W * 0.23;
  for (const side of [-1, 1]) {
    add(body, new THREE.CylinderGeometry(0.115, 0.135, 0.8, 10), chrome, side * exhaustX, exhaustY, -L / 2 - 0.28, Math.PI / 2, 0, 0);
    add(body, new THREE.CylinderGeometry(0.08, 0.08, 0.82, 10), paintDark, side * exhaustX, exhaustY, -L / 2 - 0.28, Math.PI / 2, 0, 0);
  }

  // --- Car-specific equipment.
  switch (driver.id) {
    case 'fang': {
      // Hammerhead bull bar + ram plow + blower.
      for (const yy of [0.66, 0.94]) {
        add(body, new THREE.CylinderGeometry(0.065, 0.065, W * 0.84, 10), chrome, 0, yy, L / 2 + 0.24, 0, 0, Math.PI / 2);
      }
      for (const side of [-1, 1]) {
        add(body, new THREE.CylinderGeometry(0.075, 0.075, 0.72, 10), chrome, side * W * 0.32, 0.8, L / 2 + 0.24);
        add(body, new RoundedBoxGeometry(0.12, 0.62, 0.36, 2, 0.04), carbon, side * W * 0.38, 0.62, L / 2 + 0.1);
      }
      add(body, new RoundedBoxGeometry(W * 0.7, 0.48, 0.2, 2, 0.06), carbon, 0, 0.52, L / 2 + 0.14, 0.28, 0, 0);
      add(body, new RoundedBoxGeometry(1.05, 0.36, 0.85, 3, 0.08), chrome, 0, 1.13, 1.08);
      add(body, new RoundedBoxGeometry(0.62, 0.3, 0.5, 2, 0.06), paintDark, 0, 1.36, 0.98);
      add(body, new RoundedBoxGeometry(1.2, 0.12, 0.2, 2, 0.04), accentMat, 0, 1.12, 1.5);
      // Roof lights.
      add(body, new RoundedBoxGeometry(1.0, 0.14, 0.22, 2, 0.05), carbon, 0, ry + 0.08, rz - 0.25);
      for (const side of [-1, 1]) add(body, new RoundedBoxGeometry(0.28, 0.14, 0.26, 2, 0.05), headMat, side * 0.32, ry + 0.08, rz - 0.25);
      // Roof spikes.
      for (const side of [-1, 0, 1]) add(body, new THREE.ConeGeometry(0.07, 0.35, 6), chrome, side * 0.55, ry + 0.17, rz - 0.95);
      // Rear wing.
      addWing(body, { y: 1.83, z: -L / 2 + 0.22, width: W * 0.92, chord: 0.58, strutX: W * 0.3, paint, carbon, accentMat });
      add(body, new RoundedBoxGeometry(W * 0.9, 0.12, 0.16, 2, 0.04), chrome, 0, 0.42, -L / 2 - 0.05);
      break;
    }
    case 'druger': {
      // Vortex: low canopy, twin tail fins, aero wing.
      const canopy = add(body, new THREE.SphereGeometry(0.78, 20, 12), glass, 0, 1.03, 0.02, 0, 0, 0);
      canopy.scale.set(0.94, 0.62, 1.82);
      for (const side of [-1, 1]) {
        add(body, new RoundedBoxGeometry(0.09, 0.62, 1.2, 2, 0.04), paint, side * (W / 2 - 0.12), 1.18, -1.95, -0.42, 0, 0);
        add(body, new RoundedBoxGeometry(0.11, 0.12, 1.15, 2, 0.04), accentMat, side * (W / 2 - 0.12), 1.47, -2.18, -0.42, 0, 0);
        add(body, new RoundedBoxGeometry(0.3, 0.18, 0.7, 2, 0.05), carbon, side * (W / 2 + 0.02), 0.82, 0.72);
        // Thin cyan speed stripe along hood.
        add(body, new RoundedBoxGeometry(0.12, 0.035, 1.25, 2, 0.015), accentMat, side * 0.28, 0.83, 1.72, 0.285, 0, 0);
      }
      addWing(body, { y: 1.2, z: -L / 2 + 0.15, width: W * 0.98, chord: 0.46, strutX: W * 0.33, paint, carbon, accentMat });
      add(body, new RoundedBoxGeometry(W * 0.56, 0.15, 0.3, 2, 0.05), paintDark, 0, ry + 0.03, rz + 0.38);
      for (const side of [-1, 1]) add(body, new RoundedBoxGeometry(0.32, 0.1, 0.32, 2, 0.04), accentMat, side * 0.42, ry + 0.02, rz + 0.38);
      break;
    }
    case 'tasman': {
      // Caretaker: roof lightbar, stately tail fins and gold trim.
      add(body, new RoundedBoxGeometry(1.25, 0.16, 0.26, 2, 0.05), carbon, 0, ry + 0.09, rz - 0.4);
      for (const side of [-1, 1]) {
        add(body, new RoundedBoxGeometry(0.42, 0.16, 0.3, 2, 0.05), headMat, side * 0.38, ry + 0.09, rz - 0.4);
        add(body, new RoundedBoxGeometry(0.1, 0.7, 1.35, 2, 0.04), paint, side * (W / 2 - 0.13), 1.16, -1.98, -0.32, 0, 0);
        add(body, new RoundedBoxGeometry(0.12, 0.12, 1.3, 2, 0.04), paintSecond, side * (W / 2 - 0.13), 1.5, -2.18, -0.32, 0, 0);
        add(body, new RoundedBoxGeometry(0.06, 0.12, 1.8, 2, 0.025), accentMat, side * (W / 2 + 0.07), 0.76, 0.1);
        add(body, new RoundedBoxGeometry(0.42, 0.2, 0.8, 2, 0.05), chrome, side * (W / 2 + 0.04), 0.68, 1.45);
      }
      add(body, new RoundedBoxGeometry(W * 0.64, 0.18, 0.16, 2, 0.05), chrome, 0, noseY + 0.03, L / 2 + 0.05);
      // Hood ornament.
      add(body, new THREE.ConeGeometry(0.09, 0.38, 6), paintSecond, 0, 1.1, L / 2 - 0.35, -0.5, 0, 0);
      addWing(body, { y: 1.72, z: -L / 2 + 0.24, width: W * 0.86, chord: 0.52, strutX: W * 0.28, paint, carbon, accentMat });
      // Rear chrome bumper.
      add(body, new RoundedBoxGeometry(W * 0.86, 0.13, 0.17, 2, 0.05), chrome, 0, 0.56, -L / 2 - 0.05);
      break;
    }
    case 'max': {
      // Assassin: long wedge, black stripes, enormous rear wing, quad pipes.
      for (const side of [-1, 1]) {
        add(body, new RoundedBoxGeometry(0.2, 0.035, 1.4, 2, 0.015), paintDark, side * 0.38, 0.77, 1.7, 0.272, 0, 0);
        add(body, new RoundedBoxGeometry(0.16, 0.04, 0.95, 2, 0.015), paintDark, side * 0.34, 1.28, -0.28, Math.PI / 2 - 0.13, 0, 0);
        add(body, new RoundedBoxGeometry(0.45, 0.22, 0.8, 2, 0.05), carbon, side * (W / 2 + 0.03), 0.72, -0.55, 0, 0, -side * 0.35);
        add(body, new RoundedBoxGeometry(0.08, 0.34, 1.7, 2, 0.03), carbon, side * (W * 0.42), 0.42, -L / 2 + 0.24);
        add(body, new RoundedBoxGeometry(0.1, 0.62, 0.22, 2, 0.04), carbon, side * W * 0.33, 1.48, -L / 2 + 0.35, 0.3, 0, 0);
        add(body, new THREE.CylinderGeometry(0.07, 0.085, 0.5, 8), chrome, side * (exhaustX + 0.22), exhaustY + 0.1, -L / 2 - 0.3, Math.PI / 2, 0, 0);
      }
      add(body, new RoundedBoxGeometry(0.5, 0.035, 1.2, 2, 0.015), paintSecond, 0, 1.275, -0.28, Math.PI / 2 - 0.13, 0, 0);
      add(body, new RoundedBoxGeometry(W * 1.04, 0.1, 0.72, 2, 0.05), carbon, 0, 1.66, -L / 2 + 0.22, -0.12, 0, 0);
      for (const side of [-1, 1]) {
        add(body, new RoundedBoxGeometry(0.07, 0.42, 0.86, 2, 0.03), paint, side * (W * 0.53), 1.68, -L / 2 + 0.22, -0.12, 0, 0);
        add(body, new RoundedBoxGeometry(0.07, 0.14, 0.86, 2, 0.03), accentMat, side * (W * 0.555), 1.72, -L / 2 + 0.22, -0.12, 0, 0);
      }
      add(body, new RoundedBoxGeometry(0.42, 0.3, 0.7, 2, 0.06), carbon, 0, 0.95, 1.25);
      break;
    }
    case 'klaw': {
      // Sniper: roof railgun, scope, antenna and split fins.
      add(body, new RoundedBoxGeometry(0.72, 0.22, 0.9, 2, 0.06), carbon, 0, ry + 0.12, 0.12);
      add(body, new THREE.CylinderGeometry(0.09, 0.12, 3.6, 9), chrome, 0, ry + 0.34, 0.38, Math.PI / 2, 0, 0);
      add(body, new RoundedBoxGeometry(0.28, 0.26, 0.6, 2, 0.05), paintDark, 0, ry + 0.36, 0.95);
      add(body, new RoundedBoxGeometry(0.2, 0.2, 0.16, 2, 0.05), accentMat, 0, ry + 0.36, 2.2);
      add(body, new RoundedBoxGeometry(0.16, 0.16, 0.8, 2, 0.05), carbon, 0, ry + 0.52, -0.55);
      add(body, new THREE.CylinderGeometry(0.018, 0.025, 2.6, 6), chrome, W * 0.28, ry + 0.4, -1.3);
      for (const side of [-1, 1]) {
        add(body, new RoundedBoxGeometry(0.11, 0.46, 1.15, 2, 0.04), paint, side * (W / 2 - 0.15), 1.14, -1.85, -0.4, 0, 0);
        add(body, new RoundedBoxGeometry(0.13, 0.09, 1.1, 2, 0.035), accentMat, side * (W / 2 - 0.15), 1.38, -2.08, -0.4, 0, 0);
        add(body, new RoundedBoxGeometry(0.12, 0.12, 1.6, 2, 0.03), paintSecond, side * 0.35, 0.965, 1.55, 0.257, 0, 0);
      }
      addWing(body, { y: 1.5, z: -L / 2 + 0.18, width: W * 0.86, chord: 0.44, strutX: W * 0.3, paint, carbon, accentMat });
      break;
    }
    case 'rocker':
    default: {
      // Flatliner: exposed blower, side pipes, huge wing with lime endplates.
      add(body, new RoundedBoxGeometry(1.02, 0.42, 0.9, 3, 0.08), chrome, 0, 1.18, 1.05);
      add(body, new RoundedBoxGeometry(0.72, 0.42, 0.56, 2, 0.07), paintDark, 0, 1.46, 0.92);
      for (const side of [-1, 1]) {
        add(body, new THREE.CylinderGeometry(0.16, 0.16, 0.3, 12), chrome, side * 0.32, 1.7, 0.86, Math.PI / 2, 0, 0);
        add(body, new RoundedBoxGeometry(0.16, 0.16, 2.2, 2, 0.06), chrome, side * (W / 2 + 0.14), 0.6, 0.15);
        add(body, new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8), paintDark, side * (W / 2 + 0.14), 0.6, -L / 2 + 0.05, Math.PI / 2, 0, 0);
        // Rear louvres.
        for (let k = 0; k < 3; k++) {
          add(body, new RoundedBoxGeometry(0.55, 0.04, 0.09, 2, 0.02), paintDark, side * 0.5, 1.35 + k * 0.03, -1.24 - k * 0.22, -0.56, 0, 0);
        }
        add(body, new RoundedBoxGeometry(0.07, 0.72, 0.22, 2, 0.04), paint, side * 0.53, 1.7, -L / 2 + 0.28, 0.2, 0, 0);
        add(body, new RoundedBoxGeometry(0.09, 0.1, 0.9, 2, 0.03), accentMat, side * (W * 0.53), 2.02, -L / 2 + 0.18, -0.1, 0, 0);
      }
      add(body, new RoundedBoxGeometry(W * 1.05, 0.11, 0.82, 2, 0.05), carbon, 0, 1.93, -L / 2 + 0.16, -0.1, 0, 0);
      add(body, new RoundedBoxGeometry(W * 0.9, 0.09, 0.5, 2, 0.04), accentMat, 0, 2.0, -L / 2 - 0.24, -0.1, 0, 0);
      break;
    }
  }

  // --- Wheels (positions in root coordinates).
  const wheels = [];
  const frontPivots = [];
  const wheelX = W / 2 + 0.14;
  const defs = [
    { x: -wheelX, z: cfg.wheelbaseFront, r: cfg.frontR, front: true },
    { x: wheelX, z: cfg.wheelbaseFront, r: cfg.frontR, front: true },
    { x: -wheelX, z: cfg.wheelbaseRear, r: cfg.rearR, front: false },
    { x: wheelX, z: cfg.wheelbaseRear, r: cfg.rearR, front: false },
  ];
  const wheelWidth = (driver.id === 'fang' || driver.id === 'rocker') ? 0.54 : 0.46;
  defs.forEach((d) => {
    const { pivot, wheel } = buildWheel(d.r, wheelWidth, rubber, rim, hubMat, spokeMat);
    pivot.position.set(d.x, d.r, d.z);
    group.add(pivot);
    wheels.push({ mesh: wheel, radius: d.r, front: d.front });
    if (d.front) frontPivots.push(pivot);
  });

  // --- Boost flames (shown while accelerating hard / using nitro).
  const flameMatOuter = new THREE.MeshBasicMaterial({ color: new THREE.Color(driver.color2 || '#ffb347').multiplyScalar(1.2), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flameMatInner = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d6').multiplyScalar(1.35), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flames = new THREE.Group();
  const flameGeo = new THREE.ConeGeometry(0.16, 1.5, 8, 1, true);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.55);
  const flameInnerGeo = new THREE.ConeGeometry(0.085, 0.85, 8, 1, true);
  flameInnerGeo.rotateX(-Math.PI / 2);
  flameInnerGeo.translate(0, 0, -0.32);
  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(flameGeo, flameMatOuter);
    outer.position.set(side * exhaustX, exhaustY, -L / 2 + 0.02);
    flames.add(outer);
    const inner = new THREE.Mesh(flameInnerGeo, flameMatInner);
    inner.position.set(side * exhaustX, exhaustY, -L / 2 + 0.02);
    flames.add(inner);
    if (driver.id === 'max') {
      const x2 = side * (exhaustX + 0.22);
      const o2 = new THREE.Mesh(flameGeo, flameMatOuter);
      o2.position.set(x2, exhaustY + 0.1, -L / 2 + 0.02);
      o2.scale.setScalar(0.72);
      flames.add(o2);
    }
  }
  flames.visible = false;
  group.add(flames);

  // --- Soft shadow blob + underglow.
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 2.0, L + 1.9),
    new THREE.MeshBasicMaterial({ map: radialTexture(true), transparent: true, depthWrite: false, opacity: 0.72 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  shadowPlane.renderOrder = 1;
  group.add(shadowPlane);

  let underglow = null;
  if (glow) {
    underglow = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 2.3, L + 1.8),
      new THREE.MeshBasicMaterial({ map: radialTexture(false), color: new THREE.Color(driver.color), transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.y = 0.045;
    underglow.renderOrder = 2;
    group.add(underglow);
  }

  return {
    group,
    body,
    wheels,
    frontPivots,
    flames,
    flameMatOuter,
    flameMatInner,
    underglow,
    driver,
    config: cfg,
    length: L,
    width: W,
    wheelX,
  };
}

function rWindowRear(cfg) {
  return cfg.profile[6][0];
}

function addWing(body, opts) {
  const { y, z, width, chord, strutX, paint, carbon, accentMat } = opts;
  add(body, new RoundedBoxGeometry(width, 0.085, chord, 2, 0.04), carbon, 0, y, z, -0.1, 0, 0);
  for (const side of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.08, 0.5, 0.3, 2, 0.035), carbon, side * strutX, y - 0.27, z + 0.12, 0.16, 0, 0);
    add(body, new RoundedBoxGeometry(0.06, 0.34, chord * 1.28, 2, 0.03), paint, side * (width / 2 + 0.035), y + 0.035, z, -0.1, 0, 0);
    add(body, new RoundedBoxGeometry(0.07, 0.08, chord * 1.26, 2, 0.025), accentMat, side * (width / 2 + 0.065), y + 0.135, z, -0.1, 0, 0);
  }
}

export function animateCarWheels(model, speed, dt, steer = 0) {
  const spin = (speed * dt) / 0.5;
  for (const w of model.wheels) {
    w.mesh.rotation.x -= spin * (0.5 / w.radius);
  }
  for (const p of model.frontPivots) {
    p.rotation.y += (-steer * 0.34 - p.rotation.y) * Math.min(1, dt * 10);
  }
}

export function setCarFlames(model, active, nitro = false, strength = 1) {
  model.flames.visible = active;
  if (!active) return;
  const colorHex = nitro ? '#4fd6ff' : (model.driver.color2 || '#ffb347');
  model.flameMatOuter.color.set(colorHex).multiplyScalar(nitro ? 1.45 : 1.0);
  model.flameMatInner.color.set(nitro ? '#d6f6ff' : '#fff4d6').multiplyScalar(nitro ? 1.6 : 1.25);
  const flicker = 0.85 + Math.random() * 0.3;
  model.flames.scale.set(0.9 + strength * 0.15, 0.9 + strength * 0.15, (0.55 + strength * 0.7) * flicker);
  model.flames.children.forEach((child, i) => {
    child.scale.x = 0.9 + Math.random() * 0.2;
    child.scale.y = 0.9 + Math.random() * 0.2;
  });
}

// Hazard drone: compact armored roller with hazard stripes, wheels and a beacon.
export function createDroneModel(index = 0) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const yellow = new THREE.MeshStandardMaterial({ color: '#e6b021', roughness: 0.48, metalness: 0.45, envMapIntensity: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.5, metalness: 0.55 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0a1420', roughness: 0.06, metalness: 0.3, clearcoat: 1 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#0a0a0d', roughness: 0.95 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb21a').multiplyScalar(2.6) });
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3b22').multiplyScalar(2.4) });

  add(body, new RoundedBoxGeometry(2.2, 0.85, 3.5, 3, 0.16), yellow, 0, 0.85, 0);
  add(body, new RoundedBoxGeometry(2.3, 0.28, 3.6, 2, 0.08), dark, 0, 0.48, 0);
  add(body, new RoundedBoxGeometry(1.65, 0.62, 1.35, 2, 0.14), dark, 0, 1.42, -0.35);
  add(body, new RoundedBoxGeometry(1.4, 0.38, 0.12, 2, 0.06), glass, 0, 1.5, 0.36, -0.25, 0, 0);
  // Hazard stripes on the sides and nose.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      add(body, new RoundedBoxGeometry(0.06, 0.26, 0.28, 2, 0.03), dark, side * 1.11, 0.9, -1.0 + k * 0.68, 0.6, 0, 0);
    }
  }
  add(body, new RoundedBoxGeometry(1.2, 0.2, 0.1, 2, 0.04), dark, 0, 0.95, 1.75, 0, 0, 0);
  add(body, new RoundedBoxGeometry(0.8, 0.36, 0.1, 2, 0.04), glass, 0, 1.08, 1.76, -0.2, 0, 0);
  // Light bar + rear lights.
  add(body, new RoundedBoxGeometry(1.3, 0.15, 0.24, 2, 0.05), dark, 0, 1.82, -0.35);
  for (let i = 0; i < 4; i++) add(body, new RoundedBoxGeometry(0.2, 0.15, 0.26, 2, 0.04), beaconMat, -0.45 + i * 0.3, 1.82, -0.35);
  for (const side of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.45, 0.16, 0.08, 2, 0.04), tailMat, side * 0.65, 0.95, -1.78);
    add(body, new RoundedBoxGeometry(0.2, 0.2, 0.3, 2, 0.05), beaconMat, side * 1.0, 1.62, 0.8);
  }
  add(body, new THREE.ConeGeometry(0.14, 0.5, 8), dark, 0, 2.2, -1.0);

  const wheels = [];
  for (const side of [-1, 1]) {
    for (const z of [1.15, -1.15]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.16, 0.48, z);
      const wheel = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.44, 18), rubber);
      tire.rotation.z = Math.PI / 2;
      wheel.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.47, 10), yellow);
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      for (let k = 0; k < 4; k++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.82, 0.1), dark);
        spoke.rotation.x = (k / 4) * Math.PI;
        wheel.add(spoke);
      }
      pivot.add(wheel);
      group.add(pivot);
      wheels.push({ mesh: wheel, radius: 0.48, front: false });
    }
  }
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 5.2),
    new THREE.MeshBasicMaterial({ map: radialTexture(false), color: '#ffb21a', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.04;
  group.add(glow);
  return { group, body, wheels, beaconMat, index };
}
