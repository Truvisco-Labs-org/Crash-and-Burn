// Geometry batching and mesh quantization helpers.
//   mergeEntries(entries)        merge transformed geometries into one BufferGeometry
//   quantizeGeometry(geometry)   Int8 normals, Uint16 UVs and Uint8 vertex colours
//   mergeRigidParts(root)        collapse a rigid sub-tree into one mesh per material
// Positions stay Float32 so every built-in shader (colour, depth/shadow, reflection
// and post passes) keeps working without a de-quantise shader patch.

import * as THREE from 'three';

const _normalMatrix = new THREE.Matrix3();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();

// entries: [{ geometry, matrix?, color?: [r, g, b] }]
// Every entry needs position and normal; uv and colour are optional and default to 0.
// The result is indexed with position, normal, uv and (when any colour is given)
// a float colour attribute.
export function mergeEntries(entries) {
  let vertexCount = 0;
  let indexCount = 0;
  let hasColor = false;
  for (const e of entries) {
    const g = e.geometry;
    const pos = g.attributes.position;
    if (!pos) continue;
    vertexCount += pos.count;
    indexCount += g.index ? g.index.count : pos.count;
    if (e.color) hasColor = true;
  }
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const colors = hasColor ? new Float32Array(vertexCount * 3) : null;
  const IndexArray = vertexCount > 65535 ? Uint32Array : Uint16Array;
  const indices = new IndexArray(indexCount);
  let vBase = 0;
  let iBase = 0;
  for (const e of entries) {
    const g = e.geometry;
    const pos = g.attributes.position;
    if (!pos) continue;
    const nor = g.attributes.normal;
    const uv = g.attributes.uv;
    const m = e.matrix || null;
    if (m) _normalMatrix.getNormalMatrix(m);
    const cr = e.color ? e.color[0] : 0;
    const cg = e.color ? e.color[1] : 0;
    const cb = e.color ? e.color[2] : 0;
    for (let i = 0; i < pos.count; i++) {
      const o = (vBase + i) * 3;
      _p.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (m) _p.applyMatrix4(m);
      positions[o] = _p.x; positions[o + 1] = _p.y; positions[o + 2] = _p.z;
      if (nor) _n.set(nor.getX(i), nor.getY(i), nor.getZ(i)); else _n.set(0, 1, 0);
      if (m) _n.applyMatrix3(_normalMatrix);
      const len = _n.length() || 1;
      normals[o] = _n.x / len; normals[o + 1] = _n.y / len; normals[o + 2] = _n.z / len;
      const u = (vBase + i) * 2;
      uvs[u] = uv ? uv.getX(i) : 0;
      uvs[u + 1] = uv ? uv.getY(i) : 0;
      if (colors) { colors[o] = cr; colors[o + 1] = cg; colors[o + 2] = cb; }
    }
    const idx = g.index;
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices[iBase + i] = idx.getX(i) + vBase;
      iBase += idx.count;
    } else {
      for (let i = 0; i < pos.count; i++) indices[iBase + i] = vBase + i;
      iBase += pos.count;
    }
    vBase += pos.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// Quantize a merged geometry in place. Normals become normalised Int8, UVs
// become normalised Uint16 (only when every UV stays inside 0..1) and vertex
// colours become normalised Uint8 (only when every channel stays inside 0..1).
// Returns the attribute bytes before and after so callers can report savings.
export function quantizeGeometry(geo) {
  let before = 0;
  let after = 0;
  const bytes = (attr) => attr.array.BYTES_PER_ELEMENT * attr.itemSize;
  const pos = geo.attributes.position;
  before += bytes(pos); after += bytes(pos);

  const nor = geo.attributes.normal;
  if (nor && nor.array instanceof Float32Array) {
    const q = new Int8Array(nor.count * 3);
    const a = nor.array;
    for (let i = 0; i < q.length; i++) q[i] = Math.max(-127, Math.min(127, Math.round(a[i] * 127)));
    geo.setAttribute('normal', new THREE.BufferAttribute(q, 3, true));
    before += 12; after += 3;
  }
  const uv = geo.attributes.uv;
  if (uv && uv.array instanceof Float32Array) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < uv.array.length; i++) { if (uv.array[i] < lo) lo = uv.array[i]; if (uv.array[i] > hi) hi = uv.array[i]; }
    if (lo >= -1e-4 && hi <= 1 + 1e-4) {
      const q = new Uint16Array(uv.count * 2);
      const a = uv.array;
      for (let i = 0; i < q.length; i++) q[i] = Math.round(Math.max(0, Math.min(1, a[i])) * 65535);
      geo.setAttribute('uv', new THREE.BufferAttribute(q, 2, true));
      before += 8; after += 4;
    }
  }
  const col = geo.attributes.color;
  if (col && col.array instanceof Float32Array) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < col.array.length; i++) { if (col.array[i] < lo) lo = col.array[i]; if (col.array[i] > hi) hi = col.array[i]; }
    if (lo >= -1e-4 && hi <= 1 + 1e-4) {
      const q = new Uint8Array(col.count * 3);
      const a = col.array;
      for (let i = 0; i < q.length; i++) q[i] = Math.round(Math.max(0, Math.min(1, a[i])) * 255);
      geo.setAttribute('color', new THREE.BufferAttribute(q, 3, true));
      before += 12; after += 3;
    }
  }
  const idx = geo.index;
  if (idx && idx.array instanceof Uint32Array && pos.count <= 65535) {
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(idx.array), 1));
  }
  return { before, after };
}

