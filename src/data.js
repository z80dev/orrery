// Physical and orbital data for the bodies in the simulation.
//
// Orbital elements: [a (AU), e, I (deg), L (deg), ϖ (deg), Ω (deg)] with their
// per-Julian-century rates, from the JPL approximate ephemerides.
// Physical data: IAU / NASA planetary fact sheets.

const el = (a, e, I, L, w, O, aDot, eDot, IDot, LDot, wDot, ODot) => ({
  a, e, I, L, w, O, aDot, eDot, IDot, LDot, wDot, ODot,
});

export const SUN = {
  id: 'sun',
  name: 'Sun',
  kind: 'star',
  radiusKm: 695700,
  massKg: 1.9885e30,
  rotationHours: 609.12, // equatorial sidereal
  tiltDeg: 7.25,
  color: 0xffcf7a,
  facts: {
    Type: 'G2V main sequence',
    Surface: '5,772 K',
    Core: '15.7 million K',
    Age: '4.6 billion years',
    Luminosity: '3.83 × 10²⁶ W',
    Composition: '73% H, 25% He',
  },
  blurb:
    'A middle-aged yellow dwarf holding 99.86% of the mass of the solar system. ' +
    'Every second it fuses 600 million tonnes of hydrogen into helium.',
};

export const PLANETS = [
  {
    id: 'mercury',
    name: 'Mercury',
    kind: 'rocky',
    elements: el(
      0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593,
      0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081,
    ),
    radiusKm: 2439.7,
    massKg: 3.3011e23,
    rotationHours: 1407.6,
    tiltDeg: 0.034,
    color: 0x9c8e83,
    surface: {
      style: 'cratered',
      colors: [0x6d635c, 0xa1968c, 0xcdc3b6],
      roughness: 0.95,
      detail: 3.2,
    },
    facts: {
      Gravity: '3.70 m/s²',
      'Day length': '176 Earth days',
      Temperature: '−173 to 427 °C',
      Moons: 'None',
      Atmosphere: 'Trace sodium, oxygen',
    },
    blurb:
      'The smallest planet and the fastest, sprinting around the Sun in 88 days. ' +
      'Its 3:2 spin–orbit resonance makes a solar day last two Mercurian years.',
  },
  {
    id: 'venus',
    name: 'Venus',
    kind: 'rocky',
    elements: el(
      0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255,
      0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418,
    ),
    radiusKm: 6051.8,
    massKg: 4.8675e24,
    rotationHours: -5832.5, // retrograde
    tiltDeg: 177.36,
    color: 0xe8c48a,
    surface: {
      style: 'volcanic',
      colors: [0xa5763c, 0xd8a95e, 0xf2dda5],
      roughness: 0.85,
      detail: 2.4,
    },
    clouds: { color: 0xf6e2b4, opacity: 0.95, speed: 0.22, detail: 1.7 },
    atmosphere: { color: 0xffd79a, strength: 1.35, power: 2.4 },
    facts: {
      Gravity: '8.87 m/s²',
      'Day length': '243 Earth days (retrograde)',
      Temperature: '464 °C',
      Pressure: '92 × Earth',
      Atmosphere: '96% CO₂, sulfuric acid cloud',
    },
    blurb:
      'Earth’s twin gone wrong: a runaway greenhouse under permanent sulfuric ' +
      'acid cloud. It spins backwards, so the Sun rises in the west.',
  },
  {
    id: 'earth',
    name: 'Earth',
    kind: 'rocky',
    elements: el(
      1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0,
      0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0,
    ),
    radiusKm: 6371.0,
    massKg: 5.97237e24,
    rotationHours: 23.9345,
    tiltDeg: 23.44,
    color: 0x4f8fd6,
    surface: {
      style: 'terran',
      colors: [0x0b2a5e, 0x2f6b3a, 0xd8cba6],
      roughness: 0.9,
      detail: 2.1,
    },
    clouds: { color: 0xffffff, opacity: 0.72, speed: 0.35, detail: 2.6 },
    atmosphere: { color: 0x6fb4ff, strength: 1.5, power: 2.6 },
    night: true,
    moons: [
      {
        id: 'moon',
        name: 'Moon',
        radiusKm: 1737.4,
        aKm: 384400,
        periodDays: 27.3217,
        inclDeg: 5.145,
        color: 0xbfbcb4,
        surface: { style: 'cratered', colors: [0x4c4a47, 0x8f8c86, 0xd2cec6], detail: 3.6 },
        facts: { Gravity: '1.62 m/s²', Distance: '384,400 km', Recession: '3.8 cm / year' },
        blurb: 'Born from a giant impact 4.5 billion years ago; it stabilises Earth’s tilt.',
      },
    ],
    facts: {
      Gravity: '9.807 m/s²',
      'Day length': '23h 56m 4s',
      Temperature: '−89 to 58 °C',
      Moons: '1',
      Atmosphere: '78% N₂, 21% O₂',
    },
    blurb:
      'The only world known to carry life. Liquid water covers 71% of a surface ' +
      'shielded by a magnetic field and a thin, breathable atmosphere.',
  },
  {
    id: 'mars',
    name: 'Mars',
    kind: 'rocky',
    elements: el(
      1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
      0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343,
    ),
    radiusKm: 3389.5,
    massKg: 6.4171e23,
    rotationHours: 24.6229,
    tiltDeg: 25.19,
    color: 0xc1502e,
    surface: {
      style: 'desert',
      colors: [0x6e2b16, 0xc2603a, 0xf0e4dc],
      roughness: 0.95,
      detail: 2.6,
      polar: 0.34,
    },
    atmosphere: { color: 0xff9a6a, strength: 0.55, power: 3.0 },
    facts: {
      Gravity: '3.721 m/s²',
      'Day length': '24h 37m',
      Temperature: '−140 to 20 °C',
      Moons: '2 — Phobos, Deimos',
      Atmosphere: '95% CO₂, very thin',
    },
    blurb:
      'A cold desert of iron oxide dust, home to Olympus Mons — 22 km tall — and ' +
      'Valles Marineris, a canyon that would span the continental United States.',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'gas',
    elements: el(
      5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
      -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106,
    ),
    radiusKm: 69911,
    massKg: 1.8982e27,
    rotationHours: 9.925,
    tiltDeg: 3.13,
    flattening: 0.0649,
    color: 0xd8a878,
    surface: {
      style: 'banded',
      colors: [0x8a5a34, 0xd9b183, 0xf3e6d2],
      bands: 11,
      turbulence: 1.35,
      spot: { lat: -0.36, lon: 1.9, size: 0.16, color: 0xb8503a },
      detail: 2.2,
    },
    atmosphere: { color: 0xffd9a8, strength: 0.6, power: 3.2 },
    moons: [
      { id: 'io', name: 'Io', radiusKm: 1821.6, aKm: 421700, periodDays: 1.769, inclDeg: 0.05, color: 0xe8d76a,
        surface: { style: 'volcanic', colors: [0xa8761a, 0xe3cf5c, 0xfff3b0], detail: 4.0 },
        blurb: 'The most volcanically active body in the solar system — 400 active volcanoes.' },
      { id: 'europa', name: 'Europa', radiusKm: 1560.8, aKm: 671100, periodDays: 3.551, inclDeg: 0.47, color: 0xd9cbb2,
        surface: { style: 'icy', colors: [0x9a8a72, 0xded2bb, 0xfff9ef], detail: 3.0 },
        blurb: 'A cracked ice shell over a global salt-water ocean holding twice Earth’s water.' },
      { id: 'ganymede', name: 'Ganymede', radiusKm: 2634.1, aKm: 1070400, periodDays: 7.155, inclDeg: 0.2, color: 0x9d9284,
        surface: { style: 'cratered', colors: [0x5c5449, 0x9c9184, 0xd6cec2], detail: 3.2 },
        blurb: 'The largest moon in the solar system — bigger than Mercury, and magnetised.' },
      { id: 'callisto', name: 'Callisto', radiusKm: 2410.3, aKm: 1882700, periodDays: 16.689, inclDeg: 0.19, color: 0x6d6157,
        surface: { style: 'cratered', colors: [0x3b342e, 0x6f645a, 0xa79b8e], detail: 4.2 },
        blurb: 'The most heavily cratered object known; its surface is 4 billion years old.' },
    ],
    facts: {
      Gravity: '24.79 m/s²',
      'Day length': '9h 56m',
      'Cloud top': '−145 °C',
      Moons: '95 known',
      Atmosphere: '90% H₂, 10% He',
    },
    blurb:
      'A failed star with 2.5× the mass of every other planet combined. The Great ' +
      'Red Spot is a storm wider than Earth that has raged for centuries.',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    kind: 'gas',
    elements: el(
      9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
      -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794,
    ),
    radiusKm: 58232,
    massKg: 5.6834e26,
    rotationHours: 10.656,
    tiltDeg: 26.73,
    flattening: 0.098,
    color: 0xe3c98f,
    surface: {
      style: 'banded',
      colors: [0xa8874a, 0xe6cf9c, 0xfaf1dc],
      bands: 8,
      turbulence: 0.7,
      detail: 1.8,
    },
    atmosphere: { color: 0xffe9bd, strength: 0.5, power: 3.2 },
    rings: { innerR: 1.24, outerR: 2.27, tiltDeg: 0, color: 0xd9c7a4, opacity: 0.9 },
    moons: [
      { id: 'titan', name: 'Titan', radiusKm: 2574.7, aKm: 1221870, periodDays: 15.945, inclDeg: 0.33, color: 0xd79a3f,
        surface: { style: 'desert', colors: [0x8a5410, 0xd39a3c, 0xf0cf8a], detail: 1.6 },
        atmosphere: { color: 0xffb45c, strength: 1.1, power: 2.4 },
        blurb: 'The only moon with a thick atmosphere, and rivers and seas of liquid methane.' },
      { id: 'rhea', name: 'Rhea', radiusKm: 763.8, aKm: 527108, periodDays: 4.518, inclDeg: 0.35, color: 0xc9c4bb,
        surface: { style: 'icy', colors: [0x7f7a72, 0xc3bdb3, 0xffffff], detail: 3.4 },
        blurb: 'A dirty snowball of water ice, and Saturn’s second-largest moon.' },
    ],
    facts: {
      Gravity: '10.44 m/s²',
      'Day length': '10h 39m',
      'Cloud top': '−178 °C',
      Moons: '146 known',
      Rings: '7,000 – 80,000 km above the cloud tops',
    },
    blurb:
      'Less dense than water, and wrapped in a ring system a kilometre thick but ' +
      '280,000 km wide — almost pure water ice, and probably younger than dinosaurs.',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    kind: 'ice',
    elements: el(
      19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503,
      -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589,
    ),
    radiusKm: 25362,
    massKg: 8.681e25,
    rotationHours: -17.24,
    tiltDeg: 97.77,
    flattening: 0.0229,
    color: 0x8fd4dd,
    surface: {
      style: 'banded',
      colors: [0x3d8fa0, 0x8ed3dd, 0xd8f4f8],
      bands: 4,
      turbulence: 0.25,
      detail: 1.2,
    },
    atmosphere: { color: 0x9beaf5, strength: 1.0, power: 2.8 },
    rings: { innerR: 1.64, outerR: 2.0, tiltDeg: 0, color: 0x7fa7ad, opacity: 0.32, narrow: true },
    moons: [
      { id: 'titania', name: 'Titania', radiusKm: 788.4, aKm: 435910, periodDays: 8.706, inclDeg: 0.34, color: 0xa89c93,
        surface: { style: 'cratered', colors: [0x5a5049, 0x9d9188, 0xd7cec5], detail: 3.4 },
        blurb: 'Uranus’s largest moon, scarred by canyons up to 1,600 km long.' },
    ],
    facts: {
      Gravity: '8.69 m/s²',
      'Day length': '17h 14m (retrograde)',
      'Cloud top': '−224 °C',
      Moons: '28 known',
      Atmosphere: 'H₂, He, methane',
    },
    blurb:
      'Knocked onto its side by an ancient collision, it rolls around its orbit with ' +
      '42-year-long polar days. Methane absorbs red light, leaving it cyan.',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    kind: 'ice',
    elements: el(
      30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574,
      0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664,
    ),
    radiusKm: 24622,
    massKg: 1.02413e26,
    rotationHours: 16.11,
    tiltDeg: 28.32,
    flattening: 0.0171,
    color: 0x3b62d6,
    surface: {
      style: 'banded',
      colors: [0x14307f, 0x3f6fd8, 0xbcd6ff],
      bands: 5,
      turbulence: 0.9,
      spot: { lat: -0.42, lon: 4.1, size: 0.13, color: 0x0e1f52 },
      detail: 1.6,
    },
    atmosphere: { color: 0x6f9dff, strength: 1.2, power: 2.8 },
    moons: [
      { id: 'triton', name: 'Triton', radiusKm: 1353.4, aKm: 354759, periodDays: -5.877, inclDeg: 156.9, color: 0xd6cfc6,
        surface: { style: 'icy', colors: [0x8d8478, 0xd3cabd, 0xfff6ea], detail: 2.6 },
        blurb: 'Orbits backwards — a captured Kuiper belt object with nitrogen geysers.' },
    ],
    facts: {
      Gravity: '11.15 m/s²',
      'Day length': '16h 6m',
      'Cloud top': '−214 °C',
      Winds: '2,100 km/h — fastest known',
      Moons: '16 known',
    },
    blurb:
      'Found by mathematics before it was ever seen: deviations in Uranus’s orbit ' +
      'pointed the telescope. One Neptunian year lasts 165 Earth years.',
  },
  {
    id: 'pluto',
    name: 'Pluto',
    kind: 'dwarf',
    elements: el(
      39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684,
      -0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482,
    ),
    radiusKm: 1188.3,
    massKg: 1.303e22,
    rotationHours: -153.29,
    tiltDeg: 122.53,
    color: 0xc7ab90,
    surface: {
      style: 'icy',
      colors: [0x5a4436, 0xc2a88e, 0xfaf0e2],
      detail: 2.2,
    },
    moons: [
      { id: 'charon', name: 'Charon', radiusKm: 606, aKm: 19591, periodDays: 6.387, inclDeg: 0.08, color: 0x9c9288,
        surface: { style: 'cratered', colors: [0x4f463d, 0x968b80, 0xcfc5b9], detail: 3.0 },
        blurb: 'Half Pluto’s diameter — the pair are tidally locked, forever facing each other.' },
    ],
    facts: {
      Gravity: '0.62 m/s²',
      'Day length': '6.4 Earth days',
      Temperature: '−229 °C',
      Moons: '5',
      Status: 'Dwarf planet since 2006',
    },
    blurb:
      'A frozen world of nitrogen ice with a heart-shaped glacier, tilted 17° out of ' +
      'the ecliptic and occasionally closer to the Sun than Neptune.',
  },
];

// Comet 1P/Halley — retrograde, steeply inclined, perihelion 1986-02-09.
export const COMETS = [
  {
    id: 'halley',
    name: '1P/Halley',
    kind: 'comet',
    radiusKm: 5.5,
    color: 0xbfe9ff,
    periodDays: 27509,
    periJD: 2446470.5,
    elements: { a: 17.834, e: 0.96714, I: 162.26, O: 58.42, w: 169.75, L: 0 },
    facts: {
      Period: '75.3 years',
      Perihelion: '0.586 AU',
      Aphelion: '35.1 AU',
      'Next return': '2061',
      Nucleus: '15 × 8 km',
    },
    blurb:
      'The first comet recognised as periodic. Every 75 years it swings inside ' +
      'Venus’s orbit and grows a tail millions of kilometres long.',
  },
];

export const MINOR_BODIES = {
  asteroidBelt: { count: 2200, inner: 2.06, outer: 3.32, thickness: 0.16 },
  kuiperBelt: { count: 9000, inner: 30, outer: 51, thickness: 3.2 },
};

export const ALL_BODIES = [SUN, ...PLANETS, ...COMETS];
