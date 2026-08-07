import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import * as K from './kepler.js';
import { SUN, PLANETS, COMETS, MINOR_BODIES } from './data.js';
import {
  planetMaterial, cloudMaterial, atmosphereMaterial,
  sunMaterial, coronaMaterial, ringMaterial, shared,
} from './procedural.js';
import { createStarfield } from './starfield.js';
import { createHUD } from './hud.js';

// ─────────────────────────────────────────────────────────── scale & settings

const AU = 1000;                       // world units per astronomical unit
const KM = AU / K.AU_KM;               // world units per kilometre

const settings = {
  planetScale: 340,   // radius exaggeration for planets and moons
  sunScale: 12,       // the Sun needs far less help
  compress: 0,        // 0 = true orbital distances, 1 = compressed for framing
  trueScale: false,
  orbits: true,
  labels: true,
  moons: true,
  belts: true,
  glow: true,
  bloom: true,
};

const state = {
  simTime: Date.now(),
  timeScale: 86400,   // simulated seconds per real second
  paused: false,
  focusId: null,
};

// ───────────────────────────────────────────────────────────── renderer setup

const canvas = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  logarithmicDepthBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.05, 2e7);
const HOME = new THREE.Vector3(0, 2150, 4900);   // resting view: inner system, oblique
camera.position.copy(HOME);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.rotateSpeed = 0.52;
controls.zoomSpeed = 0.9;
controls.minDistance = 0.4;
controls.maxDistance = 1.4e6;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight), 0.72, 0.55, 0.62,
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

scene.add(new THREE.AmbientLight(0x2a3a58, 0.42));
// Decay 0 is a deliberate cheat: true inverse-square light would leave Neptune
// in the dark at 1/900th of Earth's illumination.
const sunLight = new THREE.PointLight(0xfff2dd, 3.9, 0, 0);
scene.add(sunLight);

const starfield = createStarfield();
scene.add(starfield);

// ───────────────────────────────────────────────────────────────── geometry

const SPHERE = new THREE.SphereGeometry(1, 64, 48);
const SPHERE_LO = new THREE.SphereGeometry(1, 32, 24);
const PLANE = new THREE.PlaneGeometry(1, 1);

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const ecl = { x: 0, y: 0, z: 0 };

/** Ecliptic (x, y, z-north) in AU → three.js world units (y-up). */
function toScene(p, unitsPerAU, out) {
  return out.set(p.x * unitsPerAU, p.z * unitsPerAU, -p.y * unitsPerAU);
}

/**
 * World units per AU for a body with semi-major axis `a`.
 * Compression pulls the outer system inwards on a power law pinned at 1 AU,
 * so Earth stays put while Neptune comes close enough to share the frame.
 */
function unitsPerAU(a) {
  const compressed = Math.pow(a, 0.42);
  return ((a + (compressed - a) * settings.compress) / a) * AU;
}

const bodies = [];      // every selectable object, in menu order
const labelLayer = document.getElementById('labels');

function makeLabel(name, kind) {
  const el = document.createElement('button');
  el.className = `label label--${kind}`;
  el.innerHTML = `<span class="label__dot"></span><span class="label__text">${name}</span>`;
  labelLayer.appendChild(el);
  return el;
}

// ──────────────────────────────────────────────────────────────── orbit paths

