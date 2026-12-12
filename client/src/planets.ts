// The solar system catalog: real orbital data (semi-major axis in AU,
// orbital period in Earth years, radius in Earth radii) plus the discoveries
// the player logs at each body. Display distances, sizes and speeds are
// compressed (see engine.ts) so the system fits on one map; the ordering,
// relative layout and directions of travel stay true to the real thing.

export interface Discovery {
  title: string;
  text: string;
}

export interface BodyDef {
  id: string;
  name: string;
  kind: "planet" | "dwarf" | "protoplanet" | "moon" | "asteroid" | "comet";
  /** Semi-major axis in AU (for moons: distance from parent, display units). */
  au: number;
  /** Orbital period in Earth years (for moons: days). */
  periodYears: number;
  /** Real mean orbital speed in km/s — around the Sun for planets
   *  and dwarfs, around the parent for moons (NASA planetary
   *  factsheet values). The flight simulation compresses every
   *  world's speed into a narrow band the drive can match (see
   *  engine.ts), so this field is what the velocity READOUT is
   *  scaled by: drifting along with a world shows that world's
   *  real speed, even though nothing in the physics changes. */
  realOrbitKms: number;
  /** Standard gravitational parameter μ = GM in km³/s² (NASA / JPL
   *  published values; for the smallest asteroids, from the body's
   *  measured mass). The velocity readout uses it for ONE thing:
   *  while the shuttle holds an orbit, its circling speed is the
   *  real circular-orbit speed at the altitude it is actually
   *  flying, √(μ/r) — see updateVelocityInfo in engine.ts. */
  muKm3s2: number;
  /** Radius in Earth radii. */
  radiusEarth: number;
  /** Display-only diameter multiplier on top of the compressed
   *  display radius (engine.ts). The real radiusEarth above stays
   *  untouched — this only makes the drawn sphere bigger. */
  sizeScale?: number;
  /** Real shape for the bodies that aren't round: the engine
   *  deforms the drawn sphere into the body's true figure (see
   *  bodyGeometry in engine.ts) while the photo texture stays
   *  wrapped on it. "eros" = the bent, lopsided figure NEAR
   *  photographed (fat lobe, off-centre waist, tapering canoe end),
   *  "top" = the
   *  spinning-top asteroids with an equatorial ridge (Bennu,
   *  Ryugu), "phobos" / "deimos" = the lumpy potatoes, "iapetus" =
   *  the walnut with its equatorial ridge, "vesta" = oblate with
   *  the Rheasilvia dent at the south pole. */
  shape?: "eros" | "top" | "phobos" | "deimos" | "iapetus" | "vesta";
  /** Hex color used for the sphere / fallback texture tint. */
  color: number;
  /** Can the shuttle set down here? Rocky/icy surface, survivable conditions. */
  landable: boolean;
  /** Shown when a body can't be landed on: why not. */
  hazard?: string;
  /** Parent body id for moons. */
  parent?: string;
  /** Barycentric wobble share, moons only: the fraction of this
   *  moon's orbital separation that lies on the PARENT's side of
   *  the pair's shared centre of mass — m_moon / (m_parent +
   *  m_moon). Only Charon sets one: at ≈ 12% of Pluto's mass it is
   *  heavy enough that the pair's balance point sits in empty
   *  space outside Pluto, so Pluto itself circles that point,
   *  displaced by this share of the separation on the opposite
   *  side from Charon, while the pair's centre rides Pluto's own
   *  orbit around the Sun. The moon's separation from its parent
   *  is unchanged — the two bodies simply share the orbiting
   *  between them instead of the moon doing all of it. */
  barycenterShare?: number;
  /** Flies around its parent the opposite way to every other moon,
   *  moons only. Only Triton sets one: it is a captured Kuiper Belt
   *  world, and it still circles Neptune backwards — clockwise seen
   *  from above the planet's north pole, against Neptune's spin and
   *  against the flow of every other orbit in the game. */
  retrograde?: boolean;
  /** Orbital eccentricity (0 = a circle). Only Pluto sets one: its
   *  real orbit is more stretched than any of the eight planets',
   *  e ≈ 0.249 — close enough to the Sun at perihelion to cross
   *  inside Neptune's orbit, far beyond it at aphelion. */
  eccentricity?: number;
  /** Orbital inclination in degrees to the ecliptic plane the other
   *  worlds fly in. Only Pluto sets one: its real tilt, ≈ 17.2°. */
  inclinationDeg?: number;
  /** Longitude of the ascending node in degrees (where the orbit
   *  crosses the ecliptic going north). Pluto's real value. */
  lonAscNodeDeg?: number;
  /** Argument of perihelion in degrees (where the orbit's close
   *  approach to the Sun sits, measured from the ascending node).
   *  Pluto's real value. */
  argPeriDeg?: number;
  /** Starting orbital angle in radians, so the planets aren't lined
   *  up. For a body with an eccentric orbit (Pluto) this is its
   *  starting MEAN anomaly — the angle its uniform clock has swept,
   *  not the angle it is actually seen at (Kepler's equation turns
   *  one into the other; see heliocentricPoint below). */
  startAngle: number;
  discoveries: Discovery[];
  blurb: string;
}

