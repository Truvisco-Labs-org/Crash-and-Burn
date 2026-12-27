// Post-processing pipeline for high quality mode:
//   Scene render (own target + depth) -> SSAO composite -> sun shafts -> bloom
//   -> camera motion blur -> OutputPass (ACES + sRGB) -> FXAA + colour grade
// Performance mode bypasses this pipeline entirely (direct render).

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GLSL_NOISE } from './noise.js';

const QUAD_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

function fsQuadMaterial(fragmentShader, uniforms = {}) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: QUAD_VERT,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

function makeRT(w, h, opts = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    ...opts,
  });
  return rt;
}

// --------------------------------------------------------------------------- SSAO
class SSAOCompositePass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    this.enabled = true;
    this.sceneDepth = null;
    this.sceneTexture = null;
    this.aoA = makeRT(2, 2);
    this.aoB = makeRT(2, 2);
    this.fsQuad = new FullScreenQuad(null);

    this.aoMat = fsQuadMaterial(/* glsl */`
      uniform sampler2D tDepth;
      uniform mat4 uProj;
      uniform mat4 uProjInv;
      uniform float uRadius;
      uniform float uBias;
      uniform float uIntensity;
      uniform float uFrame;
      varying vec2 vUv;

      vec3 viewPosition(vec2 uv) {
        float d = texture2D(tDepth, uv).x;
        vec4 ndc = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        vec4 v = uProjInv * ndc;
        return v.xyz / v.w;
      }

      void main() {
        float depth = texture2D(tDepth, vUv).x;
        if (depth >= 0.99995) {
          gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
          return;
        }
        vec3 p = viewPosition(vUv);
        // Screen-space view normal from depth derivatives.
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        // Interleaved gradient noise rotates the kernel per pixel.
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 0.37, vec2(0.06711056, 0.00583715))));
        float ang = ign * 6.2831853;
        vec3 rnd = normalize(vec3(cos(ang), sin(ang), 0.0));
        vec3 T = normalize(rnd - n * dot(rnd, n));
        vec3 B = cross(n, T);

        float occ = 0.0;
        const int SAMPLES = 12;
        for (int i = 0; i < SAMPLES; i++) {
          float fi = (float(i) + 0.5) / float(SAMPLES);
          float phi = fi * 6.2831853 * 3.0 + ang;
          float z = mix(0.18, 1.0, fi);
          float rxy = sqrt(max(0.0, 1.0 - z * z));
          vec3 dir = T * (cos(phi) * rxy) + B * (sin(phi) * rxy) + n * z;
          float jitter = fract(sin(float(i) * 12.9898 + ign * 78.233 + uFrame * 0.13) * 43758.5453);
          float rad = uRadius * (0.35 + 0.65 * jitter);
          vec3 sp = p + dir * rad;
          vec4 off = uProj * vec4(sp, 1.0);
          vec2 suv = (off.xy / off.w) * 0.5 + 0.5;
          if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
          float sd = texture2D(tDepth, suv).x;
          if (sd >= 0.99995) continue;
          vec4 sv4 = uProjInv * vec4(suv * 2.0 - 1.0, sd * 2.0 - 1.0, 1.0);
          vec3 sv = sv4.xyz / sv4.w;
          float range = smoothstep(0.0, 1.0, rad / max(0.0001, abs(p.z - sv.z)));
          // View-space z grows toward the camera: a closer occluder sits in front of the sample.
          float occluded = sv.z >= sp.z + uBias ? 1.0 : 0.0;
          // Fade the effect with distance (the kernel becomes sub-pixel far away).
          float distFade = 1.0 - smoothstep(45.0, 125.0, -p.z);
          occ += occluded * range * distFade;
        }
        float ao = 1.0 - (occ / float(SAMPLES)) * uIntensity;
        gl_FragColor = vec4(vec3(clamp(ao, 0.0, 1.0)), 1.0);
      }
    `, {
      tDepth: { value: null },
      uProj: { value: new THREE.Matrix4() },
      uProjInv: { value: new THREE.Matrix4() },
      uRadius: { value: 1.25 },
      uBias: { value: 0.045 },
      uIntensity: { value: 1.15 },
      uFrame: { value: 0 },
    });

    this.blurMat = fsQuadMaterial(/* glsl */`
      uniform sampler2D tAO;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        float sum = 0.0;
        float wsum = 0.0;
        // Depth-blind Gaussian blur; the AO buffer is half resolution.
        for (int y = -2; y <= 2; y++) {
          for (int x = -2; x <= 2; x++) {
            vec2 o = vec2(float(x), float(y));
            float w = exp(-dot(o, o) * 0.32);
            sum += texture2D(tAO, vUv + o * uTexel).r * w;
            wsum += w;
          }
        }
        gl_FragColor = vec4(vec3(sum / wsum), 1.0);
      }
    `, { tAO: { value: null }, uTexel: { value: new THREE.Vector2(0.01, 0.01) } });

    this.compMat = fsQuadMaterial(/* glsl */`
      uniform sampler2D tDiffuse;
      uniform sampler2D tAO;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        float ao = texture2D(tAO, vUv).r;
        col *= mix(1.0, ao, uStrength);
        gl_FragColor = vec4(col, 1.0);
      }
    `, { tDiffuse: { value: null }, tAO: { value: null }, uStrength: { value: 0.92 } });
  }

  setCamera(camera) {
    this.aoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
    this.aoMat.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
  }

  setSize(width, height) {
    const aw = Math.max(2, Math.floor(width * 0.5));
    const ah = Math.max(2, Math.floor(height * 0.5));
    this.aoA.setSize(aw, ah);
    this.aoB.setSize(aw, ah);
    this.blurMat.uniforms.uTexel.value.set(1 / aw, 1 / ah);
  }

  render(renderer, writeBuffer) {
    // The scene lives in PostFX.sceneRT, which is never a pass target, so sampling its
    // depth and colour here cannot create a framebuffer feedback loop.
    const depth = this.sceneDepth;
    const sceneTex = this.sceneTexture || writeBuffer.texture;
    const prevRT = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    if (depth && this.sceneTexture) {
      const au = this.aoMat.uniforms;
      au.tDepth.value = depth;
      au.uFrame.value = (au.uFrame.value + 1) % 64;
      this.fsQuad.material = this.aoMat;
      renderer.setRenderTarget(this.aoA);
      this.fsQuad.render(renderer);
      this.blurMat.uniforms.tAO.value = this.aoA.texture;
      this.fsQuad.material = this.blurMat;
      renderer.setRenderTarget(this.aoB);
      this.fsQuad.render(renderer);
      this.compMat.uniforms.tDiffuse.value = sceneTex;
      this.compMat.uniforms.tAO.value = this.aoB.texture;
      this.compMat.uniforms.uStrength.value = 0.92;
    } else {
      this.compMat.uniforms.tDiffuse.value = sceneTex;
      this.compMat.uniforms.tAO.value = this.aoA.texture;
      this.compMat.uniforms.uStrength.value = 0;
    }
    this.fsQuad.material = this.compMat;
    renderer.setRenderTarget(writeBuffer);
    this.fsQuad.render(renderer);
    renderer.autoClear = prevAutoClear;
    renderer.setRenderTarget(prevRT);
  }

  dispose() {
    this.aoA.dispose(); this.aoB.dispose();
    this.aoMat.dispose(); this.blurMat.dispose(); this.compMat.dispose();
    this.fsQuad.dispose();
  }
}

