import * as THREE from "three";
import { BAYS, COURT_END, OCULUS_Y, PASSAGE_END, SUN_DIRECTION, SUN_SHEAR } from "./layout";

const triples = (pick: "tint" | "sky" | "bounce") => BAYS.map((bay) => new THREE.Vector3(...bay[pick]));

/** Shared by every surface, so one write per frame updates the whole building. */
export const createField = () => ({
  uTint: { value: triples("tint") },
  uSky: { value: triples("sky") },
  uBounce: { value: triples("bounce") },
  uPattern: { value: BAYS.map((bay) => bay.pattern) },
  /** xyz = lamp position in front of a niche, w = intensity. [0] hover, [1] selection */
  uLamp: { value: [new THREE.Vector4(), new THREE.Vector4()] },
  /** Index of the vault the visitor stands in; it is lit slightly more generously. */
  uHere: { value: 0 },
  uTime: { value: 0 },
});
export type Field = ReturnType<typeof createField>;

const FIELD_GLSL = /* glsl */ `
  uniform vec3 uTint[6];
  uniform vec3 uSky[6];
  uniform vec3 uBounce[6];
  uniform float uPattern[6];
  uniform vec4 uLamp[2];
  uniform float uHere;
  uniform float uTime;
  varying vec3 vWp;
  varying float vAo;
  const float END_Z = ${PASSAGE_END.toFixed(2)};
  const float OCULUS_TOP = ${OCULUS_Y.toFixed(2)};

  int bayOf(float z) { return int(clamp(floor((6.0 - z) / 12.0), 0.0, 5.0)); }

  // Analytic daylight: each vault has a skylight above and a sunlit patch of floor below.
  vec3 daylight(vec3 p, vec3 n) {
    if (p.z < END_Z) {
      return vec3(4.6, 4.7, 4.5) * (0.42 + 0.58 * n.y) + vec3(2.8, 2.0, 1.2) * max(0.0, -n.y * 0.5 + 0.35);
    }
    int i = bayOf(p.z);
    float centre = -12.0 * float(i);
    float lift = 0.8 + 0.42 * exp(-pow(float(i) - uHere, 2.0) * 0.9);
    vec3 e = vec3(0.0);
    if (p.z < 6.6) {
      vec3 v = vec3(0.0, OCULUS_TOP + 0.3, centre) - p;
      float d2 = dot(v, v);
      vec3 l = v / sqrt(d2);
      e += uSky[i] * (0.25 + 0.75 * max(0.0, l.y)) * max(0.0, dot(n, l) * 0.85 + 0.15) * 15.0 / (d2 + 10.0);
      v = vec3(OCULUS_TOP * ${SUN_SHEAR.x.toFixed(2)}, 0.0, centre + OCULUS_TOP * ${SUN_SHEAR.z.toFixed(2)}) - p;
      d2 = dot(v, v);
      l = v / sqrt(d2);
      e += uBounce[i] * (0.18 + 0.82 * max(0.0, -l.y)) * max(0.0, dot(n, l) * 0.8 + 0.2) * 7.5 / (d2 + 7.0);
      e += uBounce[i] * 0.075 + uSky[i] * 0.03;
    } else {
      // Threshold: only what spills back out of the first vault.
      vec3 v = vec3(0.0, 3.2, 10.2) - p;
      float d2 = dot(v, v);
      e += vec3(4.4, 2.5, 1.25) * max(0.0, dot(n, v / sqrt(d2)) * 0.8 + 0.2) * 9.0 / (d2 + 8.0);
      e += vec3(0.10, 0.10, 0.11);
    }
    // The open court pours light back into the last vaults.
    vec3 v = vec3(0.0, 3.0, END_Z - 1.0) - p;
    float d2 = dot(v, v);
    e += vec3(11.0, 9.6, 7.4) * max(0.0, dot(n, v / sqrt(d2)) * 0.75 + 0.25) * 11.0 / (d2 + 14.0);
    return e * lift;
  }

  vec3 lamps(vec3 p, vec3 n) {
    vec3 e = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec3 v = uLamp[i].xyz - p;
      float d2 = dot(v, v);
      e += vec3(7.5, 4.0, 1.5) * uLamp[i].w * max(0.0, dot(n, v / sqrt(d2)) * 0.7 + 0.3) / (d2 * 1.4 + 0.35);
    }
    return e;
  }

  // Mirror image of the two things bright enough to matter: skylights and the court.
  vec3 glint(vec3 p, vec3 n, vec3 view, float rough) {
    vec3 r = reflect(-view, n);
    vec3 c = vec3(0.0);
    float soft = 0.6 + rough * 7.0;
    if (p.z > END_Z && r.z < -0.02) {
      vec3 h = p + r * ((END_Z - p.z) / r.z);
      float w = soft * (0.4 + (p.z - END_Z) * 0.035);
      c += vec3(5.2, 4.7, 3.8) * smoothstep(2.4 + w, 2.0 - w * 0.4, abs(h.x)) * smoothstep(4.6 + w, 3.6 - w * 0.4, h.y) * smoothstep(-0.5, 0.2, h.y);
    }
    if (p.z > END_Z && p.z < 6.0 && r.y > 0.05) {
      vec3 h = p + r * ((OCULUS_TOP - p.y) / r.y);
      int i = bayOf(h.z);
      float d = length(vec2(h.x, h.z + 12.0 * float(i)));
      c += uSky[i] * 1.5 * smoothstep(1.35 + soft, 0.4, d) * step(abs(h.x), 6.0);
    }
    float fresnel = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(n, view)), 5.0);
    return c * mix(fresnel, 0.5, 0.06) * (1.0 - rough * 0.72);
  }
`;

