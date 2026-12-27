// Static world batching pass.
// After the race scene is assembled, every plain-coloured prop is rewritten into
// spatially chunked batches:
//   * trim sheet: plain standard materials (steel / paint buckets) and plain
//     unlit neon parts share one trim atlas with vertex colours carrying the
//     original prop colour (4x4 detail cells: brushed steel, panels, concrete...),
//   * sign atlas: every canvas sign / billboard is packed into one atlas so all
//     sign planes share a single material,
//   * chunks: batches are split on a world XZ grid, so each chunk has a tight
//     bounding sphere and three.js frustum culling (and the software occluder)
//     can drop what the camera cannot see,
//   * light bake: per-vertex sky visibility (ambient occlusion against the big
//     static occluders and the ground) is baked into the vertex colours,
//   * mesh quantization: normals -> Int8, UVs -> Uint16, colours -> Uint8.
// The originals are removed and their exclusive GPU buffers are disposed.

import * as THREE from 'three';
import { mergeEntries, quantizeGeometry } from './batches.js';
import { createTrimSheet, TRIM_CELLS, trimCellRect, remapUVToRect, packSignAtlas } from './trimSheet.js';
import { SoftwareOccluder } from './occlusion.js';

export const BATCH_CELL = 84;
const HDR_SCALE = 3.2; // unlit neon colours (up to ~2.8x) are stored as colour / HDR_SCALE
const AO_RAYS = 8;
const AO_STEPS = [3, 6, 9, 12, 15];

const _box = new THREE.Box3();
const _box2 = new THREE.Box3();
const _mat4 = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _t = new THREE.Vector3();
const _b = new THREE.Vector3();
const _dir = new THREE.Vector3();

const AO_DIRS = [];
for (let i = 0; i < AO_RAYS; i++) {
  // Cosine-weighted hemisphere samples (fixed, deterministic).
  const r = Math.sqrt((i + 0.5) / AO_RAYS);
  const phi = i * 2.39996323;
  AO_DIRS.push([r * Math.cos(phi), Math.sqrt(Math.max(0, 1 - r * r)), r * Math.sin(phi)]);
}

function isCanvasImage(img) {
  return Boolean(img) && typeof img.getContext === 'function';
}

function uvInUnitRange(geo) {
  const uv = geo.attributes.uv;
  if (!uv) return false;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (u < -0.001 || u > 1.001 || v < -0.001 || v > 1.001) return false;
  }
  return true;
}

function classify(mesh) {
  const mat = mesh.material;
  const geo = mesh.geometry;
  if (!mat || Array.isArray(mat) || !geo || !geo.attributes.position || !geo.attributes.normal || !geo.attributes.uv) return null;
  if (mesh.isInstancedMesh || mesh.isSkinnedMesh) return null;
  if (mat.vertexColors || mat.polygonOffset) return null;
  const blending = mat.blending === undefined ? THREE.NormalBlending : mat.blending;
  if (mat.transparent || blending !== THREE.NormalBlending || mat.depthWrite === false) return null;
  if (mat.side === THREE.BackSide) return null;
  if (mat.isMeshBasicMaterial) {
    if (mat.map && isCanvasImage(mat.map.image) && mat.fog !== false) return { kind: 'sign' };
    if (!mat.map && mat.blending === THREE.NormalBlending) return { kind: 'neon' };
    return null;
  }
  if (mat.isMeshStandardMaterial && !mat.isMeshPhysicalMaterial) {
    if (mat.map || mat.alphaMap || mat.aoMap || mat.lightMap || mat.emissiveMap || mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.envMap) return null;
    if (mat.flatShading || mat.side !== THREE.FrontSide) return null;
    if (mat.emissive && mat.emissive.getHex() !== 0) return null;
    if (mat.fog === false) return null;
    return { kind: mat.metalness >= 0.45 ? 'steel' : 'paint' };
  }
  return null;
}

function propToCell(kind) {
  switch (kind) {
    case 'steel': return TRIM_CELLS.brushed;
    case 'paint': return TRIM_CELLS.paint;
    case 'neon': return TRIM_CELLS.flat;
    default: return TRIM_CELLS.flat;
  }
}