// --------------------------------------------------------------------------- Sun shafts (screen-space volumetric light)
class SunRaysPass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    this.enabled = false;
    this.fsQuad = new FullScreenQuad(null);
    this.mat = fsQuadMaterial(/* glsl */`
      uniform sampler2D tDiffuse;
      uniform vec2 uSun;
      uniform float uIntensity;
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uAspect;
      varying vec2 vUv;
      ${GLSL_NOISE}
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        if (uIntensity > 0.001) {
          const int N = 24;
          vec2 delta = (vUv - uSun);
          delta.x *= uAspect;
          vec2 stepV = -delta * (0.9 / float(N));
          vec2 coord = vUv;
          float illum = 1.0;
          float acc = 0.0;
          for (int i = 0; i < N; i++) {
            coord += stepV;
            vec3 s = texture2D(tDiffuse, clamp(coord, 0.001, 0.999)).rgb;
            float l = dot(s, vec3(0.299, 0.587, 0.114));
            acc += smoothstep(1.1, 3.6, l) * illum;
            illum *= 0.945;
          }
          vec2 d2 = vUv - uSun;
          vec2 dA = vec2(d2.x * uAspect, d2.y);
          float dist = length(dA);
          float ang = atan(d2.y, d2.x);
          float shafts = 0.45 + 0.55 * cnbFbm(vec2(ang * 5.0 + uTime * 0.025, dist * 4.0 - uTime * 0.04));
          float falloff = 1.0 - smoothstep(0.05, 1.05, dist);
          col += uColor * acc * (1.0 / float(N)) * uIntensity * shafts * falloff;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `, {
      tDiffuse: { value: null },
      uSun: { value: new THREE.Vector2(0.5, 0.5) },
      uIntensity: { value: 0 },
      uColor: { value: new THREE.Color(1.0, 0.85, 0.65) },
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
    });
  }

  render(renderer, writeBuffer, readBuffer) {
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    this.fsQuad.material = this.mat;
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(writeBuffer);
    this.fsQuad.render(renderer);
    renderer.setRenderTarget(prevRT);
  }

  dispose() { this.mat.dispose(); this.fsQuad.dispose(); }
}

