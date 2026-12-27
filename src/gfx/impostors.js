// Billboard impostors for distant rivals.
// At race start each car's low-detail proxy is rendered once into a tile of a
// shared atlas (rear three-quarter view, matching what the chase camera sees
// of cars ahead). Past the far LOD distance a rival's model collapses to one
// camera-facing quad that samples its tile, so a whole grid of distant cars
// costs a handful of triangles and one material.

import * as THREE from 'three';

const TILE_W = 256;
const TILE_H = 128;

export function bakeCarImpostorAtlas(renderer, { cars, envMap = null, cols = 4 } = {}) {
  if (!renderer || !cars || !cars.length) return null;
  const rendered = cars.filter((c) => c && c.low);
  if (!rendered.length) return null;
  const rows = Math.ceil(rendered.length / cols);
  const width = TILE_W * cols;
  const height = TILE_H * rows;
  const rt = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, stencilBuffer: false });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.generateMipmaps = true;
  rt.texture.userData.shared = true;

  const scene = new THREE.Scene();
  if (envMap) {
    scene.environment = envMap;
    scene.environmentIntensity = 0.8;
  }
  scene.add(new THREE.HemisphereLight('#bcd0ff', '#2a1c26', 1.0));
  const sun = new THREE.DirectionalLight('#ffe2c4', 2.4);
  sun.position.set(-5, 8, -4);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(26, TILE_W / TILE_H, 0.1, 60);
  cam.position.set(3.3, 2.05, -6.4);
  cam.lookAt(0, 0.82, 0.15);
  cam.updateMatrixWorld();

  const prevRT = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevScissorTest = renderer.getScissorTest();
  const prevScissor = renderer.getScissor(new THREE.Vector4());
  const prevViewport = renderer.getViewport(new THREE.Vector4());

  renderer.setRenderTarget(rt);
  renderer.setScissorTest(true);
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, true, true);

  const tiles = new Map();
  rendered.forEach((c, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols); // row 0 is the bottom row of the atlas
    const px = col * TILE_W;
    const py = row * TILE_H;
    renderer.setViewport(px, py, TILE_W, TILE_H);
    renderer.setScissor(px, py, TILE_W, TILE_H);
    const low = c.low;
    const parent = low.parent;
    const wasVisible = low.visible;
    low.position.set(0, 0, 0);
    low.rotation.set(0, 0, 0);
    low.visible = true;
    scene.add(low);
    renderer.clearDepth();
    renderer.render(scene, cam);
    if (parent) parent.add(low);
    low.visible = wasVisible;
    tiles.set(c.driver.id, {
      u0: col / cols, v0: row / rows, u1: (col + 1) / cols, v1: (row + 1) / rows,
    });
  });

  renderer.setRenderTarget(prevRT || null);
  renderer.setScissorTest(prevScissorTest);
  renderer.setScissor(prevScissor.x, prevScissor.y, prevScissor.z, prevScissor.w);
  renderer.setViewport(prevViewport.x, prevViewport.y, prevViewport.z, prevViewport.w);
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.autoClear = prevAutoClear;

  const material = new THREE.MeshBasicMaterial({
    name: 'car-impostor', map: rt.texture, transparent: true, alphaTest: 0.2, fog: true,
    side: THREE.DoubleSide, toneMapped: false, depthWrite: true,
  });
  material.userData.shared = true;
  return {
    rt, material, tiles, width, height,
    dispose() {
      material.dispose();
      rt.dispose();
    },
  };
}

// Add the billboard quad to a car model, UV-mapped onto its atlas tile.
export function attachCarImpostor(model, atlas) {
  if (!model || !model.group || !atlas) return null;
  const rect = atlas.tiles.get(model.driver?.id);
  if (!rect) return null;
  const geo = new THREE.PlaneGeometry(3.8, 1.9);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, rect.u0 + uv.getX(i) * (rect.u1 - rect.u0), rect.v0 + uv.getY(i) * (rect.v1 - rect.v0));
  }
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, atlas.material);
  mesh.name = 'car-impostor';
  mesh.position.set(0, 0.97, -0.15);
  mesh.visible = false;
  mesh.renderOrder = 1;
  model.group.add(mesh);
  model.impostor = mesh;
  return mesh;
}