// Bytes used by a geometry's GPU attributes and index.
function geometryBytes(geo) {
  let total = geo.index ? geo.index.array.byteLength : 0;
  for (const name of Object.keys(geo.attributes)) total += geo.attributes[name].array.byteLength;
  return total;
}

function gridKey(x, y, z, cell) {
  const ix = Math.floor(x / cell) + 512;
  const iy = Math.floor(y / cell) + 512;
  const iz = Math.floor(z / cell) + 512;
  if (ix < 0 || iy < 0 || iz < 0 || ix > 1023 || iy > 1023 || iz > 1023) return -1;
  return (ix * 1024 + iy) * 1024 + iz;
}

// Build a coarse voxel occupancy set from the large occluder boxes for the AO bake.
function buildAoGrid(boxes, cell = 6) {
  const set = new Set();
  for (const b of boxes) {
    const x0 = Math.floor(b.min.x / cell), x1 = Math.floor(b.max.x / cell);
    const y0 = Math.floor(b.min.y / cell), y1 = Math.floor(b.max.y / cell);
    const z0 = Math.floor(b.min.z / cell), z1 = Math.floor(b.max.z / cell);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 6000) continue; // skip giant outliers
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const k = gridKey(x * cell + 1, y * cell + 1, z * cell + 1, cell);
      if (k >= 0) set.add(k);
    }
  }
  return { set, cell };
}

// Multiply baked sky-visibility into the float vertex colours of a merged batch.
function bakeVertexAO(geo, grid, groundY) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const col = geo.attributes.color;
  if (!col) return { vertices: 0, aoMin: 1, aoAvg: 1 };
  const { set, cell } = grid;
  const inv = 1 / cell;
  let aoMin = 1;
  let aoSum = 0;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    _n.set(nor.getX(i), nor.getY(i), nor.getZ(i)).normalize();
    // Orthonormal tangent basis around the vertex normal.
    _t.set(0, 1, 0);
    if (Math.abs(_n.y) > 0.92) _t.set(1, 0, 0);
    _t.crossVectors(_t, _n).normalize();
    _b.crossVectors(_n, _t);
    let blocked = 0;
    for (const [dx, dy, dz] of AO_DIRS) {
      _dir.set(_t.x * dx + _n.x * dy + _b.x * dz, _t.y * dx + _n.y * dy + _b.y * dz, _t.z * dx + _n.z * dy + _b.z * dz);
      let hit = false;
      for (const s of AO_STEPS) {
        const sx = px + _dir.x * s, sy = py + _dir.y * s, sz = pz + _dir.z * s;
        if (sy < groundY + 0.1) { hit = true; break; }
        const k = (Math.floor(sx * inv) + 512) * 1048576 + (Math.floor(sy * inv) + 512) * 1024 + (Math.floor(sz * inv) + 512);
        if (set.has(k)) { hit = true; break; }
      }
      if (hit) blocked++;
    }
    const ao = Math.max(0.55, 1 - 0.5 * (blocked / AO_RAYS));
    if (ao < aoMin) aoMin = ao;
    aoSum += ao;
    col.setXYZ(i, col.getX(i) * ao, col.getY(i) * ao, col.getZ(i) * ao);
  }
  col.needsUpdate = true;
  return { vertices: pos.count, aoMin, aoAvg: aoSum / Math.max(1, pos.count) };
}

