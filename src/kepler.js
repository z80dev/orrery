// Keplerian orbital mechanics.
// Elements and rates follow the JPL "Approximate Positions of the Major Planets"
// tables (valid 1800 AD – 2050 AD), expressed in the J2000 ecliptic frame.

export const DEG = Math.PI / 180;
export const J2000 = 2451545.0;
export const AU_KM = 1.495978707e8;
export const GM_SUN = 1.32712440018e20; // m^3 / s^2
export const DAY_MS = 86400000;

/** Julian Date from a JS Date (or epoch milliseconds). */
export function julianDate(date) {
  const ms = date instanceof Date ? date.getTime() : date;
  return ms / DAY_MS + 2440587.5;
}

/** Julian centuries since J2000.0 */
export function centuries(jd) {
  return (jd - J2000) / 36525;
}

/** Wrap an angle into [-PI, PI). */
export function wrapPi(a) {
  return ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
}

/**
 * Solve Kepler's equation M = E - e·sin E by Newton–Raphson.
 * Converges in a handful of iterations even for Halley-class eccentricities.
 */
export function solveKepler(M, e) {
  M = wrapPi(M);
  let E = e < 0.8 ? M + e * Math.sin(M) : Math.PI * Math.sign(M || 1);
  for (let i = 0; i < 32; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

/**
 * Heliocentric ecliptic position (in AU) for a set of osculating elements.
 * `T` is Julian centuries past J2000. Returns the position plus the derived
 * elements so callers can reuse them for read-outs and orbit paths.
 */
export function elementsAt(el, T) {
  const a = el.a + (el.aDot || 0) * T;
  const e = el.e + (el.eDot || 0) * T;
  const I = (el.I + (el.IDot || 0) * T) * DEG;
  const O = (el.O + (el.ODot || 0) * T) * DEG;
  const peri = (el.w + (el.wDot || 0) * T) * DEG; // longitude of perihelion
  const L = (el.L + (el.LDot || 0) * T) * DEG; // mean longitude
  return { a, e, I, O, argPeri: peri - O, M: wrapPi(L - peri) };
}

/** Perifocal → ecliptic rotation, written straight into a target object. */
export function orbitalToEcliptic(oe, E, out = { x: 0, y: 0, z: 0 }) {
  const { a, e, I, O, argPeri } = oe;
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);

  const cw = Math.cos(argPeri), sw = Math.sin(argPeri);
  const cO = Math.cos(O), sO = Math.sin(O);
  const ci = Math.cos(I), si = Math.sin(I);

  out.x = (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp;
  out.y = (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp;
  out.z = sw * si * xp + cw * si * yp;
  return out;
}

/** Full state: ecliptic position in AU for elements `el` at Julian century T. */
export function positionAt(el, T, out) {
  const oe = elementsAt(el, T);
  const E = solveKepler(oe.M, oe.e);
  const p = orbitalToEcliptic(oe, E, out);
  p.elements = oe;
  return p;
}

/** Sample `n` points around the full ellipse, in AU (ecliptic frame). */
export function samplePath(el, T, n = 512) {
  const oe = elementsAt(el, T);
  const pts = new Float32Array(n * 3);
  const tmp = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < n; i++) {
    orbitalToEcliptic(oe, (i / (n - 1)) * Math.PI * 2, tmp);
    pts[i * 3] = tmp.x;
    pts[i * 3 + 1] = tmp.y;
    pts[i * 3 + 2] = tmp.z;
  }
  return pts;
}

/** Vis-viva speed in km/s at radius r (AU) for semi-major axis a (AU). */
export function visViva(rAU, aAU) {
  const r = rAU * AU_KM * 1000;
  const a = aAU * AU_KM * 1000;
  return Math.sqrt(GM_SUN * (2 / r - 1 / a)) / 1000;
}

/** Sidereal period in days from semi-major axis in AU (Kepler's third law). */
export function periodDays(aAU) {
  return 365.256363 * Math.pow(Math.abs(aAU), 1.5);
}
