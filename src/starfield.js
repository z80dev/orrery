// The sky: ~90,000 stars with a blackbody colour distribution, concentrated
// along a galactic plane so the Milky Way reads as a band, plus a faint dust
// glow behind it.

import * as THREE from 'three';

/** Rough blackbody colour for a temperature in Kelvin (1000–40000 K). */
function blackbody(T, out = new THREE.Color()) {
  const t = T / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v) => Math.min(1, Math.max(0, v / 255));
  return out.setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
}

/** Sample a stellar temperature from a plausible (heavily biased) IMF. */
function sampleTemperature(rng) {
  const u = rng();
  if (u < 0.76) return 2600 + rng() * 2400; // M/K dwarfs
  if (u < 0.92) return 5000 + rng() * 1500; // G
  if (u < 0.985) return 6500 + rng() * 3000; // F/A
  return 9500 + rng() * 22000; // B/O giants
}

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createStarfield({ radius = 3.2e6, count = 90000, seed = 7 } = {}) {
  const rng = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);

  // Galactic plane, tilted ~60° from the ecliptic.
  const tilt = new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(60.2));
  tilt.multiply(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(28)));
  const v = new THREE.Vector3();
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // 55% of stars belong to a thin disc population, the rest to the halo.
    const disc = rng() < 0.55;
    let x, y, z;
    if (disc) {
      const a = rng() * Math.PI * 2;
      // Cauchy-ish thickness gives a dense core with soft edges.
      const h = Math.tan((rng() - 0.5) * Math.PI * 0.62) * 0.085;
      const r = 1 / Math.sqrt(1 + h * h);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      y = h * r;
    } else {
      const u = rng() * 2 - 1;
      const a = rng() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      x = s * Math.cos(a);
      y = u;
      z = s * Math.sin(a);
    }
    v.set(x, y, z).applyMatrix4(tilt).multiplyScalar(radius * (0.92 + rng() * 0.16));
    pos[i * 3] = v.x;
    pos[i * 3 + 1] = v.y;
    pos[i * 3 + 2] = v.z;

    blackbody(sampleTemperature(rng), c);
    // Apparent brightness: a long tail of dim stars, a few standouts.
    const mag = Math.pow(rng(), 3.4);
    const bright = 0.20 + mag * 1.5;
    col[i * 3] = c.r * bright;
    col[i * 3 + 1] = c.g * bright;
    col[i * 3 + 2] = c.b * bright;
    size[i] = (0.9 + mag * 5.2) * (disc ? 0.85 : 1.0);
    phase[i] = rng() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('starColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('starSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uScale: { value: 1 },
      uBrightness: { value: 1 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 starColor;
      attribute float starSize;
      attribute float phase;
      uniform float uTime, uPixelRatio, uScale, uBrightness;
      varying vec3 vColor;
      varying float vTwinkle;
      void main(){
        vColor = starColor * uBrightness;
        vTwinkle = 0.82 + 0.18 * sin(uTime * 2.1 + phase) * sin(uTime * 0.7 + phase * 1.7);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        gl_PointSize = starSize * uPixelRatio * uScale;
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vColor;
      varying float vTwinkle;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 d = gl_PointCoord - 0.5;
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float core = exp(-r2 * 26.0);
        float halo = exp(-r2 * 6.0) * 0.30;
        float a = (core + halo) * vTwinkle;
        gl_FragColor = vec4(vColor * a, a);
        #include <colorspace_fragment>
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = -10;
  points.name = 'starfield';

  // Faint nebular glow along the same plane, sitting just behind the stars.
  const glowGeo = new THREE.SphereGeometry(radius * 1.22, 48, 32);
  const glowMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uBrightness: { value: 1 } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vDir;
      uniform float uBrightness;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float n(vec3 p){
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main(){
        #include <logdepthbuf_fragment>
        float band = pow(1.0 - clamp(abs(vDir.y) * 3.1, 0.0, 1.0), 2.6);
        float clouds = n(vDir * 7.0) * 0.6 + n(vDir * 17.0) * 0.3 + n(vDir * 41.0) * 0.1;
        float a = band * smoothstep(0.25, 0.85, clouds) * 0.16 * uBrightness;
        vec3 col = mix(vec3(0.36, 0.42, 0.72), vec3(0.85, 0.72, 0.58), clouds);
        gl_FragColor = vec4(col * a, a);
        #include <colorspace_fragment>
      }`,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.applyMatrix4(tilt);
  glow.frustumCulled = false;
  glow.renderOrder = -11;

  const group = new THREE.Group();
  group.add(glow, points);
  group.userData = { material: mat, glowMaterial: glowMat };
  return group;
}