// Merge every rigid descendant mesh of `root` that shares a single, opaque
// material into one mesh per material. Used to compile the static body and each
// wheel of a vehicle: the visual result is the same, with far fewer draw calls.
export function mergeRigidParts(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const meshes = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (Array.isArray(o.material)) return;
    const m = o.material;
    if (!m || m.transparent || m.blending !== THREE.NormalBlending || m.depthWrite === false) return;
    const g = o.geometry;
    if (!g || !g.attributes.position || !g.attributes.normal) return;
    meshes.push(o);
  });
  if (meshes.length < 2) return { before: meshes.length, after: meshes.length };
  const mergedSet = new Set(meshes);
  // Geometries still used by meshes that stay untouched keep their GPU buffers.
  const keptGeos = new Set();
  root.traverse((o) => {
    if (o.isMesh && !mergedSet.has(o)) keptGeos.add(o.geometry);
  });
  const groups = new Map();
  for (const o of meshes) {
    const m = o.material;
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push(o);
  }
  const rel = new THREE.Matrix4();
  const oldGeos = new Set();
  const mats = [];
  for (const [mat, list] of groups) {
    if (list.length < 2) continue;
    const entries = list.map((o) => {
      rel.multiplyMatrices(inv, o.matrixWorld);
      return { geometry: o.geometry, matrix: rel.clone() };
    });
    const merged = mergeEntries(entries);
    quantizeGeometry(merged);
    const mesh = new THREE.Mesh(merged, mat);
    const anyCast = list.some((o) => o.castShadow);
    const anyReceive = list.some((o) => o.receiveShadow);
    mesh.castShadow = anyCast;
    mesh.receiveShadow = anyReceive;
    mesh.renderOrder = list[0].renderOrder || 0;
    mats.push(mesh);
    for (const o of list) {
      if (!keptGeos.has(o.geometry)) oldGeos.add(o.geometry);
      o.parent.remove(o);
    }
  }
  for (const mesh of mats) root.add(mesh);
  for (const g of oldGeos) g.dispose();
  // Drop helper groups that lost all of their children (for example the shield's wiper holder).
  const prune = (o) => {
    for (let i = o.children.length - 1; i >= 0; i--) {
      const c = o.children[i];
      prune(c);
      if ((c.isGroup || c.type === 'Object3D') && c.children.length === 0 && !mergedSet.has(c)) o.remove(c);
    }
  };
  prune(root);
  return { before: meshes.length, after: root.getObjectsByProperty('isMesh', true).length };
}
