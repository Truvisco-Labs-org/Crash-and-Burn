// Hand-built 3D vehicles for each of the six Deathdrome drivers plus hazard drones.
// Cars are assembled from extruded side profiles, rounded boxes and cylinders so
// every silhouette is distinct without relying on external model files.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getVehicleTextures, makeDoorRoundel } from './worldArt.js';

const DRIVER_NUMBERS = { fang: 1, druger: 2, tasman: 3, max: 4, klaw: 5, rocker: 6 };

// Roundel map is cached in worldArt.js; the material is fresh per car.
function makeDoorDecalMaterial(driver) {
  const id = driver.id in DRIVER_NUMBERS ? driver.id : 'rocker';
  const map = makeDoorRoundel(DRIVER_NUMBERS[id], driver.color2 || driver.color, driver.color);
  return new THREE.MeshStandardMaterial({
    map, transparent: true, alphaTest: 0.35, roughness: 0.55, metalness: 0.1,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 0.6,
  });
}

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

const radialTextures = new Map();
function radialTexture(dark = false) {
  if (radialTextures.has(dark)) return radialTextures.get(dark);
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
  tex.userData.shared = true;
  radialTextures.set(dark, tex);
  return tex;
}

// Project UVs from vertex positions so tiling maps keep the same density in metres
// on every body part (rounded boxes have 0..1 UVs per face by default).
function worldUVGeo(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  if (!pos || !nor || !uv) return geo;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    if (ny >= nx && ny >= nz) uv.setXY(i, pos.getX(i), pos.getZ(i));
    else if (nx >= nz) uv.setXY(i, pos.getZ(i), pos.getY(i));
    else uv.setXY(i, pos.getX(i), pos.getY(i));
  }
  uv.needsUpdate = true;
  return geo;
}

// Textured parts request metre-scale UVs with mat.userData.worldUV. ExtrudeGeometry
// already projects in metres, so the main body keeps its native UVs.
function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mats = Array.isArray(mat) ? mat : [mat];
  if (geo.type !== 'ExtrudeGeometry' && mats.some((m) => m && m.userData && m.userData.worldUV)) worldUVGeo(geo);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

const V2 = (x, y = x) => new THREE.Vector2(x, y);

// Treaded tire with rounded rubber shoulders, shared by car and drone wheels.
function addTire(wheel, radius, width, mats, radial = 26) {
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, radial, 1), [mats.tread, mats.sidewall, mats.sidewall]);
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);
  const tube = radius * 0.085;
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.TorusGeometry(radius - tube, tube, 8, radial + 4), mats.rubber);
    shoulder.rotation.y = Math.PI / 2;
    shoulder.position.x = side * (width * 0.5 - tube * 0.5);
    wheel.add(shoulder);
  }
}

// One wheel: tire, alloy spokes in front of a dark dusty barrel disc, and a painted hub.
function buildWheel(radius, width, mats) {
  const pivot = new THREE.Group();
  const wheel = new THREE.Group();
  addTire(wheel, radius, width, mats);
  const rimDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.03, 26), mats.rimBack);
  rimDisc.rotation.z = Math.PI / 2;
  wheel.add(rimDisc);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.08, 14), mats.hub);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(worldUVGeo(new THREE.BoxGeometry(width + 0.055, radius * 1.06, 0.09)), mats.spoke);
    spoke.rotation.x = (i / 5) * Math.PI;
    wheel.add(spoke);
  }
  pivot.add(wheel);
  return { pivot, wheel };
}

// Shared material recipes: cars and drones use the same glass, lens and tire finishes.
function glassMaterial(VT, envMapIntensity = 1.7) {
  return new THREE.MeshPhysicalMaterial({
    color: '#1e3d56', map: VT.glass.map, normalMap: VT.glass.normalMap, normalScale: V2(0.4),
    roughnessMap: VT.glass.roughnessMap, roughness: 1.0, metalness: 0.45,
    clearcoat: 0.65, clearcoatRoughness: 0.85, clearcoatRoughnessMap: VT.glass.roughnessMap, envMapIntensity,
  });
}

function lensMaterial(surf, tint, emissive, glow) {
  return new THREE.MeshStandardMaterial({
    color: tint, map: surf.map, normalMap: surf.normalMap, normalScale: V2(0.7),
    roughnessMap: surf.roughnessMap, roughness: 1.0, metalness: 0.3,
    emissive: new THREE.Color(emissive), emissiveMap: surf.emissiveMap, emissiveIntensity: glow, envMapIntensity: 0.85,
  });
}