const ORBIT_VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute float pathT;
  varying float vT;
  void main(){
    vT = pathT;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const ORBIT_FRAG = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uColor;
  uniform float uHead, uOpacity;
  varying float vT;
  void main(){
    #include <logdepthbuf_fragment>
    float d = fract(uHead - vT + 1.0);
    float a = (0.09 + 0.85 * exp(-d * 5.5)) * uOpacity;
    gl_FragColor = vec4(uColor * (0.55 + 0.75 * exp(-d * 5.5)), a);
    #include <colorspace_fragment>
  }`;

function makeOrbit(elements, color, opacity = 0.75) {
  const raw = K.samplePath(elements, 0, 720);
  const n = raw.length / 3;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw.length), 3));
  const t = new Float32Array(n);
  for (let i = 0; i < n; i++) t[i] = i / (n - 1);
  geo.setAttribute('pathT', new THREE.BufferAttribute(t, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uHead: { value: 0 },
      uOpacity: { value: opacity },
    },
    vertexShader: ORBIT_VERT,
    fragmentShader: ORBIT_FRAG,
  });

  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.userData = { raw, mat };
  return line;
}

function rescaleOrbit(line, a) {
  const s = unitsPerAU(a);
  const raw = line.userData.raw;
  const arr = line.geometry.attributes.position.array;
  for (let i = 0; i < raw.length; i += 3) {
    arr[i] = raw[i] * s;
    arr[i + 1] = raw[i + 2] * s;
    arr[i + 2] = -raw[i + 1] * s;
  }
  line.geometry.attributes.position.needsUpdate = true;
  line.geometry.computeBoundingSphere();
}

// ────────────────────────────────────────────────────────────── body factory

function buildSun() {
  const node = new THREE.Group();
  scene.add(node);

  const mesh = new THREE.Mesh(SPHERE, sunMaterial());
  node.add(mesh);

  const CORONA_SPAN = 5.0;   // quad width in solar radii
  const corona = new THREE.Mesh(PLANE, coronaMaterial(0xffb457, 0.62, 2 / CORONA_SPAN));
  corona.userData.span = CORONA_SPAN;
  corona.renderOrder = 5;
  node.add(corona);

  const body = {
    def: SUN,
    id: 'sun',
    name: 'Sun',
    kind: 'star',
    node, mesh, corona,
    baseRadius: SUN.radiusKm * KM,
    radius: 0,
    worldPos: new THREE.Vector3(),
    label: makeLabel('Sun', 'star'),
    a: 0,
  };
  mesh.userData.bodyId = 'sun';
  corona.userData.bodyId = 'sun';
  bodies.push(body);
  return body;
}

function buildMoon(def, planet) {
  const node = new THREE.Group();
  planet.node.add(node);

  const mesh = new THREE.Mesh(SPHERE_LO, planetMaterial({ surface: def.surface, seed: def.aKm % 97 }));
  const spin = new THREE.Group();
  spin.add(mesh);
  node.add(spin);

  if (def.atmosphere) {
    const atm = new THREE.Mesh(SPHERE_LO, atmosphereMaterial(def.atmosphere));
    atm.userData.atmosphere = true;
    node.add(atm);
  }

  const orbit = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 129 }, (_, i) => {
        const t = (i / 128) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(t), 0, Math.sin(t));
      }),
    ),
    new THREE.LineBasicMaterial({ color: 0x8fa4c8, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  const inclNode = new THREE.Group();
  inclNode.rotation.x = THREE.MathUtils.degToRad(def.inclDeg || 0);
  inclNode.add(orbit);
  planet.node.add(inclNode);

  const moon = {
    def,
    id: def.id,
    name: def.name,
    kind: 'moon',
    parent: planet,
    node, mesh, spin, orbit, inclNode,
    baseRadius: def.radiusKm * KM,
    radius: 0,
    dist: 0,
    worldPos: new THREE.Vector3(),
    label: makeLabel(def.name, 'moon'),
    a: planet.a,
  };
  mesh.userData.bodyId = def.id;
  bodies.push(moon);
  return moon;
}

function buildPlanet(def) {
  const node = new THREE.Group();
  scene.add(node);

  const tilt = new THREE.Group();
  tilt.rotation.z = THREE.MathUtils.degToRad(def.tiltDeg || 0);
  node.add(tilt);

  const spin = new THREE.Group();
  tilt.add(spin);

  const mesh = new THREE.Mesh(SPHERE, planetMaterial({
    surface: def.surface, night: def.night, seed: def.radiusKm % 91,
  }));
  spin.add(mesh);

  let clouds = null;
  if (def.clouds) {
    clouds = new THREE.Mesh(SPHERE, cloudMaterial(def.clouds));
    clouds.renderOrder = 2;
    tilt.add(clouds);
  }

  let atmosphere = null;
  if (def.atmosphere) {
    atmosphere = new THREE.Mesh(SPHERE, atmosphereMaterial(def.atmosphere));
    atmosphere.renderOrder = 3;
    node.add(atmosphere);
  }

  let rings = null;
  if (def.rings) {
    const geo = new THREE.RingGeometry(def.rings.innerR, def.rings.outerR, 256, 12);
    rings = new THREE.Mesh(geo, ringMaterial(def.rings));
    rings.rotation.x = -Math.PI / 2;
    rings.renderOrder = 1;
    tilt.add(rings);
  }

  const halo = new THREE.Mesh(PLANE, coronaMaterial(def.color, 0.85));
  halo.renderOrder = 6;
  node.add(halo);

  const orbit = makeOrbit(def.elements, def.color, def.kind === 'dwarf' ? 0.42 : 0.72);
  scene.add(orbit);

  const body = {
    def,
    id: def.id,
    name: def.name,
    kind: def.kind,
    node, tilt, spin, mesh, clouds, atmosphere, rings, halo, orbit,
    baseRadius: def.radiusKm * KM,
    radius: 0,
    flattening: def.flattening || 0,
    worldPos: new THREE.Vector3(),
    label: makeLabel(def.name, def.kind),
    a: def.elements.a,
    moons: [],
  };
  mesh.userData.bodyId = def.id;
  halo.userData.bodyId = def.id;
  bodies.push(body);

  rescaleOrbit(orbit, body.a);
  if (settings.moons && def.moons) def.moons.forEach((m) => body.moons.push(buildMoon(m, body)));
  return body;
}

function buildComet(def) {
  const node = new THREE.Group();
  scene.add(node);

  const mesh = new THREE.Mesh(SPHERE_LO, new THREE.MeshStandardMaterial({
    color: 0x6f7f8c, roughness: 1, metalness: 0,
  }));
  node.add(mesh);

  const coma = new THREE.Mesh(PLANE, coronaMaterial(0xbfe9ff, 0.9));
  coma.renderOrder = 6;
  node.add(coma);

  const makeTail = (color, intensity) => {
    const geo = new THREE.ConeGeometry(1, 1, 28, 1, true);
    geo.translate(0, -0.5, 0);   // apex at the nucleus, base trailing away
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uIntensity: { value: intensity },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vPos;
        void main(){
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec3 vPos;
        void main(){
          #include <logdepthbuf_fragment>
          float t = clamp(-vPos.y, 0.0, 1.0);
          float r = length(vPos.xz) / max(t, 1e-3);
          float a = pow(1.0 - t, 1.4) * exp(-r * r * 2.2) * uIntensity;
          gl_FragColor = vec4(uColor * a * 1.6, a);
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = 4;
    node.add(m);
    return m;
  };

  const ionTail = makeTail(0x8fd8ff, 0.55);
  const dustTail = makeTail(0xffe0b0, 0.34);

  const orbit = makeOrbit(
    { a: def.elements.a, e: def.elements.e, I: def.elements.I, L: 0, w: def.elements.w, O: def.elements.O },
    0x7fd4ff, 0.32,
  );
  scene.add(orbit);

  const body = {
    def,
    id: def.id,
    name: def.name,
    kind: 'comet',
    node, mesh, coma, ionTail, dustTail, orbit,
    baseRadius: Math.max(def.radiusKm, 40) * KM,
    radius: 0,
    worldPos: new THREE.Vector3(),
    label: makeLabel(def.name, 'comet'),
    a: def.elements.a,
    oe: {
      a: def.elements.a,
      e: def.elements.e,
      I: def.elements.I * K.DEG,
      O: def.elements.O * K.DEG,
      argPeri: (def.elements.w - def.elements.O) * K.DEG,
      M: 0,
    },
  };
  coma.userData.bodyId = def.id;
  bodies.push(body);
  rescaleOrbit(orbit, body.a);
  return body;
}

// ─────────────────────────────────────────────────────────────── minor bodies

const BELT_VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 orb;      // a (AU), e, inclination, phase
  attribute vec2 extra;    // node, brightness
  uniform float uDays, uAU, uCompress, uSize, uPixelRatio;
  varying float vBright;
  void main(){
    float a = orb.x, e = orb.y, inc = orb.z;
    float n = 6.2831853 / (365.256 * pow(a, 1.5));
    float M = orb.w + n * uDays;
    float nu = M + 2.0 * e * sin(M) + 1.25 * e * e * sin(2.0 * M);
    float r = a * (1.0 - e * e) / (1.0 + e * cos(nu));
    vec3 p = vec3(r * cos(nu), 0.0, -r * sin(nu));

    float ci = cos(inc), si = sin(inc);
    p = vec3(p.x, p.z * si, p.z * ci);
    float cn = cos(extra.x), sn = sin(extra.x);
    p = vec3(p.x * cn - p.z * sn, p.y, p.x * sn + p.z * cn);

    float comp = pow(a, 0.42);
    float f = (a + (comp - a) * uCompress) / a;
    vec4 mv = modelViewMatrix * vec4(p * f * uAU, 1.0);
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
    vBright = extra.y;
    gl_PointSize = uSize * uPixelRatio * (1.0 + extra.y) / max(1.0, -mv.z * 0.00012);
  }`;

const BELT_FRAG = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vBright;
  void main(){
    #include <logdepthbuf_fragment>
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float a = exp(-r2 * 12.0) * uOpacity * (0.35 + vBright);
    gl_FragColor = vec4(uColor * a, a);
    #include <colorspace_fragment>
  }`;

function createBelt({ count, inner, outer, thickness }, { color, size, opacity, eMax, seed }) {
  const orb = new Float32Array(count * 4);
  const extra = new Float32Array(count * 2);
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < count; i++) {
    // Kirkwood-ish clumping: bias towards the middle of the belt.
    const u = (rnd() + rnd() + rnd()) / 3;
    orb[i * 4] = inner + (outer - inner) * u;
    orb[i * 4 + 1] = rnd() * eMax;
    orb[i * 4 + 2] = (rnd() - 0.5) * 2 * thickness;
    orb[i * 4 + 3] = rnd() * Math.PI * 2;
    extra[i * 2] = rnd() * Math.PI * 2;
    extra[i * 2 + 1] = Math.pow(rnd(), 2.2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('orb', new THREE.BufferAttribute(orb, 4));
  geo.setAttribute('extra', new THREE.BufferAttribute(extra, 2));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uDays: { value: 0 },
      uAU: { value: AU },
      uCompress: { value: settings.compress },
      uSize: { value: size },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: BELT_VERT,
    fragmentShader: BELT_FRAG,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return pts;
}

const asteroidBelt = createBelt(MINOR_BODIES.asteroidBelt, {
  color: 0xc9b08a, size: 2.2, opacity: 0.85, eMax: 0.22, seed: 12345,
});
const kuiperBelt = createBelt(MINOR_BODIES.kuiperBelt, {
  color: 0x9fc4e8, size: 1.7, opacity: 0.42, eMax: 0.18, seed: 98765,
});

// ─────────────────────────────────────────────────────────────── build scene

const sun = buildSun();
const planets = PLANETS.map(buildPlanet);
const comets = COMETS.map(buildComet);
const byId = new Map(bodies.map((b) => [b.id, b]));

function applyScales() {
  const pScale = settings.trueScale ? 1 : settings.planetScale;
  const sScale = settings.trueScale ? 1 : settings.sunScale;

  sun.radius = sun.baseRadius * sScale;
  sun.mesh.scale.setScalar(sun.radius);
  sunLight.position.set(0, 0, 0);

  for (const p of planets) {
    p.radius = p.baseRadius * pScale;
    const f = 1 - p.flattening;
    p.mesh.scale.set(p.radius, p.radius * f, p.radius);
    if (p.clouds) p.clouds.scale.set(p.radius * 1.012, p.radius * f * 1.012, p.radius * 1.012);
    if (p.atmosphere) p.atmosphere.scale.set(p.radius * 1.035, p.radius * f * 1.035, p.radius * 1.035);
    if (p.rings) {
      p.rings.scale.setScalar(p.radius);
      p.rings.material.uniforms.uPlanetR.value = 1.0;
    }
    rescaleOrbit(p.orbit, p.a);

    for (const m of p.moons) {
      m.radius = m.baseRadius * pScale;
      m.mesh.scale.setScalar(m.radius);
      const ratio = m.def.aKm / p.def.radiusKm;
      const compact = 2.4 + 3.6 * Math.log(1 + ratio / 6);
      m.dist = p.radius * (settings.trueScale ? ratio : compact);
      m.inclNode.scale.setScalar(m.dist);
      m.node.children.forEach((c) => {
        if (c.userData.atmosphere) c.scale.setScalar(m.radius * 1.045);
      });
    }
  }

  for (const c of comets) {
    c.radius = Math.max(c.baseRadius * pScale, 0.6);
    c.mesh.scale.setScalar(c.radius);
    rescaleOrbit(c.orbit, c.a);
  }

  asteroidBelt.material.uniforms.uCompress.value = settings.compress;
  kuiperBelt.material.uniforms.uCompress.value = settings.compress;
}
applyScales();

// ──────────────────────────────────────────────────────────────── simulation

const sunWorld = new THREE.Vector3();

function updateBodies(jd) {
  const T = K.centuries(jd);
  const days = jd - K.J2000;

  sunWorld.set(0, 0, 0);

  // Sun spin (differential rotation ignored — one rate is plenty).
  sun.mesh.rotation.y = ((days * 24) / SUN.rotationHours) * Math.PI * 2;
  sun.worldPos.set(0, 0, 0);

  for (const p of planets) {
    const oe = K.elementsAt(p.def.elements, T);
    const E = K.solveKepler(oe.M, oe.e);
    K.orbitalToEcliptic(oe, E, ecl);
    toScene(ecl, unitsPerAU(p.a), p.node.position);

    p.rAU = Math.hypot(ecl.x, ecl.y, ecl.z);
    p.speed = K.visViva(p.rAU, oe.a);
    p.node.getWorldPosition(p.worldPos);

    p.spin.rotation.y = ((days * 24) / p.def.rotationHours) * Math.PI * 2;
    if (p.clouds) p.clouds.rotation.y = p.spin.rotation.y * 0.92;
    p.orbit.material.uniforms.uHead.value = (E / (Math.PI * 2) + 1) % 1;

    if (p.rings) {
      tmpV.copy(sunWorld);
      p.rings.worldToLocal(tmpV);
      p.rings.material.uniforms.uSunLocal.value.copy(tmpV);
    }

    for (const m of p.moons) {
      const ang = (days / m.def.periodDays) * Math.PI * 2;
      const ci = Math.cos(THREE.MathUtils.degToRad(m.def.inclDeg || 0));
      const si = Math.sin(THREE.MathUtils.degToRad(m.def.inclDeg || 0));
      const x = Math.cos(ang) * m.dist;
      const z = Math.sin(ang) * m.dist;
      m.node.position.set(x, z * si, z * ci);
      m.spin.rotation.y = ang; // tidally locked
      m.node.getWorldPosition(m.worldPos);
    }
  }

  for (const c of comets) {
    c.oe.M = K.wrapPi(((jd - c.def.periJD) / c.def.periodDays) * Math.PI * 2);
    const E = K.solveKepler(c.oe.M, c.oe.e);
    K.orbitalToEcliptic(c.oe, E, ecl);
    toScene(ecl, unitsPerAU(c.a), c.node.position);
    c.rAU = Math.hypot(ecl.x, ecl.y, ecl.z);
    c.speed = K.visViva(c.rAU, c.oe.a);
    c.node.getWorldPosition(c.worldPos);
    c.orbit.material.uniforms.uHead.value = (E / (Math.PI * 2) + 1) % 1;

    // Activity switches on inside ~4 AU and scales steeply with insolation.
    const act = THREE.MathUtils.clamp(2.6 / (c.rAU * c.rAU) - 0.06, 0, 1.6);
    const away = tmpV.copy(c.worldPos).normalize();
    const len = 26 * AU * 0.012 * act;
    for (const [tail, width, k] of [[c.ionTail, 0.16, 1.0], [c.dustTail, 0.34, 0.62]]) {
      tail.visible = act > 0.02;
      tail.scale.set(len * width, len * k, len * width);
      tail.quaternion.setFromUnitVectors(tmpV2.set(0, -1, 0), away);
      tail.material.uniforms.uIntensity.value = (k === 1 ? 0.6 : 0.4) * Math.min(1, act);
    }
    c.coma.material.uniforms.uIntensity.value = 0.25 + act * 0.9;
    c.comaScale = c.radius * 3 + act * 150;
  }

  asteroidBelt.material.uniforms.uDays.value = days;
  kuiperBelt.material.uniforms.uDays.value = days;
}

/** Billboards, halo sizing and the view-space sun direction. */
function updateBillboards() {
  camera.getWorldPosition(tmpV2);

  // Direction towards the Sun in view space. The camera is what we zoom in with,
  // so using its position keeps the terminator exact wherever you are standing.
  shared.uSunDirView.value.copy(sunWorld).sub(tmpV2).normalize()
    .transformDirection(camera.matrixWorldInverse);

  const q = camera.quaternion;
  const fitPixels = (dist) => dist * Math.tan((camera.fov * Math.PI) / 360) * 2 / window.innerHeight;

  sun.corona.quaternion.copy(q);
  sun.corona.scale.setScalar(sun.radius * sun.corona.userData.span);
  sun.corona.visible = settings.glow;

  for (const p of planets) {
    p.halo.quaternion.copy(q);
    const dist = p.worldPos.distanceTo(tmpV2);
    const px = fitPixels(dist);
    const apparent = p.radius / px;                       // radius in pixels
    const target = Math.max(p.radius * 3.4, px * 9);
    p.halo.scale.setScalar(target);
    p.halo.material.uniforms.uInner.value = Math.min(0.8, (p.radius * 2) / target);
    p.halo.material.uniforms.uIntensity.value =
      settings.glow ? THREE.MathUtils.clamp(1.15 - apparent / 26, 0, 1) * 0.9 : 0;
    p.halo.visible = settings.glow && apparent < 30;
  }

  for (const c of comets) {
    c.coma.quaternion.copy(q);
    const dist = c.worldPos.distanceTo(tmpV2);
    c.coma.scale.setScalar(Math.max(c.comaScale, fitPixels(dist) * 12));
  }
}

// ──────────────────────────────────────────────────────────────────── labels

const ndc = new THREE.Vector3();
const projected = bodies.map(() => ({ x: 0, y: 0, dist: 0, px: 0, alpha: 0 }));

function updateLabels() {
  const show = settings.labels;
  labelLayer.style.display = show ? '' : 'none';
  if (!show) return;

  const w = window.innerWidth / 2;
  const h = window.innerHeight / 2;
  const perPixel = Math.tan((camera.fov * Math.PI) / 360) * 2 / window.innerHeight;
  camera.getWorldPosition(tmpV2);

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const p = projected[i];
    p.alpha = 0;
    if (b.kind === 'moon' && !settings.moons) continue;

    ndc.copy(b.worldPos).project(camera);
    p.dist = b.worldPos.distanceTo(tmpV2);
    p.x = ndc.x * w + w;
    p.y = -ndc.y * h + h;
    p.px = (b.radius || 0) / (p.dist * perPixel);

    if (ndc.z > 1 || ndc.z < -1) continue;
    if (Math.abs(ndc.x) > 1.08 || Math.abs(ndc.y) > 1.08) continue;

    // Fade out once a body is big enough on screen to speak for itself.
    let alpha = 1;
    if (b.kind === 'moon') alpha = THREE.MathUtils.clamp((p.px - 0.8) / 4, 0, 1);
    if (p.px > 220) alpha *= THREE.MathUtils.clamp((520 - p.px) / 300, 0, 1);
    p.alpha = alpha;
  }

  // Hide anything sitting behind a nearer disc — otherwise Halley's label
  // ends up pinned to the middle of Jupiter.
  for (let i = 0; i < bodies.length; i++) {
    const p = projected[i];
    if (p.alpha < 0.03) continue;
    for (let j = 0; j < bodies.length; j++) {
      if (i === j) continue;
      const o = projected[j];
      if (o.px < 6 || o.dist >= p.dist) continue;
      if (Math.hypot(p.x - o.x, p.y - o.y) < o.px * 0.95) { p.alpha = 0; break; }
    }
  }

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const p = projected[i];
    const el = b.label;
    if (p.alpha < 0.03) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      continue;
    }
    el.style.opacity = String(p.alpha);
    el.style.pointerEvents = 'auto';
    el.classList.toggle('is-selected', state.focusId === b.id);
    el.style.transform = `translate(-50%, -50%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  }
}

