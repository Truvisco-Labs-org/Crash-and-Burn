// Shader patches for MeshStandardMaterial / MeshPhysicalMaterial:
//   patchPlanarReflection(material, uniforms, opts)  wet-surface mirror reflection
//   patchSubsurface(material, uniforms, opts)        back-lit translucency (SSS)
// Both inject code through onBeforeCompile and share uniform objects owned by the
// scene, so one update per frame drives every patched material. Patches compose,
// so one material can carry several effects.
//
// Shader combination: every per-material parameter (strength, wetness, tint,
// ripple, SSS colour, power, ...) is passed as a uniform instead of being baked
// into the GLSL source. The custom program cache key is therefore fixed per
// patch ("cnb-refl", "cnb-sss"), so all mapped surfaces and translucent
// materials compile and share ONE program instead of one program per parameter
// set; only three.js' own feature defines (roughness map, normal map, ...)
// still split programs where the shader truly differs.

import * as THREE from 'three';
import { GLSL_NOISE } from './noise.js';

function addShaderPatch(material, key, compile) {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.userData.cnbPatchKey || '';
  const fullKey = prevKey ? `${prevKey}|${key}` : key;
  material.userData.cnbPatchKey = fullKey;
  const hasPrev = prevCompile && prevCompile !== THREE.Material.prototype.onBeforeCompile;
  material.onBeforeCompile = function patchedCompile(shader, renderer) {
    if (hasPrev) prevCompile.call(this, shader, renderer);
    compile(shader);
  };
  material.customProgramCacheKey = () => fullKey;
  material.needsUpdate = true;
  return material;
}

