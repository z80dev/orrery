// Procedural surfaces. Everything is generated on the GPU — no texture downloads,
// no loading screen, and every planet stays sharp at any zoom level.

import * as THREE from 'three';

/** Uniforms shared by every procedural material (updated once per frame). */
export const shared = {
  uSunDirView: { value: new THREE.Vector3(0, 0, 1) },
  uTime: { value: 0 },
};

const NOISE = /* glsl */ `
vec3 hash33(vec3 p){
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)),
           dot(p, vec3(269.5, 183.3, 246.1)),
           dot(p, vec3(113.5, 271.9, 124.6)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}
float gnoise(vec3 p){
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dot(hash33(i + vec3(0,0,0)), f - vec3(0,0,0)),
                     dot(hash33(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
                 mix(dot(hash33(i + vec3(0,1,0)), f - vec3(0,1,0)),
                     dot(hash33(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
             mix(mix(dot(hash33(i + vec3(0,0,1)), f - vec3(0,0,1)),
                     dot(hash33(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
                 mix(dot(hash33(i + vec3(0,1,1)), f - vec3(0,1,1)),
                     dot(hash33(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z);
}
float fbm(vec3 p, int oct){
  float a = 0.5, s = 0.0, norm = 0.0;
  for (int i = 0; i < 8; i++){
    if (i >= oct) break;
    s += a * gnoise(p);
    norm += a;
    p *= 2.02;
    a *= 0.5;
  }
  return s / max(norm, 1e-4);
}
float ridge(vec3 p, int oct){
  float a = 0.5, s = 0.0, norm = 0.0;
  for (int i = 0; i < 8; i++){
    if (i >= oct) break;
    s += a * (1.0 - abs(gnoise(p)));
    norm += a;
    p *= 2.13;
    a *= 0.5;
  }
  return s / max(norm, 1e-4);
}
float angDelta(float a, float b){
  float d = abs(a - b);
  return min(d, 6.2831853 - d);
}
`;

const STYLE_INDEX = { cratered: 0, terran: 1, banded: 2, desert: 3, icy: 4, volcanic: 5 };

/**
 * A MeshStandardMaterial with its albedo (and roughness) replaced by a
 * procedural field. Using onBeforeCompile keeps three's real lighting,
 * shadows and tone mapping intact.
 */
