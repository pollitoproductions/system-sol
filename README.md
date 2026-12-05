# System: Sol

Fly a shuttle through a 3D solar system, land on worlds, and log discoveries.

Built with React, Three.js, and a small Bun server (the discovery log). The
`docs/` folder holds the built static site, served on GitHub Pages at
https://pollitoproductions.github.io/system-sol/

## How to play

- Thrust, brake, and steer the shuttle; match a world's speed to enter orbit.
- Land on Mercury, Earth, the Moon, Mars, Titan, and Pluto. Venus and the gas
  and ice giants are scanned from orbit.
- Walk the surface, jump in each world's gravity, and find discovery beacons
  to log the body.
- The system map zooms in on any world; time warp runs at 1x, 5x, or 20x.

## Photo credits

Every world wears its real photograph: NASA mission imagery via the Solar
System Scope set (CC BY 4.0) and the Omnilude Cosmos set (Titan from Cassini,
Pluto from New Horizons). Earth's clouds are real satellite cloud cover and
Saturn's rings are the real Cassini ring strip.

## Notes for developers

- The source builds inside Muse (it needs Bun and the Hatch space SDK, which
  is a local file dependency in `package.json`).
- The discovery log is server-backed, so on the static Pages build
  discoveries are not saved between visits. The flight, orbits, landing, and
  map all work standalone.