export const BODIES: BodyDef[] = [
  {
    id: "mercury",
    name: "Mercury",
    kind: "planet",
    au: 0.387,
    periodYears: 0.241,
    realOrbitKms: 47.4,
    muKm3s2: 22031.9,
    radiusEarth: 0.383,
    color: 0x9c8e82,
    landable: true,
    startAngle: 2.4,
    blurb: "The swift planet — closest to the Sun and the smallest of the eight.",
    discoveries: [
      {
        title: "Caloris Basin",
        text: "One of the largest impact craters in the solar system, about 1,550 km across — blasted out by an asteroid when Mercury was young.",
      },
      {
        title: "Ice in the shadows",
        text: "NASA's MESSENGER probe found water ice hiding in permanently shadowed craters at Mercury's poles, where sunlight never reaches.",
      },
    ],
  },
  {
    id: "venus",
    name: "Venus",
    kind: "planet",
    au: 0.723,
    periodYears: 0.615,
    realOrbitKms: 35.0,
    muKm3s2: 324858.6,
    radiusEarth: 0.949,
    color: 0xe6c87a,
    landable: false,
    hazard:
      "Surface pressure is about 92 times Earth's and the heat would melt lead — the shuttle scans Venus from orbit instead.",
    startAngle: 5.1,
    blurb: "A runaway greenhouse world wrapped in acid clouds.",
    discoveries: [
      {
        title: "It spins backwards",
        text: "Venus rotates in the opposite direction to most planets, and so slowly that one full turn takes 243 Earth days — longer than its 225-day year. Sunrise to sunrise is shorter, about 117 Earth days, because Venus spins backwards while it orbits.",
      },
      {
        title: "Hottest planet in the system",
        text: "A crushing carbon-dioxide atmosphere traps heat at about 465 °C — hotter than Mercury, even though Mercury is closer to the Sun.",
      },
    ],
  },
  {
    id: "earth",
    name: "Earth",
    kind: "planet",
    au: 1.0,
    periodYears: 1.0,
    realOrbitKms: 29.8,
    muKm3s2: 398600.4,
    radiusEarth: 1.0,
    color: 0x3f7fd1,
    landable: true,
    startAngle: 0.6,
    blurb: "Home. The one world in the system known to be alive.",
    discoveries: [
      {
        title: "The only known life",
        text: "Earth is the only place in the universe so far where life is known to exist — every living thing ever found lives here.",
      },
      {
        title: "The blue marble",
        text: "Liquid-water oceans cover about 71% of the surface. Earth is the only planet with stable liquid water on its surface.",
      },
    ],
  },
  {
    id: "moon",
    name: "The Moon",
    kind: "moon",
    parent: "earth",
    au: 112000,
    periodYears: 27.3 / 365.25,
    realOrbitKms: 1.02,
    muKm3s2: 4902.8,
    radiusEarth: 0.272,
    color: 0xbdbdb4,
    landable: true,
    startAngle: 1.2,
    blurb: "Earth's companion — the only other world humans have stood on.",
    discoveries: [
      {
        title: "Sea of Tranquility",
        text: "On July 20, 1969, Apollo 11 landed here — the first time humans set foot on another world.",
      },
      {
        title: "Drifting away",
        text: "The Moon is slowly spiralling outward, moving about 3.8 cm farther from Earth every year.",
      },
    ],
  },
  {
    id: "bennu",
    name: "Bennu",
    kind: "asteroid",
    au: 1.126,
    periodYears: 1.2,
    realOrbitKms: 28.0,
    muKm3s2: 4.89e-9,
    radiusEarth: 0.0000385,
    color: 0x6e6a64,
    shape: "top",
    landable: true,
    startAngle: 1.7,
    blurb: "A spinning top of loose rubble barely held together by its own gravity — and one of the few asteroids ever sampled and brought home.",
    discoveries: [
      {
        title: "A top made of rubble",
        text: "Bennu is a spinning-top-shaped rubble pile covered in boulders — more than 200 of them larger than 10 m across were counted in OSIRIS-REx's photographs, the largest 58 m wide. There is barely any bare ground anywhere on it.",
      },
      {
        title: "Nightingale",
        text: "OSIRIS-REx's global map of Bennu — the sharpest map ever made of any world, at 5 cm per pixel — was used to pick where to land: Nightingale crater, with Osprey as the backup site.",
      },
    ],
  },
  {
    id: "ryugu",
    name: "Ryugu",
    kind: "asteroid",
    au: 1.189,
    periodYears: 1.3,
    realOrbitKms: 27.3,
    muKm3s2: 3.0e-8,
    radiusEarth: 0.0000703,
    color: 0x6b6259,
    shape: "top",
    landable: true,
    startAngle: 4.1,
    blurb: "Another spinning top of rubble, darker than coal — Japan's Hayabusa2 landed on it twice and carried a piece of it home.",
    discoveries: [
      {
        title: "The spinning top",
        text: "Ryugu is shaped like a spinning top: a squat rubble pile with a prominent ridge running all the way round its equator, its whole surface strewn with boulders.",
      },
      {
        title: "Shot and sampled",
        text: "Hayabusa2 touched down on Ryugu twice to collect samples — and fired a copper impactor into it to blast out an artificial crater, so it could taste the fresh material hiding underneath.",
      },
    ],
  },
  {
    id: "eros",
    name: "Eros",
    kind: "asteroid",
    au: 1.458,
    periodYears: 1.76,
    realOrbitKms: 24.4,
    muKm3s2: 4.463e-4,
    radiusEarth: 0.00132,
    color: 0xa08b6d,
    shape: "eros",
    landable: true,
    startAngle: 2.2,
    blurb: "The first asteroid ever orbited — a bent, lopsided rock 34 km long, one end fat and cratered, the other drawn out like a canoe, mapped end to end by NEAR Shoemaker.",
    discoveries: [
      {
        title: "First orbit, first landing",
        text: "NEAR Shoemaker reached Eros in February 2000 — the first spacecraft ever to orbit an asteroid — and a year later it touched down on the surface, the first asteroid landing ever made.",
      },
      {
        title: "Himeros, the great saddle",
        text: "Eros's largest feature is a vast depression about 10 km wide — a scoop taken out of the little world's arched side, on a body only 34 by 11 by 11 km in all. On the opposite face of the fat end sits Psyche, a crater 5.3 km wide — the largest true crater on the body, with smaller craters strung along its rim like a paw print.",
      },
    ],
  },
  {
    id: "mars",
    name: "Mars",
    kind: "planet",
    au: 1.524,
    periodYears: 1.881,
    realOrbitKms: 24.1,
    muKm3s2: 42828.4,
    radiusEarth: 0.532,
    color: 0xc1613b,
    landable: true,
    startAngle: 3.9,
    blurb: "The red planet — cold desert, ancient volcanoes, robot explorers.",
    discoveries: [
      {
        title: "Olympus Mons",
        text: "The tallest volcano in the solar system, about 22 km high — nearly two and a half times the height of Mount Everest.",
      },
      {
        title: "Valles Marineris",
        text: "A canyon system roughly 4,000 km long. Placed on Earth, it would stretch clear across the United States.",
      },
    ],
  },
  {
    id: "phobos",
    name: "Phobos",
    kind: "moon",
    parent: "mars",
    // Orbit radius nudged out a slight bit (was 15000): Phobos sat
    // a touch close to Mars's face for comfort.
    au: 16500,
    periodYears: 0.3187 / 365.25,
    realOrbitKms: 2.14,
    muKm3s2: 7.087e-4,
    radiusEarth: 0.00177,
    color: 0x8a7a68,
    shape: "phobos",
    landable: true,
    startAngle: 2.9,
    blurb: "Mars's lumpy little moon — it races around Mars faster than Mars itself spins, so from the surface it rises in the west and crosses the sky twice a day.",
    discoveries: [
      {
        title: "Stickney",
        text: "One crater dominates Phobos: Stickney, a huge bite taken out of the Mars-facing side of a moon only about 22 km wide.",
      },
      {
        title: "The grooves",
        text: "A network of grooves runs right across Phobos, planet-wide — parallel cracks and channels that nobody has fully explained. Its sister moon Deimos has none of them: its face is smooth by comparison.",
      },
    ],
  },
  {
    id: "deimos",
    name: "Deimos",
    kind: "moon",
    parent: "mars",
    // Mars's outer moon: 23,463 km from Mars's centre against
    // Phobos's 9,376 km — the same ~2.5 ratio in display units
    // off Phobos's 16,500.
    au: 41300,
    periodYears: 1.2624 / 365.25,
    realOrbitKms: 1.35,
    muKm3s2: 9.85e-5,
    radiusEarth: 0.00097,
    color: 0x97836c,
    shape: "deimos",
    landable: true,
    startAngle: 0.8,
    blurb: "Mars's outer moon — the smaller, farther sister of Phobos, its face smoothed over by a deep blanket of dust: craters filled in, no grooves, and patches of pale dust shining through the grey.",
    discoveries: [
      {
        title: "The smooth moon",
        text: "Deimos is buried in dust: a deep blanket of fine regolith has poured into its craters and filled them in, leaving one of the smoothest faces known — no grooves anywhere, unlike grooved Phobos. Even its largest craters, the two named ones — Swift and Voltaire — reach only about 3 km across.",
      },
      {
        title: "Bright patches",
        text: "Scattered across the grey-brown dust are patches that shine about 30% brighter than the ground around them — pale, brighter dust showing through, bright islands on a moon otherwise smoothed to one quiet tone.",
      },
    ],
  },
  {
    id: "vesta",
    name: "Vesta",
    kind: "protoplanet",
    au: 2.361,
    periodYears: 3.63,
    realOrbitKms: 19.3,
    muKm3s2: 17.8,
    radiusEarth: 0.0412,
    color: 0x9a9186,
    shape: "vesta",
    landable: true,
    startAngle: 0.4,
    blurb: "A surviving protoplanet riding in the asteroid belt — NASA's Dawn spacecraft orbited it for a year and mapped nearly all of it; only the far north, lying in polar darkness, escaped its cameras.",
    discoveries: [
      {
        title: "Rheasilvia, the giant basin",
        text: "Vesta's south pole is one enormous impact basin: Rheasilvia, about 500 km wide and 19 km deep — on a world only about 525 km across — with a central peak rising more than 20 km, among the tallest mountains known.",
      },
      {
        title: "Veneneia, the older wound",
        text: "Underneath Rheasilvia lies a second, older basin some 400 km wide: Veneneia. Vesta's south pole was struck twice by impacts big enough to nearly unmake it — and it is still there.",
      },
    ],
  },
  {
    id: "ceres",
    name: "Ceres",
    kind: "dwarf",
    au: 2.767,
    periodYears: 4.6,
    realOrbitKms: 17.9,
    muKm3s2: 62.63,
    radiusEarth: 0.0737,
    color: 0x9a8f83,
    landable: true,
    startAngle: 5.5,
    blurb: "The belt's dwarf planet — the biggest world between Mars and Jupiter, and the only dwarf planet in the inner system.",
    discoveries: [
      {
        title: "The bright spots of Occator",
        text: "The white patches shining inside Occator crater are salt — left behind when briny water welled up from deep below, reached the surface, and boiled away into space. NASA's Dawn spacecraft mapped them in 2015.",
      },
      {
        title: "Ahuna Mons, the ice volcano",
        text: "A lone mountain about 4 km tall, standing by itself on the plains — a cryovolcano that once oozed cold, salty mud instead of lava, and may have been active only a few hundred million years ago.",
      },
    ],
  },
  {
    id: "jupiter",
    name: "Jupiter",
    kind: "planet",
    au: 5.203,
    periodYears: 11.86,
    realOrbitKms: 13.1,
    muKm3s2: 126686534,
    radiusEarth: 11.21,
    sizeScale: 2,
    color: 0xd8b48f,
    landable: false,
    hazard:
      "Jupiter is a gas giant — there's no solid surface to land on, just deeper and deeper crushing atmosphere. The shuttle scans it from orbit.",
    startAngle: 1.9,
    blurb: "The king — more massive than every other planet combined, about two and a half times over.",
    discoveries: [
      {
        title: "The Great Red Spot",
        text: "A storm wider than the entire Earth that has been raging for at least 190 years — and probably much longer.",
      },
      {
        title: "Ganymede, the giant moon",
        text: "Jupiter's moon Ganymede is the largest moon in the solar system — bigger than the planet Mercury — and it has its own magnetic field.",
      },
    ],
  },
  {
    id: "io",
    name: "Io",
    kind: "moon",
    parent: "jupiter",
    au: 149000,
    periodYears: 1.769 / 365.25,
    realOrbitKms: 17.3,
    muKm3s2: 5959.9,
    radiusEarth: 0.2857,
    color: 0xd9b84a,
    landable: true,
    startAngle: 0.7,
    blurb: "The most volcanic world known — over 400 volcanoes repaint its face without pause.",
    discoveries: [
      {
        title: "Loki Patera",
        text: "The most powerful volcano in the solar system: a lava lake about 200 km across that periodically overturns, flooding itself with fresh lava in a wave that takes months to cross it.",
      },
      {
        title: "A world with no craters",
        text: "Io has essentially no impact craters. Its volcanoes bury every scar so fast that the surface is the youngest in the solar system — in places, younger than the spacecraft that photographed it.",
      },
    ],
  },
  {
    id: "europa",
    name: "Europa",
    kind: "moon",
    parent: "jupiter",
    au: 237000,
    periodYears: 3.551 / 365.25,
    realOrbitKms: 13.7,
    muKm3s2: 3202.7,
    radiusEarth: 0.2449,
    color: 0xd8cbb2,
    landable: true,
    startAngle: 2.6,
    blurb: "An ice shell over a global salt ocean — one of the most promising places anywhere to look for life.",
    discoveries: [
      {
        title: "The hidden ocean",
        text: "Beneath Europa's cracked ice shell hides a global salt-water ocean — possibly twice the volume of all Earth's oceans combined, kept liquid by Jupiter's tidal squeezing.",
      },
      {
        title: "The red cracks",
        text: "The rusty lines criss-crossing Europa are cracks in the ice, stained by salts that welled up from the ocean below — the sea, signing its name on the surface.",
      },
    ],
  },
  {
    id: "ganymede",
    name: "Ganymede",
    kind: "moon",
    parent: "jupiter",
    au: 379000,
    periodYears: 7.155 / 365.25,
    realOrbitKms: 10.9,
    muKm3s2: 9887.8,
    radiusEarth: 0.4132,
    color: 0x9a8d7a,
    landable: true,
    startAngle: 4.4,
    blurb: "The largest moon in the solar system — bigger than Mercury, and the only moon with its own magnetic field.",
    discoveries: [
      {
        title: "Bigger than a planet",
        text: "At 5,268 km across, Ganymede is the largest moon in the solar system — wider than the planet Mercury, and about three-quarters as wide as Mars.",
      },
      {
        title: "Auroras that rock",
        text: "Ganymede generates its own magnetic field, and auroras dance at its poles. The way those auroras rock back and forth revealed a salty ocean hiding about 100 km under the ice.",
      },
    ],
  },
  {
    id: "callisto",
    name: "Callisto",
    kind: "moon",
    parent: "jupiter",
    au: 666000,
    periodYears: 16.689 / 365.25,
    realOrbitKms: 8.2,
    muKm3s2: 7179.3,
    radiusEarth: 0.3781,
    color: 0x8a7d6d,
    landable: true,
    startAngle: 5.6,
    blurb: "The most heavily cratered surface known — an ancient face that has sat nearly unchanged for four billion years.",
    discoveries: [
      {
        title: "Valhalla",
        text: "The bright bullseye rings of the Valhalla impact basin spread some 3,800 km across Callisto's face — one of the largest impact structures in the solar system, from a blow struck billions of years ago.",
      },
      {
        title: "The oldest landscape",
        text: "Callisto's dark, crater-saturated ground is about four billion years old — the oldest, least changed landscape in the solar system. Nothing has resurfaced it since the planets were young.",
      },
    ],
  },
  {
    id: "saturn",
    name: "Saturn",
    kind: "planet",
    au: 9.537,
    periodYears: 29.45,
    realOrbitKms: 9.7,
    muKm3s2: 37931187,
    radiusEarth: 9.45,
    sizeScale: 2,
    color: 0xe3cf9e,
    landable: false,
    hazard:
      "Saturn is a gas giant with no solid surface to stand on. The shuttle scans it from orbit — and can hop down to the four Saturn moons in this game: Mimas, Enceladus, Titan, and Iapetus.",
    startAngle: 4.6,
    blurb: "The ringed jewel of the outer system.",
    discoveries: [
      {
        title: "The rings",
        text: "Countless particles of water ice, from grains to boulders. The main rings span about 280,000 km, yet in places they're only about 10 metres thick.",
      },
      {
        title: "A world that floats",
        text: "Saturn's average density is lower than water — in a big enough ocean, the whole planet would float.",
      },
    ],
  },
  {
    id: "mimas",
    name: "Mimas",
    kind: "moon",
    parent: "saturn",
    au: 168000,
    periodYears: 0.942 / 365.25,
    realOrbitKms: 14.3,
    muKm3s2: 2.5036,
    radiusEarth: 0.0311,
    color: 0xb8b4ac,
    landable: true,
    startAngle: 1.4,
    blurb: "Saturn's little Death Star — a cratered ice moon wearing one crater a third as wide as the moon itself.",
    discoveries: [
      {
        title: "Herschel, the Death Star crater",
        text: "Herschel crater is about 130 km wide — almost one-third of Mimas's whole diameter. It is the scar that makes this little moon the solar system's Death Star.",
      },
      {
        title: "Two spacecraft, one map",
        text: "The map Mimas wears was built by NASA's Cassini spacecraft during its flybys of the moon, with older Voyager photographs filling the gaps Cassini couldn't reach — two missions, a generation apart, in one picture.",
      },
    ],
  },
  {
    id: "enceladus",
    name: "Enceladus",
    kind: "moon",
    parent: "saturn",
    au: 215000,
    periodYears: 1.37 / 365.25,
    realOrbitKms: 12.6,
    muKm3s2: 7.21,
    radiusEarth: 0.0395,
    color: 0xe8f1f8,
    landable: true,
    startAngle: 4.9,
    blurb: "A brilliant white ice moon spraying its ocean into space from cracks at its south pole.",
    discoveries: [
      {
        title: "The tiger stripes",
        text: "Four long cracks near the south pole — the 'tiger stripes' — spray jets of salty ocean water into space. NASA's Cassini spacecraft flew straight through the spray and tasted the sea it came from.",
      },
      {
        title: "The brightest world",
        text: "Fresh ice constantly repaves Enceladus, making it the most reflective body in the solar system — its surface bounces back nearly all the sunlight that falls on it, brighter than fresh snow.",
      },
    ],
  },
  {
    id: "titan",
    name: "Titan",
    kind: "moon",
    parent: "saturn",
    // Saturn's moons all ride ONE display scale, anchored on
    // Mimas (168,000 for its real 185,539 km ≈ 0.9055 units per
    // km), so their spacing matches the real system: Titan's real
    // 1,221,870 km lands at ≈ 1,106,000 — it used to sit at
    // 432,000, on the Jupiter moons' tighter scale, which squeezed
    // Saturn's family far closer together than life does (Dec 8).
    au: 1106000,
    periodYears: 15.9 / 365.25,
    realOrbitKms: 5.6,
    muKm3s2: 8978.1,
    radiusEarth: 0.404,
    color: 0xd9a441,
    landable: true,
    startAngle: 2.8,
    blurb: "Saturn's great orange moon — the most Earth-like skies anywhere else.",
    discoveries: [
      {
        title: "The Huygens landing",
        text: "In 2005 the European Huygens probe parachuted through Titan's haze — still the most distant landing ever made.",
      },
      {
        title: "Lakes of liquid methane",
        text: "Titan has rain, rivers, and lakes — but made of liquid methane and ethane. Its great northern sea, Kraken Mare, is bigger than the Caspian Sea.",
      },
    ],
  },
  {
    id: "iapetus",
    name: "Iapetus",
    kind: "moon",
    parent: "saturn",
    // Same Saturn scale as Mimas: Iapetus's real 3,560,820 km
    // lands at ≈ 3,224,000 (was 980,000 — see Titan's note).
    au: 3224000,
    periodYears: 79.32 / 365.25,
    realOrbitKms: 3.26,
    muKm3s2: 120.5,
    radiusEarth: 0.1152,
    color: 0x9c8d7c,
    shape: "iapetus",
    landable: true,
    startAngle: 5.9,
    blurb: "The two-tone moon: one face black as coal, the other white as snow — with a mountain ridge running round its equator like the seam on a walnut.",
    discoveries: [
      {
        title: "The two faces",
        text: "Iapetus is split in two: one hemisphere is bright white ice, the other dark as coal dust — and it is the dark face that leads as the moon makes its slow, wide circuit of Saturn.",
      },
      {
        title: "The equatorial ridge",
        text: "A ridge of mountains runs along Iapetus's equator for some 1,300 km — about a third of the way round it — giving the moon the squeezed, walnut-like shape of a shell with a seam.",
      },
    ],
  },
  {
    id: "uranus",
    name: "Uranus",
    kind: "planet",
    au: 19.19,
    periodYears: 84.02,
    realOrbitKms: 6.8,
    muKm3s2: 5793939,
    radiusEarth: 4.01,
    color: 0x9fd8dd,
    landable: false,
    hazard:
      "Uranus is an ice giant with no solid surface — its atmosphere just gets denser and hotter all the way down. The shuttle scans it from orbit.",
    startAngle: 0.2,
    blurb: "The sideways planet, rolling around the Sun like a barrel.",
    discoveries: [
      {
        title: "Tipped on its side",
        text: "Uranus rotates at a tilt of about 98 degrees, probably knocked over by an ancient collision — so it rolls around the Sun on its side, and each pole gets about 42 years of sunlight, then about 42 of darkness.",
      },
      {
        title: "The coldest atmosphere",
        text: "Temperatures as low as −224 °C have been recorded in Uranus's atmosphere — colder than anywhere else in the solar system.",
      },
    ],
  },
  {
    id: "neptune",
    name: "Neptune",
    kind: "planet",
    au: 30.07,
    periodYears: 164.8,
    realOrbitKms: 5.4,
    muKm3s2: 6836529,
    radiusEarth: 3.88,
    color: 0x4f6fe8,
    landable: false,
    hazard:
      "Neptune is an ice giant with no solid surface, and the fastest winds in the solar system would shred anything that descended. The shuttle scans it from orbit.",
    startAngle: 5.8,
    blurb: "The deep-blue edge of the classical planets — found by mathematics first.",
    discoveries: [
      {
        title: "Supersonic winds",
        text: "Neptune's winds reach about 2,100 km/h — the fastest in the solar system, roughly five times stronger than Earth's worst hurricanes.",
      },
      {
        title: "Triton, the backwards moon",
        text: "Neptune's big moon Triton orbits backwards, the wrong way around — a captured world from the Kuiper Belt, with geysers of nitrogen erupting through its ice.",
      },
    ],
  },
  {
    id: "triton",
    name: "Triton",
    kind: "moon",
    parent: "neptune",
    au: 125000,
    periodYears: 5.877 / 365.25,
    realOrbitKms: 4.4,
    muKm3s2: 1427.6,
    radiusEarth: 0.2124,
    color: 0xc7a68b,
    landable: true,
    retrograde: true,
    startAngle: 3.7,
    blurb: "Neptune's great captured moon — a Kuiper Belt world of pink nitrogen ice and wrinkled cantaloupe terrain, circling its planet backwards. One honest note about the map it wears: Voyager 2 is the only spacecraft ever to visit Triton, and in 1989 it photographed only the southern hemisphere — the north lay in darkness and no spacecraft has ever seen it. So the northern hemisphere in this model duplicates the southern terrain, mirrored up from the real Voyager mosaic, rather than showing ground nobody has photographed.",
    discoveries: [
      {
        title: "The cantaloupe terrain",
        text: "A wrinkled landscape of dimples and ridges, like the skin of a cantaloupe melon, found nowhere else in the solar system. It may be the mark of great blobs of ice slowly rising and overturning in Triton's crust.",
      },
      {
        title: "Nitrogen geysers",
        text: "Voyager 2 caught dark plumes erupting some 8 km into Triton's thin air — geysers of nitrogen gas bursting through the ice — and their fallout paints the long dark streaks fanned across the pink south polar cap.",
      },
    ],
  },
  {
    id: "pluto",
    name: "Pluto",
    kind: "dwarf",
    au: 39.48,
    periodYears: 248.0,
    realOrbitKms: 4.7,
    muKm3s2: 869.6,
    radiusEarth: 0.186,
    color: 0xcbb59a,
    landable: true,
    // Pluto's real Keplerian elements (standard published values,
    // NASA/JPL planetary fact sheet): more eccentric and more tilted
    // than any of the eight planets' orbits.
    eccentricity: 0.2488,
    inclinationDeg: 17.16,
    lonAscNodeDeg: 110.3,
    argPeriDeg: 113.8,
    startAngle: 3.1,
    blurb: "The beloved dwarf — a heart-bearing world on an orbit more stretched and tilted than any of the eight planets': an ellipse tipped 17° out of the plane that dives inside Neptune's path at its closest. One honest note about the map it wears: New Horizons photographed Pluto's northern hemisphere in 2015, but the far south lay in winter darkness and has never been photographed — so the southern cap of this globe is smeared, duplicated data stretched from the edge of what was seen, not real terrain.",
    discoveries: [
      {
        title: "The heart",
        text: "A heart-shaped glacier of nitrogen ice, Sputnik Planitia, about 1,600 km across — revealed when New Horizons flew past in 2015.",
      },
      {
        title: "A wobbling family",
        text: "Pluto and its largest moon Charon are so close in size that they orbit a point in empty space between them, waltzing around each other like a double planet.",
      },
    ],
  },
  {
    id: "charon",
    name: "Charon",
    kind: "moon",
    parent: "pluto",
    au: 46500,
    periodYears: 6.387 / 365.25,
    realOrbitKms: 0.22,
    muKm3s2: 105.9,
    radiusEarth: 0.0951,
    color: 0xa79a86,
    landable: true,
    // Charon's real share of the pair's separation on Pluto's side
    // of the barycentre: masses 1.586×10²¹ kg (Charon) and
    // 1.303×10²² kg (Pluto) give 1.586 / (13.03 + 1.586) ≈ 0.1085 —
    // so Pluto swings ≈ 5,000 units around the pair's centre,
    // about 1.8 of its own display radii, just as in life the real
    // balance point sits ≈ 1.8 Pluto radii from Pluto's centre.
    barycenterShare: 0.1085,
    startAngle: 0.9,
    blurb: "Pluto's great companion — half its size, so the two waltz around a point in empty space between them. One honest note about the map it wears: New Horizons photographed only Charon's northern hemisphere in 2015 — the south lay in darkness and no spacecraft has ever seen it — so the southern hemisphere in this model duplicates the northern terrain, mirrored down across the equator, rather than showing ground nobody has photographed.",
    discoveries: [
      {
        title: "Mordor Macula",
        text: "Charon's north pole wears a dark red cap, nicknamed Mordor. Gas escaping from Pluto settles there and freezes through the century-long winter; when spring sunlight returns, it bakes the frost into red tar.",
      },
      {
        title: "The great chasm",
        text: "A system of canyons over 1,600 km long — and in places twice as deep as the Grand Canyon — cuts across Charon, as if the little moon once stretched and cracked its own crust apart.",
      },
    ],
  },
];