export function batchStaticWorld(scene, opts = {}) {
  const { dynamicRoots = new Set(), dynamicMeshes = new Set(), dynamicMaterials = new Set(), groundY = 0 } = opts;
  scene.updateMatrixWorld(true);

  // ---------------------------------------------------------------- Collect
  const candidates = [];
  const visit = (obj) => {
    if (dynamicRoots.has(obj) || dynamicMeshes.has(obj)) return;
    if (obj.isMesh) {
      if (dynamicMaterials.has(obj.material)) return;
      const kind = obj.children.length === 0 ? classify(obj) : null;
      if (kind) {
        const g = obj.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        _box.copy(g.boundingBox).applyMatrix4(obj.matrixWorld);
        const diag = _box.getSize(_v).length();
        // UVs outside 0..1 would break the trim-cell / atlas remap: leave those meshes alone.
        if (diag <= 80 && uvInUnitRange(g)) {
          candidates.push({ mesh: obj, kind: kind.kind, mat: obj.material, box: _box.clone() });
          return;
        }
      }
      return;
    }
    for (const c of obj.children.slice()) visit(c);
  };
  for (const c of scene.children.slice()) visit(c);

  const empty = {
    sourceMeshes: 0, batches: 0,
    trimSheet: null, signAtlas: null, bake: { vertices: 0, aoMin: 1, aoAvg: 1, occluders: 0 },
    bytes: { before: 0, after: 0 },
    occluder: new SoftwareOccluder(), occludees: [],
  };
  if (!candidates.length) return empty;

  // ---------------------------------------------------------------- Sign atlas
  const signEntries = [];
  const signByMat = new Map();
  for (const c of candidates) {
    if (c.kind !== 'sign') continue;
    if (!signByMat.has(c.mat)) {
      const e = { key: signByMat.size, canvas: c.mat.map.image };
      signByMat.set(c.mat, e);
      signEntries.push(e);
    }
  }
  let signAtlas = null;
  if (signEntries.length) {
    signAtlas = packSignAtlas(signEntries);
    // The atlas only fails for pathological canvas sets; then those signs are left as they are.
    if (!signAtlas) {
      for (let i = candidates.length - 1; i >= 0; i--) if (candidates[i].kind === 'sign') candidates.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- Trim sheet
  const trim = createTrimSheet();

  // ---------------------------------------------------------------- Occluder proxies
  const occluderBoxes = [];
  for (const c of candidates) {
    if (c.kind === 'sign' || c.kind === 'neon') continue;
    const size = c.box.getSize(new THREE.Vector3());
    if (size.y >= 9) occluderBoxes.push(c.box.clone());
  }
  scene.traverse((o) => {
    if (!o.isInstancedMesh || !o.count) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const gb = o.geometry.boundingBox;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, _mat4);
      // Skip instances that are ridiculously far away from being occluders.
      _box2.copy(gb).applyMatrix4(_mat4);
      const size = _box2.getSize(_v);
      if (size.y >= 10 && size.x * size.z >= 20) occluderBoxes.push(_box2.clone());
    }
  });
  occluderBoxes.sort((a, b) => {
    const sa = a.getSize(_v).lengthSq();
    const sb = b.getSize(_v).lengthSq();
    return sb - sa;
  });
  const occluders = occluderBoxes.slice(0, 300);
  const aoGrid = buildAoGrid(occluders);
  const occluder = new SoftwareOccluder(64, 36).setOccluders(occluders);

  // ---------------------------------------------------------------- Build batches
  const buckets = new Map(); // key -> { kind, list, castShadow, receiveShadow }
  const removed = [];
  const addEntry = (key, kind, entry, src) => {
    let b = buckets.get(key);
    if (!b) { b = { kind, list: [], castShadow: false, receiveShadow: false }; buckets.set(key, b); }
    b.list.push(entry);
    if (src.mesh.castShadow) b.castShadow = true;
    if (src.mesh.receiveShadow) b.receiveShadow = true;
  };
  const cellOf = (box) => {
    const cx = Math.floor((box.min.x + box.max.x) * 0.5 / BATCH_CELL);
    const cz = Math.floor((box.min.z + box.max.z) * 0.5 / BATCH_CELL);
    return `${cx}:${cz}`;
  };

  for (const c of candidates) {
    const g = c.mesh.geometry.clone();
    g.applyMatrix4(c.mesh.matrixWorld);
    const bucketKind = c.kind;
    let color = null;
    if (bucketKind === 'sign') {
      const e = signByMat.get(c.mat);
      remapUVToRect(g, signAtlas.rects.get(e.key));
    } else {
      const cellIdx = propToCell(bucketKind);
      remapUVToRect(g, trimCellRect(cellIdx));
      const gain = trim.gains[cellIdx];
      const scale = (bucketKind === 'neon' ? 1 / HDR_SCALE : 1) * gain;
      color = [
        Math.min(1, c.mat.color.r * scale),
        Math.min(1, c.mat.color.g * scale),
        Math.min(1, c.mat.color.b * scale),
      ];
    }
    addEntry(`${bucketKind}:${cellOf(c.box)}`, bucketKind, { geometry: g, color }, c);
    removed.push(c.mesh);
  }

  // Shared batch materials (one program each for every chunk of that bucket).
  const envInt = scene.environment ? 0.75 : 0;
  const materials = {
    steel: new THREE.MeshStandardMaterial({ name: 'trim-steel', map: trim.texture, vertexColors: true, metalness: 0.6, roughness: 0.5, envMapIntensity: envInt }),
    paint: new THREE.MeshStandardMaterial({ name: 'trim-paint', map: trim.texture, vertexColors: true, metalness: 0.22, roughness: 0.72, envMapIntensity: envInt * 0.7 }),
    neon: new THREE.MeshBasicMaterial({ name: 'trim-neon', map: trim.texture, vertexColors: true, color: new THREE.Color().setScalar(HDR_SCALE), side: THREE.DoubleSide }),
    sign: new THREE.MeshBasicMaterial({ name: 'sign-atlas', map: signAtlas ? signAtlas.texture : null, side: THREE.DoubleSide }),
  };

  const batchGroup = new THREE.Group();
  batchGroup.name = 'static-batches';
  let bytesBefore = 0;
  let bytesAfter = 0;
  const bake = { vertices: 0, aoMin: 1, aoSum: 0, occluders: occluders.length };
  const occludees = [];
  let batchCount = 0;
  for (const [key, b] of buckets) {
    const merged = mergeEntries(b.list);
    for (const e of b.list) e.geometry.dispose();
    if (b.kind === 'steel' || b.kind === 'paint') {
      const r = bakeVertexAO(merged, aoGrid, groundY);
      bake.vertices += r.vertices;
      bake.aoMin = Math.min(bake.aoMin, r.aoMin);
      bake.aoSum += r.aoAvg * r.vertices;
    }
    bytesBefore += geometryBytes(merged);
    quantizeGeometry(merged);
    bytesAfter += geometryBytes(merged);
    const mesh = new THREE.Mesh(merged, materials[b.kind]);
    mesh.name = `batch-${key}`;
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.matrixAutoUpdate = false;
    batchGroup.add(mesh);
    batchCount++;
    const sphere = merged.boundingSphere;
    if (sphere) occludees.push({ mesh, center: sphere.center.clone(), radius: sphere.radius });
  }
  scene.add(batchGroup);

  // ---------------------------------------------------------------- Remove originals
  const touchedParents = new Set();
  for (const mesh of removed) {
    const parent = mesh.parent;
    if (parent) { touchedParents.add(parent); parent.remove(mesh); }
  }
  // Prune groups that became empty (gantries, cranes, pit bays, ships, towers...).
  for (const start of touchedParents) {
    let node = start;
    while (node && node !== scene && node.isGroup && node.children.length === 0 && !dynamicRoots.has(node)) {
      const parent = node.parent;
      if (parent) parent.remove(node);
      node = parent;
    }
  }

  // Dispose original GPU buffers only when nothing still references them.
  const usedGeos = new Set();
  const usedMats = new Set();
  scene.traverse((o) => {
    if (o.isMesh || o.isPoints || o.isLine) {
      if (o.geometry) usedGeos.add(o.geometry);
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && usedMats.add(m));
    }
  });
  const deadMats = new Set();
  const deadGeos = new Set();
  for (const c of candidates) {
    if (!usedGeos.has(c.mesh.geometry)) deadGeos.add(c.mesh.geometry);
    if (!usedMats.has(c.mat)) deadMats.add(c.mat);
  }
  for (const m of deadMats) {
    const maps = [m.map, m.emissiveMap, m.alphaMap, m.normalMap, m.roughnessMap, m.metalnessMap];
    for (const t of maps) if (t && !(t.userData && t.userData.shared)) t.dispose();
    m.dispose();
  }
  for (const g of deadGeos) g.dispose();

  return {
    sourceMeshes: candidates.length,
    batches: batchCount,
    trimSheet: { size: trim.texture.image.width, grid: trim.grid },
    signAtlas: signAtlas ? { count: signAtlas.count, size: signAtlas.width } : null,
    bake: { vertices: bake.vertices, aoMin: bake.aoMin, aoAvg: bake.vertices ? bake.aoSum / bake.vertices : 1, occluders: bake.occluders },
    bytes: { before: bytesBefore, after: bytesAfter },
    occluder,
    occludees,
    batchGroup,
  };
}