// ───────────────────────────────────────────────────────────── camera focus

const focusState = {
  body: null,
  last: new THREE.Vector3(),
  approach: 0,
  desired: 0,
};

function focusBody(id, { instant = false } = {}) {
  const b = id ? byId.get(id) : null;
  state.focusId = b ? b.id : null;

  if (!b) {
    focusState.body = null;
    controls.minDistance = 0.4;
    hud.setSelection(null);
    return;
  }
  focusState.body = b;
  focusState.last.copy(b.worldPos);
  focusState.desired = b.kind === 'comet'
    ? Math.max(b.comaScale * 2.4, 80)
    : Math.max(b.radius * 5.5, 1.2);
  focusState.approach = instant ? 0 : 1;
  controls.minDistance = Math.max(b.radius * 1.25, 0.2);
  hud.setSelection(b);

  if (instant) {
    tmpV.copy(camera.position).sub(controls.target).normalize().multiplyScalar(focusState.desired);
    camera.position.copy(b.worldPos).add(tmpV);
    controls.target.copy(b.worldPos);
  }
}

function trackFocus(dt) {
  const b = focusState.body;
  if (!b) return;

  // Rigid follow: carry the camera along with the body, then ease the target in.
  tmpV.copy(b.worldPos).sub(focusState.last);
  camera.position.add(tmpV);
  focusState.last.copy(b.worldPos);

  const k = 1 - Math.exp(-dt * 4.5);
  controls.target.lerp(b.worldPos, k);

  if (focusState.approach > 0) {
    tmpV.copy(camera.position).sub(b.worldPos);
    const d = tmpV.length() || 1;
    tmpV.multiplyScalar(focusState.desired / d);
    tmpV.add(b.worldPos);
    camera.position.lerp(tmpV, 1 - Math.exp(-dt * 2.2));
    if (Math.abs(d - focusState.desired) / focusState.desired < 0.02) focusState.approach = 0;
  }
}