const PATTERN_GLSL = /* glsl */ `
  // Hazarbaf: patterns laid in whole bricks, aligned with the courses of the photographed wall.
  vec4 brickwork(vec2 uv, int bay) {
    vec2 g = uv * vec2(10.0, 14.0);
    vec2 c = floor(vec2(g.x + 0.5 * mod(floor(g.y), 2.0), g.y));
    vec2 q = fract(vec2(g.x + 0.5 * mod(floor(g.y), 2.0), g.y));
    float x = abs(c.x);
    float y = c.y;
    float p = uPattern[bay];
    float dark = 0.0;
    float glaze = 0.0;
    if (p < 0.5) {
      dark = step(mod(x + y, 8.0), 1.5);
    } else if (p < 1.5) {
      float d = abs(mod(y + x * 2.0, 24.0) - 12.0);
      dark = step(d, 2.5);
      glaze = step(11.5, d);
    } else if (p < 2.5) {
      float d = abs(mod(x, 8.0) - 4.0) * 2.0 + abs(mod(y, 16.0) - 8.0);
      dark = step(7.0, d) * step(d, 9.0);
      glaze = step(d, 1.5);
    } else if (p < 3.5) {
      float d = abs(mod(x + 4.0, 8.0) - 4.0) * 2.0 + abs(mod(y, 16.0) - 8.0);
      dark = step(3.0, mod(d, 6.0));
      glaze = step(d, 1.5) + step(13.5, d);
    } else if (p < 4.5) {
      float d = mod(y - x * 2.0, 20.0);
      float e = mod(y + x * 2.0, 20.0);
      glaze = step(d, 1.5);
      dark = step(e, 1.5) * (1.0 - glaze);
    } else {
      float d = abs(mod(x, 8.0) - 4.0) * 2.0 + abs(mod(y, 16.0) - 8.0);
      glaze = step(7.0, d) * step(d, 9.0) + step(d, 1.5);
      dark = step(3.0, d) * step(d, 5.0);
    }
    float edge = smoothstep(0.02, 0.1, q.x) * smoothstep(0.98, 0.9, q.x) * smoothstep(0.03, 0.17, q.y) * smoothstep(0.97, 0.83, q.y);
    float far = 1.0 - smoothstep(0.45, 1.4, max(fwidth(g.x), fwidth(g.y)));
    return vec4(dark, min(1.0, glaze), edge, far);
  }
`;

type Kind = "brick" | "trim" | "vault" | "stone" | "tile" | "plain";