function tireMaterials(VT) {
  const rubber = new THREE.MeshStandardMaterial({
    color: '#0e0e11', roughnessMap: VT.rubber.roughnessMap, roughness: 1.0,
    normalMap: VT.rubber.normalMap, normalScale: V2(1.0), envMapIntensity: 0.4,
  });
  const tread = new THREE.MeshStandardMaterial({
    map: VT.tread.map, normalMap: VT.tread.normalMap, normalScale: V2(1.15),
    roughnessMap: VT.tread.roughnessMap, roughness: 1.0, envMapIntensity: 0.42,
  });
  const sidewall = new THREE.MeshStandardMaterial({
    map: VT.sidewall.map, normalMap: VT.sidewall.normalMap, normalScale: V2(1.0),
    roughnessMap: VT.sidewall.roughnessMap, roughness: 1.0, envMapIntensity: 0.42,
  });
  return { rubber, tread, sidewall };
}

// Materials are fresh per car; the texture maps are shared and cached in worldArt.js.
function createCarMaterials(driver, cfg, opts) {
  const VT = getVehicleTextures();
  const worldUV = (m) => { m.userData.worldUV = true; return m; };

  const paint = worldUV(new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(driver.color).multiplyScalar(0.86),
    map: VT.paint.map, normalMap: VT.paint.normalMap, normalScale: V2(0.55),
    roughnessMap: VT.paint.roughnessMap, roughness: 0.4, metalness: 0.42,
    clearcoat: 0.95, clearcoatRoughness: 0.15, clearcoatRoughnessMap: VT.paint.roughnessMap,
    clearcoatNormalMap: VT.paint.normalMap, clearcoatNormalScale: V2(0.4), envMapIntensity: 1.0,
  }));
  const paintDark = worldUV(new THREE.MeshPhysicalMaterial({
    color: '#111419', map: VT.paint.map, normalMap: VT.paint.normalMap, normalScale: V2(0.6),
    roughnessMap: VT.paint.roughnessMap, roughness: 0.45, metalness: 0.6,
    clearcoat: 0.85, clearcoatRoughness: 0.2, clearcoatRoughnessMap: VT.paint.roughnessMap, envMapIntensity: 1.1,
  }));
  const paintSecond = worldUV(new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(driver.color2).multiplyScalar(0.86),
    map: VT.paint.map, normalMap: VT.paint.normalMap, normalScale: V2(0.55),
    roughnessMap: VT.paint.roughnessMap, roughness: 0.4, metalness: 0.42,
    clearcoat: 0.95, clearcoatRoughness: 0.16, clearcoatRoughnessMap: VT.paint.roughnessMap, envMapIntensity: 0.95,
  }));
  const carbon = worldUV(new THREE.MeshPhysicalMaterial({
    map: VT.carbon.map, normalMap: VT.carbon.normalMap, normalScale: V2(0.9),
    roughnessMap: VT.carbon.roughnessMap, roughness: 1.0, metalness: 0.15,
    clearcoat: 0.55, clearcoatRoughness: 0.14, envMapIntensity: 0.9, specularIntensity: 0.6,
  }));
  const glass = glassMaterial(VT);
  const chrome = worldUV(new THREE.MeshStandardMaterial({
    color: '#d4d9e3', map: VT.metal.map, normalMap: VT.metal.normalMap, normalScale: V2(0.4),
    roughnessMap: VT.metal.roughnessMap, roughness: 0.42, metalness: 1.0, envMapIntensity: 1.5,
  }));
  // Low chassis plate: dusty, matte dark steel.
  const underbody = worldUV(new THREE.MeshStandardMaterial({
    map: VT.grime.map, normalMap: VT.grime.normalMap, normalScale: V2(0.8),
    roughnessMap: VT.grime.roughnessMap, roughness: 1.0, metalness: 0.3, envMapIntensity: 0.35,
  }));
  // Neon trim: glowing paint that still takes highlights and gloss variation.
  const accentColor = new THREE.Color(driver.color2 || driver.color);
  const accentMat = worldUV(new THREE.MeshStandardMaterial({
    color: accentColor.clone().multiplyScalar(0.5), map: VT.paint.map, emissive: accentColor,
    emissiveIntensity: 1.15, roughnessMap: VT.paint.roughnessMap, roughness: 0.55, metalness: 0.25,
    normalMap: VT.paint.normalMap, normalScale: V2(0.5), envMapIntensity: 0.6,
  }));
  const headMat = lensMaterial(VT.headLens, '#8f8c80', '#fff0c8', 2.05);
  const tailMat = lensMaterial(VT.tailLens, '#9a3236', '#ff2233', 2.25);
  const tailRoundMat = lensMaterial(VT.tailRound, '#9a3236', '#ff2233', 2.35);
  const { rubber, tread, sidewall } = tireMaterials(VT);
  // Alloy spokes in the car's trim colour in front of a dark, dusty brake/barrel disc.
  const rimBack = new THREE.MeshStandardMaterial({
    color: '#232730', map: VT.rim.map, normalMap: VT.rim.normalMap, normalScale: V2(0.8),
    roughnessMap: VT.rim.roughnessMap, roughness: 0.75, metalness: 0.8, envMapIntensity: 0.8,
  });
  const spokeMat = worldUV(new THREE.MeshStandardMaterial({
    color: cfg.colors.rail || '#c9ced8', map: VT.metal.map, normalMap: VT.metal.normalMap, normalScale: V2(0.5),
    roughnessMap: VT.metal.roughnessMap, roughness: 0.45, metalness: 0.95, envMapIntensity: 1.3,
  }));
  const hubMat = new THREE.MeshStandardMaterial({
    color: driver.color, map: VT.paint.map, roughnessMap: VT.paint.roughnessMap, roughness: 0.5, metalness: 0.7,
    emissive: new THREE.Color(driver.color), emissiveIntensity: 0.18, envMapIntensity: 0.8,
  });
  const exhaustMat = new THREE.MeshStandardMaterial({
    map: VT.exhaust.map, normalMap: VT.exhaust.normalMap, normalScale: V2(0.8),
    roughnessMap: VT.exhaust.roughnessMap, roughness: 1.0, metalness: 0.9, envMapIntensity: 1.0,
  });
  const decalMat = makeDoorDecalMaterial(driver);

  // Race scenes use a strong low sun under bloom. Duller roughness, clearcoat and
  // environment scalars keep the baked gloss variation without blowing out.
  if (opts.tame) {
    paint.roughness = 1.3; paint.clearcoat = 0.22; paint.clearcoatRoughness = 0.9; paint.envMapIntensity = 0.35; paint.specularIntensity = 0.28;
    paintSecond.roughness = 1.32; paintSecond.clearcoat = 0.2; paintSecond.clearcoatRoughness = 0.9; paintSecond.envMapIntensity = 0.33; paintSecond.specularIntensity = 0.28;
    paintDark.roughness = 1.0; paintDark.clearcoat = 0.3; paintDark.clearcoatRoughness = 0.8; paintDark.envMapIntensity = 0.5;
    carbon.clearcoat = 0.22; carbon.clearcoatRoughness = 0.45; carbon.envMapIntensity = 0.45;
    chrome.roughness = 0.6; chrome.envMapIntensity = 0.9;
    glass.envMapIntensity = 1.2;
  }
  return { paint, paintDark, paintSecond, carbon, glass, chrome, underbody, accentMat, headMat, tailMat, tailRoundMat, rubber, tread, sidewall, rimBack, spokeMat, hubMat, exhaustMat, decalMat };
}