// ─────────────────────────────────────────────────────────────── interaction

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDown = null;

function pickAt(x, y) {
  pointer.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const targets = [];
  for (const b of bodies) {
    if (b.kind === 'moon' && !settings.moons) continue;
    if (b.mesh) targets.push(b.mesh);
    if (b.halo && b.halo.visible) targets.push(b.halo);
    if (b.coma) targets.push(b.coma);
  }
  const hit = raycaster.intersectObjects(targets, false)[0];
  return hit ? hit.object.userData.bodyId : null;
}

canvas.addEventListener('pointerdown', (e) => { pointerDown = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!pointerDown) return;
  const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
  const quick = performance.now() - pointerDown.t < 400;
  pointerDown = null;
  if (moved > 5 || !quick) return;
  const id = pickAt(e.clientX, e.clientY);
  if (id) focusBody(id);
});
canvas.addEventListener('pointermove', (e) => {
  if (pointerDown) return;
  canvas.style.cursor = pickAt(e.clientX, e.clientY) ? 'pointer' : '';
});
canvas.addEventListener('dblclick', () => focusBody(null));

for (const b of bodies) {
  b.label.addEventListener('click', (e) => { e.stopPropagation(); focusBody(b.id); });
}

// ────────────────────────────────────────────────────────────────────── HUD