export const BODY_BY_ID: Record<string, BodyDef> = Object.fromEntries(
  BODIES.map((b) => [b.id, b]),
);

/**
 * Where a body sits around the Sun at a given MEAN anomaly, in game
 * coordinates — X/Z the ecliptic plane every other world flies in,
 * Y north out of it — for a display semi-major axis `a` (the caller
 * passes the same compressed orbit radius the circular worlds use,
 * so an eccentric body's `a` is that radius and its ellipse swings
 * either side of it).
 *
 * Bodies with no orbital elements take the circular path they have
 * always flown. A body WITH elements (today: Pluto alone) flies a
 * true Kepler ellipse: the mean anomaly is the angle a uniform
 * clock sweeps, Kepler's equation M = E − e·sinE turns it into the
 * eccentric anomaly (Newton iteration — a few steps converge at
 * Pluto's e ≈ 0.25), and from there the true anomaly and the
 * Sun-distance r = a(1 − e·cosE) follow. That is what makes Pluto
 * hurry through perihelion and dawdle at aphelion (Kepler's second
 * law) instead of sweeping its ellipse at a steady rate. The
 * orbital-plane position is then rotated by the argument of
 * perihelion, the inclination, and the longitude of the ascending
 * node into ecliptic coordinates.
 */
export function heliocentricPoint(
  def: BodyDef,
  a: number,
  meanAnomaly: number,
): [number, number, number] {
  const e = def.eccentricity ?? 0;
  const incDeg = def.inclinationDeg ?? 0;
  if (e === 0 && incDeg === 0) {
    return [Math.cos(meanAnomaly) * a, 0, Math.sin(meanAnomaly) * a];
  }
  const inc = (incDeg * Math.PI) / 180;
  const node = ((def.lonAscNodeDeg ?? 0) * Math.PI) / 180;
  const peri = ((def.argPeriDeg ?? 0) * Math.PI) / 180;
  // Wrap the anomaly so the solver's numbers stay small however
  // long the game has run; the position is periodic in M.
  const M = Math.atan2(Math.sin(meanAnomaly), Math.cos(meanAnomaly));
  let E = M;
  for (let i = 0; i < 6; i++) {
    E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  const cosE = Math.cos(E);
  const r = a * (1 - e * cosE);
  const denom = 1 - e * cosE;
  const cosNu = (cosE - e) / denom;
  const sinNu = (Math.sqrt(1 - e * e) * Math.sin(E)) / denom;
  const u = peri + Math.atan2(sinNu, cosNu); // argument of latitude
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosN = Math.cos(node);
  const sinN = Math.sin(node);
  const cosI = Math.cos(inc);
  const x = r * (cosN * cosU - sinN * sinU * cosI);
  const z = r * (sinN * cosU + cosN * sinU * cosI);
  const y = r * (sinU * Math.sin(inc));
  return [x, y, z];
}