// --------------------------------------------------------------------------- Camera motion blur
class MotionBlurPass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    this.enabled = false;
    this.depthTexture = null;
    this.fsQuad = new FullScreenQuad(null);
    this.mat = fsQuadMaterial(/* glsl */`
      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform mat4 uInvViewProj;
      uniform mat4 uPrevViewProj;
      uniform float uStrength;
      uniform float uMaxBlur;
      uniform float uHasDepth;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        if (uStrength > 0.001 && uHasDepth > 0.5) {
          float d = texture2D(tDepth, vUv).x;
          // Sky pixels reproject the far plane, which captures camera rotation.
          float ndcZ = d >= 0.99995 ? 1.0 : d * 2.0 - 1.0;
          vec4 wp = uInvViewProj * vec4(vUv * 2.0 - 1.0, ndcZ, 1.0);
          wp /= wp.w;
          vec4 prev = uPrevViewProj * wp;
          vec2 prevUv = (prev.xy / prev.w) * 0.5 + 0.5;
          vec2 vel = (vUv - prevUv) * uStrength;
          float len = length(vel);
          if (len > uMaxBlur) vel *= uMaxBlur / len;
          if (len > 0.0004) {
            vec3 acc = col;
            float wsum = 1.0;
            for (int i = 1; i <= 9; i++) {
              float t = float(i) / 9.0;
              vec2 uv = clamp(vUv + vel * t, 0.001, 0.999);
              acc += texture2D(tDiffuse, uv).rgb;
              wsum += 1.0;
            }
            col = acc / wsum;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `, {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uInvViewProj: { value: new THREE.Matrix4() },
      uPrevViewProj: { value: new THREE.Matrix4() },
      uStrength: { value: 0.55 },
      uMaxBlur: { value: 0.018 },
      uHasDepth: { value: 0 },
    });
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.mat.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = this.depthTexture;
    u.uHasDepth.value = this.depthTexture ? 1 : 0;
    this.fsQuad.material = this.mat;
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(writeBuffer);
    this.fsQuad.render(renderer);
    renderer.setRenderTarget(prevRT);
  }

  dispose() { this.mat.dispose(); this.fsQuad.dispose(); }
}