export function planetMaterial(cfg = {}) {
  const s = cfg.surface || {};
  const style = STYLE_INDEX[s.style] ?? 0;
  const cols = (s.colors || [0x555555, 0x999999, 0xdddddd]).map((c) => new THREE.Color(c));
  const spot = s.spot;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: s.roughness ?? 0.92,
    metalness: 0.0,
  });

  const uniforms = {
    uColA: { value: cols[0] },
    uColB: { value: cols[1] },
    uColC: { value: cols[2] },
    uDetail: { value: s.detail ?? 2.4 },
    uSeed: { value: cfg.seed ?? Math.random() * 100 },
    uBands: { value: s.bands ?? 8 },
    uTurb: { value: s.turbulence ?? 1.0 },
    uPolar: { value: s.polar ?? 0.0 },
    uStyle: { value: style },
    uNight: { value: cfg.night ? 1 : 0 },
    uSpot: { value: spot ? new THREE.Vector4(spot.lat, spot.lon, spot.size, 1) : new THREE.Vector4(0, 0, 0, 0) },
    uSpotCol: { value: new THREE.Color(spot ? spot.color : 0xffffff) },
    uSunDirView: shared.uSunDirView,
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObjPos;
        uniform vec3 uColA, uColB, uColC, uSpotCol, uSunDirView;
        uniform float uDetail, uSeed, uBands, uTurb, uPolar;
        uniform int uStyle, uNight;
        uniform vec4 uSpot;
        float gLand = 0.0;
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 p = normalize(vObjPos);
          vec3 q = p * uDetail + uSeed;
          float lat = p.y;
          vec3 col = uColB;

          if (uStyle == 2) {                       // gas / ice giant bands
            float warp = fbm(p * (1.6 + uTurb * 2.4) + uSeed, 5) * 0.16 * uTurb;
            float y = clamp(lat + warp, -1.0, 1.0);
            float b = 0.5 + 0.5 * sin(y * uBands * 3.14159265 + uSeed);
            b = pow(b, 1.3);
            col = mix(uColA, uColB, b);
            float streak = fbm(vec3(p.x * 14.0, y * 70.0, p.z * 14.0), 4);
            col *= 0.88 + 0.24 * (0.5 + 0.5 * streak);
            col = mix(col, uColC, smoothstep(0.55, 1.0, abs(y)) * 0.55);
            if (uSpot.w > 0.5) {
              float lon = atan(p.z, p.x);
              vec2 d = vec2(angDelta(lon, uSpot.y) * 0.42, lat - uSpot.x);
              float m = 1.0 - smoothstep(uSpot.z * 0.55, uSpot.z, length(d));
              float swirl = 0.5 + 0.5 * fbm(p * 9.0 + 4.0, 3);
              col = mix(col, uSpotCol * (0.7 + 0.6 * swirl), m * 0.92);
            }
            gLand = 1.0;
          } else if (uStyle == 1) {                // Earth-like
            float n = fbm(q, 6);
            float land = smoothstep(0.015, 0.075, n);
            float depth = smoothstep(-0.25, 0.05, n);
            vec3 ocean = mix(uColA * 0.55, uColA * 1.15, depth);
            vec3 ground = mix(uColB, uColB * 0.55 + vec3(0.24, 0.19, 0.08),
                              smoothstep(0.06, 0.3, n));
            ground = mix(ground, vec3(0.62, 0.55, 0.36),
                         smoothstep(0.25, 0.6, fbm(q * 2.3 + 9.0, 4)) * 0.55);
            col = mix(ocean, ground, land);
            float ice = smoothstep(0.68, 0.86, abs(lat) - 0.10 * n);
            col = mix(col, uColC, ice);
            gLand = land;
          } else if (uStyle == 4) {                // icy
            float cracks = ridge(q * 1.7, 5);
            float dirt = fbm(q * 0.8 + 3.0, 4);
            col = mix(uColC, uColB, smoothstep(0.35, 0.75, dirt) * 0.7);
            col = mix(col, uColA, smoothstep(0.82, 0.98, cracks) * 0.85);
            gLand = 1.0;
          } else if (uStyle == 5) {                // volcanic / sulfurous
            float n = fbm(q, 5);
            float blot = smoothstep(-0.1, 0.25, fbm(q * 2.2 + 7.0, 4));
            col = mix(uColA, uColB, smoothstep(-0.3, 0.35, n));
            col = mix(col, uColC, blot * 0.6);
            col *= 0.86 + 0.28 * ridge(q * 5.0, 3);
            gLand = 1.0;
          } else {                                  // cratered / desert rock
            float n = fbm(q, 6);
            float m = fbm(q * 3.4 + 11.0, 4);
            col = mix(uColA, uColB, smoothstep(-0.22, 0.3, n));
            col = mix(col, uColC, smoothstep(0.4, 0.85, m) * 0.45);
            float rims = smoothstep(0.62, 0.78, ridge(q * 3.0 + 5.0, 4));
            col *= 0.82 + 0.34 * m;
            col += rims * 0.09;
            if (uPolar > 0.0) {
              float cap = smoothstep(1.0 - uPolar * 0.5, 1.0 - uPolar * 0.14,
                                     abs(lat) - 0.08 * n);
              col = mix(col, uColC, cap);
            }
            gLand = 1.0;
          }
          diffuseColor.rgb *= col;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uStyle == 1) roughnessFactor = mix(0.22, 0.95, gLand);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uNight == 1) {
          float d = dot(normal, normalize(uSunDirView));
          float night = smoothstep(0.08, -0.22, d);
          vec3 p = normalize(vObjPos);
          float pop = smoothstep(0.55, 0.95, fbm(p * 26.0 + 2.0, 3));
          float belt = 1.0 - smoothstep(0.35, 0.85, abs(p.y));
          totalEmissiveRadiance += vec3(1.0, 0.78, 0.42) * gLand * pop * belt * night * 1.6;
        }
        #include <opaque_fragment>`,
      );

    mat.userData.shader = shader;
  };

  mat.customProgramCacheKey = () => `procedural-${style}-${cfg.night ? 1 : 0}-${spot ? 1 : 0}`;
  return mat;
}