const GRADES: Record<Kind, string> = {
  // The photographed walls are redder and patchier than fired Tabriz brick, so they are regraded.
  brick: `
    float luma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    vec3 fired = mix(vec3(0.155, 0.066, 0.032), vec3(0.60, 0.35, 0.185), smoothstep(0.02, 0.5, luma));
    diffuseColor.rgb = mix(fired, diffuseColor.rgb, 0.16) * tint;`,
  trim: `
    float luma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(vec3(0.2, 0.1, 0.052), vec3(0.72, 0.45, 0.255), smoothstep(0.01, 0.2, luma)) * tint;`,
  vault: `
    float luma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    vec3 fired = mix(vec3(0.15, 0.068, 0.036), vec3(0.62, 0.355, 0.19), smoothstep(0.01, 0.2, luma));
    vec4 lay = brickwork(vMapUv, bay);
    fired *= mix(1.0, mix(1.14, 0.46, lay.x), 0.35 + 0.65 * lay.w);
    vec3 glazed = mix(vec3(0.007, 0.13, 0.125), vec3(0.018, 0.25, 0.23), fract(luma * 31.0));
    glazeAmount = lay.y * mix(0.55, lay.z, lay.w);
    diffuseColor.rgb = mix(fired * tint, glazed, glazeAmount * 0.92);`,
  stone: `
    float luma = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(vec3(0.085, 0.072, 0.06), vec3(0.50, 0.435, 0.345), smoothstep(0.02, 0.32, luma));
    #ifdef PAVING
      if (vWp.z < 6.0 && vWp.z > END_Z) {
        // A dark runner with turquoise insets marks the walking line from vault to vault.
        float ax = abs(vWp.x);
        float border = smoothstep(1.26, 1.28, ax) * smoothstep(1.52, 1.50, ax);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.043, 0.038), border * 0.85);
        vec2 s = vec2(ax - 1.39, mod(vWp.z, 0.6) - 0.3);
        float inset = 1.0 - smoothstep(0.062, 0.07, abs(s.x) + abs(s.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.2, 0.19), inset);
        glazeAmount = max(inset, border * 0.4);
      }
    #endif`,
  tile: "",
  plain: "",
};