export function createCarModel(driver, opts = {}) {
  const cfg = CAR_CONFIGS[driver.id] || CAR_CONFIGS.druger;
  const group = new THREE.Group();
  group.name = `car-${driver.id}`;
  const body = new THREE.Group();
  group.add(body);

  const glow = opts.glow !== false;
  const L = cfg.L, W = cfg.W;

  // --- Materials (fresh per car; shared texture maps live in worldArt.js).
  const M = createCarMaterials(driver, cfg, opts);
  const { paint, paintDark, paintSecond, carbon, glass, chrome, underbody, accentMat, headMat, tailMat, tailRoundMat, exhaustMat, decalMat } = M;

  // --- Main body extruded from the side profile.
  const bodyMesh = new THREE.Mesh(profileGeometry(cfg.profile, W, 0.075), paint);
  body.add(bodyMesh);

  // Lower chassis, splitter and diffuser.
  add(body, new RoundedBoxGeometry(W + 0.06, 0.2, L * 0.82, 2, 0.05), underbody, 0, cfg.baseY - 0.02, -0.05);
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
  const rw = rWindowRear(cfg);
  const roofLen = Math.abs(rz - rw);
  const winCenterZ = (rz + rw) / 2;
  const winY = ry - winH * 0.52;
  for (const side of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.05, winH, roofLen * 0.86, 2, 0.03), glass, side * (W / 2 + 0.035), winY, winCenterZ, 0.08, 0, 0);
  }

  // Side accent stripe, dusty rocker sill, door shut lines and door roundel.
  const seamTop = ry - winH * 1.0;
  const seamBot = cfg.baseY + 0.2;
  const seamH = Math.max(0.18, seamTop - seamBot);
  const seamY = (seamTop + seamBot) / 2;
  const seamA = rz + 0.06, seamB = rw + 0.1;
  const roundelR = Math.min(0.24, seamH * 0.33);
  const roundelY = seamTop - roundelR - 0.02;
  const roundelZ = seamA - (seamA - seamB) * 0.32;
  for (const side of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.04, 0.11, L * 0.36, 2, 0.02), paintSecond, side * (W / 2 + 0.04), cfg.baseY + 0.24, -0.15);
    add(body, new RoundedBoxGeometry(0.5, 0.22, 0.14, 2, 0.04), carbon, side * (W / 2 + 0.02), cfg.baseY + 0.18, -L / 2 + 0.55);
    // Road dust collects on the rocker sill along the bottom of each flank.
    add(body, new RoundedBoxGeometry(0.055, 0.14, L * 0.68, 2, 0.03), underbody, side * (W / 2 + 0.022), cfg.baseY + 0.02, 0.05);
    // Door shut lines under the side window.
    for (const sz of [seamA, seamB]) add(body, new RoundedBoxGeometry(0.022, seamH, 0.03, 2, 0.008), paintDark, side * (W / 2 + 0.05), seamY, sz);
    // Chipped number roundel decal on the door.
    add(body, new THREE.PlaneGeometry(roundelR * 2, roundelR * 2), decalMat, side * (W / 2 + 0.066), roundelY, roundelZ, 0, side * Math.PI / 2, 0);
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
    add(body, new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), tailRoundMat, side * (W * 0.34), tailLightY - 0.25, -L / 2 - 0.04, Math.PI / 2, 0, 0);
  }

  // Exhausts.
  const exhaustY = cfg.baseY + 0.11;
  const exhaustX = W * 0.23;
  for (const side of [-1, 1]) {
    add(body, new THREE.CylinderGeometry(0.115, 0.135, 0.8, 16), exhaustMat, side * exhaustX, exhaustY, -L / 2 - 0.28, Math.PI / 2, 0, 0);
    add(body, new THREE.CylinderGeometry(0.08, 0.08, 0.82, 12), paintDark, side * exhaustX, exhaustY, -L / 2 - 0.28, Math.PI / 2, 0, 0);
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
        add(body, new THREE.CylinderGeometry(0.07, 0.085, 0.5, 12), exhaustMat, side * (exhaustX + 0.22), exhaustY + 0.1, -L / 2 - 0.3, Math.PI / 2, 0, 0);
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
    const { pivot, wheel } = buildWheel(d.r, wheelWidth, M);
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

const MAP_KEYS = ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'];

// Free a car or drone model: geometries, materials and any non-shared textures,
// each disposed once. The baked vehicle maps carry userData.shared and stay cached.
// Used by race cleanup and by the showroom when the featured driver changes.
export function disposeModelGroup(group) {
  if (!group) return;
  const geos = new Set(), mats = new Set(), texs = new Set();
  group.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      mats.add(m);
      for (const k of MAP_KEYS) {
        const t = m[k];
        if (t && t.isTexture && !t.userData.shared) texs.add(t);
      }
    }
  });
  texs.forEach((t) => t.dispose());
  mats.forEach((m) => m.dispose());
  geos.forEach((g) => g.dispose());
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
  const VT = getVehicleTextures();
  const yellow = new THREE.MeshPhysicalMaterial({
    color: '#e6b021', map: VT.paint.map, normalMap: VT.paint.normalMap, normalScale: V2(0.6),
    roughnessMap: VT.paint.roughnessMap, roughness: 0.6, metalness: 0.35, clearcoat: 0.55, clearcoatRoughness: 0.25,
    clearcoatRoughnessMap: VT.paint.roughnessMap, envMapIntensity: 0.8,
  });
  yellow.userData.worldUV = true;
  const dark = new THREE.MeshStandardMaterial({
    color: '#30343c', map: VT.metal.map, normalMap: VT.metal.normalMap, normalScale: V2(0.5),
    roughnessMap: VT.metal.roughnessMap, roughness: 0.55, metalness: 0.75, envMapIntensity: 0.8,
  });
  dark.userData.worldUV = true;
  const glass = glassMaterial(VT, 1.6);
  const tireMats = tireMaterials(VT);
  const beaconMat = lensMaterial(VT.tailLens, '#8a6a1a', '#ffb21a', 2.1);
  const tailMat = lensMaterial(VT.tailLens, '#8a2a2e', '#ff3b22', 2.2);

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
      addTire(wheel, 0.48, 0.44, tireMats, 22);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.47, 14), yellow);
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      for (let k = 0; k < 4; k++) {
        const spoke = new THREE.Mesh(worldUVGeo(new THREE.BoxGeometry(0.5, 0.82, 0.1)), dark);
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