// --------------------------------------------------------------------------- Colour grade (display space, after OutputPass)
class ColorGradePass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    this.enabled = true;
    this.fsQuad = new FullScreenQuad(null);
    this.mat = fsQuadMaterial(/* glsl */`
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uContrast;
      uniform float uSaturation;
      uniform vec3 uLift;
      uniform vec3 uGain;
      uniform vec3 uShadowTint;
      uniform vec3 uHighlightTint;
      uniform float uVignette;
      uniform float uGrain;
      uniform float uChroma;
      uniform vec2 uTexel;
      varying vec2 vUv;
      float gHash(vec2 p) {
        p = fract(p * vec2(443.897, 441.423));
        p += dot(p, p + 19.19);
        return fract(p.x * p.y);
      }
      // Compact FXAA (luma edge detect + directional blur). Runs in display space,
      // after tone mapping, which is where it works best.
      vec3 fxaa(vec2 uv) {
        const vec3 luma = vec3(0.299, 0.587, 0.114);
        vec3 rgbM = texture2D(tDiffuse, uv).rgb;
        vec3 rgbNW = texture2D(tDiffuse, uv + vec2(-1.0, -1.0) * uTexel).rgb;
        vec3 rgbNE = texture2D(tDiffuse, uv + vec2(1.0, -1.0) * uTexel).rgb;
        vec3 rgbSW = texture2D(tDiffuse, uv + vec2(-1.0, 1.0) * uTexel).rgb;
        vec3 rgbSE = texture2D(tDiffuse, uv + vec2(1.0, 1.0) * uTexel).rgb;
        float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma), lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma), lM = dot(rgbM, luma);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
        float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
        float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
        float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
        dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexel;
        vec3 rgbA = 0.5 * (texture2D(tDiffuse, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tDiffuse, uv + dir * -0.5).rgb + texture2D(tDiffuse, uv + dir * 0.5).rgb);
        float lB = dot(rgbB, luma);
        return (lB < lMin || lB > lMax) ? rgbA : rgbB;
      }
      void main() {
        vec2 cc = vUv - 0.5;
        float r2 = dot(cc, cc);
        vec3 col = fxaa(vUv);
        // Lens chromatic aberration grows toward the corners (subtle, blended on top of FXAA).
        vec2 ca = cc * r2 * uChroma * 8.0;
        col.r = mix(col.r, texture2D(tDiffuse, vUv + ca).r, 0.8);
        col.b = mix(col.b, texture2D(tDiffuse, vUv - ca).b, 0.8);

        // Split toning: tint shadows and highlights separately.
        float l0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float sh = 1.0 - smoothstep(0.0, 0.55, l0);
        float hi = smoothstep(0.45, 1.0, l0);
        col *= mix(vec3(1.0), uShadowTint, sh * 0.6);
        col *= mix(vec3(1.0), uHighlightTint, hi * 0.6);
        col = col * uGain + uLift;
        col = (col - 0.5) * uContrast + 0.5;
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSaturation);
        // Vignette.
        col *= 1.0 - uVignette * smoothstep(0.12, 0.78, r2 * 1.75);
        // Film grain.
        float g = gHash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 71.0) - 0.5;
        col += g * uGrain * (1.0 - 0.45 * clamp(l, 0.0, 1.0));
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `, {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uContrast: { value: 1.06 },
      uSaturation: { value: 1.08 },
      uLift: { value: new THREE.Vector3(0, 0, 0.004) },
      uGain: { value: new THREE.Vector3(1.01, 1.0, 1.01) },
      uShadowTint: { value: new THREE.Vector3(0.96, 0.99, 1.06) },
      uHighlightTint: { value: new THREE.Vector3(1.04, 1.0, 0.98) },
      uVignette: { value: 0.3 },
      uGrain: { value: 0.025 },
      uChroma: { value: 0.0012 },
      uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    });
  }

  render(renderer, writeBuffer, readBuffer) {
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    this.fsQuad.material = this.mat;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      this.fsQuad.render(renderer);
    }
  }

  dispose() { this.mat.dispose(); this.fsQuad.dispose(); }
}

// --------------------------------------------------------------------------- Grade presets
// Display-space colour grades per theme. [shadowTint, highlightTint] give each
// circuit its own split-tone signature without touching the HUD.
export const GRADE_PRESETS = {
  showroom: { contrast: 1.07, saturation: 1.08, lift: [0.0, 0.0, 0.006], gain: [1.015, 1.0, 1.02], shadowTint: [0.93, 0.97, 1.08], highlightTint: [1.04, 1.0, 1.0], vignette: 0.34, grain: 0.026, chroma: 0.0016 },
  dusk: { contrast: 1.07, saturation: 1.10, lift: [0.004, 0.0, 0.006], gain: [1.03, 1.0, 0.99], shadowTint: [0.93, 0.96, 1.09], highlightTint: [1.06, 1.01, 0.95], vignette: 0.30, grain: 0.026, chroma: 0.0014 },
  canyon: { contrast: 1.08, saturation: 1.10, lift: [0.008, 0.002, 0.0], gain: [1.035, 1.0, 0.965], shadowTint: [0.97, 0.94, 1.04], highlightTint: [1.07, 1.0, 0.92], vignette: 0.32, grain: 0.028, chroma: 0.0013 },
  storm: { contrast: 1.09, saturation: 1.05, lift: [0.0, 0.004, 0.008], gain: [0.98, 1.01, 1.04], shadowTint: [0.91, 0.98, 1.10], highlightTint: [0.96, 1.02, 1.07], vignette: 0.30, grain: 0.028, chroma: 0.0015 },
  lava: { contrast: 1.09, saturation: 1.12, lift: [0.010, 0.0, 0.0], gain: [1.04, 0.99, 0.95], shadowTint: [1.03, 0.92, 0.92], highlightTint: [1.08, 1.0, 0.90], vignette: 0.34, grain: 0.030, chroma: 0.0016 },
  ice: { contrast: 1.06, saturation: 1.06, lift: [0.0, 0.003, 0.008], gain: [0.975, 1.01, 1.045], shadowTint: [0.92, 0.98, 1.10], highlightTint: [0.97, 1.03, 1.07], vignette: 0.28, grain: 0.025, chroma: 0.0014 },
  orbital: { contrast: 1.08, saturation: 1.12, lift: [0.006, 0.0, 0.010], gain: [1.025, 0.99, 1.04], shadowTint: [0.96, 0.93, 1.12], highlightTint: [1.05, 0.98, 1.07], vignette: 0.32, grain: 0.026, chroma: 0.0018 },
};