/** Drifting cloud deck: a slightly larger transparent shell. */
export function cloudMaterial(cfg) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(cfg.color) },
      uOpacity: { value: cfg.opacity ?? 0.7 },
      uDetail: { value: cfg.detail ?? 2.5 },
      uTime: shared.uTime,
      uSpeed: { value: cfg.speed ?? 0.3 },
      uSunDirView: shared.uSunDirView,
      uCoverage: { value: cfg.coverage ?? 0.5 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vObjPos;
      varying vec3 vNormalV;
      void main(){
        vObjPos = position;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      uniform vec3 uColor, uSunDirView;
      uniform float uOpacity, uDetail, uTime, uSpeed, uCoverage;
      varying vec3 vObjPos;
      varying vec3 vNormalV;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 p = normalize(vObjPos);
        float t = uTime * uSpeed;
        vec3 q = p * uDetail * 2.2 + vec3(t * 0.15, 0.0, t * 0.05);
        float n = fbm(q, 6) + 0.35 * fbm(q * 3.7 + 5.0, 4);
        float a = smoothstep(uCoverage * 0.16, uCoverage * 0.16 + 0.30, n);
        a *= mix(0.55, 1.0, smoothstep(0.9, 0.15, abs(p.y)));
        float lit = clamp(dot(normalize(vNormalV), normalize(uSunDirView)), 0.0, 1.0);
        lit = pow(lit, 0.7) * 0.95 + 0.05;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor * lit, a * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
}

/** Fresnel rim used for atmospheric limb glow. */
export function atmosphereMaterial(cfg) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(cfg.color) },
      uStrength: { value: cfg.strength ?? 1.0 },
      uPower: { value: cfg.power ?? 2.6 },
      uSunDirView: shared.uSunDirView,
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main(){
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mv.xyz;
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uColor, uSunDirView;
      uniform float uStrength, uPower;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 n = normalize(-vNormalV);
        vec3 v = normalize(-vViewPos);
        float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), uPower);
        // Fall to nothing across the terminator, or the shell reads as a
        // detached bubble on the night side.
        float lit = clamp(dot(n, normalize(uSunDirView)) * 1.15 + 0.06, 0.0, 1.0);
        lit = pow(lit, 1.35);
        gl_FragColor = vec4(uColor * rim * lit * uStrength, rim * lit);
        #include <colorspace_fragment>
      }`,
  });
}

/** Photosphere: granulation, limb darkening, and a slow convective churn. */
export function sunMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uCore: { value: new THREE.Color(0xfff6e2) },
      uMid: { value: new THREE.Color(0xffc247) },
      uEdge: { value: new THREE.Color(0xff6b18) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vObjPos;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main(){
        vObjPos = position;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mv.xyz;
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      uniform float uTime;
      uniform vec3 uCore, uMid, uEdge;
      varying vec3 vObjPos;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 p = normalize(vObjPos);
        float t = uTime * 0.06;
        float gran = fbm(p * 12.0 + vec3(t, t * 0.7, -t), 5);
        float cells = ridge(p * 26.0 + vec3(-t * 0.6, t * 0.4, t * 0.2), 4);
        float spots = smoothstep(0.42, 0.62, fbm(p * 3.1 + t * 0.15, 4));

        float h = 0.5 + 0.5 * gran;
        vec3 col = mix(uEdge, uMid, smoothstep(0.2, 0.7, h));
        col = mix(col, uCore, smoothstep(0.62, 1.0, h * 0.62 + cells * 0.55));
        col *= 0.74 + 0.5 * (0.35 + 0.65 * cells);    // granulation contrast
        col *= 1.0 - spots * 0.62;                    // sunspot groups

        float mu = clamp(dot(normalize(vNormalV), normalize(-vViewPos)), 0.0, 1.0);
        col *= 0.46 + 0.54 * pow(mu, 0.6);            // limb darkening
        col += uEdge * pow(1.0 - mu, 3.5) * 0.6;      // chromospheric edge
        gl_FragColor = vec4(col * 1.06, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Camera-facing glow disc that bloom turns into a proper star.
 * `uInner` is the fraction of the quad's radius covered by the body itself —
 * the glow is faded out inside it so it never washes over the surface.
 */
export function coronaMaterial(color = 0xffb457, intensity = 1.0, inner = 0.0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
      uInner: { value: inner },
      uTime: shared.uTime,
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      uniform vec3 uColor;
      uniform float uIntensity, uTime, uInner;
      varying vec2 vUv;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 d = vUv - 0.5;
        float r = length(d) * 2.0;
        if (r > 1.0) discard;
        float clear = smoothstep(uInner * 0.88, uInner * 1.45 + 0.02, r);
        float halo = pow(max(0.0, 1.0 - r), 3.4);
        float core = pow(max(0.0, 1.0 - r), 14.0) * (1.0 - step(0.02, uInner));
        float rim = exp(-pow((r - uInner) * 6.0, 2.0)) * uInner;
        float ang = atan(d.y, d.x);
        float rays = 0.74 + 0.26 * fbm(vec3(cos(ang) * 3.0, sin(ang) * 3.0, uTime * 0.05), 4);
        float a = (halo * 0.42 * rays + core * 0.8 + rim * 0.5) * clear * uIntensity;
        gl_FragColor = vec4(uColor * a * 1.9, a);
        #include <colorspace_fragment>
      }`,
  });
}

