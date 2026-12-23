// Neon garage / synthwave showroom used behind the title, driver select,
// circuit select, briefing and shop screens. The hero car rotates on a lit turntable.

import * as THREE from 'three';
import { createCarModel } from './carModel.js';
import { makeCanvasTexture, mulberry32 } from './worldArt.js';

function makeSunTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Outer glow halo.
    const halo = ctx.createRadialGradient(w / 2, h / 2, 70, w / 2, h / 2, 250);
    halo.addColorStop(0, 'rgba(255,120,80,0.5)');
    halo.addColorStop(0.45, 'rgba(255,60,140,0.18)');
    halo.addColorStop(1, 'rgba(255,60,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    // Sun disc.
    const g = ctx.createLinearGradient(0, 68, 0, 444);
    g.addColorStop(0, '#ffe27a');
    g.addColorStop(0.35, '#ff9a3c');
    g.addColorStop(0.68, '#ff3d6e');
    g.addColorStop(1, '#b3128a');
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 188, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Horizontal slice gaps in the lower half.
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      const y = 300 + i * 22;
      ctx.fillRect(0, y, w, 5 + i * 1.8);
    }
    // Subtle scanlines.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 2);
    ctx.restore();
    // Bright rim.
    ctx.strokeStyle = 'rgba(255,230,170,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 187, 0, Math.PI * 2);
    ctx.stroke();
  }, { clampS: true, clampT: true });
}

function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach((m) => {
        for (const k of ['map', 'emissiveMap', 'alphaMap']) {
          if (m[k] && m[k].isTexture) m[k].dispose();
        }
        m.dispose();
      });
    }
  });
}

export class Showroom {
  constructor(envMap) {
    this.envMap = envMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#04040b');
    this.scene.fog = new THREE.FogExp2('#06050f', 0.016);
    this.scene.environment = envMap;
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 120);
    this.layout = 'title';
    this.car = null;
    this.driver = null;
    this.time = 0;
    this.accent = new THREE.Color('#26e3ff');
    this.accent2 = new THREE.Color('#ff7a2a');

    this.accentMats = [];
    this.accent2Mats = [];

