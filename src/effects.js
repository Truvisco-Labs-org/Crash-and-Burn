// Lightweight combat VFX: GPU point particles, shockwave rings, flash lights,
// hitscan tracers, laser beams and explosion helpers.

import * as THREE from 'three';

const MAX_PARTICLES = 1500;
const MAX_TRACERS = 56;
const MAX_BEAMS = 12;
const MAX_RINGS = 16;
const MAX_FLASHES = 4;

const Y_AXIS = new THREE.Vector3(0, 1, 0);

function col(hex, mul = 1) {
  return new THREE.Color(hex).multiplyScalar(mul);
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.viewportH = 900;

    // ---------- Particles
    this.px = new Float32Array(MAX_PARTICLES);
    this.py = new Float32Array(MAX_PARTICLES);
    this.pz = new Float32Array(MAX_PARTICLES);
    this.vx = new Float32Array(MAX_PARTICLES);
    this.vy = new Float32Array(MAX_PARTICLES);
    this.vz = new Float32Array(MAX_PARTICLES);
    this.life = new Float32Array(MAX_PARTICLES);
    this.maxLife = new Float32Array(MAX_PARTICLES);
    this.size0 = new Float32Array(MAX_PARTICLES);
    this.size1 = new Float32Array(MAX_PARTICLES);
    this.grav = new Float32Array(MAX_PARTICLES);
    this.drag = new Float32Array(MAX_PARTICLES);
    this.pr = new Float32Array(MAX_PARTICLES);
    this.pg = new Float32Array(MAX_PARTICLES);
    this.pb = new Float32Array(MAX_PARTICLES);
    this.pa = new Float32Array(MAX_PARTICLES);
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos);
    geo.setAttribute('aColor', this.aCol);
    geo.setAttribute('aSize', this.aSize);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100000);
    this.pointMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 520 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec4 aColor;
        attribute float aSize;
        uniform float uScale;
        varying vec4 vColor;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uScale / max(0.6, -mv.z), 0.0, 190.0);
          gl_Position = projectionMatrix * mv;
          vColor = aColor;
        }
      `,
      fragmentShader: /* glsl */`
        varying vec4 vColor;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float a = smoothstep(0.5, 0.06, d);
          if (a * vColor.a < 0.004) discard;
          gl_FragColor = vec4(vColor.rgb, vColor.a * a);
        }
      `,
    });
    this.points = new THREE.Points(geo, this.pointMat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);

    // ---------- Tracers
    this.tracers = [];
    this.tracerCursor = 0;
    const tGeo = new THREE.BufferGeometry();
    this.tPos = new THREE.BufferAttribute(new Float32Array(MAX_TRACERS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.tCol = new THREE.BufferAttribute(new Float32Array(MAX_TRACERS * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    tGeo.setAttribute('position', this.tPos);
    tGeo.setAttribute('color', this.tCol);
    tGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100000);
    const tMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.tracerLines = new THREE.LineSegments(tGeo, tMat);
    this.tracerLines.frustumCulled = false;
    this.tracerLines.renderOrder = 9;
    scene.add(this.tracerLines);
    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracers.push({ life: 0, maxLife: 0.08, from: new THREE.Vector3(), to: new THREE.Vector3(), r: 1, g: 1, b: 1 });
    }

    // ---------- Beams (thick laser cylinders)
    this.beams = [];
    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    beamGeo.translate(0, 0.5, 0);
    for (let i = 0; i < MAX_BEAMS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 9;
      scene.add(mesh);
      this.beams.push({ mesh, mat, life: 0, maxLife: 0.15, radius: 0.12, active: false });
    }
    this.beamCursor = 0;

    // ---------- Rings
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.82, 1.0, 48);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 7;
      scene.add(mesh);
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.6, maxRadius: 8, active: false });
    }
    this.ringCursor = 0;

    // ---------- Flash lights
    this.flashes = [];
    for (let i = 0; i < MAX_FLASHES; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 60, 2);
      light.visible = false;
      scene.add(light);
      this.flashes.push({ light, life: 0, maxLife: 0.3, intensity: 0, active: false });
    }
    this.flashCursor = 0;
  }

  setViewportHeight(h) {
    this.viewportH = h;
  }

  _emit(x, y, z, vx, vy, vz, life, s0, s1, color, brightness, gravity, drag, alpha = 1) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this.size0[i] = s0; this.size1[i] = s1;
    this.grav[i] = gravity; this.drag[i] = drag;
    this.pr[i] = color.r * brightness; this.pg[i] = color.g * brightness; this.pb[i] = color.b * brightness;
    this.pa[i] = alpha;
  }

  // Generic particle burst. pos is a Vector3.
  burst(pos, opts = {}) {
    const {
      count = 20, colors = ['#ffb347', '#ff6a1f', '#fff2c8'], speed = [3, 12], size = [0.35, 0.9],
      life = [0.3, 0.8], gravity = -8, drag = 1.8, brightness = 3.2, dir = null, spread = 1, dirBias = 0,
      sizeEnd = 0.05, alpha = 1, upBias = 0.25,
    } = opts;
    const parsed = colors.map((c) => (c.isColor ? c : new THREE.Color(c)));
    const d = dir ? dir.clone().normalize() : null;
    for (let k = 0; k < count; k++) {
      let dx = (Math.random() * 2 - 1);
      let dy = (Math.random() * 2 - 1);
      let dz = (Math.random() * 2 - 1);
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;
      if (d) {
        dx = dx * spread + d.x * dirBias;
        dy = dy * spread + d.y * dirBias;
        dz = dz * spread + d.z * dirBias;
      }
      const sp = speed[0] + Math.random() * (speed[1] - speed[0]);
      const c = parsed[Math.floor(Math.random() * parsed.length)];
      const lf = life[0] + Math.random() * (life[1] - life[0]);
      const s0 = size[0] + Math.random() * (size[1] - size[0]);
      this._emit(pos.x, pos.y, pos.z, dx * sp, dy * sp + upBias * sp * 0.25, dz * sp, lf, s0, sizeEnd, c, brightness, gravity, drag, alpha);
    }
  }

  sparks(pos, dir, color = '#ffd27a', count = 10, power = 1) {
    const c = new THREE.Color(color);
    const d = dir ? dir.clone().normalize() : new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < count; k++) {
      const spread = 0.55;
      const vx = (d.x + (Math.random() - 0.5) * spread * 2) * (5 + Math.random() * 11) * power;
      const vy = (d.y + Math.random() * 0.7) * (4 + Math.random() * 10) * power;
      const vz = (d.z + (Math.random() - 0.5) * spread * 2) * (5 + Math.random() * 11) * power;
      this._emit(pos.x, pos.y, pos.z, vx, vy, vz, 0.25 + Math.random() * 0.45, 0.16 + Math.random() * 0.18, 0.03, c, 4.0, -18, 0.8, 1);
    }
  }

  muzzle(pos, dir, color, power = 1) {
    const c = new THREE.Color(color);
    const d = dir.clone().normalize();
    for (let k = 0; k < 4; k++) {
      this._emit(
        pos.x, pos.y, pos.z,
        d.x * (8 + Math.random() * 10) * power + (Math.random() - 0.5) * 3,
        d.y * 8 + Math.random() * 2,
        d.z * (8 + Math.random() * 10) * power + (Math.random() - 0.5) * 3,
        0.1 + Math.random() * 0.1, 0.28 + Math.random() * 0.2, 0.02, c, 4.0, 0, 2.0, 1,
      );
    }
  }

  explosion(pos, color = '#ff6a1f', scale = 1) {
    const baseRgb = new THREE.Color(color);
    const hot = new THREE.Color('#fff0bf');
    const fire = new THREE.Color('#ff7a22');
    const mixed = [baseRgb, fire, hot, baseRgb.clone().lerp(fire, 0.5)];
    // Fireball core.
    this.burst(pos, { count: Math.round(46 * scale), colors: mixed, speed: [4, 20 * scale], size: [0.7 * scale, 1.9 * scale], life: [0.35, 0.95], gravity: -4, drag: 2.1, brightness: 3.6, upBias: 0.5, sizeEnd: 0.1 });
    // Fast sparks.
    this.burst(pos, { count: Math.round(34 * scale), colors: ['#ffe3a0', '#ffb347', color], speed: [10, 34 * scale], size: [0.16, 0.36], life: [0.35, 0.95], gravity: -20, drag: 0.9, brightness: 4.4, upBias: 0.4, sizeEnd: 0.02 });
    // Lingering embers.
    this.burst(pos, { count: Math.round(16 * scale), colors: ['#ff9a3c', '#ff5a1f'], speed: [1.5, 7], size: [0.2, 0.5], life: [0.9, 1.8], gravity: 1.2, drag: 1.2, brightness: 3.0, upBias: 0.9, sizeEnd: 0.04 });
    this.ring(pos, color, 10.5 * scale, 0.55);
    this.ring(pos, '#ffe1a8', 6.2 * scale, 0.35);
    this.flash(pos, mixColor(color, '#ff8a3c'), 280 * scale, 0.36);
  }

  smallExplosion(pos, color = '#ff9a3c', scale = 0.55) {
    this.burst(pos, { count: Math.round(16 * scale), colors: [color, '#ffcb7a', '#fff1cf'], speed: [3, 12 * scale], size: [0.4 * scale, 1.0 * scale], life: [0.25, 0.6], gravity: -6, drag: 2.0, brightness: 3.5, upBias: 0.4, sizeEnd: 0.06 });
    this.ring(pos, color, 4.8 * scale, 0.35);
    this.flash(pos, color, 80 * scale, 0.22);
  }

  tracer(from, to, color = '#ffcf6a', life = 0.075, brightness = 3.2) {
    const t = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    t.from.copy(from); t.to.copy(to); t.life = life; t.maxLife = life;
    const c = new THREE.Color(color);
    t.r = c.r * brightness; t.g = c.g * brightness; t.b = c.b * brightness;
  }

  beam(from, to, color = '#33e6ff', radius = 0.14, life = 0.14, brightness = 3.4) {
    const b = this.beams[this.beamCursor];
    this.beamCursor = (this.beamCursor + 1) % MAX_BEAMS;
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.01) return;
    dir.multiplyScalar(1 / len);
    b.mesh.position.copy(from);
    b.mesh.quaternion.setFromUnitVectors(Y_AXIS, dir);
    b.mesh.scale.set(radius, len, radius);
    b.mat.color.copy(new THREE.Color(color)).multiplyScalar(brightness);
    b.mat.opacity = 0.95;
    b.mesh.visible = true;
    b.life = life; b.maxLife = life; b.radius = radius; b.active = true;
  }

  ring(pos, color = '#ffb347', maxRadius = 8, life = 0.5) {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % MAX_RINGS;
    r.mesh.position.copy(pos);
    r.mesh.position.y += 0.15;
    r.mesh.scale.setScalar(0.4);
    r.mat.color.copy(new THREE.Color(color)).multiplyScalar(2.6);
    r.mat.opacity = 0.9;
    r.mesh.visible = true;
    r.life = life; r.maxLife = life; r.maxRadius = maxRadius; r.active = true;
  }

  flash(pos, color = '#ff8a3c', intensity = 200, life = 0.3) {
    const f = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % MAX_FLASHES;
    f.light.position.copy(pos);
    f.light.color.copy(new THREE.Color(color));
    f.light.intensity = intensity;
    f.light.visible = true;
    f.life = life; f.maxLife = life; f.intensity = intensity; f.active = true;
  }

  // Burst of colored speed streaks behind a nitro-boosting car.
  nitroTrail(pos, dir, color = '#4fd6ff') {
    const c = new THREE.Color(color);
    const d = dir.clone().normalize();
    for (let k = 0; k < 2; k++) {
      const sx = (Math.random() - 0.5) * 2.2;
      this._emit(
        pos.x, pos.y + (Math.random() - 0.5) * 0.4, pos.z,
        d.x * 2.5 + sx * 0.6, 0.4 + Math.random() * 0.8, d.z * 2.5 + (Math.random() - 0.5) * 2.2,
        0.22 + Math.random() * 0.2, 0.3 + Math.random() * 0.24, 0.03, c, 1.9, 0, 1.1, 1,
      );
    }
  }

  update(dt, camera) {
    this.time += dt;
    if (camera) {
      const f = camera.projectionMatrix.elements[5];
      this.pointMat.uniforms.uScale.value = this.viewportH * 0.5 * f;
    }

    // Particles.
    const posArr = this.aPos.array;
    const colArr = this.aCol.array;
    const sizeArr = this.aSize.array;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const i3 = i * 3, i4 = i * 4;
      if (this.life[i] > 0) {
        this.life[i] -= dt;
        const t = Math.max(0, this.life[i] / this.maxLife[i]);
        const dragF = Math.max(0, 1 - this.drag[i] * dt);
        this.vx[i] *= dragF;
        this.vy[i] = this.vy[i] * dragF + this.grav[i] * dt;
        this.vz[i] *= dragF;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
        const sz = this.size1[i] + (this.size0[i] - this.size1[i]) * t;
        posArr[i3] = this.px[i]; posArr[i3 + 1] = this.py[i]; posArr[i3 + 2] = this.pz[i];
        colArr[i4] = this.pr[i]; colArr[i4 + 1] = this.pg[i]; colArr[i4 + 2] = this.pb[i]; colArr[i4 + 3] = this.pa[i] * Math.min(1, t * 2.2);
        sizeArr[i] = sz;
      } else {
        colArr[i4 + 3] = 0;
        sizeArr[i] = 0;
      }
    }
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true;

    // Tracers.
    const tp = this.tPos.array, tc = this.tCol.array;
    for (let i = 0; i < MAX_TRACERS; i++) {
      const t = this.tracers[i];
      const o = i * 6;
      if (t.life > 0) {
        t.life -= dt;
        const f = Math.max(0, t.life / t.maxLife);
        tp[o] = t.from.x; tp[o + 1] = t.from.y; tp[o + 2] = t.from.z;
        tp[o + 3] = t.to.x; tp[o + 4] = t.to.y; tp[o + 5] = t.to.z;
        tc[o] = t.r * f; tc[o + 1] = t.g * f; tc[o + 2] = t.b * f;
        tc[o + 3] = t.r * f; tc[o + 4] = t.g * f; tc[o + 5] = t.b * f;
      } else {
        tp[o] = 0; tp[o + 1] = -9999; tp[o + 2] = 0;
        tp[o + 3] = 0; tp[o + 4] = -9999; tp[o + 5] = 0;
        tc[o] = 0; tc[o + 1] = 0; tc[o + 2] = 0;
        tc[o + 3] = 0; tc[o + 4] = 0; tc[o + 5] = 0;
      }
    }
    this.tPos.needsUpdate = true;
    this.tCol.needsUpdate = true;

    // Beams.
    for (const b of this.beams) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const f = b.life / b.maxLife;
      b.mat.opacity = f * 0.95;
      const w = b.radius * (0.35 + 0.65 * f);
      b.mesh.scale.x = w; b.mesh.scale.z = w;
    }

    // Rings.
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const u = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - u, 2.4);
      const s = 0.4 + (r.maxRadius - 0.4) * ease;
      r.mesh.scale.set(s, 1, s);
      r.mat.opacity = Math.pow(1 - u, 1.5) * 0.85;
    }

    // Flash lights.
    for (const f of this.flashes) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.light.intensity = 0;
        f.light.visible = false;
        continue;
      }
      const u = f.life / f.maxLife;
      f.light.intensity = f.intensity * u * u;
    }
  }

  dispose() {
    for (const b of this.beams) this.scene.remove(b.mesh);
    for (const r of this.rings) this.scene.remove(r.mesh);
    for (const f of this.flashes) this.scene.remove(f.light);
    this.scene.remove(this.points);
    this.scene.remove(this.tracerLines);
    this.points.geometry.dispose();
    this.pointMat.dispose();
    this.tracerLines.geometry.dispose();
    this.tracerLines.material.dispose();
  }
}

function mixColor(a, b) {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return `#${ca.lerp(cb, 0.5).getHexString()}`;
}