/** Ring plane: radial band structure, Cassini-style gaps, and planet shadow. */
export function ringMaterial(cfg) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(cfg.color) },
      uInner: { value: cfg.innerR },
      uOuter: { value: cfg.outerR },
      uOpacity: { value: cfg.opacity ?? 0.85 },
      uNarrow: { value: cfg.narrow ? 1 : 0 },
      uPlanetR: { value: 1.0 },
      uSunLocal: { value: new THREE.Vector3(0, 0, 1e6) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vLocal;
      void main(){
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      uniform vec3 uColor, uSunLocal;
      uniform float uInner, uOuter, uOpacity, uPlanetR;
      uniform int uNarrow;
      varying vec3 vLocal;
      void main(){
        #include <logdepthbuf_fragment>
        float r = length(vLocal.xy);
        float u = (r - uInner) / max(uOuter - uInner, 1e-4);
        if (u < 0.0 || u > 1.0) discard;

        float a;
        vec3 col = uColor;
        if (uNarrow == 1) {
          // A handful of thin, sharply defined ringlets.
          float f = fract(u * 9.0);
          a = smoothstep(0.10, 0.0, abs(f - 0.5) - 0.34) * 0.9;
          a *= 0.5 + 0.5 * fbm(vec3(u * 60.0, 0.0, 0.0), 3);
        } else {
          float fine = 0.5 + 0.5 * sin(u * 210.0 + fbm(vec3(u * 30.0, 0.0, 0.0), 4) * 9.0);
          float coarse = 0.55 + 0.45 * fbm(vec3(u * 9.0, 3.0, 0.0), 5);
          a = coarse * (0.62 + 0.38 * fine);
          a *= smoothstep(0.0, 0.06, u) * smoothstep(1.0, 0.9, u);
          a *= 1.0 - 0.92 * smoothstep(0.035, 0.0, abs(u - 0.63));   // Cassini division
          a *= 1.0 - 0.55 * smoothstep(0.022, 0.0, abs(u - 0.29));   // Maxwell gap
          col *= 0.78 + 0.42 * coarse;
        }

        // Cast the planet's shadow across the ring plane.
        vec3 p = vec3(vLocal.xy, 0.0);
        vec3 s = normalize(uSunLocal - p);
        float t0 = -dot(p, s);
        float shadow = 1.0;
        if (t0 > 0.0) {
          float dmin = length(p + s * t0);
          shadow = mix(0.14, 1.0, smoothstep(uPlanetR * 0.97, uPlanetR * 1.10, dmin));
        }
        col *= shadow;

        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOpacity);
        #include <colorspace_fragment>
      }`,
  });
}
