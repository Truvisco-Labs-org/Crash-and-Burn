// Software occlusion culling.
// WebGL2 exposes no occlusion queries, so the occluder proxies (large static
// AABBs: buildings, mesas, containers, ships, towers) are rasterised on the CPU
// into a tiny view-space depth grid once per frame. A batch chunk whose bounding
// sphere sits completely behind the grid cells it covers is skipped for that frame.
// The test is conservative: a tile is only marked as covered when all four of its
// corners lie inside the projected convex hull of the proxy's eight corners, and
// the proxy contributes its farthest corner depth. A proxy that crosses the near
// plane is skipped. An occluded chunk is therefore always hidden.

import * as THREE from 'three';

const _view = new THREE.Vector3();
const _clip = new THREE.Vector4();
const _pv = new THREE.Matrix4();

function cross2(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

// Andrew's monotone chain. Returns the hull in counter-clockwise order.
function convexHull(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross2(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross2(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

// True when the tile [x0,x1] x [y0,y1] lies completely inside a CCW convex hull.
function tileInsideHull(hull, x0, y0, x1, y1) {
  const n = hull.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % n];
    if (cross2(a, b, [x0, y0]) < -1e-6) return false;
    if (cross2(a, b, [x1, y0]) < -1e-6) return false;
    if (cross2(a, b, [x1, y1]) < -1e-6) return false;
    if (cross2(a, b, [x0, y1]) < -1e-6) return false;
  }
  return true;
}

export class SoftwareOccluder {
  constructor(width = 64, height = 36) {
    this.w = width;
    this.h = height;
    this.depth = new Float32Array(width * height);
    this.occluderBoxes = [];
    this.stats = { tested: 0, occluded: 0, occluders: 0, active: false };
  }

  // boxes: array of THREE.Box3 (world space).
  setOccluders(boxes) {
    this.occluderBoxes = boxes;
    this.stats.occluders = boxes.length;
    return this;
  }

  update(camera, occludees) {
    const { w: W, h: H, depth } = this;
    const stats = this.stats;
    stats.tested = 0;
    stats.occluded = 0;
    stats.active = false;
    if (!occludees || !occludees.length) return stats;
    camera.updateMatrixWorld();
    _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const p0 = camera.projectionMatrix.elements[0];
    const p5 = camera.projectionMatrix.elements[5];
    if (!(p0 > 0) || !(p5 > 0)) return stats;
    depth.fill(Infinity);

    // 1) Rasterise occluder proxies: mark every tile that lies completely inside
    //    the projected convex hull of the proxy with the proxy's farthest depth.
    for (const box of this.occluderBoxes) {
      const pts = [];
      let dFar = 0;
      let ok = true;
      for (let c = 0; c < 8; c++) {
        _view.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
        if (-_view.z <= 1.0) { ok = false; break; } // crosses the near plane: skip (conservative)
        if (-_view.z > dFar) dFar = -_view.z;
        _clip.set(_view.x, _view.y, _view.z, 1).applyMatrix4(_pv);
        pts.push([(_clip.x / _clip.w * 0.5 + 0.5) * W, (_clip.y / _clip.w * 0.5 + 0.5) * H]);
      }
      if (!ok) continue;
      const hull = convexHull(pts);
      if (hull.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of hull) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      if (maxX < 0 || minX > W || maxY < 0 || minY > H) continue; // off screen
      const tx0 = Math.max(0, Math.floor(minX)), tx1 = Math.min(W - 1, Math.ceil(maxX) - 1);
      const ty0 = Math.max(0, Math.floor(minY)), ty1 = Math.min(H - 1, Math.ceil(maxY) - 1);
      for (let y = ty0; y <= ty1; y++) {
        const row = y * W;
        for (let x = tx0; x <= tx1; x++) {
          if (dFar >= depth[row + x]) continue;
          if (tileInsideHull(hull, x, y, x + 1, y + 1)) depth[row + x] = dFar;
        }
      }
    }

    // 2) Test occludee bounding spheres against the grid.
    for (const o of occludees) {
      const mesh = o.mesh;
      const c = o.center;
      _view.copy(c).applyMatrix4(camera.matrixWorldInverse);
      const vd = -_view.z;
      const r = o.radius;
      let occluded = false;
      // Near or huge on screen: always visible.
      if (vd - r > 42 && r / vd < 0.42) {
        _clip.set(_view.x, _view.y, _view.z, 1).applyMatrix4(_pv);
        const cx = (_clip.x / _clip.w * 0.5 + 0.5) * W;
        const cy = (_clip.y / _clip.w * 0.5 + 0.5) * H;
        const rx = (r * p0 / vd) * 0.5 * W;
        const ry = (r * p5 / vd) * 0.5 * H;
        const tx0 = Math.floor(cx - rx), tx1 = Math.floor(cx + rx);
        const ty0 = Math.floor(cy - ry), ty1 = Math.floor(cy + ry);
        if (tx0 >= 0 && ty0 >= 0 && tx1 < W && ty1 < H) {
          const nearDepth = vd - r;
          occluded = true;
          for (let y = ty0; y <= ty1 && occluded; y++) {
            const row = y * W;
            for (let x = tx0; x <= tx1; x++) {
              if (depth[row + x] > nearDepth - 2.0) { occluded = false; break; }
            }
          }
        }
        stats.tested++;
      }
      if (occluded) stats.occluded++;
      mesh.visible = !occluded;
    }
    stats.active = true;
    return stats;
  }
}