// --------------------------------------------------------------------------- Planar reflection
export function patchPlanarReflection(material, uniforms, opts = {}) {
  const {
    strength = 0.55, wetMin = 1.0, wetLo = 0.0, wetHi = 0.5,
    fresnel = 0.75, distortion = 0.035, ripple = 0.012,
    tint = [1, 1, 1], puddle = 0.0, glossScale = 1.0,
  } = opts;
  return addShaderPatch(material, 'cnb-refl', (shader) => {
    shader.uniforms.tReflection = uniforms.tReflection;
    shader.uniforms.uReflectionMatrix = uniforms.uReflectionMatrix;
    shader.uniforms.uReflectionTime = uniforms.uReflectionTime;
    shader.uniforms.uReflectionOn = uniforms.uReflectionOn;
    // uReflA = (strength, wetMin, wetLo, wetHi)
    // uReflB = (fresnel, distortion, ripple, puddle)
    shader.uniforms.uReflA = { value: new THREE.Vector4(strength, wetMin, wetLo, wetHi) };
    shader.uniforms.uReflB = { value: new THREE.Vector4(fresnel, distortion, ripple, puddle) };
    shader.uniforms.uReflC = { value: new THREE.Vector3(tint[0], tint[1], tint[2]) };
    shader.uniforms.uReflGloss = { value: glossScale };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`
        #include <common>
        uniform mat4 uReflectionMatrix;
        varying vec4 vCnbReflCoord;
        varying vec3 vCnbReflWorldPos;
        varying vec3 vCnbReflWorldNormal;
      `)
      .replace('#include <project_vertex>', /* glsl */`
        #include <project_vertex>
        {
          vec4 cnbReflWorld = modelMatrix * vec4(transformed, 1.0);
          vCnbReflWorldPos = cnbReflWorld.xyz;
          vCnbReflWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          vCnbReflCoord = uReflectionMatrix * cnbReflWorld;
        }
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`
        #include <common>
        uniform sampler2D tReflection;
        uniform float uReflectionTime;
        uniform float uReflectionOn;
        uniform vec4 uReflA;
        uniform vec4 uReflB;
        uniform vec3 uReflC;
        uniform float uReflGloss;
        varying vec4 vCnbReflCoord;
        varying vec3 vCnbReflWorldPos;
        varying vec3 vCnbReflWorldNormal;
        ${GLSL_NOISE}
      `)
      .replace('#include <opaque_fragment>', /* glsl */`
        // Performance mode switches the mirror term off (no target is rendered).
        if (uReflectionOn > 0.001) {
          vec3 cnbN = normalize(vCnbReflWorldNormal);
          vec3 cnbV = normalize(cameraPosition - vCnbReflWorldPos);
          float cnbNdV = saturate(dot(cnbN, cnbV));
          float cnbFres = pow(1.0 - cnbNdV, 4.0);

          // Surface gloss comes from the baked roughness map (channel G).
          float cnbGloss = 1.0;
          #ifdef USE_ROUGHNESSMAP
            cnbGloss = clamp(1.0 - texture2D(roughnessMap, vRoughnessMapUv).g, 0.0, 1.0) * uReflGloss;
          #endif
          float cnbWet = mix(uReflA.y, 1.0, smoothstep(uReflA.z, uReflA.w, cnbGloss));

          // Detail fades with distance so grazing views stay smooth instead of sparkling.
          float cnbDist = length(cameraPosition - vCnbReflWorldPos);
          float cnbNear = 1.0 - smoothstep(22.0, 105.0, cnbDist);

          // Procedural wet film / puddle mask (low frequency, so it holds up far away).
          // uReflB.w = puddle amount; 0 switches the mask off.
          float pn = cnbNoise(vCnbReflWorldPos.xz * 0.055 + vec2(uReflectionTime * 0.02, -uReflectionTime * 0.012))
                   + 0.5 * cnbNoise(vCnbReflWorldPos.xz * 0.15 - vec2(uReflectionTime * 0.03, 0.0));
          float pud = smoothstep(0.8, 1.08, pn * uReflB.w) * step(0.001, uReflB.w);
          cnbWet = max(cnbWet, pud * mix(0.45, 1.0, cnbNear));

          // Normal-map slope plus animated micro ripples distort the mirror lookup.
          vec2 cnbSlope = vec2(0.0);
          #ifdef USE_NORMALMAP_TANGENTSPACE
            cnbSlope = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0;
          #endif
          float cr1 = sin(vCnbReflWorldPos.x * 2.4 + vCnbReflWorldPos.z * 1.7 + uReflectionTime * 2.1);
          float cr2 = sin(vCnbReflWorldPos.x * -1.4 + vCnbReflWorldPos.z * 2.9 - uReflectionTime * 1.4);
          vec2 cnbRipple = vec2(cr1 + cr2 * 0.5, cr2 - cr1 * 0.4) * uReflB.z * cnbNear;

          vec2 cnbRuv = vCnbReflCoord.xy / max(vCnbReflCoord.w, 1e-4);
          cnbRuv += cnbSlope * uReflB.y * mix(0.25, 1.0, cnbNear) + cnbRipple;
          cnbRuv = clamp(cnbRuv, vec2(0.003), vec2(0.997));
          vec3 cnbRefl = texture2D(tReflection, cnbRuv).rgb;

          float cnbAmt = clamp(uReflA.x * cnbWet * (1.0 - uReflB.x + uReflB.x * cnbFres), 0.0, 0.92);
          cnbAmt *= step(0.0, vCnbReflCoord.w);
          outgoingLight = outgoingLight * (1.0 - cnbAmt * 0.4) + cnbRefl * uReflC * cnbAmt;
        }
        #include <opaque_fragment>
      `);
  });
}

// --------------------------------------------------------------------------- Subsurface scattering
// Wrapped diffuse + back-lit transmission term, driven by a shared sun direction.
export function patchSubsurface(material, uniforms, opts = {}) {
  const { color = [0.2, 0.8, 1.0], intensity = 0.6, power = 3.0, distortion = 0.4, wrap = 0.65, scale = 1.0 } = opts;
  return addShaderPatch(material, 'cnb-sss', (shader) => {
    shader.uniforms.uSssSunDir = uniforms.uSssSunDir;
    shader.uniforms.uSssSunColor = uniforms.uSssSunColor;
    shader.uniforms.uSssTime = uniforms.uSssTime;
    shader.uniforms.uSssColor = { value: new THREE.Color(...color) };
    shader.uniforms.uSssIntensity = { value: intensity };
    // uSssParams = (power, distortion, wrap, scale)
    shader.uniforms.uSssParams = { value: new THREE.Vector4(power, distortion, wrap, scale) };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`
        #include <common>
        varying vec3 vCnbSssPos;
        varying vec3 vCnbSssNormal;
      `)
      .replace('#include <project_vertex>', /* glsl */`
        #include <project_vertex>
        {
          vec4 cnbSssWorld = modelMatrix * vec4(transformed, 1.0);
          vCnbSssPos = cnbSssWorld.xyz;
          vCnbSssNormal = normalize(mat3(modelMatrix) * objectNormal);
        }
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`
        #include <common>
        uniform vec3 uSssSunDir;
        uniform vec3 uSssSunColor;
        uniform vec3 uSssColor;
        uniform float uSssIntensity;
        uniform float uSssTime;
        uniform vec4 uSssParams;
        varying vec3 vCnbSssPos;
        varying vec3 vCnbSssNormal;
      `)
      .replace('#include <opaque_fragment>', /* glsl */`
        {
          vec3 sN = normalize(vCnbSssNormal);
          vec3 sV = normalize(cameraPosition - vCnbSssPos);
          vec3 sL = normalize(uSssSunDir);
          // Light that enters the far side and scatters out toward the viewer.
          float back = pow(saturate(dot(sV, -sL + sN * uSssParams.y)), uSssParams.x);
          // Light wrapping past the terminator.
          float wrapLit = saturate((dot(sN, sL) + uSssParams.z) / (1.0 + uSssParams.z));
          float veins = 0.8 + 0.2 * sin(vCnbSssPos.x * 3.7 + vCnbSssPos.z * 2.9 + vCnbSssPos.y * 1.3 + uSssTime * 0.7);
          float sss = (back * uSssParams.w + wrapLit * 0.12) * veins;
          outgoingLight += uSssColor * uSssSunColor * sss * uSssIntensity;
        }
        #include <opaque_fragment>
      `);
  });
}
