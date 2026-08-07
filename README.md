# Orrery

A Three.js model of the solar system: real Keplerian orbits, procedurally
generated worlds, and time you can run from one second per second up to about
ten years per second — forwards or backwards.

## Running it

ES modules and an import map mean it needs to be served over HTTP (opening
`index.html` from disk will not work):

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Three.js is loaded from a CDN, so an internet connection is required on first
load. There is nothing to install and nothing to build.

## What is actually simulated

- **Positions** come from the JPL "approximate positions of the major planets"
  elements — semi-major axis, eccentricity, inclination, mean longitude,
  longitude of perihelion and longitude of the ascending node, each with its
  per-century rate. Kepler's equation is solved by Newton–Raphson every frame,
  so orbits are elliptical, inclined and correctly phased: set the clock to a
  date and the planets are where they were (or will be) to within a few
  arcminutes across 1800–2050.
- **Rotation** uses each body's real sidereal period and axial tilt, including
  the retrograde spins of Venus, Uranus and Pluto.
- **Moons** run on circular orbits at their true periods and inclinations;
  Triton's retrograde motion falls out of its negative period.
- **1P/Halley** is propagated from its 1986 perihelion, and its tails switch on
  and grow as it comes inside about 4 AU.
- **Velocities** in the read-out panel come from the vis-viva equation, so
  Mercury visibly speeds up at perihelion.
- **Belts** are 2,200 asteroids and 9,000 Kuiper belt objects, each with its own
  orbit, integrated entirely in a vertex shader.

## Honest cheats

Three things are deliberately not to scale, because the alternative is a black
screen with a few invisible dots:

| Cheat | Why | Control |
| --- | --- | --- |
| Planets drawn 340× too large | Earth is 1/11,700th of an AU across | *Planet size* |
| Sun drawn 12× too large | Same problem, smaller | *Sun size* |
| Sunlight does not fall off with distance | Neptune receives 1/900th of Earth's light | — |
| Moon orbits log-compressed | The Moon is 60 Earth radii out; at 340× that is off screen | — |

*True scale* in the Display panel turns all of the size exaggeration off at
once. *Orbit compression* is the opposite lever: it pulls the outer planets
inwards along a power law pinned at 1 AU, so the whole system from Mercury to
Pluto fits in one frame.

## Rendering

Every surface is generated in GLSL — fractal noise banding for the gas giants
with a real Great Red Spot, continents and ice caps and night-side city lights
for Earth, cratered rock for the moons. Saturn's rings have their own band
structure, a Cassini division, and an analytic planet shadow. The sky is 90,000
stars sampled from a blackbody colour distribution and concentrated along a
galactic plane.

## Layout

```
index.html          markup for the HUD
style.css           interface styles
src/kepler.js       orbital mechanics — Kepler solver, element propagation
src/data.js         orbital elements and physical data for every body
src/procedural.js   GLSL materials: surfaces, clouds, atmospheres, rings, corona
src/starfield.js    the sky
src/hud.js          panels, transport, read-outs, keyboard
src/main.js         scene assembly and the frame loop
```

## Controls

`Space` play/pause · `←`/`→` speed (past zero runs time backwards) ·
`0`–`9` follow the Sun and planets · `Esc` release the camera · `N` jump to now ·
`O`/`L`/`M` orbits, labels, moons. Drag to orbit, scroll to zoom — all the way
down to the cloud tops.