// --------------------------------------------------------------------------- Pipeline
export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.width = 1;
    this.height = 1;
    this.pixelRatio = renderer.getPixelRatio();
    this.high = true;
    this.frame = 0;
    this.time = 0;

    // Scene target with a readable depth texture for SSAO and motion blur. The scene is
    // rendered into this dedicated target, NOT into a composer ping-pong buffer, so the
    // post passes can sample its depth and colour without ever sampling a texture that
    // is attached to their own output framebuffer (which GL rejects as a feedback loop).
    // Edges are anti-aliased later by the FXAA step inside the colour grade pass, which
    // is much cheaper than MSAA on a half-float target.
    const sceneRT = (() => {
      const rt = makeRT(2, 2, { depthBuffer: true, samples: 0 });
      const depth = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
      depth.minFilter = THREE.NearestFilter;
      depth.magFilter = THREE.NearestFilter;
      rt.depthTexture = depth;
      return rt;
    })();
    this.sceneRT = sceneRT;
    // Composer ping-pong targets need no depth attachments of their own.
    const compRT = new THREE.WebGLRenderTarget(2, 2, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.composer = new EffectComposer(renderer, compRT);
    this.aoPass = new SSAOCompositePass();
    this.aoPass.sceneTexture = sceneRT.texture;
    this.aoPass.sceneDepth = sceneRT.depthTexture;
    this.sunPass = new SunRaysPass();
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.26, 0.4, 1.12);
    this.motionPass = new MotionBlurPass();
    this.outputPass = new OutputPass();
    this.gradePass = new ColorGradePass();
    this.composer.addPass(this.aoPass);
    this.composer.addPass(this.sunPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.motionPass);
    this.composer.addPass(this.outputPass);
    this.composer.addPass(this.gradePass);

    this.curVP = new THREE.Matrix4();
    this.prevVP = new THREE.Matrix4();
    this.invVP = new THREE.Matrix4();
    this.prevCamPos = new THREE.Vector3();
    this.prevFwd = new THREE.Vector3(0, 0, -1);
    this.hasHistory = false;
    this._fwd = new THREE.Vector3();

    this.gradeName = 'showroom';
    this.setGrade('showroom');
    // AO sensitivity for the showroom's closer camera framing.
    this.aoPass.aoMat.uniforms.uRadius.value = 1.25;
  }

  _resizeTargets() {
    const rw = Math.max(1, Math.floor(this.width * this.pixelRatio));
    const rh = Math.max(1, Math.floor(this.height * this.pixelRatio));
    this.composer.setSize(this.width, this.height);
    this.sceneRT.setSize(rw, rh);
    this.sunPass.mat.uniforms.uAspect.value = this.width / this.height;
    this.gradePass.mat.uniforms.uTexel.value.set(1 / rw, 1 / rh);
  }

  setSize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this._resizeTargets();
  }

  setPixelRatio(pr) {
    this.pixelRatio = pr;
    this.composer.setPixelRatio(pr);
    this._resizeTargets();
  }

  setQuality(q) {
    this.high = q === 'high';
  }

  setGrade(name, overrides = null) {
    const g = { ...(GRADE_PRESETS[name] || GRADE_PRESETS.showroom), ...(overrides || {}) };
    this.gradeName = name;
    const u = this.gradePass.mat.uniforms;
    u.uContrast.value = g.contrast;
    u.uSaturation.value = g.saturation;
    u.uLift.value.set(...(g.lift || [0, 0, 0]));
    u.uGain.value.set(...(g.gain || [1, 1, 1]));
    u.uShadowTint.value.set(...(g.shadowTint || [1, 1, 1]));
    u.uHighlightTint.value.set(...(g.highlightTint || [1, 1, 1]));
    u.uVignette.value = g.vignette;
    u.uGrain.value = g.grain;
    u.uChroma.value = g.chroma;
  }

  // opts: { time, dt, kind ('race'|'showroom'), grade, sun: { uv:[x,y], intensity, color:[r,g,b] },
  //         motionBlur, aoRadius }
  render(scene, camera, kind, opts = {}) {
    const high = this.high;
    const race = kind === 'race';
    const time = opts.time ?? this.time;
    const dt = opts.dt ?? 0.016;
    this.time = time;
    this.frame++;
    camera.updateMatrixWorld();
    this.curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.invVP.copy(this.curVP).invert();
    camera.getWorldDirection(this._fwd);

    // Detect camera cuts so motion blur never smears across a hard switch.
    const cut = !this.hasHistory
      || camera.position.distanceToSquared(this.prevCamPos) > 400
      || this._fwd.dot(this.prevFwd) < 0.35;
    if (cut) this.prevVP.copy(this.curVP);

    // Beauty pass into the dedicated scene target (colour + depth).
    const r = this.renderer;
    const prevAutoClear = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(this.sceneRT);
    r.clear(r.autoClearColor, r.autoClearDepth, r.autoClearStencil);
    r.render(scene, camera);
    r.autoClear = prevAutoClear;
    r.setRenderTarget(null);

    // Ambient occlusion.
    this.aoPass.enabled = high;
    if (high) {
      this.aoPass.setCamera(camera);
      this.aoPass.aoMat.uniforms.uRadius.value = opts.aoRadius ?? (race ? 1.25 : 0.85);
    }

    // Volumetric sun shafts.
    const sun = opts.sun;
    const sunIntensity = high && race && sun && sun.uv ? (sun.intensity || 0) : 0;
    this.sunPass.enabled = sunIntensity > 0.01;
    if (this.sunPass.enabled) {
      const su = this.sunPass.mat.uniforms;
      su.uSun.value.set(sun.uv[0], sun.uv[1]);
      su.uIntensity.value = sunIntensity;
      su.uTime.value = time;
      su.uColor.value.setRGB(...(sun.color || [1.0, 0.82, 0.62]));
    }

    // Bloom: race scenes only (the showroom is exposed for direct display).
    this.bloomPass.enabled = high && race;

    // Camera motion blur.
    const blur = high && race ? (opts.motionBlur || 0) : 0;
    this.motionPass.enabled = blur > 0.002;
    if (this.motionPass.enabled) {
      const mu = this.motionPass.mat.uniforms;
      mu.uInvViewProj.value.copy(this.invVP);
      mu.uPrevViewProj.value.copy(this.prevVP);
      // Normalise to a 60 Hz exposure so slow frames do not over-smear.
      mu.uStrength.value = blur * Math.max(0.5, Math.min(2.2, dt * 60));
      mu.uMaxBlur.value = 0.018 + blur * 0.008;
      this.motionPass.depthTexture = this.sceneRT.depthTexture;
    }

    // Output + grade.
    this.outputPass.enabled = true;
    this.gradePass.enabled = true;
    if (opts.grade) this.setGrade(opts.grade, opts.gradeOverrides || null);
    const gu = this.gradePass.mat.uniforms;
    gu.uTime.value = time;

    this.composer.render(dt);

    this.prevVP.copy(this.curVP);
    this.prevCamPos.copy(camera.position);
    this.prevFwd.copy(this._fwd);
    this.hasHistory = true;
  }

  dispose() {
    this.aoPass.dispose(); this.sunPass.dispose(); this.motionPass.dispose();
    this.gradePass.dispose(); this.bloomPass.dispose(); this.outputPass.dispose();
    this.sceneRT.depthTexture?.dispose();
    this.sceneRT.dispose();
    this.composer.dispose?.();
  }
}