    this.buildStage();
    this.buildLights();
    this.setLayout('title');
  }

  buildStage() {
    const scene = this.scene;

    // Floor with a glowing synth grid.
    const gridTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#06050e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(70,205,255,0.5)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,70,180,0.36)';
      ctx.lineWidth = 5;
      for (let i = 0; i <= w; i += 256) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      }
    }, { repeat: [14, 14] });
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.42, metalness: 0.55, envMapIntensity: 0.5, color: '#6a7088' }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    scene.add(floor);

    // Backdrop sun sprite.
    const sunMat = new THREE.SpriteMaterial({ map: makeSunTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const sun = new THREE.Sprite(sunMat);
    sun.position.set(-8.2, 4.3, -13);
    sun.scale.set(13.0, 13.0, 1);
    sun.renderOrder = -5;
    scene.add(sun);
    this.sun = sun;

    // Turntable.
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#0e1018', roughness: 0.3, metalness: 0.85, envMapIntensity: 1.1 });
    const topMetal = new THREE.MeshStandardMaterial({ color: '#151823', roughness: 0.24, metalness: 0.9, envMapIntensity: 1.2 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.9, 0.3, 64), darkMetal);
    base.position.y = -0.15;
    scene.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(4.25, 4.3, 0.08, 64), topMetal);
    top.position.y = -0.02;
    scene.add(top);

    // Neon rings.
    const ringMatA = new THREE.MeshBasicMaterial({ color: new THREE.Color('#26e3ff').multiplyScalar(2.2) });
    const ringMatB = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(1.9), transparent: true, opacity: 0.85 });
    const ringMatC = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3d9a').multiplyScalar(1.4), transparent: true, opacity: 0.55 });
    this.accentMats.push(ringMatA);
    this.accent2Mats.push(ringMatB);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(4.44, 0.055, 10, 120), ringMatA);
    ringA.rotation.x = Math.PI / 2;
    ringA.position.y = 0.04;
    scene.add(ringA);
    this.ringA = ringA;
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.025, 8, 120), ringMatB);
    ringB.rotation.x = Math.PI / 2;
    ringB.position.y = 0.04;
    scene.add(ringB);
    this.ringB = ringB;
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(6.7, 0.035, 8, 120), ringMatC);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.012;
    scene.add(outerRing);

    // Radial tick marks around the platform.
    const tickGeo = new THREE.BoxGeometry(0.055, 0.02, 0.42);
    const tickMarks = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      tickMarks.push({ pos: [Math.cos(a) * 4.62, 0.035, Math.sin(a) * 4.62], rot: [0, -a, 0], scale: [1, 1, i % 4 === 0 ? 1.3 : 0.8] });
    }
    const ticks = new THREE.InstancedMesh(tickGeo, ringMatB, tickMarks.length);
    const dummy = new THREE.Object3D();
    tickMarks.forEach((t, i) => {
      dummy.position.set(...t.pos); dummy.rotation.set(...t.rot); dummy.scale.set(...t.scale); dummy.updateMatrix(); ticks.setMatrixAt(i, dummy.matrix);
    });
    ticks.instanceMatrix.needsUpdate = true;
    scene.add(ticks);

    // Stage pillars / light bars in the distance.
    const barMatCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2ae7ff').multiplyScalar(1.6) });
    const barMatPink = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3d9a').multiplyScalar(1.6) });
    const barMatWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb03a').multiplyScalar(1.5) });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#0a0c14', roughness: 0.4, metalness: 0.7, envMapIntensity: 0.6 });
    const bars = [
      [-14.5, 4.5, -17.5, 0.32, 9.0, 0.32, barMatCyan],
      [-12.6, 3.6, -18.5, 0.18, 7.2, 0.18, barMatPink],
      [12.5, 4.2, -19.5, 0.28, 8.4, 0.28, barMatPink],
      [14.4, 3.5, -18.0, 0.16, 7.0, 0.16, barMatCyan],
      [-18.5, 5.0, -21.5, 0.5, 10, 0.5, barMatWarm],
      [17.5, 4.8, -22.0, 0.42, 9.6, 0.42, barMatCyan],
    ];
    for (const [x, y, z, sx, sy, sz, mat] of bars) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, sy + 2, 0.75), pillarMat);
      pillar.position.set(x, y - 1.0, z);
      scene.add(pillar);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      bar.position.set(x, y, z + 0.8);
      scene.add(bar);
    }
    // Horizontal distant strips.
    for (let i = 0; i < 5; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(26 - i * 3.5, 0.08, 0.1), i % 2 ? barMatPink : barMatCyan);
      strip.position.set(-4 + i * 0.6, 6.8 + i * 0.75, -16 - i * 1.2);
      strip.material = strip.material.clone();
      strip.material.opacity = 0.6;
      strip.material.transparent = true;
      scene.add(strip);
    }

    // Floating dust motes.
    const rand = mulberry32(5150);
    const count = 220;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 24;
      pos[i * 3 + 1] = 0.4 + rand() * 8;
      pos[i * 3 + 2] = -10 + rand() * 14;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = makeCanvasTexture(32, 32, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, { clampS: true, clampT: true });
    this.dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dot, color: '#ffd9c0', size: 0.085, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.dust.position.set(0, 0, 0);
    scene.add(this.dust);

    // Back haze glow plane behind the car.
    const hazeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3d8b'), transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(34, 16), hazeMat);
    haze.position.set(-4, 3.2, -14.5);
    scene.add(haze);
  }

  buildLights() {
    const scene = this.scene;
    this.hemi = new THREE.HemisphereLight('#b8c7ff', '#1a0f20', 0.4);
    scene.add(this.hemi);

    this.keyLight = new THREE.SpotLight('#26e3ff', 95, 40, 0.62, 0.55, 1.4);
    this.keyLight.position.set(5.5, 7.0, 6.0);
    this.keyLight.target.position.set(0, 0.9, 0);
    scene.add(this.keyLight, this.keyLight.target);

    this.rimLight = new THREE.SpotLight('#ff7a2a', 75, 40, 0.7, 0.6, 1.4);
    this.rimLight.position.set(-6.0, 4.8, -4.5);
    this.rimLight.target.position.set(0, 1.0, 0);
    scene.add(this.rimLight, this.rimLight.target);

    this.topLight = new THREE.SpotLight('#fff2e0', 68, 40, 0.55, 0.7, 1.5);
    this.topLight.position.set(-1.5, 8.5, 2.5);
    this.topLight.target.position.set(0, 0.8, 0);
    scene.add(this.topLight, this.topLight.target);

    this.fillLight = new THREE.PointLight('#ff4d9a', 6, 20, 2);
    this.fillLight.position.set(3.8, 1.0, 4.2);
    scene.add(this.fillLight);
  }

  setLayout(layout) {
    this.layout = layout;
    if (layout === 'center') {
      this.camera.position.set(0.2, 2.5, 9.6);
      this.cameraTarget = new THREE.Vector3(0, 1.2, 0);
      this.camera.fov = 35;
    } else if (layout === 'side') {
      this.camera.position.set(5.2, 2.75, 9.2);
      this.cameraTarget = new THREE.Vector3(-2.25, 1.15, 0);
      this.camera.fov = 36;
    } else {
      this.camera.position.set(5.7, 2.7, 8.7);
      this.cameraTarget = new THREE.Vector3(-1.65, 1.12, 0);
      this.camera.fov = 35;
    }
    this.camBase = this.camera.position.clone();
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateProjectionMatrix();
  }

  setDriver(driver) {
    if (this.car) {
      this.scene.remove(this.car.group);
      disposeObject(this.car.group);
      this.car = null;
    }
    this.driver = driver;
    const car = createCarModel(driver, { glow: true });
    car.group.scale.setScalar(1.12);
    car.group.position.y = 0.035;
    car.group.rotation.y = 0.6;
    this.scene.add(car.group);
    this.car = car;

    const accent = new THREE.Color(driver.color);
    const accent2 = new THREE.Color(driver.color2 || driver.color);
    this.accent.copy(accent);
    this.accent2.copy(accent2);
    this.accentMats.forEach((m) => m.color.copy(accent).multiplyScalar(2.2));
    this.accent2Mats.forEach((m) => m.color.copy(accent2).multiplyScalar(1.9));
    this.keyLight.color.copy(accent).lerp(new THREE.Color('#ffffff'), 0.25);
    this.rimLight.color.copy(accent2).lerp(new THREE.Color('#ff5a2a'), 0.3);
    this.fillLight.color.copy(accent);
    this.fillLight.intensity = 6;
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time) {
    this.time = time;
    // Gentle camera float.
    this.camera.position.x = this.camBase.x + Math.sin(time * 0.22) * 0.12;
    this.camera.position.y = this.camBase.y + Math.sin(time * 0.31 + 1.0) * 0.06;
    this.camera.lookAt(this.cameraTarget);

    if (this.car) {
      // Slow turntable sway showing front three-quarter to side profile.
      this.car.group.rotation.y = 0.62 + Math.sin(time * 0.24) * 0.62;
      // Headlight / tail brightness breathes slightly.
      this.car.underglow.material.opacity = 0.34 + 0.1 * Math.sin(time * 2.1);
    }
    if (this.ringA) this.ringA.rotation.z = time * 0.08;
    if (this.ringB) this.ringB.rotation.z = -time * 0.14;
    this.sun.material.opacity = 0.56 + 0.04 * Math.sin(time * 0.8);
    this.dust.rotation.y = time * 0.012;
    this.dust.position.y = Math.sin(time * 0.2) * 0.15;
    this.fillLight.intensity = 6 + 1.5 * Math.sin(time * 2.2);
    this.rimLight.intensity = 75 + 9 * Math.sin(time * 1.4 + 0.5);
  }
}
