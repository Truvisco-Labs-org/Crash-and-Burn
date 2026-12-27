// Planar reflection renderer: renders the scene mirrored across a plane into a
// half-float target, with an oblique near plane so geometry below the mirror is
// clipped. Materials sample the result through the shared uniforms object.

import * as THREE from 'three';

const _normal = new THREE.Vector3();
const _point = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _view = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _target = new THREE.Vector3();
const _rot = new THREE.Matrix4();
const _plane = new THREE.Plane();
const _clip = new THREE.Vector4();
const _q = new THREE.Vector4();

export class PlanarReflection {
  constructor(renderer, { width = 1024, height = 512, clipBias = 0.003 } = {}) {
    this.renderer = renderer;
    this.clipBias = clipBias;
    this.target = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      // Mipmaps let grazing-angle reflections filter cleanly instead of sparkling.
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      depthBuffer: true,
    });
    this.target.texture.name = 'PlanarReflection';
    this.texture = this.target.texture;
    this.textureMatrix = new THREE.Matrix4();
    this.camera = new THREE.PerspectiveCamera();
    this.uniforms = {
      tReflection: { value: this.texture },
      uReflectionMatrix: { value: this.textureMatrix },
      uReflectionTime: { value: 0 },
      // 1 = mirror pass is running (high quality), 0 = shader term is switched off (performance).
      uReflectionOn: { value: 1 },
    };
  }

  setSize(width, height) {
    this.target.setSize(Math.max(64, Math.round(width)), Math.max(64, Math.round(height)));
  }

  // planePoint/planeNormal describe the mirror plane in world space.
  render(planePoint, planeNormal, scene, camera, hidden = []) {
    camera.updateMatrixWorld();
    const normal = _normal.copy(planeNormal).normalize();
    const point = _point.copy(planePoint);
    const camPos = _camPos.setFromMatrixPosition(camera.matrixWorld);

    // Mirror the camera position, look target and up vector across the plane.
    const view = _view.subVectors(point, camPos).reflect(normal).negate().add(point);
    _rot.extractRotation(camera.matrixWorld);
    const lookAt = _lookAt.set(0, 0, -1).applyMatrix4(_rot).add(camPos);
    const target = _target.subVectors(point, lookAt).reflect(normal).negate().add(point);
    const cam = this.camera;
    cam.position.copy(view);
    cam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(normal);
    cam.lookAt(target);
    cam.near = camera.near;
    cam.far = camera.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    // Mirror the horizontal lens offset used by horizontal lens shift.
    cam.projectionMatrix.elements[8] *= -1;
    cam.projectionMatrix.elements[12] *= -1;

    // Projection texture matrix: bias * projection * view.
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0,
    );
    this.textureMatrix.multiply(cam.projectionMatrix);
    this.textureMatrix.multiply(cam.matrixWorldInverse);

    // Oblique near plane (Lengyel) so nothing below the mirror leaks in.
    _plane.setFromNormalAndCoplanarPoint(normal, point);
    _plane.applyMatrix4(cam.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pm = cam.projectionMatrix;
    _q.x = (Math.sign(_clip.x) + pm.elements[8]) / pm.elements[0];
    _q.y = (Math.sign(_clip.y) + pm.elements[9]) / pm.elements[5];
    _q.z = -1.0;
    _q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    _clip.multiplyScalar(2.0 / _clip.dot(_q));
    pm.elements[2] = _clip.x;
    pm.elements[6] = _clip.y;
    pm.elements[10] = _clip.z + 1.0 - this.clipBias;
    pm.elements[14] = _clip.w;
    cam.projectionMatrixInverse.copy(pm).invert();

    const r = this.renderer;
    const prevRT = r.getRenderTarget();
    const prevXr = r.xr.enabled;
    const prevShadowAuto = r.shadowMap.autoUpdate;
    const prevAutoClear = r.autoClear;
    const vis = hidden.map((o) => [o, o.visible]);
    for (const o of hidden) o.visible = false;
    try {
      r.xr.enabled = false;
      r.shadowMap.autoUpdate = false;
      r.autoClear = true;
      r.setRenderTarget(this.target);
      r.state.buffers.depth.setMask(true);
      r.clear();
      r.render(scene, cam);
    } finally {
      for (const [o, v] of vis) o.visible = v;
      r.xr.enabled = prevXr;
      r.shadowMap.autoUpdate = prevShadowAuto;
      r.autoClear = prevAutoClear;
      r.setRenderTarget(prevRT);
    }
  }

  dispose() {
    this.target.dispose();
  }
}