const hud = createHUD({
  bodies,
  state,
  settings,
  actions: {
    focus: focusBody,
    setTimeScale(v) { state.timeScale = v; },
    setPaused(v) { state.paused = v; },
    resetTime() { state.simTime = Date.now(); },
    jumpDays(d) { state.simTime += d * K.DAY_MS; },
    changeSetting(key, value) {
      settings[key] = value;
      if (['trueScale', 'planetScale', 'sunScale', 'compress'].includes(key)) applyScales();
      if (key === 'bloom') bloom.enabled = value;
      if (key === 'orbits') {
        for (const b of bodies) {
          if (b.orbit) b.orbit.visible = value;
          if (b.inclNode) b.inclNode.visible = value && settings.moons;
        }
      }
      if (key === 'moons') {
        for (const p of planets) {
          for (const m of p.moons) {
            m.node.visible = value;
            m.inclNode.visible = value && settings.orbits;
          }
        }
      }
      if (key === 'belts') {
        asteroidBelt.visible = value;
        kuiperBelt.visible = value;
      }
      if (key === 'glow') starfield.userData.material.uniforms.uBrightness.value = value ? 1 : 0.72;
    },
  },
});

// ───────────────────────────────────────────────────────────────── main loop

const clock = new THREE.Clock();
let intro = 1;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);

  if (!state.paused) state.simTime += dt * state.timeScale * 1000;

  const jd = K.julianDate(state.simTime);
  updateBodies(jd);

  // Gentle fly-in on first load.
  if (intro > 0) {
    intro = Math.max(0, intro - dt * 0.42);
    const e = intro * intro * intro;
    camera.position.setLength(HOME.length() + e * 260000);
  }

  trackFocus(dt);
  controls.update();
  updateBillboards();
  updateLabels();

  shared.uTime.value += dt;
  starfield.userData.material.uniforms.uTime.value += dt;
  starfield.position.copy(camera.position);

  hud.update({ jd, simTime: state.simTime });
  composer.render();
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  const pr = renderer.getPixelRatio();
  starfield.userData.material.uniforms.uPixelRatio.value = pr;
  asteroidBelt.material.uniforms.uPixelRatio.value = pr;
  kuiperBelt.material.uniforms.uPixelRatio.value = pr;
}
window.addEventListener('resize', onResize);
onResize();

focusBody(null);
animate();

document.getElementById('boot')?.classList.add('is-hidden');

// Handy for tinkering from the console.
window.orrery = { scene, camera, controls, state, settings, bodies, byId, focusBody, applyScales };