export function applyField(material: THREE.MeshStandardMaterial, field: Field, kind: Kind, options: { paving?: boolean; shine?: number } = {}) {
  const shine = options.shine ?? (kind === "stone" ? 1 : kind === "tile" ? 0.9 : 0.12);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, field);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float aAo;\nvarying float vAo;\nvarying vec3 vWp;`)
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 fieldPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fieldPosition = instanceMatrix * fieldPosition;
        #endif
        vWp = (modelMatrix * fieldPosition).xyz;
        vAo = aAo;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${options.paving ? "#define PAVING\n" : ""}${FIELD_GLSL}\n${kind === "vault" ? PATTERN_GLSL : ""}`)
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        int bay = bayOf(vWp.z);
        vec3 tint = vWp.z < END_Z ? vec3(1.12, 1.06, 0.96) : uTint[bay];
        float glazeAmount = 0.0;
        { ${GRADES[kind]}
        }`,
      )
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.2, glazeAmount);`)
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        vec3 worldV = normalize(cameraPosition - vWp);
        vec3 received = daylight(vWp, worldN) * vAo + lamps(vWp, worldN);
        reflectedLight.indirectDiffuse += received * BRDF_Lambert(diffuseColor.rgb) * 1.9;
        reflectedLight.indirectSpecular += glint(vWp, worldN, worldV, roughnessFactor) * vAo * ${shine.toFixed(2)} * (1.0 + glazeAmount * 2.0);`,
      );
  };
  material.customProgramCacheKey = () => `passage-${kind}-${options.paving ? 1 : 0}-${shine}`;
  return material;
}

/** Shaft of sun: ray-marched inside a sheared cylinder, so it always lines up with the skylight. */
export function createShaftMaterial(field: Field, steps: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: field.uTime,
      uColour: { value: new THREE.Color(1, 0.76, 0.46) },
      uStrength: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      varying vec3 vEye;
      void main() {
        vLocal = position;
        vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColour;
      uniform float uStrength;
      varying vec3 vLocal;
      varying vec3 vEye;
      const float TOP = ${OCULUS_Y.toFixed(2)};
      const float R = 1.32;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      vec3 unshear(vec3 p) { float fall = TOP - p.y; return vec3(p.x - fall * (${SUN_SHEAR.x.toFixed(3)}), p.y, p.z - fall * (${SUN_SHEAR.z.toFixed(3)})); }
      float screen(vec2 p) {
        // Soft echo of the lattice bars: the beam is a bundle of thinner beams.
        float a = 1.0;
        for (int i = 0; i < 4; i++) {
          float t = float(i) * 0.7853982;
          float d = abs(abs(dot(p, vec2(cos(t), sin(t)))) - 0.5);
          a *= mix(0.62, 1.0, smoothstep(0.02, 0.16, d));
        }
        return a;
      }
      void main() {
        vec3 a = unshear(vEye);
        vec3 b = unshear(vLocal);
        vec3 d = b - a;
        float qa = dot(d.xz, d.xz);
        float qb = dot(a.xz, d.xz);
        float qc = dot(a.xz, a.xz) - R * R;
        float disc = qb * qb - qa * qc;
        if (disc <= 0.0 || qa < 1e-6) discard;
        float t0 = max(0.0, (-qb - sqrt(disc)) / qa);
        float t1 = min(1.0, (-qb + sqrt(disc)) / qa);
        if (t1 <= t0) discard;
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float sum = 0.0;
        for (int i = 0; i < ${steps}; i++) {
          vec3 p = a + d * mix(t0, t1, (float(i) + jitter) / ${steps.toFixed(1)});
          float r = length(p.xz) / R;
          float body = smoothstep(1.0, 0.7, r) * screen(p.xz);
          float haze = 0.45 + 0.85 * noise(vec3(p.x * 0.9 + uTime * 0.05, p.y * 0.35 - uTime * 0.03, p.z * 0.9));
          float height = mix(0.4, 1.0, smoothstep(0.0, TOP, p.y)) * smoothstep(-0.1, 1.4, p.y);
          sum += body * haze * height;
        }
        float path = length((vLocal - vEye)) * (t1 - t0);
        float near = smoothstep(0.4, 3.5, length(vLocal - vEye) * t1);
        float light = 1.0 - exp(-sum / ${steps.toFixed(1)} * path * 0.17);
        gl_FragColor = vec4(uColour * light * uStrength * near, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Dust lives in beam space, so a mote can never be drawn outside the light. */
export function createDustMaterial(field: Field) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: field.uTime, uScale: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uScale;
      varying float vGlow;
      void main() {
        float y = mod(position.y - uTime * (0.03 + aSeed.x * 0.05), 11.0);
        float a = aSeed.y * 6.2831 + sin(uTime * 0.12 + aSeed.x * 40.0) * 0.5;
        float r = sqrt(aSeed.z) * 1.12;
        float fall = ${OCULUS_Y.toFixed(2)} - y;
        vec3 p = vec3(cos(a) * r + fall * (${SUN_SHEAR.x.toFixed(3)}), y, sin(a) * r + fall * (${SUN_SHEAR.z.toFixed(3)}));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uScale * (9.0 + aSeed.x * 9.0) / -mv.z, 1.0, 5.0 * uScale);
        vGlow = (0.35 + 0.65 * abs(sin(uTime * 0.6 + aSeed.x * 90.0))) * smoothstep(0.1, 1.5, y) * smoothstep(0.6, 2.5, -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.56) * vGlow * smoothstep(0.5, 0.1, d) * 0.55, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float h = max(0.0, normalize(vDir).y);
        vec3 c = mix(vec3(1.9, 1.6, 1.22), vec3(0.42, 0.78, 0.88), smoothstep(0.0, 0.62, h));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Still water that mirrors the court analytically instead of rendering the scene twice. */
export function createWaterMaterial(field: Field) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: field.uTime },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW;
      void main() {
        vec3 view = normalize(cameraPosition - vW);
        vec2 w = vec2(sin(vW.x * 5.0 + uTime * 0.7) + sin(vW.z * 7.3 - uTime * 0.9 + vW.x * 2.0), cos(vW.z * 4.1 + uTime * 0.6) + sin(vW.x * 8.7 + uTime)) * 0.009;
        vec3 n = normalize(vec3(w.x, 1.0, w.y));
        vec3 r = reflect(-view, n);
        vec3 hit = vW + r * ((${COURT_END.toFixed(1)} + 0.35 - vW.z) / min(-0.02, r.z));
        vec3 sky = mix(vec3(1.7, 1.45, 1.1), vec3(0.4, 0.75, 0.85), smoothstep(0.0, 0.6, r.y));
        float wall = abs(hit.x) < 4.6 ? 11.0 : 8.6;
        vec3 brick = vec3(0.62, 0.37, 0.2) * 1.1;
        float shade = smoothstep(3.2, 2.9, abs(hit.x)) * smoothstep(7.4, 6.6, hit.y + abs(hit.x) * 0.7);
        brick = mix(brick, vec3(0.14, 0.2, 0.18), shade * 0.8);
        vec3 mirror = mix(brick, sky, smoothstep(wall - 0.2, wall + 0.2, hit.y));
        float f = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(n, view)), 4.0);
        vec3 c = mix(vec3(0.012, 0.20, 0.19) * 1.5, mirror, clamp(f * 1.1, 0.0, 0.92));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function createSun(quality: { shadow: number }) {
  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.8, 0.55), 15);
  const middle = (8 + PASSAGE_END - 34) / 2;
  sun.target.position.set(0, 4, middle);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIRECTION, 60);
  sun.castShadow = true;
  // Light space is turned so that the long side of the shadow map follows the passage.
  sun.shadow.camera.up.set(1, 0, 0);
  sun.shadow.camera.left = middle - 10;
  sun.shadow.camera.right = -(middle - 10);
  sun.shadow.camera.top = 13;
  sun.shadow.camera.bottom = -13;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 90;
  sun.shadow.mapSize.set(quality.shadow, quality.shadow / 4);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  return sun;
}
