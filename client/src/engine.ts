// System: Sol — three.js engine.
//
// Flight is modelled on the Generation Ship's shuttle, the controls
// Brant already knows:
//  - Roll-free attitude: shipYaw/shipPitch are the single source of
//    truth, rebuilt each frame as Euler(pitch, yaw, roll, 'YXZ'), so
//    combined steering can never accumulate roll. Pitch is unclamped;
//    past vertical the yaw sign flips so a turn always reads the same
//    way to the pilot. The roll term is zero in free flight (and
//    eases back to zero there); only orbit capture sets it, to hold
//    the ship's up on the orbit's own axis for the whole lap — see
//    stepCapture.
//  - One main drive along the nose. Velocity PERSISTS — there is no
//    ambient drag in space — and the ANCHOR (button, Space, or B) is
//    what kills your speed.
//  - Steering: A/D and arrow keys, a floating left stick (yaw +
//    thrust), a floating right stick (yaw + pitch), or drag in STEER
//    mode (drag speed maps to turn rate). The LOOK/STEER toggle swaps
//    drag and the right stick between steering and looking around.
//  - The camera never leaves the shuttle: it sits behind the NOSE
//    (never the velocity, so reversing thrust can't flip the view) at
//    a fixed height above the craft, looking down at it. It is pinned
//    RIGID to the shuttle — position AND orientation are recomputed
//    from the shuttle's current position and nose every frame, with
//    no smoothing anywhere (the Generation Ship's Dec 4 fix, applied
//    here the same way). Any lag in the camera — a lerped position,
//    or a smoothed forward vector chasing the nose — grows with
//    speed until the view trails the direction of travel instead of
//    the nose, and a LOOK drag can't swing the view around to look
//    behind the ship. Dragging is split the same way too: in LOOK
//    mode a drag turns the camera only and never steers; in STEER
//    mode a drag steers the ship and the camera offsets never move.
//
// Map mode: a FREE map (the player's call, Dec 5, after two rounds
// of centre-locked zoom kept diving at the Sun). The zoom goes
// where you point it, nowhere else: a scroll zooms toward the
// cursor, a double tap steps one step toward the spot tapped, and
// a pinch dollies toward the spot between your fingers — all three
// through the engine's own aimed dolly, never OrbitControls'. There is no centre lock at all: nothing
// follows a world, the shuttle, or the Sun, and tapping a world
// (or picking one from the list or the log) only marks it as the
// course target — the camera never moves. Panning is ON (the pan
// half of a pinch, two-finger drag, right-drag), one finger drags
// to look around — down at the system, or swung under the plane
// to tilt up at the sky and the constellation labels above it —
// and the minimum distance is
// one small fixed floor, so you can zoom right in on any world
// wherever it sits. The panel keeps + / − step buttons for mouse
// users. Your shuttle (the real ship model, flattened), the
// target's blinking ring, and the course line are drawn on the map
// so you can find yourself and your destination at any zoom —
// once you have actually spawned. The map opens before the first
// START too (just looking, no flying), and until then there is no
// ship to draw: the shuttle waits at its Earth berth behind the
// start card, undrawn on either map, and only the target ring
// shows (marking a world is not flying to it).
//
// The PINCH dolly is the engine's own (pinchMapZoom, applied inside
// the pointermove handler — the same direct-apply pattern as
// double-tap zoom, NOT a loop-time glide: the old steerMapZoom
// measured distances across the render loop's own update(), saw no
// change, and never fired). Stock zoomToCursor pinch had two
// faults the player hit as "some things are impossible to zoom in
// to": it aims in raw render space, so the Panini warp biases the
// aim toward the screen centre and edge worlds keep slipping the
// pinch; and it clamps travel by the distance to the controls
// TARGET, so once that distance reaches the floor the camera stops
// dead even when the world under your fingers is still far away.
// pinchMapZoom instead aims through mapPlaneAim (Panini-correct,
// the same helper tap picking uses), softens the finger ratio so
// the zoom eases rather than lurches, glides the view toward the
// pinched spot when the floor leaves the dolly nowhere to shrink,
// and stops just above the surface of the world being approached.
// OrbitControls keeps rotate and the pan half of a two-finger
// gesture (its touches.TWO is PAN, so it never dollies a pinch
// itself). Wheel zoom has the same centre-bias fault as stock
// pinch did, so it is the engine's own too now (wheelMapZoom,
// through the same aimed dolly; controls.enableZoom is off so
// OrbitControls never dollies at all).
//
// mapPlaneAim itself had one edge fault left: it aimed where the
// pointer's ray crosses the system's PLANE, and clamped that
// crossing to 15M units. A world riding out of the plane — Pluto,
// up to ~4.1M units off it on its tilted orbit — sits millions of
// units from its own plane crossing, and the clamp dragged edge
// crossings inward besides, so the dolly converged on empty plane
// and Pluto could never be zoomed deep into. The aim now snaps to
// a nearby world's own position (the plane crossing is only the
// empty-space fallback, and its clamp is loosened to 25M), so the
// full zoom range reaches every world, edge included.
//
// Landing drops into the planet-game surface mode (surface.ts): a
// walkable spherical world per body, first-person on foot, with the
// body's discoveries standing in the landscape as light beacons.
//
// Catching a moving world is the hard part of flying here, so getting
// close to any body — moons included — offers ORBIT CAPTURE: the
// shuttle matches the body's own velocity and settles into a slow
// prograde circle around it, nose on the world, well inside landing /
// scan range. From there scan or land to learn: SCAN reads any
// world's facts from orbit, LAND (where survivable) sets down to
// walk to them. Any manual thrust,
// anchor, or hard stick input breaks the capture and hands control
// straight back.
//
// Scale: real AU and periods are compressed for playability but keep
// their true ordering and proportions of spacing/speed. The system is
// huge on purpose: the shuttle (about 4 units across) is a speck next
// to even the Moon, planets are small discs at interplanetary range,
// and crossing from Earth to Neptune is a real flight, not a hop.
// The world is built around the SAME shuttle — the ship never grew,
// everything else did. The orbits are spread WIDE apart on purpose:
// at an earlier spacing the Moon's orbit around Earth all but grazed
// Venus's orbit. The orbit radii have been widened twice since —
// quadrupled once, then doubled again at the player's call (Dec 8;
// bodies keep the size they had) — so every gap between neighbouring
// orbits is wide empty space: the Moon's closest approach to Venus's
// orbit now clears it by some 221,000 units instead of the grazing
// distance it started at. The periods lengthened by the same factor
// as this last doubling, so the worlds' speeds in units/s — the band
// the drive has to match — are exactly what they were before it.
//   display orbit radius = 1600000 * AU^0.72  (Neptune ≈ 18,551,000
//                                              units out, Pluto ≈
//                                              22,569,000)
//   orbital period       = 1440 s * periodYears^0.55 at 1x time warp
//   display radius       = 8000 * radiusEarth^0.62 (min 2560),
//                          times the body's sizeScale where one is
//                          set (Jupiter and Saturn draw at 2x)
// The wide orbits made the planets FAST in units/s — at the old
// 90 s base period Earth swept along at ~56,000 units/s, and even
// launching with Earth's own velocity you watched it curve away
// faster than the drive could answer. The periods are now sixteen
// times longer, so tangential speeds sit in a band the drive can
// actually match: Earth ≈ 7,000 units/s, Mercury (the quickest)
// ≈ 7,700, Neptune ≈ 4,900. A second or two of burn matches any
// world's speed, there is still no top-speed cap, and orbit
// capture does the fine matching once you're close. The planets
// still visibly travel — Earth laps the Sun in twenty-four
// minutes at 1x, and the warp buttons are there when you want
// them hurrying.
//
// One orbit is NOT a circle in the plane: Pluto flies its real
// Keplerian elements (planets.ts) — eccentricity 0.2488 on the same
// compressed semi-major axis (~22,569,000), so it swings from a
// ~16,951,000 perihelion (inside Neptune's ~18,551,000 orbit, as in
// life) out to a ~28,184,000 aphelion, on a plane tipped 17.16° to
// the ecliptic, which carries it up to ~8.3 million units out of
// the other worlds' plane (the deep side is the aphelion side —
// where its argument of perihelion puts the far end of the
// ellipse). Its motion is solved through
// Kepler's equation (heliocentricPoint in planets.ts), so it
// hurries at perihelion and dawdles at aphelion. And the pair
// wobbles: what rides Pluto's ellipse is the Pluto–Charon
// barycentre, not Pluto itself — Pluto is displaced from that
// centre by Charon's barycenterShare of the pair's separation,
// opposite Charon, so Pluto visibly circles the empty point
// between them as Charon goes around (see placeBodies). Charon
// then rides along as every moon does: its local circle is added
// to wherever its parent actually is, so the pair's separation
// is exactly what it always was.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { BODIES, heliocentricPoint, type BodyDef } from "./planets";
import { SurfaceWorld, type SurfaceControl } from "./surface";
import {
  ANDROMEDA_TEXTURE,
  BELT_ROCK_TEXTURE,
  BENNU_TEXTURE,
  CALLISTO_TEXTURE,
  CERES_TEXTURE,
  CHARON_TEXTURE,
  DEIMOS_TEXTURE,
  EARTH_CLOUDS_TEXTURE,
  EARTH_TEXTURE,
  ENCELADUS_TEXTURE,
  EROS_TEXTURE,
  EUROPA_TEXTURE,
  GANYMEDE_TEXTURE,
  IAPETUS_TEXTURE,
  IO_TEXTURE,
  JUPITER_TEXTURE,
  MARS_TEXTURE,
  MERCURY_TEXTURE,
  MIMAS_TEXTURE,
  MOON_TEXTURE,
  NEPTUNE_TEXTURE,
  PHOBOS_TEXTURE,
  PLUTO_TEXTURE,
  RYUGU_TEXTURE,
  SATURN_RING_TEXTURE,
  SATURN_TEXTURE,
  SUN_TEXTURE,
  TITAN_TEXTURE,
  TRITON_TEXTURE,
  URANUS_TEXTURE,
  VENUS_TEXTURE,
  VESTA_TEXTURE,
  bundledTextureUrl,
  loadPhotoTexture,
} from "./textures";
import { buildShipModel, buildShipMapMark } from "./shipModel";
import { ShipAudio } from "./sound";
/** Real photo maps for every sphere, keyed by body id (plus "sun",
 *  "earthClouds" and "saturnRing"). Built from NASA mission imagery —
 *  see DATA-PLAN.md for sources.
 *
 *  The photos ship with the game as local files and load by stable
 *  relative paths — textures/<filename> (textures.ts), the texture
 *  package in the repo's docs/textures/ folder — from the same
 *  origin as the page;
 *  nothing is fetched from the web at runtime. They used to load
 *  from their original hosts through the images.weserv.nl cache
 *  (the hosts don't send the CORS headers WebGL needs) — that whole
 *  route is gone now that the files are local. Each sphere starts
 *  on its procedural canvas texture and swaps the photograph in the
 *  moment it has loaded, so a slow load never leaves a world blank
 *  and a failed photo leaves the painted texture. */
const PHOTO_TEXTURES: Record<string, string> = {
  sun: SUN_TEXTURE,
  mercury: MERCURY_TEXTURE,
  venus: VENUS_TEXTURE,
  earth: EARTH_TEXTURE,
  earthClouds: EARTH_CLOUDS_TEXTURE,
  moon: MOON_TEXTURE,
  bennu: BENNU_TEXTURE,
  ryugu: RYUGU_TEXTURE,
  eros: EROS_TEXTURE,
  mars: MARS_TEXTURE,
  phobos: PHOBOS_TEXTURE,
  deimos: DEIMOS_TEXTURE,
  vesta: VESTA_TEXTURE,
  ceres: CERES_TEXTURE,
  jupiter: JUPITER_TEXTURE,
  io: IO_TEXTURE,
  europa: EUROPA_TEXTURE,
  ganymede: GANYMEDE_TEXTURE,
  callisto: CALLISTO_TEXTURE,
  saturn: SATURN_TEXTURE,
  saturnRing: SATURN_RING_TEXTURE,
  mimas: MIMAS_TEXTURE,
  enceladus: ENCELADUS_TEXTURE,
  titan: TITAN_TEXTURE,
  iapetus: IAPETUS_TEXTURE,
  uranus: URANUS_TEXTURE,
  neptune: NEPTUNE_TEXTURE,
  triton: TRITON_TEXTURE,
  pluto: PLUTO_TEXTURE,
  charon: CHARON_TEXTURE,
};

/** Load a photo map and swap it onto a material when it arrives. */
function swapInPhoto(
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial,
  url: string,
  untint = false,
) {
  loadPhotoTexture(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const old = mat.map;
    mat.map = tex;
    // Planet materials carry the same map as a faint emissive so
    // their night sides stay readable (see buildScene); keep the
    // emissive in step with the photograph when it lands.
    if (mat instanceof THREE.MeshStandardMaterial && mat.emissiveMap) {
      const oldEmissive = mat.emissiveMap;
      mat.emissiveMap = tex;
      if (oldEmissive && oldEmissive !== old) oldEmissive.dispose();
    }
    if (untint) mat.color.set(0xffffff);
    mat.needsUpdate = true;
    old?.dispose();
  });
}

export interface ProximityInfo {
  body: BodyDef;
  distance: number;
}

export interface VelocityInfo {
  /** The readout's headline speed in km/s — the Generation Ship
   *  readout's scale and style: one plain number, always on while
   *  flying. Display-only REAL scale. While the shuttle holds an
   *  orbit this is its speed RELATIVE TO the world it is circling,
   *  so an orbit reads one steady number instead of swinging as the
   *  world's own motion adds to and subtracts from the shuttle's;
   *  the rest of the time it is the Sun-relative speed below (see
   *  updateVelocityInfo). */
  speedKms: number;
  /** The speed relative to the SUN in km/s. In free flight it is
   *  the shuttle's own real-scale heliocentric speed: riding with
   *  Earth reads ≈ 29.8 km/s, and a shuttle at rest against the
   *  Sun reads exactly 0. While an orbit is captured it is instead
   *  one steady number — the orbited body's orbital speed around
   *  the Sun (for a moon, its parent planet's) — with no variation
   *  from the shuttle's circling around the body (see
   *  updateVelocityInfo). */
  sunKms: number;
  /** True while the gravity anchor is held (button, Space, or B). */
  anchoring: boolean;
}

export interface OrbitInfo {
  /** Body close enough to offer orbit capture (null while captured). */
  available: BodyDef | null;
  /** Body the shuttle is currently captured into orbit around. */
  captured: BodyDef | null;
}

/** The tilt of a capture orbit, picked by the player when they enter
 *  orbit: "flat" circles in the body's equatorial plane, "tilted"
 *  leans the plane 45° off it, "polar" flies the circle over the
 *  body's poles, and "approach" keeps the plane the ship flew in
 *  on — the orbit follows the approach trajectory. Before the
 *  picker existed the plane came only from the angle of approach —
 *  and since approaches are flown in the plane, that almost always
 *  landed flat/equatorial, leaving the angled orbits effectively
 *  unreachable. The O key still captures at the approach
 *  trajectory with no pick at all; "approach" is that same capture
 *  offered inside the chooser. */
export type OrbitTilt = "flat" | "tilted" | "polar" | "approach";

export type ViewMode = "third" | "first";

/** Where a new flight begins, picked on the start card:
 *  "orbit" is the game's long-standing open — already captured
 *  in a flat equatorial orbit around Earth. "observation" is a
 *  free-flight observation point for the Earth–Moon pair: the
 *  shuttle hangs back far enough that Earth and the Moon are in
 *  the frame together, nose on the midpoint between them,
 *  travelling with the pair but NOT orbit-captured — nothing
 *  holds the shuttle, so the player looks, then flies. */
export type StartLocation = "orbit" | "observation";

export interface EngineEvents {
  onProximity: (info: ProximityInfo | null) => void;
  onTarget: (body: BodyDef | null, distance: number) => void;
  onOrbitInfo: (info: OrbitInfo) => void;
  onVelocity: (info: VelocityInfo) => void;
  onEnterSurface: (body: BodyDef, foundCount: number) => void;
  onDiscoveryFound: (body: BodyDef, index: number, foundCount: number) => void;
  onLookSteerChange: (mode: "steer" | "look") => void;
  onViewModeChange: (mode: ViewMode) => void;
  onError: (message: string) => void;
}

/** Shared zero vector: a planet's "parent velocity" (it circles the
 *  Sun, which stands still in the sim frame). Never mutated. */
const ZERO_VEL = new THREE.Vector3(0, 0, 0);
const orbitRadius = (au: number) => 1600000 * Math.pow(au, 0.72);
const displayRadius = (def: BodyDef) =>
  Math.max(2560, 8000 * Math.pow(def.radiusEarth, 0.62)) * (def.sizeScale ?? 1);

/**
 * The drawn geometry for a body: a plain sphere for the round
 * worlds, and for a body carrying a `shape` (see BodyDef) the same
 * sphere's vertices pushed into the body's real figure. The UVs
 * never move, so the real photo map stays wrapped on the new
 * shape. The figures, from the real dimensions:
 *  - eros: the real NEAR figure, not a symmetric peanut — a short
 *    fat lobe at one end, an off-centre waist, a long tapering
 *    "canoe" at the other end, the whole axis bent like a banana,
 *    with the Himeros saddle, the Psyche crater and Shoemaker
 *    dented into their real faces.
 *  - top (Bennu, Ryugu): poles drawn in, a raised ridge around
 *    the equator — the spinning-top figure both rubble piles wear.
 *  - phobos: the 27×22×18 km triaxial potato, lumpy.
 *  - deimos: the 15×12×11 km triaxial potato, gentler — the
 *    smooth sister.
 *  - iapetus: a touch oblate, plus the equatorial ridge that runs
 *    1,300 km — about a third of the way round the walnut.
 *  - vesta: oblate (446 km pole-to-pole against 572 across) with
 *    the Rheasilvia basin dented into the south pole.
 */
function bodyGeometry(def: BodyDef, r: number): THREE.BufferGeometry {
  if (!def.shape) return new THREE.SphereGeometry(r, 48, 34);
  const geo = new THREE.SphereGeometry(r, 72, 52);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  // Deterministic low-frequency lumps for the potato moons: a few
  // fixed sinusoids of direction, so the lumpiness is the same on
  // every load and every device — never random per visit.
  const lumps = (dx: number, dy: number, dz: number, amp: number) =>
    1 +
    amp *
      (0.55 * Math.sin(2.7 * dx + 1.3) * Math.sin(2.2 * dy + 0.4) +
        0.45 * Math.sin(3.4 * dy + 2.1) * Math.sin(2.6 * dz + 0.9) +
        0.5 * Math.sin(3.1 * dz + 0.2) * Math.sin(2.4 * dx + 2.8));
  // Eros, from the NEAR photographs (research notes, Dec 10): the
  // silhouette's half-width as a fraction of the 11 km maximum,
  // sampled along the long axis (t = −1 at the fat tip, +1 at the
  // canoe tip). Fat lobe at full width for the first third, waist
  // pinched to ~0.68 at t ≈ −0.36, then the long canoe tapering
  // steadily to about half width at its tip.
  const EROS_PROF_T = [-1, -0.92, -0.8, -0.68, -0.55, -0.44, -0.36, -0.28, -0.15, 0, 0.25, 0.5, 0.75, 0.9, 1];
  const EROS_PROF_W = [0.3, 0.78, 0.95, 1, 0.965, 0.82, 0.685, 0.7, 0.83, 0.885, 0.815, 0.7, 0.565, 0.47, 0.3];
  const erosProfile = (t: number): number => {
    for (let j = 0; j < EROS_PROF_T.length - 1; j++) {
      const t0 = EROS_PROF_T[j] ?? -1;
      const t1 = EROS_PROF_T[j + 1] ?? 1;
      if (t <= t1 || j === EROS_PROF_T.length - 2) {
        const q = THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1);
        const s = q * q * (3 - 2 * q);
        const w0 = EROS_PROF_W[j] ?? 1;
        const w1 = EROS_PROF_W[j + 1] ?? 1;
        return w0 + (w1 - w0) * s;
      }
    }
    return 1;
  };
  // A bowl crater with a raised rim, centred on unit direction c:
  // the radial displacement (as a fraction of r) for a vertex whose
  // unit direction is d, from the angular distance between them.
  const craterDisp = (
    d: THREE.Vector3,
    c: THREE.Vector3,
    angR: number,
    depth: number,
    rim: number,
  ): number => {
    const theta = Math.acos(THREE.MathUtils.clamp(d.dot(c), -1, 1));
    if (theta > angR * 1.7) return 0;
    let disp = 0;
    if (theta < angR) {
      disp -= depth * (0.5 + 0.5 * Math.cos(Math.PI * (theta / angR)));
    }
    const rimQ = (theta - angR) / (0.3 * angR);
    disp += rim * Math.exp(-(rimQ * rimQ));
    return disp;
  };
  // Eros feature centres as unit directions on the base sphere (the
  // shaping is monotonic in direction, so a feature centred on a
  // direction lands on the matching patch of the shaped body). The
  // long axis is x — fat lobe at −x, canoe tapering to +x — and the
  // banana bend below bows the middle toward +z, which makes +z the
  // convex (arched) face and −z the concave face.
  const erosFeatures =
    def.shape === "eros"
      ? {
          // Himeros: the saddle, on the convex face at the waist.
          saddle: new THREE.Vector3(-0.3, 0, 1).normalize(),
          // Psyche: on the concave face of the fat lobe.
          psyche: new THREE.Vector3(-0.6, 0.18, -0.78).normalize(),
          psycheSisterA: new THREE.Vector3(-0.28, 0.38, -0.88).normalize(),
          psycheSisterB: new THREE.Vector3(-0.3, -0.22, -0.92).normalize(),
          // Shoemaker: convex face, just south of the saddle.
          shoemaker: new THREE.Vector3(-0.1, -0.44, 0.89).normalize(),
        }
      : null;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const d = v.clone().divideScalar(r); // unit direction
    const lat = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
    switch (def.shape) {
      case "eros": {
        // The real figure, from the NEAR photographs — NOT a
        // symmetric peanut. The −x third is a short, fat, blunt
        // lobe at the full 11 km width; the waist pinches to about
        // two thirds of that a third of the way along (t ≈ −0.36);
        // and the +x two thirds is a long "canoe" tapering steadily
        // to a rounded tip about half as wide. The profile table
        // above carries that silhouette: dividing it by the
        // sphere's own cross-section profile gives the y/z scale
        // that bends the sphere into it.
        const t = d.x; // −1…1 along the long axis
        const sphereProfile = Math.sqrt(Math.max(1 - t * t, 0.0004));
        const k =
          THREE.MathUtils.clamp(erosProfile(t) / sphereProfile, 0.45, 2.0) *
          lumps(d.x, d.y, d.z, 0.02);
        const sy = 0.55 * k * 0.94; // cross-section slightly flattened, as the end-on NEAR view shows
        const sz = 0.55 * k;
        v.set(v.x * 1.55, v.y * sy, v.z * sz);
        // The banana bend: bow the centreline toward +z (making +z
        // the convex face, −z the concave one), and hook the canoe
        // tip a touch back toward the concave side.
        const hook = Math.max(0, (t - 0.35) / 0.65);
        v.z += r * (0.2 * (1 - t * t) - 0.1 * hook * hook);
        if (erosFeatures) {
          // Outward direction of the shaped surface (the ellipsoid
          // gradient), so the dents push straight into the body
          // rather than along the sphere's radius.
          const n = new THREE.Vector3(d.x / 1.55, d.y / sy, d.z / sz).normalize();
          let disp = 0;
          // Himeros: the 10 km saddle scooped into the convex face
          // at the waist — broad and shallow, with no rim.
          const thetaS = Math.acos(
            THREE.MathUtils.clamp(d.dot(erosFeatures.saddle), -1, 1),
          );
          disp -= 0.11 * Math.exp(-((thetaS / 0.72) ** 2));
          // Psyche: the 5.3 km crater on the concave face of the
          // fat lobe — half the lobe's width — with two small
          // sister craters strung along its rim toward the waist.
          disp += craterDisp(d, erosFeatures.psyche, 0.42, 0.06, 0.022);
          disp += craterDisp(d, erosFeatures.psycheSisterA, 0.15, 0.024, 0.008);
          disp += craterDisp(d, erosFeatures.psycheSisterB, 0.15, 0.024, 0.008);
          // Shoemaker: the 7.6 km crater just south of the saddle,
          // biting into the saddle's southern rim.
          disp += craterDisp(d, erosFeatures.shoemaker, 0.5, 0.052, 0.018);
          // Hinks Dorsum: a low ridge winding diagonally across
          // the waist between Psyche and Himeros.
          if (t > -0.6 && t < 0.1) {
            const phi = Math.atan2(d.y, d.z);
            const ridgePhi = 2.6 - 1.6 * (t + 0.6);
            const dPhi = Math.atan2(
              Math.sin(phi - ridgePhi),
              Math.cos(phi - ridgePhi),
            );
            disp += 0.016 * Math.exp(-((dPhi / 0.28) ** 2));
          }
          v.addScaledVector(n, disp * r);
        }
        break;
      }
      case "top": {
        const ridge = 1 + 0.13 * Math.exp(-((lat / 0.19) ** 2));
        v.set(v.x * ridge, v.y * 0.86, v.z * ridge);
        break;
      }
      case "phobos": {
        const l = lumps(d.x, d.y, d.z, 0.055);
        v.set(v.x * 1.21 * l, v.y * 0.98 * l, v.z * 0.81 * l);
        break;
      }
      case "deimos": {
        const l = lumps(d.x, d.y, d.z, 0.026);
        v.set(v.x * 1.18 * l, v.y * 0.96 * l, v.z * 0.86 * l);
        break;
      }
      case "iapetus": {
        const ridge = 1 + 0.05 * Math.exp(-((lat / 0.06) ** 2));
        v.set(v.x * ridge, v.y * 0.94, v.z * ridge);
        break;
      }
      case "vesta": {
        v.y *= 0.82;
        if (d.y < -0.35) {
          const t = THREE.MathUtils.clamp((-d.y - 0.35) / 0.65, 0, 1);
          const dent = 1 - 0.15 * t * t * (3 - 2 * t);
          v.multiplyScalar(dent);
        }
        break;
      }
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
/** Earth's mean radius in km — turns a body's radiusEarth into real
 *  kilometres for the velocity readout's orbit math. */
const EARTH_RADIUS_KM = 6371;
const periodSeconds = (years: number) => 1440 * Math.pow(years, 0.55);

// The Sun sized against Jupiter (player's call, Dec 11): the same
// size as Jupiter, exactly. Jupiter draws at displayRadius
// ≈ 71,594 (8000 × 11.21^0.62 × its sizeScale 2), and SUN_R is
// derived from Jupiter's own definition rather than rounded to a
// nearby number, so the two spheres are the same radius by
// construction. (Dec 10 ran the other way — the player asked for
// three or four times Jupiter, then at least four, landing at
// 322,200 = 4.5× — and then reversed it: "Never mind make it the
// same size as Jupiter.") Mercury's orbit (~807,700 since the
// Dec 8 doubling) clears the surface by ~736,000 units, so no
// orbit had to move. Everything else that keys off the Sun — the
// glow halo (3.53 radii), the point light at its centre — scales
// from this one constant, and the map's zoom guard reads
// sunDrawnR, which flight keeps equal to SUN_R. The MAPS draw
// Jupiter exaggerated (≈743,000 on the full map's opening
// framing, ≈788,000 as a corner-map dot), so the Sun is matched
// to Jupiter AS EACH MAP DRAWS IT — see SUN_MAP_FACTOR below and
// the corner map's own sphere in MiniMap.tsx — keeping the
// same-size rule true in every view, not just in flight.
const JUPITER_DEF = BODIES.find((def) => def.id === "jupiter");
const SUN_R = JUPITER_DEF ? displayRadius(JUPITER_DEF) : 71594;
// How many times Jupiter's drawn radius the Sun is drawn at on the
// maps (updateMapMarkers on the full map, a fixed sphere on the
// corner map): one — the same size, per the Dec 11 call above. On
// the full map Jupiter's drawn radius is figured at the Sun's own
// range from the camera (the equal-range comparison), so the two
// discs match wherever the zoom sits.
const SUN_MAP_FACTOR = 1;
const LANDABLE_APPROACH = 3.2; // multiples of body radius
const SCAN_APPROACH = 4.2;
const WORLD_LIMIT = 34400000; // soft wall, past even Pluto's aphelion (~28184000 on its ellipse)
const ORBIT_PERIOD = 40; // seconds per revolution once orbit-captured (was 26, then 65 Dec 8 — 65 felt tidally locked, 26 too fast, so 40 is the middle ground; the velocity readout still shows the real circular-orbit speed, since it rescales by this period)
const captureRange = (r: number) => r * 9 + 16000; // centre distance that offers capture

// Generation Ship shuttle numbers. The DRIVE stays at 5000 and the
// PLANETS slowed down to meet it (see periodSeconds): with orbital
// periods eight times longer, every world travels at roughly
// 5,000–7,700 units/s, so a second or two of burn matches any of
// them. There is no top-speed cap and no drag, so a long burn still
// builds real velocity; the ANCHOR is what brings you back down. Orbit
// capture still matches a world's speed for you once you're close.
const SHUTTLE_THRUST = 5000; // units/s^2 along the nose
const SHUTTLE_YAW_RATE = 0.9; // rad/s
const SHUTTLE_PITCH_RATE = 0.7; // rad/s
const BRAKE_RATE = 2.5; // /s velocity damping while braking
const STEER_DRAG_PER_PX = 0.15; // drag px -> fraction of full turn rate
const CAM_BACK = 8.5; // camera distance behind the nose line
const CAM_UP = 2.7; // camera height above the shuttle

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

/** Soft round sprite so star points aren't hard squares. */
function discTexture(inner: string, outer: string): THREE.Texture {
  const { c, g } = makeCanvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.4, outer);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

// ---------------------------------------------------------------------
// The sky: a painted equirectangular star texture — the constellations
// that are actually around us, kept quiet. Not a JWST wall of nebula:
// a near-black sky, a few thousand field stars, the bright stars of
// all 88 official constellations at their real RA/Dec (standard
// published bright-star positions, encoded in SKY_STARS below),
// hairline stick figures so the shapes read, the Pleiades as a tight
// little cluster, and the Milky Way as a faint band along the real
// galactic plane (north galactic pole RA 192.86°, Dec +27.13°). One
// thing in the sky is not painted: the Andromeda Galaxy is a real
// photograph, shipped as a local file and composited in at its
// true place (see the end of skyTexture). Painted on a canvas at
// startup — twice, in fact: once with the stick figures and once
// without, so the map's constellations toggle can swap the whole
// figures (lines and name labels together) off and on; a fixed-seed
// RNG inside skyTexture keeps the two paintings otherwise
// pixel-identical.
//
// Canvas mapping (matches three.js equirect sampling of a direction
// d = (cosDec·cosRA, sinDec, −cosDec·sinRA)): x = (0.5 − RA/360°)·W,
// y = (0.5 − Dec/180°)·H — so RA increases to the left, exactly as it
// does when you stand outside and look up.

type SkyStar = [raHours: number, decDeg: number, size: number];

const SKY_STARS: Record<string, SkyStar> = {
  // Orion
  betelgeuse: [5.919, 7.41, 3], bellatrix: [5.418, 6.35, 2],
  alnitak: [5.679, -1.94, 2], alnilam: [5.604, -1.2, 2],
  mintaka: [5.533, -0.3, 2], saiph: [5.796, -9.67, 2],
  rigel: [5.242, -8.2, 3],
  // Ursa Major (the Big Dipper)
  dubhe: [11.062, 61.75, 2.5], merak: [11.031, 56.38, 2.5],
  phecda: [11.897, 53.69, 2], megrez: [12.257, 57.03, 2],
  alioth: [12.901, 55.96, 2.5], mizar: [13.399, 54.93, 2.5],
  alkaid: [13.792, 49.31, 2.5],
  // Cassiopeia (the W)
  caph: [0.153, 59.15, 2], schedar: [0.675, 56.54, 2.5],
  gammacas: [0.945, 60.72, 2], ruchbah: [1.43, 60.24, 2],
  segin: [1.906, 63.67, 2],
  // Lyra
  vega: [18.616, 38.78, 3], zetlyr: [18.746, 37.61, 1.5],
  dellyr: [18.908, 36.9, 1.5], sheliak: [18.835, 33.36, 1.5],
  sulafat: [18.982, 32.69, 1.5],
  // Cygnus (the Northern Cross)
  deneb: [20.69, 45.28, 3], sadr: [20.37, 40.26, 2.5],
  albireo: [19.512, 27.96, 2], delcyg: [19.749, 45.13, 2],
  epscyg: [20.77, 33.97, 2],
  // Scorpius
  acrab: [16.09, -19.8, 2], dschubba: [16.006, -22.62, 2],
  piscp: [15.981, -26.11, 1.5], sigscp: [16.353, -25.59, 1.5],
  antares: [16.49, -26.43, 3], tauscp: [16.598, -28.36, 1.5],
  weiscp: [16.836, -34.29, 2], muscp: [16.856, -38.05, 1.5],
  zetscp: [16.908, -42.36, 1.5], etascp: [17.202, -43.24, 1.5],
  sargas: [17.621, -42.99, 2], shaula: [17.56, -37.1, 2.5],
  lesath: [17.514, -37.3, 2],
  // Taurus + the Hyades V
  aldebaran: [4.599, 16.51, 3], gamhy: [4.329, 15.87, 1.5],
  delhy: [4.382, 17.54, 1.5], epshy: [4.466, 19.18, 1.5],
  thehy: [4.482, 15.87, 1.5],
  // Canis Major
  sirius: [6.752, -16.72, 3.5], mirzam: [6.378, -17.96, 2],
  adara: [6.977, -28.97, 2], wezen: [7.14, -26.39, 2],
  aludra: [7.401, -29.3, 1.5],
  // Leo
  regulus: [10.139, 11.97, 2.5], etaleo: [10.123, 16.77, 1.5],
  algieba: [10.332, 19.84, 2], zosma: [11.235, 20.52, 2],
  chertan: [11.528, 15.43, 2], denebola: [11.817, 14.57, 2.5],
  // Southern Cross
  acrux: [12.443, -63.1, 3], mimosa: [12.795, -59.69, 2.5],
  gacrux: [12.519, -57.11, 2.5], imai: [12.252, -58.74, 2],
  // Gemini's twins
  castor: [7.577, 31.89, 2.5], pollux: [7.755, 28.03, 3],
  // Bright singles
  arcturus: [14.261, 19.18, 3], spica: [13.42, -11.16, 2.5],
  procyon: [7.655, 5.22, 2.5], capella: [5.278, 45.99, 3],
  altair: [19.846, 8.87, 2.5], tarazed: [19.77, 10.61, 1.5],
  alshain: [19.921, 6.41, 1.5], fomalhaut: [22.961, -29.62, 2.5],
  polaris: [2.53, 89.26, 2],
  // The Pleiades: a tight cluster, no stick lines
  ple1: [3.783, 24.12, 1.8], ple2: [3.795, 24.28, 1.4],
  ple3: [3.771, 24.42, 1.4], ple4: [3.789, 23.87, 1.3],
  ple5: [3.757, 24.02, 1.2], ple6: [3.806, 23.95, 1.2],
  ple7: [3.778, 24.55, 1.2],
  // Ursa Minor (the Little Dipper; Polaris is above with the singles)
  yildun: [17.536, 86.59, 1.5], epsumi: [16.766, 82.04, 1.5],
  zetumi: [15.734, 77.79, 1.5], etaumi: [16.287, 75.76, 1.5],
  kochab: [14.845, 74.16, 2.5], pherkad: [15.345, 71.83, 2],
  // Perseus
  mirfak: [3.405, 49.86, 2.5], gamper: [3.079, 53.51, 2],
  delper: [3.715, 47.79, 2], epsper: [3.964, 40.0, 2],
  algol: [3.136, 40.96, 2.5], rhoper: [3.089, 38.84, 1.5],
  // Andromeda
  alpheratz: [0.139, 29.09, 2.5], deland: [0.657, 30.86, 2],
  mirach: [1.162, 35.62, 2.5], almach: [2.065, 42.33, 2.5],
  // Pegasus (the Great Square; Alpheratz is its fourth corner)
  markab: [23.079, 15.21, 2.5], scheat: [23.062, 28.08, 2.5],
  algenib: [0.22, 15.18, 2], enif: [21.736, 9.88, 2.5],
  biham: [22.179, 6.2, 1.5], matar: [22.717, 30.22, 2],
  // Cepheus (the little house)
  alderamin: [21.309, 62.59, 2.5], alfirk: [21.477, 70.56, 2],
  zetcep: [22.181, 58.2, 2], delcep: [22.486, 58.42, 2],
  errai: [23.655, 77.63, 2],
  // Draco (the dragon's head)
  eltanin: [17.943, 51.49, 2.5], rastaban: [17.507, 52.3, 2.5],
  grumium: [17.892, 65.72, 2], kuma: [17.542, 55.18, 1.5],
  // Auriga (the pentagon; Capella is above with the singles)
  menkalinan: [5.992, 44.95, 2], thetaur: [5.995, 37.21, 2],
  hassaleh: [4.95, 33.17, 2], epsaur: [5.002, 43.82, 1.5],
  // Aquila (the eagle; Altair, Tarazed, Alshain are above)
  zetaql: [19.09, 13.86, 2], delaql: [19.424, 3.11, 2],
  thetaql: [20.193, -0.82, 2],
  // Boötes (the kite; Arcturus is above with the singles)
  muphrid: [13.911, 18.4, 2], nekkar: [15.032, 40.39, 2],
  seginus: [14.534, 38.31, 2], rhoboo: [14.53, 30.24, 2],
  delboo: [15.261, 33.31, 2],
  // Hercules (the Keystone)
  piher: [17.25, 36.81, 2], etaher: [16.72, 38.92, 2],
  zether: [16.688, 31.6, 2.5], epsher: [17.005, 30.93, 2],
  kornephoros: [16.503, 21.49, 2.5], sarin: [17.253, 24.84, 2],
  // Virgo (Spica is above with the singles)
  zavijava: [11.848, 1.76, 2], porrima: [12.694, -1.45, 2.5],
  auva: [12.926, 3.4, 2], vindemiatrix: [13.036, 10.96, 2],
  zaniah: [12.331, -0.67, 2],
  // Libra (the scales)
  zubenelgenubi: [14.847, -16.04, 2.5], zubeneschamali: [15.283, -9.38, 2.5],
  brachium: [15.068, -25.28, 2],
  // Aries
  hamal: [2.119, 23.46, 2.5], sheratan: [1.911, 20.8, 2],
  mesarthim: [1.892, 19.29, 1.5],
  // Canis Minor (Procyon is above with the singles)
  gomeisa: [7.452, 8.29, 2],
  // Corona Borealis (the little crown)
  alphecca: [15.578, 26.72, 2.5], nusakan: [15.462, 29.1, 2],
  thecrb: [15.549, 31.36, 1.5], picrb: [15.727, 32.66, 1.5],
  delcrb: [15.819, 26.07, 1.5], epscrb: [15.961, 26.87, 1.5],
  // Sagittarius (the Teapot)
  kausaustralis: [18.402, -34.38, 2.5], kausmedia: [18.349, -29.83, 2],
  kausborealis: [18.467, -25.42, 2], alnasl: [18.096, -30.42, 2],
  ascella: [19.039, -29.88, 2], phisgr: [18.76, -26.99, 2],
  nunki: [18.921, -26.3, 2.5], tausgr: [19.115, -27.67, 2],
  // Centaurus
  alphacen: [14.66, -60.83, 3], hadar: [14.064, -60.37, 2.5],
  menkent: [14.09, -36.37, 2.5], epscen: [13.663, -53.47, 2],
  etacen: [14.591, -47.34, 2],
  // Carina (the keel)
  canopus: [6.399, -52.7, 3], miaplacidus: [9.22, -69.72, 2.5],
  avior: [8.375, -59.51, 2], aspidiske: [9.287, -59.27, 2],
  // Piscis Austrinus (the southern fish; Fomalhaut is above)
  epspsa: [22.676, -27.04, 1.5], delpsa: [22.921, -32.53, 1.5],
  // --- The rest of the 88, added at the player's ask: every official
  // constellation now has its bright stars and stick figure. Same
  // source as above — standard published bright-star positions.
  // Aquarius (the water carrier)
  epsaqr: [20.792, -9.5, 2], betaqr: [21.526, -5.57, 2.5],
  alpaqr: [22.096, -0.32, 2.5], etaaqr: [22.337, -0.12, 1.5],
  gamaqr: [22.36, -1.39, 1.5], zetaqr: [22.477, -0.02, 1.5],
  piaqr: [22.425, 1.38, 1.5], lamaqr: [22.881, -7.58, 2],
  delaqr: [22.903, -15.82, 2], phiaqr: [23.238, -6.04, 1.5],
  // Capricornus (the sea goat)
  alpcap: [20.3, -12.54, 2], betcap: [20.35, -14.78, 2],
  psicap: [20.77, -25.27, 1.5], omecap: [20.85, -26.92, 1.5],
  thecap: [21.1, -17.23, 1.5], zetcap: [21.44, -22.41, 1.5],
  epscap: [21.62, -19.46, 1.5], gamcap: [21.67, -16.66, 2],
  delcap: [21.783, -16.13, 2.5],
  // Pisces (the two fish and their cord)
  gampsc: [23.284, 3.28, 1.5], thepsc: [23.46, 6.38, 1.2],
  iotpsc: [23.667, 5.62, 1.2], omepsc: [23.989, 6.86, 1.5],
  delpsc: [0.81, 7.59, 1.2], epspsc: [1.05, 7.89, 1.2],
  etapsc: [1.522, 15.35, 2], alppsc: [2.036, 2.76, 2],
  // Cetus (the sea monster)
  iotcet: [0.32, -8.82, 1.5], betcet: [0.726, -17.99, 2.5],
  etacet: [1.147, -10.18, 2], thecet: [1.403, -8.18, 2],
  taucet: [1.734, -15.94, 2], zetcet: [1.86, -10.34, 1.5],
  omicet: [2.32, -2.98, 1.5], epscet: [2.652, -11.77, 1.2],
  delcet: [2.654, 0.33, 2], gamcet: [2.72, 3.24, 2],
  mucet: [2.743, 10.1, 1.5], lamcet: [2.987, 8.9, 1.5],
  alpcet: [3.037, 4.09, 2.5],
  // Triangulum
  alptri: [1.884, 29.58, 2], bettri: [2.16, 34.99, 2],
  gamtri: [2.285, 33.85, 1.5],
  // Eridanus (the river, from Cursa by Orion's foot to Achernar)
  beteri: [5.131, -5.09, 2.5], zeteri: [3.257, -8.82, 1.2],
  etaeri: [2.955, -8.9, 1.5], epseri: [3.552, -9.46, 2],
  deleri: [3.72, -9.76, 2], gameri: [3.97, -13.51, 2.5],
  tau4eri: [3.557, -19.18, 1.5], tau2eri: [2.859, -21.0, 1.5],
  ups2eri: [2.59, -30.56, 1.2], ioteri: [2.683, -39.26, 1.5],
  theeri: [2.97, -40.3, 2.5], phieri: [2.27, -51.5, 1.2],
  alperi: [1.629, -57.24, 3],
  // Lepus (the hare, under Orion's feet)
  epslep: [5.09, -22.37, 2], mulep: [5.21, -16.2, 2],
  betlep: [5.47, -20.76, 2.5], alplep: [5.545, -17.82, 2.5],
  gamlep: [5.738, -22.37, 1.5], dellep: [5.863, -20.87, 1.5],
  // Cancer (the crab; the Praesepe cluster rides between γ and δ)
  betcnc: [8.377, 9.18, 2], gamcnc: [8.72, 21.47, 1.5],
  delcnc: [8.745, 18.15, 2], iotcnc: [8.782, 28.76, 2],
  alpcnc: [8.975, 11.86, 1.5],
  // Hydra (the water snake — the longest figure in the sky)
  delhyd: [8.624, 5.7, 1.5], etahyd: [8.72, 3.4, 1.2],
  epshyd: [8.779, 6.42, 2], zethyd: [8.925, 5.95, 2],
  thehyd: [9.238, 2.31, 1.5], alphyd: [9.459, -8.66, 2.5],
  iothyd: [9.663, -1.15, 1.5], lamhyd: [10.18, -12.35, 2],
  muhyd: [10.433, -16.83, 1.5], nuhyd: [10.827, -16.2, 2],
  xihyd: [11.559, -31.86, 2], bethyd: [11.881, -33.9, 1.5],
  psihyd: [13.15, -23.27, 1.2], gamhyd: [13.315, -23.17, 2.5],
  pihyd: [14.105, -26.68, 2],
  // Sextans
  alpsex: [10.13, -0.38, 1.5], gamsex: [10.29, -8.1, 1.2],
  betsex: [10.5, -0.64, 1.2],
  // Leo Minor
  lmi21: [10.12, 35.0, 1.2], betlmi: [10.46, 36.7, 1.5],
  lmi46: [10.89, 34.09, 2],
  // Crater (the cup on Hydra's back)
  alpcrt: [10.995, -18.3, 1.5], betcrt: [11.2, -22.83, 1.5],
  delcrt: [11.32, -14.78, 2], epscrt: [11.41, -10.52, 1.2],
  gamcrt: [11.415, -17.69, 1.5], zetcrt: [11.745, -18.35, 1.2],
  // Corvus (the crow)
  alpcrv: [12.14, -24.72, 1.5], epscrv: [12.171, -22.62, 2],
  gamcrv: [12.265, -17.54, 2.5], delcrv: [12.495, -16.52, 2],
  betcrv: [12.57, -23.4, 2.5],
  // Coma Berenices (Berenice's hair)
  betcom: [11.896, 27.88, 2], gamcom: [12.447, 28.27, 1.5],
  alpcom: [12.519, 17.53, 1.5],
  // Canes Venatici (the hunting dogs; Cor Caroli is the bright one)
  betcvn: [12.56, 41.36, 1.5], alpcvn: [12.933, 38.32, 2.5],
  // Lynx (a chain of faint stars — "eyes of a lynx" to see it)
  lyn31: [8.377, 43.19, 1.5], lyn36: [9.226, 43.22, 1.2],
  lyn38: [9.313, 36.81, 1.5], alplyn: [9.35, 34.59, 2],
  // Camelopardalis (the giraffe)
  gamcam: [3.845, 71.33, 1.5], alpcam: [4.916, 66.34, 1.5],
  betcam: [5.061, 60.44, 2],
  // Ophiuchus (the serpent bearer)
  deloph: [16.238, -3.69, 2.5], epsoph: [16.313, -4.69, 2],
  lamoph: [16.515, 1.98, 1.5], zetoph: [16.62, -10.57, 2.5],
  kapoph: [16.964, 9.39, 2], etaoph: [17.173, -15.72, 2.5],
  nuoph: [17.318, -9.77, 2], xioph: [17.35, -21.11, 1.2],
  theoph: [17.37, -24.99, 2], alpoph: [17.588, 12.56, 2.5],
  betoph: [17.724, 4.57, 2.5], gamoph: [17.79, 2.71, 1.5],
  // Serpens (the serpent Ophiuchus holds — head west, tail east)
  delser: [15.578, 10.54, 1.5], alpser: [15.739, 6.43, 2.5],
  betser: [15.77, 15.42, 2], epsser: [15.845, 4.47, 1.5],
  kapser: [15.876, 19.36, 1.5], gamser: [15.94, 15.77, 1.5],
  nuser: [18.339, 6.78, 1.2], etaser: [18.357, -2.89, 2],
  xiser: [18.354, -15.4, 1.5], theser: [18.939, 4.2, 1.5],
  // Scutum (the shield)
  zetsct: [18.393, -8.83, 1.2], gamsct: [18.493, -14.56, 1.2],
  alpsct: [18.585, -8.24, 2], betsct: [18.788, -4.73, 1.5],
  // Sagitta (the little arrow)
  alpsge: [19.671, 18.01, 1.2], betsge: [19.686, 17.47, 1.2],
  delsge: [19.78, 18.53, 1.5], gamsge: [19.975, 19.49, 2],
  // Vulpecula (the fox; the Dumbbell Nebula rides in it, unpainted)
  alpvul: [19.485, 24.66, 1.5], vul23: [20.26, 27.8, 1.2],
  // Delphinus (the dolphin)
  epsdel: [20.55, 11.3, 1.5], betdel: [20.62, 14.6, 2],
  alpdel: [20.66, 15.91, 2], deldel: [20.72, 15.07, 1.5],
  gamdel: [20.775, 16.12, 1.5],
  // Equuleus (the little horse)
  gamequ: [21.17, 10.13, 1.2], delequ: [21.242, 10.0, 1.5],
  alpequ: [21.264, 5.24, 2], betequ: [21.38, 6.81, 1.5],
  // Lacerta (the lizard's zigzag)
  lac1: [22.266, 37.75, 1.5], betlac: [22.393, 52.23, 1.5],
  alplac: [22.525, 50.28, 2],
  // Monoceros (the unicorn, faint between the two dogs)
  gammon: [6.244, -6.27, 1.5], epsmon: [6.395, 4.59, 1.5],
  betmon: [6.486, -7.0, 2], delmon: [7.19, -0.49, 1.5],
  alpmon: [7.686, -9.55, 1.5],
  // Columba (the dove)
  epscol: [5.52, -43.8, 1.2], alpcol: [5.665, -34.07, 2.5],
  betcol: [5.847, -35.76, 2], gamcol: [5.89, -32.39, 1.5],
  delcol: [6.368, -33.43, 1.5],
  // Puppis (the stern of the old Argo)
  nupup: [6.628, -43.2, 2], taupup: [6.83, -50.61, 2],
  pipup: [7.285, -37.1, 2.5], sigpup: [7.49, -43.3, 2],
  xipup: [7.82, -24.85, 2], zetpup: [8.059, -40.0, 2.5],
  rhopup: [8.126, -24.3, 2.5],
  // Vela (the sails of the Argo)
  gamvel: [8.16, -47.34, 3], delvel: [8.744, -54.7, 3],
  lamvel: [9.13, -43.43, 2.5], kapvel: [9.37, -55.01, 2.5],
  phivel: [9.947, -54.57, 1.5], muvel: [10.776, -49.42, 2.5],
  // Pyxis (the compass, beside the mast)
  betpyx: [8.67, -35.31, 1.5], alppyx: [8.72, -33.19, 2],
  gampyx: [8.84, -27.84, 1.5],
  // Antlia (the air pump)
  epsant: [9.967, -35.57, 1.5], alpant: [10.453, -31.07, 1.5],
  etaant: [10.496, -35.57, 1.5], iotant: [10.937, -37.14, 1.2],
  // Lupus (the wolf)
  alplup: [14.697, -47.39, 2.5], betlup: [14.98, -43.13, 2.5],
  zetlup: [15.2, -52.32, 1.5], dellup: [15.354, -40.65, 2],
  epslup: [15.37, -44.68, 1.5], gamlup: [15.58, -41.17, 2.5],
  etalup: [16.0, -38.39, 1.5],
  // Ara (the altar)
  etaara: [16.826, -49.23, 2], zetara: [16.977, -55.99, 1.5],
  epsara: [17.066, -53.16, 1.5], betara: [17.421, -55.53, 2.5],
  gamara: [17.423, -56.37, 2], alpara: [17.529, -49.88, 2.5],
  // Norma (the carpenter's square)
  etanor: [16.06, -49.65, 1.2], iotnor: [16.06, -57.77, 1.2],
  delnor: [16.11, -45.17, 1.2], gamnor: [16.32, -50.16, 1.5],
  epsnor: [16.45, -47.55, 1.2],
  // Corona Australis (the southern crown, an arc under Sagittarius)
  epscra: [18.98, -37.22, 1.2], gamcra: [19.107, -37.06, 1.5],
  alpcra: [19.16, -37.9, 1.5], betcra: [19.166, -39.33, 1.5],
  delcra: [19.42, -36.49, 1.2],
  // Telescopium
  epstel: [18.187, -53.03, 1.2], alptel: [18.45, -45.97, 2],
  zettel: [18.485, -49.07, 1.5],
  // Grus (the crane)
  gamgru: [21.89, -37.36, 2], lamgru: [22.11, -39.54, 1.2],
  alpgru: [22.137, -46.96, 3], mugru: [22.25, -41.35, 1.2],
  delgru: [22.48, -43.45, 1.5], zetgru: [22.455, -52.37, 1.2],
  epsgru: [22.49, -51.5, 1.5], betgru: [22.72, -46.88, 2.5],
  // Phoenix (the firebird)
  epsphe: [0.0, -45.74, 1.2], kapphe: [0.26, -43.2, 1.2],
  alpphe: [0.438, -42.31, 2.5], betphe: [1.102, -46.72, 2],
  zetphe: [1.14, -55.72, 1.5], gamphe: [1.476, -43.32, 2],
  // Sculptor
  gamscl: [23.307, -32.52, 1.2], delscl: [23.81, -28.13, 1.2],
  betscl: [0.185, -37.82, 1.2], alpscl: [0.98, -29.36, 1.5],
  // Fornax (the furnace)
  nufor: [2.589, -29.57, 1.2], betfor: [2.828, -32.4, 1.5],
  alpfor: [3.202, -28.99, 2],
  // Caelum (the chisel)
  delcae: [4.512, -44.81, 1.2], alpcae: [4.679, -41.87, 1.5],
  betcae: [4.703, -37.14, 1.5], gamcae: [5.079, -35.48, 1.5],
  // Horologium (the pendulum clock)
  iothor: [2.708, -50.8, 1.2], rhor: [2.89, -49.78, 1.2],
  delhor: [4.17, -41.7, 1.2], alphor: [4.234, -42.29, 2],
  // Reticulum (the reticle)
  zetret: [3.302, -62.36, 1.2], betret: [3.733, -64.8, 1.5],
  alpret: [4.235, -62.47, 2], epsret: [4.28, -59.31, 1.2],
  // Dorado (the goldfish; the Large Magellanic Cloud rides in it)
  gamdor: [4.27, -51.49, 1.5], alpdor: [4.566, -55.05, 2],
  zetdor: [5.09, -57.47, 1.2], betdor: [5.557, -62.48, 2],
  // Pictor (the easel)
  betpic: [5.783, -51.06, 1.5], gampic: [5.826, -56.17, 1.2],
  alppic: [6.806, -61.94, 2],
  // Mensa (Table Mountain; the LMC overlaps its edge too)
  betmen: [5.51, -81.04, 1.2], gammen: [5.526, -76.34, 1.2],
  alpmen: [6.17, -80.54, 1.2],
  // Volans (the flying fish)
  gamvol: [7.14, -70.5, 1.5], delvol: [7.282, -67.9, 1.5],
  zetvol: [7.686, -72.61, 1.5], epsvol: [8.126, -68.5, 1.2],
  betvol: [8.42, -66.13, 1.5], alpvol: [9.045, -66.4, 1.5],
  // Musca (the fly, under the Southern Cross)
  lammus: [11.755, -66.73, 1.5], epsmus: [12.296, -67.96, 1.2],
  gammus: [12.587, -72.81, 1.5], alpmus: [12.62, -69.14, 2.5],
  betmus: [12.774, -68.1, 2], delmus: [13.037, -71.54, 1.5],
  // Circinus (the compasses)
  alpcir: [14.712, -63.03, 2], delcir: [15.28, -60.96, 1.2],
  betcir: [15.295, -58.8, 1.5], gamcir: [15.39, -59.32, 1.5],
  // Triangulum Australe (the southern triangle)
  gamtra: [15.308, -68.68, 2.5], bettra: [15.917, -63.43, 2.5],
  alptra: [16.814, -69.03, 3],
  // Apus (the bird of paradise)
  alpaps: [14.798, -79.03, 2], delaps: [16.34, -78.32, 1.5],
  gamaps: [16.563, -78.89, 2], betaps: [16.717, -77.51, 1.5],
  // Chamaeleon
  alpcha: [8.305, -76.92, 1.5], delcha: [10.447, -80.23, 1.5],
  gamcha: [10.59, -78.61, 1.5], epscha: [11.99, -78.22, 1.2],
  betcha: [12.302, -79.31, 1.5],
  // Hydrus (the little water snake, by the south pole)
  bethyi: [0.424, -77.25, 2.5], epshyi: [1.909, -82.09, 1.2],
  alphyi: [1.978, -61.57, 2.5], delhyi: [2.353, -68.65, 1.5],
  gamhyi: [3.791, -74.65, 2],
  // Octans (the octant; σ Octantis is the dim south pole star)
  deloct: [14.44, -83.67, 1.2], sigoct: [21.482, -88.96, 1.2],
  nuoct: [21.69, -77.39, 2], betoct: [22.77, -81.37, 1.5],
  // Indus (the Indian)
  alpind: [20.63, -47.29, 2], betind: [20.912, -58.45, 2],
  theind: [21.33, -53.83, 1.2], delind: [21.95, -54.99, 1.5],
  epsind: [22.06, -56.78, 1.2],
  // Pavo (the peacock)
  etapav: [17.75, -64.72, 1.5], epspav: [20.0, -72.25, 1.2],
  delpav: [20.14, -66.18, 2], alppav: [20.427, -56.74, 3],
  betpav: [20.743, -66.2, 2], gampav: [21.43, -65.37, 1.5],
  // Tucana (the toucan; the Small Magellanic Cloud rides in it)
  deltuc: [22.455, -64.61, 1.2], alptuc: [22.31, -60.26, 2.5],
  gamtuc: [23.283, -58.23, 1.5], epstuc: [23.973, -65.93, 1.2],
  zettuc: [0.34, -64.87, 1.2], bettuc: [0.528, -62.96, 1.5],
  // Microscopium
  alpmic: [20.83, -33.77, 1.2], gammic: [21.017, -32.34, 1.5],
  epsmic: [21.256, -32.17, 1.2], themic: [21.935, -40.8, 1.2],
};

const SKY_LINES: [string, string][] = [
  // Orion
  ["betelgeuse", "bellatrix"], ["betelgeuse", "alnitak"],
  ["bellatrix", "mintaka"], ["alnitak", "alnilam"],
  ["alnilam", "mintaka"], ["alnitak", "saiph"],
  ["mintaka", "rigel"], ["saiph", "rigel"],
  // Big Dipper
  ["dubhe", "merak"], ["merak", "phecda"], ["phecda", "megrez"],
  ["megrez", "dubhe"], ["megrez", "alioth"], ["alioth", "mizar"],
  ["mizar", "alkaid"],
  // Cassiopeia
  ["caph", "schedar"], ["schedar", "gammacas"], ["gammacas", "ruchbah"],
  ["ruchbah", "segin"],
  // Lyra
  ["vega", "zetlyr"], ["zetlyr", "sheliak"], ["sheliak", "sulafat"],
  ["sulafat", "dellyr"], ["dellyr", "zetlyr"],
  // Cygnus
  ["deneb", "sadr"], ["sadr", "albireo"], ["delcyg", "sadr"],
  ["sadr", "epscyg"],
  // Scorpius
  ["acrab", "dschubba"], ["dschubba", "piscp"], ["piscp", "sigscp"],
  ["sigscp", "antares"], ["antares", "tauscp"], ["tauscp", "weiscp"],
  ["weiscp", "muscp"], ["muscp", "zetscp"], ["zetscp", "etascp"],
  ["etascp", "sargas"], ["sargas", "shaula"], ["shaula", "lesath"],
  // Taurus / Hyades
  ["epshy", "delhy"], ["delhy", "gamhy"], ["gamhy", "thehy"],
  ["thehy", "aldebaran"],
  // Canis Major
  ["mirzam", "sirius"], ["sirius", "adara"], ["adara", "wezen"],
  ["wezen", "aludra"],
  // Leo
  ["regulus", "etaleo"], ["etaleo", "algieba"], ["algieba", "zosma"],
  ["zosma", "chertan"], ["chertan", "denebola"], ["chertan", "regulus"],
  // Southern Cross
  ["acrux", "gacrux"], ["mimosa", "imai"],
  // Gemini
  ["castor", "pollux"],
  // Little Dipper
  ["polaris", "yildun"], ["yildun", "epsumi"], ["epsumi", "zetumi"],
  ["zetumi", "etaumi"], ["etaumi", "pherkad"], ["pherkad", "kochab"],
  ["kochab", "zetumi"],
  // Perseus
  ["gamper", "mirfak"], ["mirfak", "delper"], ["delper", "epsper"],
  ["mirfak", "rhoper"], ["rhoper", "algol"],
  // Andromeda
  ["alpheratz", "deland"], ["deland", "mirach"], ["mirach", "almach"],
  // Pegasus
  ["markab", "scheat"], ["scheat", "alpheratz"],
  ["alpheratz", "algenib"], ["algenib", "markab"],
  ["markab", "biham"], ["biham", "enif"], ["scheat", "matar"],
  // Cepheus
  ["alfirk", "alderamin"], ["alderamin", "zetcep"],
  ["zetcep", "delcep"], ["delcep", "errai"], ["errai", "alfirk"],
  // Draco's head
  ["rastaban", "eltanin"], ["eltanin", "grumium"],
  ["grumium", "kuma"], ["kuma", "rastaban"],
  // Auriga
  ["capella", "menkalinan"], ["menkalinan", "thetaur"],
  ["thetaur", "hassaleh"], ["hassaleh", "epsaur"], ["epsaur", "capella"],
  // Aquila
  ["tarazed", "altair"], ["altair", "alshain"], ["zetaql", "altair"],
  ["altair", "delaql"], ["delaql", "thetaql"],
  // Boötes
  ["arcturus", "muphrid"], ["muphrid", "seginus"],
  ["seginus", "nekkar"], ["nekkar", "delboo"], ["delboo", "rhoboo"],
  ["rhoboo", "arcturus"],
  // Hercules
  ["etaher", "piher"], ["piher", "epsher"], ["epsher", "zether"],
  ["zether", "etaher"], ["zether", "kornephoros"], ["epsher", "sarin"],
  // Virgo
  ["zavijava", "zaniah"], ["zaniah", "porrima"], ["porrima", "spica"],
  ["porrima", "auva"], ["auva", "vindemiatrix"],
  // Libra
  ["zubenelgenubi", "zubeneschamali"], ["zubenelgenubi", "brachium"],
  // Aries
  ["hamal", "sheratan"], ["sheratan", "mesarthim"],
  // Canis Minor
  ["procyon", "gomeisa"],
  // Corona Borealis
  ["picrb", "thecrb"], ["thecrb", "nusakan"], ["nusakan", "alphecca"],
  ["alphecca", "delcrb"], ["delcrb", "epscrb"],
  // Sagittarius (the Teapot)
  ["alnasl", "kausmedia"], ["kausmedia", "kausaustralis"],
  ["kausaustralis", "ascella"], ["ascella", "phisgr"],
  ["phisgr", "kausmedia"], ["phisgr", "kausborealis"],
  ["phisgr", "nunki"], ["nunki", "tausgr"], ["tausgr", "ascella"],
  // Centaurus
  ["epscen", "hadar"], ["hadar", "alphacen"], ["alphacen", "etacen"],
  ["etacen", "menkent"],
  // Carina
  ["canopus", "avior"], ["avior", "aspidiske"],
  ["aspidiske", "miaplacidus"], ["miaplacidus", "avior"],
  // Piscis Austrinus
  ["fomalhaut", "epspsa"], ["fomalhaut", "delpsa"],
  // --- The rest of the 88 (see SKY_STARS) ---
  // Aquarius
  ["epsaqr", "betaqr"], ["betaqr", "alpaqr"], ["alpaqr", "etaaqr"],
  ["etaaqr", "zetaqr"], ["zetaqr", "gamaqr"], ["gamaqr", "piaqr"],
  ["zetaqr", "delaqr"], ["delaqr", "lamaqr"], ["lamaqr", "phiaqr"],
  // Capricornus
  ["alpcap", "betcap"], ["betcap", "thecap"], ["betcap", "psicap"],
  ["psicap", "omecap"], ["thecap", "zetcap"], ["zetcap", "epscap"],
  ["epscap", "gamcap"], ["gamcap", "delcap"],
  // Pisces
  ["gampsc", "thepsc"], ["thepsc", "iotpsc"], ["iotpsc", "omepsc"],
  ["omepsc", "delpsc"], ["delpsc", "epspsc"], ["epspsc", "alppsc"],
  ["alppsc", "etapsc"],
  // Cetus
  ["lamcet", "alpcet"], ["alpcet", "mucet"], ["mucet", "gamcet"],
  ["gamcet", "delcet"], ["delcet", "alpcet"], ["delcet", "omicet"],
  ["omicet", "epscet"], ["epscet", "zetcet"], ["zetcet", "thecet"],
  ["thecet", "etacet"], ["etacet", "iotcet"], ["iotcet", "betcet"],
  ["epscet", "taucet"], ["taucet", "betcet"],
  // Triangulum
  ["alptri", "bettri"], ["bettri", "gamtri"], ["gamtri", "alptri"],
  // Eridanus
  ["beteri", "zeteri"], ["zeteri", "etaeri"], ["zeteri", "epseri"],
  ["epseri", "deleri"], ["deleri", "gameri"], ["etaeri", "tau4eri"],
  ["tau4eri", "tau2eri"], ["tau2eri", "ups2eri"], ["ups2eri", "ioteri"],
  ["ioteri", "theeri"], ["theeri", "phieri"], ["phieri", "alperi"],
  // Lepus
  ["mulep", "alplep"], ["alplep", "betlep"], ["betlep", "epslep"],
  ["mulep", "epslep"], ["betlep", "gamlep"], ["gamlep", "dellep"],
  // Cancer
  ["iotcnc", "gamcnc"], ["gamcnc", "delcnc"], ["delcnc", "alpcnc"],
  ["delcnc", "betcnc"],
  // Hydra
  ["delhyd", "epshyd"], ["epshyd", "zethyd"], ["zethyd", "etahyd"],
  ["etahyd", "delhyd"], ["zethyd", "thehyd"], ["thehyd", "iothyd"],
  ["iothyd", "alphyd"], ["alphyd", "lamhyd"], ["lamhyd", "muhyd"],
  ["muhyd", "nuhyd"], ["nuhyd", "xihyd"], ["xihyd", "bethyd"],
  ["bethyd", "psihyd"], ["psihyd", "gamhyd"], ["gamhyd", "pihyd"],
  // Sextans
  ["alpsex", "betsex"], ["alpsex", "gamsex"],
  // Leo Minor
  ["lmi21", "betlmi"], ["betlmi", "lmi46"],
  // Crater
  ["alpcrt", "delcrt"], ["delcrt", "gamcrt"], ["gamcrt", "epscrt"],
  ["delcrt", "betcrt"], ["gamcrt", "zetcrt"],
  // Corvus
  ["epscrv", "gamcrv"], ["gamcrv", "delcrv"], ["delcrv", "betcrv"],
  ["betcrv", "alpcrv"], ["alpcrv", "epscrv"],
  // Coma Berenices
  ["betcom", "gamcom"], ["gamcom", "alpcom"],
  // Canes Venatici
  ["betcvn", "alpcvn"],
  // Lynx
  ["lyn31", "lyn36"], ["lyn36", "lyn38"], ["lyn38", "alplyn"],
  // Camelopardalis
  ["gamcam", "alpcam"], ["alpcam", "betcam"],
  // Ophiuchus
  ["deloph", "epsoph"], ["epsoph", "lamoph"], ["lamoph", "kapoph"],
  ["kapoph", "alpoph"], ["alpoph", "betoph"], ["betoph", "gamoph"],
  ["deloph", "zetoph"], ["zetoph", "etaoph"], ["etaoph", "nuoph"],
  ["nuoph", "xioph"], ["xioph", "theoph"],
  // Serpens (head, then tail — Ophiuchus stands between them)
  ["kapser", "gamser"], ["gamser", "betser"], ["betser", "delser"],
  ["delser", "alpser"], ["alpser", "epsser"], ["nuser", "etaser"],
  ["etaser", "theser"], ["etaser", "xiser"],
  // Scutum
  ["zetsct", "alpsct"], ["alpsct", "betsct"], ["alpsct", "gamsct"],
  // Sagitta
  ["betsge", "alpsge"], ["alpsge", "delsge"], ["delsge", "gamsge"],
  // Vulpecula
  ["alpvul", "vul23"],
  // Delphinus
  ["alpdel", "betdel"], ["betdel", "deldel"], ["deldel", "gamdel"],
  ["gamdel", "alpdel"], ["deldel", "epsdel"],
  // Equuleus
  ["alpequ", "betequ"], ["alpequ", "delequ"], ["delequ", "gamequ"],
  // Lacerta
  ["alplac", "betlac"], ["alplac", "lac1"],
  // Monoceros
  ["gammon", "betmon"], ["betmon", "epsmon"], ["betmon", "delmon"],
  ["delmon", "alpmon"],
  // Columba
  ["gamcol", "betcol"], ["betcol", "alpcol"], ["alpcol", "epscol"],
  ["betcol", "delcol"],
  // Puppis
  ["nupup", "taupup"], ["taupup", "sigpup"], ["sigpup", "pipup"],
  ["pipup", "zetpup"], ["sigpup", "zetpup"], ["zetpup", "xipup"],
  ["xipup", "rhopup"],
  // Vela
  ["gamvel", "delvel"], ["delvel", "lamvel"], ["lamvel", "muvel"],
  ["delvel", "kapvel"], ["kapvel", "phivel"], ["phivel", "muvel"],
  // Pyxis
  ["gampyx", "alppyx"], ["alppyx", "betpyx"],
  // Antlia
  ["epsant", "alpant"], ["alpant", "etaant"], ["etaant", "iotant"],
  // Lupus
  ["zetlup", "epslup"], ["epslup", "betlup"], ["betlup", "alplup"],
  ["alplup", "zetlup"], ["epslup", "dellup"], ["dellup", "gamlup"],
  ["gamlup", "etalup"],
  // Ara
  ["etaara", "zetara"], ["zetara", "epsara"], ["epsara", "betara"],
  ["betara", "gamara"], ["epsara", "alpara"],
  // Norma
  ["delnor", "epsnor"], ["epsnor", "gamnor"], ["gamnor", "etanor"],
  ["etanor", "iotnor"],
  // Corona Australis
  ["epscra", "gamcra"], ["gamcra", "alpcra"], ["alpcra", "betcra"],
  ["alpcra", "delcra"],
  // Telescopium
  ["epstel", "alptel"], ["alptel", "zettel"],
  // Grus
  ["gamgru", "lamgru"], ["lamgru", "mugru"], ["mugru", "delgru"],
  ["delgru", "alpgru"], ["delgru", "betgru"], ["alpgru", "epsgru"],
  ["epsgru", "zetgru"],
  // Phoenix
  ["epsphe", "kapphe"], ["kapphe", "alpphe"], ["alpphe", "betphe"],
  ["betphe", "gamphe"], ["betphe", "zetphe"],
  // Sculptor
  ["gamscl", "delscl"], ["delscl", "alpscl"], ["alpscl", "betscl"],
  // Fornax
  ["nufor", "betfor"], ["betfor", "alpfor"],
  // Caelum
  ["delcae", "alpcae"], ["alpcae", "betcae"], ["betcae", "gamcae"],
  // Horologium
  ["iothor", "rhor"], ["rhor", "delhor"], ["delhor", "alphor"],
  // Reticulum
  ["zetret", "betret"], ["betret", "alpret"], ["alpret", "epsret"],
  // Dorado
  ["gamdor", "alpdor"], ["alpdor", "zetdor"], ["zetdor", "betdor"],
  // Pictor
  ["betpic", "gampic"], ["gampic", "alppic"],
  // Mensa
  ["gammen", "betmen"], ["betmen", "alpmen"],
  // Volans
  ["gamvol", "delvol"], ["delvol", "zetvol"], ["delvol", "epsvol"],
  ["epsvol", "betvol"], ["betvol", "alpvol"],
  // Musca
  ["lammus", "epsmus"], ["epsmus", "alpmus"], ["alpmus", "betmus"],
  ["betmus", "delmus"], ["alpmus", "gammus"],
  // Circinus
  ["alpcir", "delcir"], ["delcir", "betcir"], ["betcir", "gamcir"],
  // Triangulum Australe
  ["alptra", "bettra"], ["bettra", "gamtra"], ["gamtra", "alptra"],
  // Apus
  ["delaps", "gamaps"], ["gamaps", "alpaps"], ["gamaps", "betaps"],
  // Chamaeleon
  ["alpcha", "delcha"], ["delcha", "gamcha"], ["gamcha", "epscha"],
  ["epscha", "betcha"],
  // Hydrus
  ["bethyi", "delhyi"], ["delhyi", "alphyi"], ["bethyi", "epshyi"],
  ["delhyi", "gamhyi"],
  // Octans
  ["deloct", "betoct"], ["betoct", "nuoct"], ["betoct", "sigoct"],
  // Indus
  ["alpind", "betind"], ["alpind", "theind"], ["theind", "delind"],
  ["delind", "epsind"],
  // Pavo
  ["alppav", "betpav"], ["betpav", "gampav"], ["alppav", "delpav"],
  ["delpav", "epspav"], ["etapav", "delpav"],
  // Tucana
  ["gamtuc", "epstuc"], ["epstuc", "bettuc"], ["bettuc", "zettuc"],
  ["zettuc", "deltuc"], ["deltuc", "alptuc"],
  // Microscopium
  ["alpmic", "gammic"], ["gammic", "epsmic"], ["epsmic", "themic"],
];

/** The Andromeda Galaxy's photograph: Adam Evans's picture of M31
 *  (Wikimedia Commons, CC BY 2.0 — a Commons featured picture).
 *  The photo ships as a local file, ANDROMEDA_TEXTURE (see
 *  textures.ts), composited into the sky by skyTexture below and
 *  credited on the PHOTO CREDITS page. See DATA-PLAN.md. (The
 *  first version fetched the photo from thumb.wikimedia.org at
 *  runtime; when that fetch failed, the galaxy silently never
 *  appeared — the player reported exactly that, so the photo has
 *  shipped with the game ever since, first packed as text and now
 *  as a file in the local texture folder.) */

function skyTexture(withFigures: boolean, lite = false): THREE.Texture {
  const W = lite ? 2048 : 4096;
  const H = lite ? 1024 : 2048;
  const { c, g } = makeCanvas(W, H);
  // A fixed-seed RNG stands in for Math.random throughout: the sky
  // is painted twice at startup — once with the constellation stick
  // figures, once without, for the map's constellations toggle —
  // and the two paintings must differ ONLY in the figures: same
  // Milky Way, same field stars, same bright-star tints, so
  // flipping the toggle never reshuffles the sky itself. The
  // figure pass below draws no random numbers, so skipping it
  // leaves every later draw at the same place in the sequence.
  let rngState = 0x9e3779b9;
  const random = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };
  // Near-black deep-space base, a whisper of blue at the equator.
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, "#010208");
  base.addColorStop(0.5, "#030612");
  base.addColorStop(1, "#010208");
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);

  const xy = (raDeg: number, decDeg: number): [number, number] => [
    ((((0.5 - raDeg / 360) % 1) + 1) % 1) * W,
    (0.5 - decDeg / 180) * H,
  ];
  const dirOf = (raDeg: number, decDeg: number) => {
    const ra = (raDeg * Math.PI) / 180;
    const dec = (decDeg * Math.PI) / 180;
    return new THREE.Vector3(
      Math.cos(dec) * Math.cos(ra),
      Math.sin(dec),
      -Math.cos(dec) * Math.sin(ra),
    );
  };
  const raDecOf = (d: THREE.Vector3): [number, number] => {
    const dec = (Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) * 180) / Math.PI;
    let ra = (Math.atan2(-d.z, d.x) * 180) / Math.PI;
    if (ra < 0) ra += 360;
    return [ra, dec];
  };

  // Soft star sprite in three tints.
  const sprite = (inner: string, outer: string) => {
    const s = makeCanvas(48, 48);
    const grad = s.g.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.35, outer);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    s.g.fillStyle = grad;
    s.g.fillRect(0, 0, 48, 48);
    return s.c;
  };
  const sprites = [
    sprite("rgba(255,255,255,1)", "rgba(210,225,255,0.35)"),
    sprite("rgba(235,242,255,1)", "rgba(170,200,255,0.35)"),
    sprite("rgba(255,244,224,1)", "rgba(255,214,150,0.32)"),
  ];
  const drawStar = (x: number, y: number, px: number, alpha: number, tint: number) => {
    g.globalAlpha = alpha;
    const img = sprites[tint]!;
    g.drawImage(img, x - px / 2, y - px / 2, px, px);
    // Wrap: a star near the seam shows on both edges.
    if (x < 60) g.drawImage(img, x + W - px / 2, y - px / 2, px, px);
    if (x > W - 60) g.drawImage(img, x - W - px / 2, y - px / 2, px, px);
    g.globalAlpha = 1;
  };

  // Milky Way: rejection-sampled points hugging the galactic plane,
  // plus a few very soft glow blobs along it. Deliberately faint.
  const ngp = dirOf(192.86, 27.13);
  const gauss = () =>
    (random() + random() + random() - 1.5) / 1.5;
  let placed = 0;
  let guard = 0;
  const v = new THREE.Vector3();
  while (placed < 6500 && guard++ < 60000) {
    // A uniform random direction from the seeded RNG, NOT
    // v.randomDirection(): three.js draws that from Math.random,
    // which would leave the Milky Way speckle different between
    // the figured and bare paintings.
    const vz = random() * 2 - 1;
    const vPhi = random() * Math.PI * 2;
    const vRad = Math.sqrt(Math.max(0, 1 - vz * vz));
    v.set(vRad * Math.cos(vPhi), vz, vRad * Math.sin(vPhi));
    const b = Math.asin(THREE.MathUtils.clamp(v.dot(ngp), -1, 1));
    if (random() > Math.exp(-((b / 0.13) ** 2))) continue;
    const [ra, dec] = raDecOf(v);
    const [x, y] = xy(ra, dec);
    drawStar(x, y, 2 + random() * 3, 0.03 + random() * 0.05, random() < 0.7 ? 1 : 2);
    placed++;
  }
  const uAxis = new THREE.Vector3().crossVectors(ngp, new THREE.Vector3(0, 1, 0)).normalize();
  const vAxis = new THREE.Vector3().crossVectors(ngp, uAxis).normalize();
  for (let i = 0; i < 16; i++) {
    const l = random() * Math.PI * 2;
    const d = uAxis
      .clone()
      .multiplyScalar(Math.cos(l))
      .addScaledVector(vAxis, Math.sin(l))
      .addScaledVector(ngp, gauss() * 0.05)
      .normalize();
    const [ra, dec] = raDecOf(d);
    const [x, y] = xy(ra, dec);
    const r = 110 + random() * 170;
    const warm = random() < 0.4;
    for (const ox of [-W, 0, W]) {
      const grad = g.createRadialGradient(x + ox, y, 0, x + ox, y, r);
      grad.addColorStop(
        0,
        warm ? "rgba(232,216,190,0.045)" : "rgba(190,205,235,0.045)",
      );
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(x + ox - r, y - r, r * 2, r * 2);
    }
  }

  // Field stars: uniform over the sphere, mostly faint.
  for (let i = 0; i < 4200; i++) {
    const ra = random() * 360;
    const dec = (Math.asin(random() * 2 - 1) * 180) / Math.PI;
    const [x, y] = xy(ra, dec);
    const r = random();
    const px = r < 0.88 ? 3 : r < 0.98 ? 5 : 8;
    const alpha = 0.25 + random() * 0.55;
    const tint = random() < 0.55 ? 0 : random() < 0.6 ? 1 : 2;
    drawStar(x, y, px, alpha, tint);
  }

  // Constellation stick figures: hairlines under the bright stars.
  // Only the withFigures painting gets them: in the bare painting
  // the figures are gone along with the name labels, so the map's
  // constellations toggle off leaves a plain starfield. The bright
  // stars themselves are painted either way (next pass) — they are
  // stars, and the sky keeps them with or without the lines that
  // join them into figures.
  if (withFigures) {
    const dirs = new Map<string, THREE.Vector3>();
    for (const [key, star] of Object.entries(SKY_STARS)) {
      dirs.set(key, dirOf(star[0] * 15, star[1]));
    }
    g.strokeStyle = "rgba(155,190,235,0.16)";
    g.lineWidth = 2;
    g.beginPath();
    for (const [a, b] of SKY_LINES) {
      const da = dirs.get(a);
      const db = dirs.get(b);
      if (!da || !db) continue;
      // Each segment is stroked as the GREAT CIRCLE between its
      // two stars, sampled about every degree and projected point
      // by point — not as one straight stroke across the canvas.
      // A straight canvas stroke is straight in RA/Dec space, and
      // on the sphere that path bows away from the great circle,
      // worst where the meridians converge toward the celestial
      // poles: looking up or down at the pole figures (Ursa
      // Minor, Draco, Octans…), the lines visibly warped, sagging
      // and kinking around the pole instead of sweeping past it
      // the way the real figures do. Sampling the true arc keeps
      // every line on the sphere's own geometry, so a figure
      // reads the same from any viewing direction.
      const arc = Math.acos(THREE.MathUtils.clamp(da.dot(db), -1, 1));
      const sinArc = Math.sin(arc);
      if (sinArc < 1e-6) continue; // the same star twice: nothing to draw
      const steps = Math.max(2, Math.ceil((arc * 180) / Math.PI));
      // Unwrapped canvas points: each sample's x stays within
      // half a texture width of the previous one, so a segment
      // crossing the RA seam (the Big Dipper's bowl corner,
      // Megrez, sits just past it) steps across the edge instead
      // of streaking the full width of the texture — a full-width
      // line wraps the whole sky and reads as a phantom orbit
      // ring hanging off the ecliptic. The ±W copies below keep
      // the segment visible at the texture's edges.
      const pts: [number, number][] = [];
      let prevX: number | null = null;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const d = da
          .clone()
          .multiplyScalar(Math.sin((1 - t) * arc) / sinArc)
          .addScaledVector(db, Math.sin(t * arc) / sinArc);
        const [ra, dec] = raDecOf(d);
        const [rawX, y] = xy(ra, dec);
        let x = rawX;
        if (prevX !== null) {
          if (x - prevX > W / 2) x -= W;
          else if (x - prevX < -W / 2) x += W;
        }
        pts.push([x, y]);
        prevX = x;
      }
      for (const ox of [-W, 0, W]) {
        pts.forEach(([x, y], i) => {
          if (i === 0) g.moveTo(x + ox, y);
          else g.lineTo(x + ox, y);
        });
      }
    }
    g.stroke();
  }

  // The bright stars themselves: glow sprite + a hard little core.
  for (const star of Object.values(SKY_STARS)) {
    const [x, y] = xy(star[0] * 15, star[1]);
    const tint = star[0] === 6.752 ? 1 : random() < 0.6 ? 0 : random() < 0.55 ? 1 : 2;
    drawStar(x, y, 12 + star[2] * 9, 0.95, tint);
    g.fillStyle = "rgba(255,255,255,0.95)";
    for (const ox of [-W, 0, W]) {
      g.beginPath();
      g.arc(x + ox, y, 0.9 + star[2] * 0.65, 0, Math.PI * 2);
      g.fill();
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;

  // The Andromeda Galaxy (M31): a real photograph, not a painted
  // glow. It ships as a local file (ANDROMEDA_TEXTURE in
  // textures.ts) and is composited onto this canvas at the galaxy's
  // true place — RA 0h 42m 44s, Dec +41° 16′. The published photo
  // sits turned ≈ 180° from the sky view (its companion M110 lies
  // below-left of the core in the frame; on the real sky M110 rides
  // up and to the right) and framed ≈ 24° off the galaxy's true
  // position angle of 38°, so it is drawn rotated 204° to set both
  // right. A soft elliptical mask fades the patch's edges so the
  // photograph's rectangular frame never shows, and the patch spans
  // ≈ 13° of sky — widened from the first version's ≈ 9.7°, whose
  // faint disk all but vanished when the sky texture was minified
  // in the zoomed-out map — putting the galaxy at roughly three
  // times its true ~3° length, the same licence the sky's bright
  // stars take with their glow sprites.
  const m31Photo = new Image();
  m31Photo.onload = () => {
    const pw = 150;
    const ph = Math.round((pw * m31Photo.height) / m31Photo.width);
    const patch = makeCanvas(pw, ph);
    patch.g.drawImage(m31Photo, 0, 0, pw, ph);
    patch.g.globalCompositeOperation = "destination-in";
    patch.g.save();
    patch.g.translate(pw / 2, ph / 2);
    patch.g.scale(1, ph / pw);
    const mask = patch.g.createRadialGradient(0, 0, 0, 0, 0, pw / 2);
    mask.addColorStop(0, "rgba(0,0,0,1)");
    mask.addColorStop(0.55, "rgba(0,0,0,0.92)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    patch.g.fillStyle = mask;
    patch.g.fillRect(-pw / 2, -pw / 2, pw, pw);
    patch.g.restore();
    const [mx, my] = xy(10.679, 41.269);
    g.save();
    g.translate(mx, my);
    g.rotate((204 * Math.PI) / 180);
    g.globalAlpha = 0.95;
    g.drawImage(patch.c, -pw / 2, -ph / 2);
    g.restore();
    t.needsUpdate = true;
    // The dispose matters as much as the needsUpdate. Three.js
    // renders an equirect scene background from a cube render
    // target it converts ONCE from this canvas and caches against
    // the texture object, with no version check (WebGLEnvironments
    // .getCube): the figured painting becomes the background at
    // startup, so its conversion snapshots the canvas BEFORE this
    // photograph has decoded and composited in, and the bumped
    // version alone never refreshes that snapshot — the galaxy
    // stayed missing from the figured sky (labels on) while the
    // bare painting, first converted only when the player toggled
    // the constellations off — by then its canvas already held the
    // photo — showed it. Disposing releases the texture's GPU copy
    // and makes three drop the cached cubemap (its dispose
    // listener), so the next frame re-converts from the finished
    // canvas, photograph included. The texture object and canvas
    // stay valid and re-upload on next use.
    t.dispose();
  };
  // If the stable path cannot be served (the Muse preview blocks
  // textures/*), retry once with the bundled copy — same photograph,
  // served from assets/ (see textures.ts).
  let m31TriedBundled = false;
  m31Photo.onerror = () => {
    if (m31TriedBundled) return;
    m31TriedBundled = true;
    const bundled = bundledTextureUrl(ANDROMEDA_TEXTURE);
    if (bundled) m31Photo.src = bundled;
  };
  m31Photo.src = ANDROMEDA_TEXTURE;
  return t;
}

// ---------------------------------------------------------------------
// Constellation name labels for the full system map. Each label names
// one of the stick figures painted into the sky texture above, placed
// at the figure's own RA/Dec (the member stars' centroid, nudged a
// few degrees clear of the figure so the word sits beside the stars,
// not on them). One label names no stick figure: the Andromeda
// Galaxy, whose photograph is composited into the same sky — it
// carries its own RA/Dec instead of a star list. The labels are map dressing only, like the worlds'
// halos: updateMapMarkers switches them on in map mode and off
// everywhere else, so flight keeps the clean sky.
//
// A label rides at a fixed distance from the MAP CAMERA along its
// constellation's direction, not at a fixed point in the system: the
// sky itself is a background texture (direction only, no parallax),
// so a label pinned to a system point would drift off its painted
// figure as the camera roams millions of units from the Sun. Riding
// the camera keeps each name exactly on its stars from anywhere.

const CONSTELLATION_LABELS: {
  name: string;
  stars: string[];
  dRaDeg: number;
  dDecDeg: number;
  /** Bare-direction labels: no stick figure to centroid (the
   *  Andromeda Galaxy), so the label rides this RA/Dec instead. */
  raDeg?: number;
  decDeg?: number;
}[] = [
  { name: "ORION", stars: ["betelgeuse", "bellatrix", "alnitak", "alnilam", "mintaka", "saiph", "rigel"], dRaDeg: 0, dDecDeg: -9 },
  { name: "URSA MAJOR", stars: ["dubhe", "merak", "phecda", "megrez", "alioth", "mizar", "alkaid"], dRaDeg: 0, dDecDeg: 7 },
  { name: "CASSIOPEIA", stars: ["caph", "schedar", "gammacas", "ruchbah", "segin"], dRaDeg: 0, dDecDeg: 6 },
  { name: "LYRA", stars: ["vega", "zetlyr", "dellyr", "sheliak", "sulafat"], dRaDeg: 0, dDecDeg: -7 },
  { name: "CYGNUS", stars: ["deneb", "sadr", "albireo", "delcyg", "epscyg"], dRaDeg: 0, dDecDeg: -8 },
  { name: "SCORPIUS", stars: ["acrab", "dschubba", "piscp", "sigscp", "antares", "tauscp", "weiscp", "muscp", "zetscp", "etascp", "sargas", "shaula", "lesath"], dRaDeg: 0, dDecDeg: 7 },
  { name: "TAURUS", stars: ["aldebaran", "gamhy", "delhy", "epshy", "thehy"], dRaDeg: 0, dDecDeg: -7 },
  { name: "PLEIADES", stars: ["ple1", "ple2", "ple3", "ple4", "ple5", "ple6", "ple7"], dRaDeg: 0, dDecDeg: 5 },
  { name: "CANIS MAJOR", stars: ["sirius", "mirzam", "adara", "wezen", "aludra"], dRaDeg: 0, dDecDeg: -7 },
  { name: "LEO", stars: ["regulus", "etaleo", "algieba", "zosma", "chertan", "denebola"], dRaDeg: 0, dDecDeg: -7 },
  { name: "CRUX", stars: ["acrux", "mimosa", "gacrux", "imai"], dRaDeg: 0, dDecDeg: -6 },
  { name: "GEMINI", stars: ["castor", "pollux"], dRaDeg: 0, dDecDeg: 5 },
  // The rest of the well-known figures. Several reuse a bright
  // single painted above (Polaris, Capella, Altair, Arcturus,
  // Spica, Procyon, Fomalhaut) as their anchor star. The remaining
  // 58 official constellations follow below, added at the player's
  // ask — with them, and the galaxy at the end, the set is
  // complete: all 88, every one with its stars, stick figure and
  // name in the sky.
  { name: "URSA MINOR", stars: ["polaris", "yildun", "epsumi", "zetumi", "etaumi", "kochab", "pherkad"], dRaDeg: 0, dDecDeg: -9 },
  { name: "PERSEUS", stars: ["mirfak", "gamper", "delper", "epsper", "algol", "rhoper"], dRaDeg: 0, dDecDeg: -8 },
  { name: "ANDROMEDA", stars: ["alpheratz", "deland", "mirach", "almach"], dRaDeg: 0, dDecDeg: -8 },
  { name: "PEGASUS", stars: ["markab", "scheat", "algenib", "enif", "biham", "matar"], dRaDeg: 0, dDecDeg: -8 },
  { name: "CEPHEUS", stars: ["alderamin", "alfirk", "zetcep", "delcep", "errai"], dRaDeg: 0, dDecDeg: 6 },
  { name: "DRACO", stars: ["eltanin", "rastaban", "grumium", "kuma"], dRaDeg: 0, dDecDeg: 7 },
  { name: "AURIGA", stars: ["capella", "menkalinan", "thetaur", "hassaleh", "epsaur"], dRaDeg: 0, dDecDeg: -8 },
  { name: "AQUILA", stars: ["altair", "tarazed", "alshain", "zetaql", "delaql", "thetaql"], dRaDeg: 0, dDecDeg: 7 },
  { name: "BOÖTES", stars: ["arcturus", "muphrid", "nekkar", "seginus", "rhoboo", "delboo"], dRaDeg: 0, dDecDeg: -7 },
  { name: "HERCULES", stars: ["piher", "etaher", "zether", "epsher", "kornephoros", "sarin"], dRaDeg: 0, dDecDeg: 7 },
  { name: "VIRGO", stars: ["spica", "zavijava", "porrima", "auva", "vindemiatrix", "zaniah"], dRaDeg: 0, dDecDeg: -8 },
  { name: "LIBRA", stars: ["zubenelgenubi", "zubeneschamali", "brachium"], dRaDeg: 0, dDecDeg: 7 },
  { name: "ARIES", stars: ["hamal", "sheratan", "mesarthim"], dRaDeg: 0, dDecDeg: 6 },
  { name: "CANIS MINOR", stars: ["procyon", "gomeisa"], dRaDeg: 0, dDecDeg: -7 },
  { name: "CORONA BOREALIS", stars: ["alphecca", "nusakan", "thecrb", "picrb", "delcrb", "epscrb"], dRaDeg: 0, dDecDeg: 6 },
  { name: "SAGITTARIUS", stars: ["kausaustralis", "kausmedia", "kausborealis", "alnasl", "ascella", "phisgr", "nunki", "tausgr"], dRaDeg: 0, dDecDeg: -8 },
  { name: "CENTAURUS", stars: ["alphacen", "hadar", "menkent", "epscen", "etacen"], dRaDeg: 0, dDecDeg: -8 },
  { name: "CARINA", stars: ["canopus", "miaplacidus", "avior", "aspidiske"], dRaDeg: 0, dDecDeg: 8 },
  { name: "PISCIS AUSTRINUS", stars: ["fomalhaut", "epspsa", "delpsa"], dRaDeg: 0, dDecDeg: -7 },
  // --- The remaining 58, completing the official 88 ---
  { name: "AQUARIUS", stars: ["epsaqr", "betaqr", "alpaqr", "zetaqr", "delaqr", "phiaqr"], dRaDeg: 0, dDecDeg: -7 },
  { name: "CAPRICORNUS", stars: ["alpcap", "betcap", "thecap", "zetcap", "delcap"], dRaDeg: 0, dDecDeg: -6 },
  { name: "PISCES", stars: ["etapsc", "alppsc", "gampsc", "omepsc"], dRaDeg: 0, dDecDeg: 7 },
  { name: "CETUS", stars: ["alpcet", "betcet", "gamcet", "omicet", "taucet"], dRaDeg: 0, dDecDeg: 6 },
  { name: "TRIANGULUM", stars: ["alptri", "bettri", "gamtri"], dRaDeg: 0, dDecDeg: 5 },
  { name: "ERIDANUS", stars: ["alperi", "beteri", "gameri", "theeri", "zeteri", "tau2eri"], dRaDeg: 0, dDecDeg: 6 },
  { name: "LEPUS", stars: ["alplep", "betlep", "gamlep", "epslep"], dRaDeg: 0, dDecDeg: -6 },
  { name: "CANCER", stars: ["iotcnc", "gamcnc", "delcnc", "alpcnc", "betcnc"], dRaDeg: 0, dDecDeg: -6 },
  { name: "HYDRA", stars: ["alphyd", "lamhyd", "nuhyd", "xihyd", "gamhyd"], dRaDeg: 0, dDecDeg: 6 },
  { name: "SEXTANS", stars: ["alpsex", "betsex", "gamsex"], dRaDeg: 0, dDecDeg: 5 },
  { name: "LEO MINOR", stars: ["lmi46", "betlmi", "lmi21"], dRaDeg: 0, dDecDeg: -5 },
  { name: "CRATER", stars: ["delcrt", "gamcrt", "alpcrt", "betcrt"], dRaDeg: 0, dDecDeg: 5 },
  { name: "CORVUS", stars: ["gamcrv", "betcrv", "delcrv", "epscrv", "alpcrv"], dRaDeg: 0, dDecDeg: 6 },
  { name: "COMA BERENICES", stars: ["betcom", "gamcom", "alpcom"], dRaDeg: 0, dDecDeg: -6 },
  { name: "CANES VENATICI", stars: ["alpcvn", "betcvn"], dRaDeg: 0, dDecDeg: 5 },
  { name: "LYNX", stars: ["alplyn", "lyn31", "lyn38"], dRaDeg: 0, dDecDeg: 5 },
  { name: "CAMELOPARDALIS", stars: ["gamcam", "alpcam", "betcam"], dRaDeg: 0, dDecDeg: -7 },
  { name: "OPHIUCHUS", stars: ["alpoph", "betoph", "deloph", "zetoph", "etaoph"], dRaDeg: 0, dDecDeg: 7 },
  { name: "SERPENS", stars: ["alpser", "betser", "gamser", "etaser", "theser"], dRaDeg: -14, dDecDeg: 8 },
  { name: "SCUTUM", stars: ["alpsct", "betsct", "zetsct"], dRaDeg: 0, dDecDeg: -5 },
  { name: "SAGITTA", stars: ["gamsge", "delsge", "alpsge"], dRaDeg: 0, dDecDeg: 6 },
  { name: "VULPECULA", stars: ["alpvul", "vul23"], dRaDeg: 5, dDecDeg: -8 },
  { name: "DELPHINUS", stars: ["alpdel", "betdel", "gamdel", "epsdel"], dRaDeg: 0, dDecDeg: 5 },
  { name: "EQUULEUS", stars: ["alpequ", "betequ", "delequ"], dRaDeg: 0, dDecDeg: -5 },
  { name: "LACERTA", stars: ["alplac", "betlac", "lac1"], dRaDeg: 0, dDecDeg: -6 },
  { name: "MONOCEROS", stars: ["betmon", "delmon", "alpmon", "gammon"], dRaDeg: 0, dDecDeg: -6 },
  { name: "COLUMBA", stars: ["alpcol", "betcol", "gamcol", "delcol"], dRaDeg: 0, dDecDeg: -6 },
  { name: "PUPPIS", stars: ["zetpup", "pipup", "rhopup", "sigpup"], dRaDeg: 0, dDecDeg: 6 },
  { name: "VELA", stars: ["gamvel", "delvel", "lamvel", "muvel"], dRaDeg: 0, dDecDeg: 6 },
  { name: "PYXIS", stars: ["alppyx", "betpyx", "gampyx"], dRaDeg: 0, dDecDeg: 5 },
  { name: "ANTLIA", stars: ["epsant", "alpant", "etaant", "iotant"], dRaDeg: 0, dDecDeg: -6 },
  { name: "LUPUS", stars: ["alplup", "betlup", "gamlup", "epslup"], dRaDeg: 0, dDecDeg: 5 },
  { name: "ARA", stars: ["etaara", "zetara", "epsara", "betara", "gamara", "alpara"], dRaDeg: 0, dDecDeg: 5 },
  { name: "NORMA", stars: ["gamnor", "epsnor", "delnor"], dRaDeg: 0, dDecDeg: 5 },
  { name: "CORONA AUSTRALIS", stars: ["epscra", "gamcra", "alpcra", "betcra", "delcra"], dRaDeg: 0, dDecDeg: -6 },
  { name: "TELESCOPIUM", stars: ["alptel", "zettel", "epstel"], dRaDeg: 0, dDecDeg: -6 },
  { name: "GRUS", stars: ["alpgru", "betgru", "gamgru", "delgru"], dRaDeg: 0, dDecDeg: 4 },
  { name: "PHOENIX", stars: ["alpphe", "betphe", "gamphe"], dRaDeg: 0, dDecDeg: 5 },
  { name: "SCULPTOR", stars: ["alpscl", "betscl", "gamscl"], dRaDeg: 0, dDecDeg: -6 },
  { name: "FORNAX", stars: ["alpfor", "betfor", "nufor"], dRaDeg: 0, dDecDeg: -5 },
  { name: "CAELUM", stars: ["delcae", "alpcae", "betcae", "gamcae"], dRaDeg: 0, dDecDeg: -6 },
  { name: "HOROLOGIUM", stars: ["alphor", "rhor", "iothor"], dRaDeg: 0, dDecDeg: -6 },
  { name: "RETICULUM", stars: ["alpret", "betret", "zetret"], dRaDeg: 0, dDecDeg: -5 },
  { name: "DORADO", stars: ["alpdor", "betdor", "gamdor"], dRaDeg: 0, dDecDeg: -6 },
  { name: "PICTOR", stars: ["alppic", "betpic", "gampic"], dRaDeg: 4, dDecDeg: -6 },
  { name: "MENSA", stars: ["alpmen", "betmen", "gammen"], dRaDeg: 0, dDecDeg: 5 },
  { name: "VOLANS", stars: ["betvol", "gamvol", "delvol"], dRaDeg: 0, dDecDeg: 5 },
  { name: "MUSCA", stars: ["alpmus", "betmus", "gammus", "lammus"], dRaDeg: 0, dDecDeg: -5 },
  { name: "CIRCINUS", stars: ["alpcir", "betcir", "gamcir"], dRaDeg: 0, dDecDeg: 5 },
  { name: "TRIANGULUM AUSTRALE", stars: ["alptra", "bettra", "gamtra"], dRaDeg: 0, dDecDeg: 5 },
  { name: "APUS", stars: ["alpaps", "betaps", "gamaps", "delaps"], dRaDeg: 0, dDecDeg: -5 },
  { name: "CHAMAELEON", stars: ["alpcha", "delcha", "gamcha", "betcha"], dRaDeg: 0, dDecDeg: 5 },
  { name: "HYDRUS", stars: ["bethyi", "alphyi", "gamhyi"], dRaDeg: 0, dDecDeg: 5 },
  { name: "OCTANS", stars: ["nuoct", "betoct", "sigoct"], dRaDeg: 0, dDecDeg: 6 },
  { name: "INDUS", stars: ["alpind", "betind", "delind"], dRaDeg: 0, dDecDeg: 5 },
  { name: "PAVO", stars: ["alppav", "betpav", "delpav"], dRaDeg: 0, dDecDeg: 6 },
  { name: "TUCANA", stars: ["alptuc", "bettuc", "gamtuc"], dRaDeg: 0, dDecDeg: 5 },
  { name: "MICROSCOPIUM", stars: ["gammic", "alpmic", "epsmic"], dRaDeg: 0, dDecDeg: -5 },
  // The Andromeda Galaxy: no stick figure — the label rides the
  // galaxy's own RA/Dec (0h 42m 44s, +41° 16′), set just south of
  // the photograph composited into the sky at that direction.
  { name: "ANDROMEDA GALAXY", stars: [], raDeg: 10.679, decDeg: 41.269, dRaDeg: 0, dDecDeg: -6 },
];

/** Unit direction for an RA/Dec, in the same frame skyTexture paints
 *  (and three.js equirect sampling uses). */
function skyDirection(raDeg: number, decDeg: number): THREE.Vector3 {
  const ra = (raDeg * Math.PI) / 180;
  const dec = (decDeg * Math.PI) / 180;
  return new THREE.Vector3(
    Math.cos(dec) * Math.cos(ra),
    Math.sin(dec),
    -Math.cos(dec) * Math.sin(ra),
  );
}

/** One constellation's label: a letter-spaced monospace word on a
 *  transparent canvas, as a camera-facing sprite. The sprite's scale
 *  is set by the caller from the canvas aspect so the word is never
 *  stretched. */
function constellationLabelSprite(name: string): { sprite: THREE.Sprite; aspect: number } {
  const fontPx = 46;
  const tracking = 16; // px of air between letters, HUD-style
  const padX = 20;
  const H = 84;
  // Measure first on a scratch canvas, then size the real one to fit.
  const scratch = makeCanvas(8, 8).g;
  scratch.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  let textW = 0;
  for (const ch of name) textW += scratch.measureText(ch).width;
  textW += tracking * (name.length - 1);
  const W = Math.ceil(textW + padX * 2);
  const { c, g } = makeCanvas(W, H);
  g.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  g.textBaseline = "middle";
  g.shadowColor = "rgba(111,216,231,0.6)";
  g.shadowBlur = 10;
  g.fillStyle = "rgba(198,226,246,0.96)";
  let x = padX;
  for (const ch of name) {
    g.fillText(ch, x, H / 2 + 2);
    x += g.measureText(ch).width + tracking;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0.92,
      depthWrite: false, depthTest: true,
    }),
  );
  sprite.renderOrder = 2;
  sprite.frustumCulled = false;
  return { sprite, aspect: W / H };
}

/** Painted stand-in texture: what a sphere wears until its real
 *  photograph (PHOTO_TEXTURES) finishes loading — and keeps wearing
 *  if the photo can't load at all. */
function planetTexture(def: BodyDef): THREE.Texture {
  const { c, g } = makeCanvas(512, 256);
  const base = `#${def.color.toString(16).padStart(6, "0")}`;
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 256);
  // Deterministic pseudo-random per body.
  let seed = 7;
  for (const ch of def.id) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const blob = (color: string, n: number, rMin: number, rMax: number, alpha: number) => {
    g.fillStyle = color;
    g.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const x = rnd() * 512;
      const y = rnd() * 256;
      const r = rMin + rnd() * (rMax - rMin);
      g.beginPath();
      g.ellipse(x, y, r, r * (0.4 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  switch (def.id) {
    case "earth": {
      // Oceans, then green/tan continents, then polar caps.
      g.fillStyle = "#1d5fae";
      g.fillRect(0, 0, 512, 256);
      blob("#2e8b4f", 26, 18, 55, 0.95); // vegetation green
      blob("#57a85e", 30, 10, 34, 0.8);
      blob("#c2a15c", 14, 8, 26, 0.55); // dry land
      blob("#27753f", 22, 8, 24, 0.7);
      g.fillStyle = "#eef6fb";
      g.fillRect(0, 0, 512, 14);
      g.fillRect(0, 242, 512, 14);
      blob("#ffffff", 10, 6, 16, 0.9);
      break;
    }
    case "jupiter":
    case "saturn":
    case "uranus":
    case "neptune": {
      // Horizontal bands.
      const bands =
        def.id === "jupiter"
          ? ["#c8a06b", "#e8d3ac", "#a87f52", "#e2c491", "#b98d5f", "#ecd9b4", "#c39a68"]
          : def.id === "saturn"
            ? ["#d9c48d", "#e9dbb0", "#cbb37e", "#efe3ba", "#d3ba85"]
            : def.id === "uranus"
              ? ["#a8dde2", "#9fd8dd", "#b5e4e6", "#97d2da"]
              : ["#3f66d8", "#4f74e8", "#3559c4", "#5d82ef", "#2f4fb4"];
      let y = 0;
      let i = 0;
      while (y < 256) {
        const h = 14 + rnd() * 30;
        g.fillStyle = bands[i % bands.length]!;
        g.fillRect(0, y, 512, h + 1);
        y += h;
        i++;
      }
      blob("rgba(255,255,255,0.5)", 16, 6, 20, 0.25);
      if (def.id === "jupiter") {
        // Great Red Spot.
        g.fillStyle = "#c2542e";
        g.globalAlpha = 0.9;
        g.beginPath();
        g.ellipse(340, 158, 42, 18, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#e07a4a";
        g.beginPath();
        g.ellipse(340, 158, 26, 10, 0, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
      break;
    }
    case "mars": {
      blob("#a34e2c", 30, 14, 48, 0.7);
      blob("#d98a5a", 26, 10, 36, 0.6);
      blob("#7e3a20", 12, 8, 22, 0.6);
      g.fillStyle = "#f4ede2"; // polar cap
      g.beginPath();
      g.ellipse(256, 6, 90, 12, 0, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case "venus": {
      blob("#f0d48a", 24, 20, 60, 0.5);
      blob("#d9ae56", 20, 16, 46, 0.45);
      blob("#f7e3ac", 18, 12, 40, 0.4);
      break;
    }
    case "titan": {
      blob("#c07f2a", 22, 16, 50, 0.55);
      blob("#e8b95e", 18, 12, 36, 0.5);
      break;
    }
    case "io": {
      // Sulfur plains, frost patches, dark volcanic pits, and the
      // orange ring of Pele's plume deposits.
      blob("#b8860b", 26, 16, 52, 0.5);
      blob("#e8d44d", 24, 12, 40, 0.55);
      blob("#f2ecd8", 18, 10, 30, 0.6); // sulfur-dioxide frost
      blob("#5d4a1f", 16, 3, 8, 0.7); // paterae
      blob("#2e2410", 12, 2, 5, 0.8);
      g.fillStyle = "#d96c2c";
      g.globalAlpha = 0.55;
      g.beginPath();
      g.ellipse(390, 150, 26, 16, 0.3, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      break;
    }
    case "europa": {
      // Pale ice sheet crossed by rusty lineae.
      blob("#b8a888", 18, 14, 44, 0.4);
      blob("#efe8d8", 20, 12, 36, 0.5);
      g.strokeStyle = "#a05a34";
      g.globalAlpha = 0.65;
      for (let i = 0; i < 14; i++) {
        g.lineWidth = 1 + rnd() * 2.2;
        g.beginPath();
        const y0 = rnd() * 256;
        g.moveTo(rnd() * 160, y0);
        g.bezierCurveTo(180, y0 + (rnd() - 0.5) * 70, 340, y0 + (rnd() - 0.5) * 70, 512, y0 + (rnd() - 0.5) * 40);
        g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case "ganymede": {
      // Dark ancient terrain cut by bright grooved bands.
      blob("#6e6252", 22, 16, 50, 0.55);
      blob("#c9bfa9", 20, 10, 34, 0.5);
      blob("#e8e2d2", 26, 2, 6, 0.5); // bright ray craters
      break;
    }
    case "callisto": {
      // The darkest, most speckled face: bright ice spots on old
      // dark ground, everywhere.
      blob("#5d5348", 20, 14, 46, 0.5);
      blob("#cfc6b2", 90, 1.5, 5, 0.65);
      blob("#efe9da", 40, 1, 3, 0.7);
      break;
    }
    case "enceladus": {
      // Near-white fresh ice with faint blue cracks.
      blob("#c3d5e2", 16, 14, 44, 0.45);
      blob("#ffffff", 20, 12, 36, 0.5);
      g.strokeStyle = "#7fa8c4";
      g.globalAlpha = 0.5;
      for (let i = 0; i < 7; i++) {
        g.lineWidth = 1 + rnd() * 1.6;
        g.beginPath();
        const y0 = 170 + rnd() * 80;
        g.moveTo(rnd() * 120, y0);
        g.lineTo(200 + rnd() * 160, y0 + (rnd() - 0.5) * 24);
        g.lineTo(420 + rnd() * 92, y0 + (rnd() - 0.5) * 24);
        g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case "triton": {
      // Greenish-tan cantaloupe terrain in the north, the pale
      // equatorial frost band, and the pink south polar cap with
      // its dark geyser streaks.
      blob("#8a9455", 20, 12, 38, 0.5);
      blob("#b98a63", 18, 10, 32, 0.45);
      g.fillStyle = "#e3c2ac";
      g.globalAlpha = 0.85;
      g.fillRect(0, 198, 512, 58);
      g.globalAlpha = 1;
      blob("#4a3a30", 26, 1.5, 5, 0.5); // geyser streaks on the cap
      break;
    }
    case "pluto": {
      blob("#a98d68", 20, 12, 40, 0.6);
      blob("#e6d7bd", 14, 10, 30, 0.7);
      // The heart (Sputnik Planitia).
      g.fillStyle = "#f2e8d5";
      g.globalAlpha = 0.85;
      g.beginPath();
      g.ellipse(150, 130, 30, 24, 0.4, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      break;
    }
    case "iapetus": {
      // The two-tone moon: the leading hemisphere dark as coal dust,
      // the trailing one bright ice — a hard divide down the middle,
      // speckled with craters on both sides.
      g.fillStyle = "#3a3128";
      g.fillRect(0, 0, 256, 256);
      blob("#241d16", 20, 10, 40, 0.5);
      blob("#cfc4ae", 40, 2, 7, 0.35);
      blob("#e9e2d2", 26, 12, 40, 0.5);
      blob("#8a7c66", 30, 2, 7, 0.4);
      break;
    }
    default: {
      // Rocky cratered worlds: Mercury, the Moon, Ceres, Charon —
      // and the new small worlds (Vesta, Phobos, Mimas, Eros, Bennu,
      // Ryugu) until their photographs land.
      blob("#00000033", 60, 3, 12, 0.35);
      blob("#ffffff2e", 40, 3, 10, 0.3);
      blob("#00000026", 26, 8, 20, 0.3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cloudTexture(): THREE.Texture {
  const { c, g } = makeCanvas(512, 256);
  g.clearRect(0, 0, 512, 256);
  let seed = 4242;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  g.fillStyle = "#ffffff";
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 512;
    const y = 20 + rnd() * 216;
    const r = 6 + rnd() * 22;
    g.globalAlpha = 0.12 + rnd() * 0.3;
    g.beginPath();
    g.ellipse(x, y, r * 1.8, r * 0.55, (rnd() - 0.5) * 0.6, 0, Math.PI * 2);
    g.fill();
  }
  // A couple of spiral swirls.
  for (const [cx, cy] of [[120, 90], [390, 170]] as const) {
    g.globalAlpha = 0.4;
    for (let a = 0; a < 5.5; a += 0.35) {
      const r = 4 + a * 5;
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.5, 9, 4, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function ringTexture(): THREE.Texture {
  const { c, g } = makeCanvas(256, 16);
  let seed = 99;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let x = 0; x < 256; x++) {
    const t = x / 256;
    const gap = t > 0.62 && t < 0.68 ? 0.15 : 1; // Cassini division
    const a = (0.25 + rnd() * 0.65) * gap;
    g.fillStyle = `rgba(232,220,190,${a.toFixed(2)})`;
    g.fillRect(x, 0, 1, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Remap ring UVs so the texture runs radially. */
function fixRingUVs(geo: THREE.RingGeometry, inner: number, outer: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = (v.length() - inner) / (outer - inner);
    uv.setXY(i, THREE.MathUtils.clamp(t, 0, 1), 1);
  }
  uv.needsUpdate = true;
}

interface BodyNode {
  def: BodyDef;
  group: THREE.Group; // positioned at the body's center each frame
  mesh: THREE.Mesh;
  /** Mean anomaly: advances uniformly with time; heliocentricPoint
   *  turns it into the true position (for Pluto, via Kepler). */
  angle: number;
  /** Orbit radius — for Pluto, the SEMI-MAJOR axis of its ellipse. */
  orbitR: number;
  parentNode?: BodyNode;
  /** The moon whose mass swings this body around their shared
   *  centre of mass (Pluto ← Charon), when it has one: the body is
   *  placed displaced from its own orbit path, opposite the moon. */
  wobbleMoon?: BodyNode;
  /** World-space velocity (units/s), tracked so orbit capture can match it. */
  vel: THREE.Vector3;
  /** The same motion expressed at REAL scale (km/s): this body's own
   *  orbital velocity re-magnituded to its realOrbitKms, riding on its
   *  parent's real velocity — so a planet's points along its sim
   *  direction of travel at its true heliocentric speed, and a moon's
   *  is its parent's true velocity plus its own true circling. Only
   *  the velocity READOUT uses it; the physics never sees it. */
  realVel: THREE.Vector3;
  prevPos: THREE.Vector3;
  prevInit: boolean;
}

/** An active orbit capture: the shuttle circles `node`, riding its motion. */
interface Capture {
  node: BodyNode;
  radial: THREE.Vector3; // unit, centre -> the orbit slot the capture starts from
  tangent: THREE.Vector3; // unit, direction of travel from the slot
  axis: THREE.Vector3; // unit, radial × tangent
  angle: number;
  orbitR: number;
  /** Leftover offset from the ideal orbit path; decays to zero (the intercept). */
  residual: THREE.Vector3;
  /** Per-second decay rate of the intercept burn, set at capture time
   *  from the distance there was to close: a far capture burns in over
   *  several seconds, a close one settles quickly — never a snap, and
   *  never anywhere near a full 65 s orbit. */
  settleRate: number;
  /** The ship's attitude at the moment of capture. The capture frame
   *  (nose on the centre, up on the orbit axis) is slerped in from
   *  here over the burn-in, so the view rolls onto the orbit's frame
   *  instead of snapping to it. */
  attFrom: THREE.Quaternion;
  /** 0 → 1 over the intercept burn: how far the attitude slerp from
   *  `attFrom` to the capture frame has got. */
  attBlend: number;
}

export type FlightMode = "flight" | "map" | "landing" | "surface" | "takeoff";

interface Stick {
  el: HTMLDivElement;
  knob: HTMLDivElement;
  pointerId: number | null;
  cx: number;
  cy: number;
  rad: number;
  /** -1..1, screen coords: right positive, DOWN positive. */
  x: number;
  y: number;
}

// ------------------------------------------------------------ Panini pass
//
// A plain perspective lens stretches whatever sits near the frame's
// edges: at the wide angles this game flies at (up to ~96° vertical
// on a portrait phone) a round world 35–45° off-axis renders as an
// oval pulled ~1.3–1.6× long radially. Narrowing the field of view
// can't fix that — an object at a given angle stretches the same
// whatever the lens; a narrower lens just crops the periphery (and
// would push the Sun out of the tuned opening frame). So the scene
// renders normally into a target, and a fullscreen pass reprojects
// the image through a Panini projection before it reaches the
// screen. Panini keeps the same field of view and keeps vertical
// lines straight, but maps azimuth through (d+1)·sinθ/(d+cosθ)
// instead of tanθ, which holds edge stretch to a few percent at the
// angles in play. d = 0 is plain perspective; d = 1 is the full
// cylindrical form. 0.55 keeps the familiar perspective feel in the
// middle of the frame while taking the warp out of the edges.
//
// The scene pass renders with a slightly widened vertical field of
// view: the Panini frame's corners look along directions whose
// gnomonic image lands just outside the unwidened frame (the
// corners combine max azimuth with max elevation), so the render
// needs the extra headroom the kv factor below provides.
//
// The frame is normalised by (tanH, tanV) — the plain perspective
// tangents — NOT by the Panini x of the frame's edge azimuth. That
// choice is what keeps worlds round: at the frame's centre the
// Panini plane advances one unit per radian on both axes (dx/dθ and
// dy/dφ are both 1 at the centre for any d), so dividing x by tanH
// and y by tanV gives the two axes the same pixels-per-radian and a
// sphere stays a sphere. Normalising x by the edge azimuth's Panini
// x instead squeezes the horizontal scale by pxEdge/tanH — about
// 0.83 at a landscape phone's aspect — and every world renders
// ~20% wider than tall, an oval no buffer or viewport fix can
// touch, because the warp itself draws it that way. (Portrait's
// narrower azimuth kept the same error near 5%, which is why only
// landscape looked squished.) The price of the round-preserving
// normalisation: the azimuth actually shown at the left/right edge
// is the θ whose Panini x equals tanH — a few degrees wider than
// the nominal horizontal field of view — and the render headroom
// below is computed for that θmax.

const PANINI_D = 0.55;

interface PaniniParams {
  /** tan of the displayed vertical half-angle. */
  tanV: number;
  /** tan of the displayed horizontal half-angle. */
  tanH: number;
  /** tan of the render camera's (widened) vertical half-angle. */
  tanVr: number;
  /** tan of the render camera's (widened) horizontal half-angle. */
  tanHr: number;
  /** Panini x at the displayed frame's left/right edge (= tanH, so
   *  the display mapping is isotropic at the centre — see above). */
  xEdge: number;
}

/** Panini x of a direction at azimuth θ. */
function paniniX(theta: number): number {
  return ((PANINI_D + 1) * Math.sin(theta)) / (PANINI_D + Math.cos(theta));
}

function paniniParams(fovDeg: number, aspect: number): PaniniParams {
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const tanH = tanV * aspect;
  // θmax: the azimuth the frame's left/right edge actually shows
  // under the round-preserving normalisation — the θ whose Panini x
  // reaches tanH. paniniX is monotonic on [0, π/2), so bisect.
  let lo = 0;
  let hi = Math.PI / 2 - 1e-4;
  if (paniniX(hi) <= tanH) {
    lo = hi;
  } else {
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      if (paniniX(mid) < tanH) lo = mid;
      else hi = mid;
    }
  }
  const thetaMax = lo;
  const cosM = Math.cos(thetaMax);
  // Render headroom: the widened gnomonic frame must contain every
  // direction the display can sample. Horizontally that is tanθmax;
  // vertically the worst case is the corner column, where a
  // direction at azimuth θmax and the frame's top edge lands at
  // tanφ/(cosθ · tanVr) with tanφ = tanV·(d+cosθ)/(d+1) — the
  // factor (d/cosθ + 1)/(d+1) grows with θ, so θmax is the worst.
  // The render camera ties tanHr to tanVr × aspect, so tanVr must
  // also cover tanθmax / aspect. Plus a hair of margin so the warp
  // never samples outside the rendered frame.
  const tanVr =
    Math.max(
      (tanV * (PANINI_D / cosM + 1)) / (PANINI_D + 1),
      Math.tan(thetaMax) / aspect,
    ) * 1.01;
  return {
    tanV,
    tanH,
    tanVr,
    tanHr: tanVr * aspect,
    xEdge: tanH,
  };
}

function fovDegFromTan(tanHalf: number): number {
  return THREE.MathUtils.radToDeg(2 * Math.atan(tanHalf));
}

/** Displayed (Panini) NDC → render (gnomonic, widened) NDC. */
function displayToRenderNdc(
  ndc: THREE.Vector2,
  fovDeg: number,
  aspect: number,
  out: THREE.Vector2,
): THREE.Vector2 {
  const p = paniniParams(fovDeg, aspect);
  const px = ndc.x * p.xEdge;
  const py = ndc.y * p.tanV;
  const r = Math.hypot(PANINI_D + 1, px);
  const theta =
    Math.atan2(px, PANINI_D + 1) +
    Math.asin(THREE.MathUtils.clamp((px * PANINI_D) / r, -1, 1));
  const cosT = Math.cos(theta);
  const tanPhi = (py * (PANINI_D + cosT)) / (PANINI_D + 1);
  out.set(Math.tan(theta) / p.tanHr, tanPhi / cosT / p.tanVr);
  return out;
}

/** Render (gnomonic, widened) NDC → displayed (Panini) NDC. */
function renderToDisplayNdc(
  ndc: THREE.Vector2,
  fovDeg: number,
  aspect: number,
  out: THREE.Vector2,
): THREE.Vector2 {
  const p = paniniParams(fovDeg, aspect);
  const theta = Math.atan(ndc.x * p.tanHr);
  const cosT = Math.cos(theta);
  const tanPhi = ndc.y * p.tanVr * cosT;
  const px = ((PANINI_D + 1) * Math.sin(theta)) / (PANINI_D + cosT);
  const py = ((PANINI_D + 1) * tanPhi) / (PANINI_D + cosT);
  out.set(px / p.xEdge, py / p.tanV);
  return out;
}

const WARP_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Mirrors displayToRenderNdc above; the tone-mapping and colour-space
// chunks at the end apply the renderer's ACES curve and sRGB output
// here, at the display step — the scene pass into the target stays
// linear and untonemapped, exactly as a direct render would before
// its own output stage.
const WARP_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDiffuse;
  uniform float uTanV;
  uniform float uTanH;
  uniform float uTanVr;
  uniform float uTanHr;
  uniform float uD;
  void main() {
    vec2 ndc = vUv * 2.0 - 1.0;
    // The frame's Panini half-width is uTanH itself (not the edge
    // azimuth's Panini x): that is what makes the mapping isotropic
    // at the centre, so round worlds stay round — see paniniParams.
    float px = ndc.x * uTanH;
    float py = ndc.y * uTanV;
    float r = sqrt((uD + 1.0) * (uD + 1.0) + px * px);
    float theta = atan(px, uD + 1.0) + asin(clamp(px * uD / r, -1.0, 1.0));
    float cosT = cos(theta);
    float tanPhi = py * (uD + cosT) / (uD + 1.0);
    vec2 src = vec2(tan(theta) / uTanHr, tanPhi / cosT / uTanVr) * 0.5 + 0.5;
    vec4 color = vec4(0.0, 0.0, 0.0, 1.0);
    if (all(greaterThanEqual(src, vec2(0.0))) && all(lessThanEqual(src, vec2(1.0)))) {
      color = texture2D(tDiffuse, src);
    }
    gl_FragColor = color;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Lite mode's render-buffer ceiling: with lite mode on, the drawing
 *  buffer's long edge is capped at this many device pixels, however
 *  big the screen is. A 4K classroom board otherwise renders the
 *  whole scene at 3840×2160 into a multisampled half-float target
 *  before the warp pass — the fill cost that leaves a slow board
 *  stepping frame by frame. At the cap the same frame costs roughly
 *  a fifth of the pixels. The cap is 1152, not the old 1600: at
 *  1600 a 1366×768 DPR-1 Chromebook never engaged it at all, and a
 *  phone barely felt it. Lite also drops the scene target's MSAA
 *  samples (4 → 0), paints the sky at half size, and builds surface
 *  terrain/scatter at reduced detail (see setLiteMode / SurfaceWorld)
 *  — all pure GPU/CPU cost, no change to the flight model, timing,
 *  layout, or non-lite visuals. */
const LITE_MAX_EDGE = 1152;
const LITE_KEY = "systemSolLiteMode_v1";

export class ExplorerEngine {
  private renderer: THREE.WebGLRenderer;
  private liteMode = false;
  // Panini display pass (see the note above the class): the scene
  // renders into this target, then the warp quad puts it on screen.
  private renderTarget!: THREE.WebGLRenderTarget;
  private warpScene = new THREE.Scene();
  private warpCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private warpMat!: THREE.ShaderMaterial;
  private pickRenderNdc = new THREE.Vector2();
  private pickDisplayNdc = new THREE.Vector2();
  private scene = new THREE.Scene();
  private flightCam: THREE.PerspectiveCamera;
  private mapCam: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private clock = new THREE.Clock();
  private raf = 0;
  private disposed = false;

  mode: FlightMode = "flight";
  timeWarp = 1;

  private nodes = new Map<string, BodyNode>();
  private pickMeshes: THREE.Mesh[] = [];
  /** Orbit path rings: faint while flying, full strength on the map. */
  private orbitLines: THREE.Line[] = [];
  private sun!: THREE.Mesh;
  private sunGlow!: THREE.Sprite;
  /** The Sun's radius as currently DRAWN: SUN_R in flight, the
   *  map's Jupiter-matched size in map mode (updateMapMarkers sets
   *  it every frame). The map's zoom guard reads this, so a dolly
   *  toward the map Sun stops at the disc the player actually
   *  sees, not the smaller flight one underneath it. */
  private sunDrawnR = SUN_R;
  private clouds?: THREE.Mesh;
  /** Wind drift accumulated on top of Earth's spin (radians): the
   *  cloud shell copies the land's rotation every frame and adds only
   *  this, so the weather visibly slides over the continents the way
   *  real clouds ride the rotating air — a full drift lap takes ~3.5
   *  minutes of watching, slow but plainly moving. */
  private cloudDrift = 0;
  /** The two debris belts (asteroid + Kuiper), built by buildBelts:
   *  each a slowly turning group holding its textured rocks, its
   *  sparse dot field and its map name label. beltDots holds the
   *  dot materials so updateMapMarkers can switch them between
   *  flight glints and fixed-size map dots; beltLabels the name
   *  sprites it shows and sizes on the map. */
  private beltGroups: THREE.Group[] = [];
  private beltDots: THREE.PointsMaterial[] = [];
  private beltLabels: { sprite: THREE.Sprite; aspect: number }[] = [];
  private beltLabelTmp = new THREE.Vector3();

  // Shuttle state — Generation Ship model: yaw/pitch are the truth,
  // plus a roll that only orbit capture uses (see stepCapture); free
  // flight eases it back to zero, so steering stays roll-free.
  private ship = new THREE.Group();
  /** Whether the shuttle exists yet. It is parked at its Earth
   *  berth from buildScene so the start card's cockpit backdrop
   *  and the orbit capture are ready, but the player has not
   *  spawned until START EXPLORING (applyStartOptions) or a
   *  pre-start WARP TO (warpTo) — and until then nothing draws
   *  it: not the real model, not the full map's ship mark or
   *  course line, not the corner mini-map's mark (it asks
   *  hasSpawned()). Browsing the map before starting used to
   *  show the mark stuck through Earth's exaggerated map disc,
   *  a ship that was never launched (the player's Dec 15
   *  screenshot). */
  private spawned = false;
  private shipPos = new THREE.Vector3(0, 4, 80);
  private vel = new THREE.Vector3();
  private shipYaw = 0;
  private shipPitch = 0;
  private shipRoll = 0;
  private shipQuat = new THREE.Quaternion();
  private keys = new Set<string>();
  private camPos = new THREE.Vector3(0, 8, 100);
  private camYaw = 0; // LOOK-mode offsets, relative to the shuttle frame
  private camPitch = 0;
  // No chase-camera smoothing state: the flight camera is recomputed
  // rigid from the shuttle every frame (see updateChaseCamera).
  lookSteer: "steer" | "look" = "steer";
  viewMode: ViewMode = "third";
  brakeHeld = false;
  // Velocity readout bookkeeping: the HUD number is re-sent only when
  // its displayed value (0.05 km/s steps) or the anchoring flag
  // changes, and never faster than every 100 ms while it is changing.
  private lastVelKey = "";
  private lastVelSentAt = 0;
  sprintHeld = false;
  private flame!: THREE.Mesh;
  private retroL!: THREE.Mesh;
  private retroR!: THREE.Mesh;
  private sideL!: THREE.Mesh;
  private sideR!: THREE.Mesh;

  // Pointer input.
  private stickL!: Stick;
  private stickR!: Stick;
  private dragPointerId: number | null = null;
  private lastDrag = { x: 0, y: 0 };
  private steerDragYaw = 0; // px accumulated since last flight step
  private steerDragPitch = 0;
  private lookDragYaw = 0; // surface-mode look deltas (px, consumed per frame)
  private lookDragPitch = 0;
  private mapTapStart: { x: number; y: number; pointerId: number } | null = null;
  // The previous map tap, for double-tap detection: a second tap
  // within ~350 ms and ~48 px of this one zooms a step toward the
  // spot instead of picking (see endPointer / doubleTapMapZoom).
  private mapLastTap: { x: number; y: number; t: number } | null = null;
  // Live canvas pointers in map mode (both pinch fingers), and the
  // previous pinch's finger spread: pinchMapDrag turns the change
  // in spread into a dolly toward the fingers' midpoint.
  private mapPointers = new Map<number, { x: number; y: number }>();
  private mapPinchDist: number | null = null;

  private target: BodyNode | null = null;
  // Full-map markers (map mode only — the flight view stays clean,
  // per the note in buildScene). At whole-system zoom every world is
  // a sub-pixel dot and the shuttle is microscopic, so without these
  // the player cannot see which world they set a course to, nor
  // where their own ship is: a blinking ring on the targeted world,
  // a course line to it, and the ship itself for your own mark,
  // mirroring the mini-map's marks. All three are re-sized every frame from
  // the map camera's distance, so they hold a constant on-screen
  // size at any zoom (see updateMapMarkers).
  private mapTargetRing!: THREE.Mesh;
  private mapTargetRingMat!: THREE.MeshBasicMaterial;
  private mapShipMark = new THREE.Group();
  private mapCourseLine!: THREE.Line;
  private mapCoursePos!: THREE.BufferAttribute;
  /** Constellation name labels for the map's starfield (map mode
   *  only): one sprite per named figure in the painted sky, each
   *  with its direction from the Sun. updateMapMarkers rides them
   *  at a fixed distance from the map camera along that direction,
   *  so a name stays on its stars wherever the camera roams. */
  private mapConstellationLabels: { sprite: THREE.Sprite; dir: THREE.Vector3 }[] = [];
  /** Whether the map shows the constellations at all: the player's
   *  toggle in the SYSTEM MAP panel (on by default). It governs the
   *  whole figures, not just their names: updateMapMarkers honours
   *  it alongside map mode, hiding the label sprites AND swapping
   *  the background to the figureless sky painting, so turning it
   *  off leaves the map's sky a plain starfield until it's back
   *  on. Outside the map the figured sky always shows. */
  private showConstellations = true;
  /** The two sky paintings (see skyTexture): with the stick
   *  figures and bare. buildScene paints both and starts on the
   *  figured one; updateMapMarkers swaps the scene background
   *  between them as the map and the toggle demand. */
  private skyWithFigures!: THREE.Texture;
  private skyBare!: THREE.Texture;
  /** A soft glow halo riding each world, map mode only: at system
   *  range it makes every world a findable glowing node, up close
   *  it sits as a halo just wider than the world itself. Sized per
   *  frame in updateMapMarkers, like the other map marks. */
  private mapHalos = new Map<string, THREE.Sprite>();
  private mapCaretYaw = 0; // held while nearly stopped, like the mini-map's
  // The map deliberately has NO focus/centre state: nothing owns the
  // controls target, so no zoom can be pulled back to a world, the
  // shuttle, or the Sun (see the header note on the free map).
  private nearBody: BodyNode | null = null;
  private lastProxId: string | null | undefined = undefined;
  private capture: Capture | null = null;
  private lastOrbitKey: string | null = null;
  jumpHeld = false;
  private jumpLatch = false; // a press, however brief, always buys one hop
  private landAnim = 0;
  // Landing/takeoff endpoints as offsets FROM THE BODY'S CENTRE, not
  // frozen world points: the body keeps travelling during the 3.2 s
  // descent (Earth moves ~22,000 units in that span), so a frozen
  // endpoint left the ship descending onto empty space the planet had
  // already vacated. stepLanding re-anchors both ends to the body's
  // live centre every frame.
  private landFrom = new THREE.Vector3();
  private landTo = new THREE.Vector3();
  /** Bodies already logged by landing: their discoveries do not
   *  re-arm on a revisit (App keeps this in sync with the log). */
  private loggedLanded = new Set<string>();
  private lastErrorMsg = "";
  private lastErrorAt = 0;
  private landOut = new THREE.Vector3(0, 1, 0);
  private landedBody: BodyNode | null = null;
  private surface: SurfaceWorld | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  // Sound: the Generation Ship's hum + thruster burn (sound.ts).
  private audio = new ShipAudio();
  /** This frame's burn level for the sound update: the flight thrust,
   *  the capture intercept burn, or full during takeoff. */
  private soundThrust = 0;
  private onVisibility = () => {
    this.audio.setSuspended(document.hidden);
    if (document.hidden) this.clearHeldInput();
    else this.recoverAfterReturn();
  };
  private onBlur = () => this.clearHeldInput();
  /** Alt-tab / backgrounding must not leave thrust keys, sticks, or
   *  hold-buttons stuck on: the keyup/pointerup that would release
   *  them may never arrive. */
  private clearHeldInput() {
    this.keys.clear();
    this.brakeHeld = false;
    this.sprintHeld = false;
    this.jumpHeld = false;
    this.jumpLatch = false;
    if (this.stickL) this.stickHide(this.stickL);
    if (this.stickR) this.stickHide(this.stickR);
    this.dragPointerId = null;
    this.steerDragYaw = 0;
    this.steerDragPitch = 0;
  }
  private onPageShow = () => this.recoverAfterReturn();

  // WebGL context loss (see recoverAfterReturn). Our own flag is
  // the fallback for the one getContext() probe in contextIsLost;
  // the restored handler refits our hand-sized render target after
  // three.js re-initialises its GL state.
  private contextLost = false;
  private recoverTimers: number[] = [];
  private onContextLost = () => {
    this.contextLost = true;
  };
  private onContextRestored = () => {
    this.contextLost = false;
    this.clearRecoverTimers();
    this.resize();
  };

  // The CSS size the render buffer was last fitted to. The render
  // loop compares the canvas's live size against these every frame:
  // a WebView can rotate or settle its layout without a resize event
  // the page ever hears (or with one that fires before the new size
  // is readable), and a buffer left at the old shape stretches the
  // whole scene — planets as wide ovals — while the DOM HUD, laid
  // out fresh, looks fine. The per-frame check makes a stale buffer
  // impossible no matter which events the host delivers.
  private fittedW = 0;
  private fittedH = 0;
  private onResize = () => this.resize();
  private onOrientation = () => {
    this.resize();
    // iOS settles the new layout a beat after orientationchange;
    // re-check on the next frame and once more shortly after, so a
    // size that was still mid-rotation at the event gets refitted.
    requestAnimationFrame(() => this.resize());
    window.setTimeout(() => this.resize(), 350);
  };

  constructor(
    private canvas: HTMLCanvasElement,
    private events: EngineEvents,
  ) {
    // Lite mode persists in its own localStorage key, like the
    // volume setting — a board that needs it keeps it across visits.
    try {
      this.liteMode = localStorage.getItem(LITE_KEY) === "1";
    } catch {
      // storage unavailable: lite mode just starts off
    }
    try {
      // antialias:false — the scene renders into the MSAA render
      // target below and only the warp quad touches the canvas, so
      // canvas MSAA was pure waste (and on some mobile GPUs a second
      // full-screen buffer to allocate).
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    } catch {
      throw new Error(
        "WebGL isn't available on this device, so the solar system can't be drawn. Try a browser with WebGL enabled.",
      );
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // HalfFloat so scene values above 1.0 survive until the warp
    // pass applies tone mapping (an 8-bit target would clip the
    // Sun's highlights first and change the picture); samples keep
    // the MSAA the direct-to-canvas render had.
    this.renderTarget = this.makeRenderTarget(1, 1);
    this.warpMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        uTanV: { value: 1 },
        uTanH: { value: 1 },
        uTanVr: { value: 1 },
        uTanHr: { value: 1 },
        uD: { value: PANINI_D },
      },
      vertexShader: WARP_VERTEX,
      fragmentShader: WARP_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    const warpQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      this.warpMat,
    );
    warpQuad.frustumCulled = false;
    this.warpScene.add(warpQuad);

    this.flightCam = new THREE.PerspectiveCamera(58, 1, 0.5, 112000000);
    this.mapCam = new THREE.PerspectiveCamera(50, 1, 0.5, 112000000);
    this.mapCam.position.set(0, 35200000, 42400000);

    this.controls = new OrbitControls(this.mapCam, canvas);
    this.controls.enableDamping = true;
    // Heavier damping + a halved rotate speed: the view eases to a
    // stop instead of answering every tremor in the drag.
    this.controls.dampingFactor = 0.16;
    this.controls.rotateSpeed = 0.45;
    // One small fixed floor for every zoom, everywhere on the map:
    // close enough to skim any world, moons included. (A per-world
    // floor died with the centre-lock system — see the header note.)
    // 300, down from 1200: the floor is measured from the controls
    // target, and at 1200 the cursor-zoom dead-stop (see the header
    // note) bit long before the player felt "zoomed in".
    this.controls.minDistance = 300;
    this.controls.maxDistance = 60000000;
    this.controls.enabled = false;
    // Free-map gestures (see the header note): panning ON, the tilt
    // kept inside a band at the top (never top-down-flat) but FREE
    // past the plane at the bottom — the camera can swing under
    // the system and tilt UP at the sky, so the constellations and
    // their labels above the plane can be looked at, not just down
    // at the worlds (the player's ask). Zoom is the engine's own
    // everywhere: enableZoom OFF, so OrbitControls never dollies —
    // the PINCH dolly is pinchMapZoom, and the WHEEL runs through
    // wheelMapZoom, both aimed by mapPlaneAim through applyMapDolly
    // (stock zoomToCursor aimed in raw render space and let edge
    // worlds slip the zoom; see the header note). OrbitControls'
    // two-finger mode is PAN only, so it supplies the pan half of a
    // pinch. The + / − panel buttons cover the long haul in steps.
    this.controls.enablePan = true;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = 2.75;
    this.controls.zoomSpeed = 0.8;
    this.controls.enableZoom = false;
    this.controls.touches.TWO = THREE.TOUCH.PAN;

    this.buildScene();
    this.buildSticks();
    this.bindInput();
    this.resize();
    this.clock.start();
    const loop = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      try {
        // Refit the buffer if the canvas's CSS box changed size
        // without a resize() having run for it (see fittedW/fittedH).
        if (
          this.canvas.clientWidth !== this.fittedW ||
          this.canvas.clientHeight !== this.fittedH
        ) {
          this.resize();
        }
        const rawDt = this.clock.getDelta();
        const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.05) : 0;
        this.step(dt);
        if (this.mode === "map") {
          this.controls.update();
          this.renderView(this.scene, this.mapCam);
        } else if (this.mode === "surface" && this.surface) {
          this.renderView(this.surface.scene, this.surface.camera);
        } else {
          this.renderView(this.scene, this.flightCam);
        }
      } catch (err) {
        // A fault that recurs every frame must not spam the banner
        // (and React) at 60 Hz: report each distinct message at most
        // once per five seconds.
        const msg = err instanceof Error ? err.message : String(err);
        const now = performance.now();
        if (msg !== this.lastErrorMsg || now - this.lastErrorAt > 5000) {
          this.lastErrorMsg = msg;
          this.lastErrorAt = now;
          this.events.onError(msg);
        }
      }
    };
    loop();
  }

  // ------------------------------------------------------------- scene build

  private buildScene() {
    const scene = this.scene;
    scene.background = new THREE.Color(0x04060d);

    // Sun light + a deliberate fill so night sides stay readable.
    // In reality the dark side gets almost no light, but for play
    // the player should still be able to make out the world they're
    // approaching. The fill used to be lifted so high (ambient 1.55,
    // hemisphere 0.65, emissive 0.24) that it washed the terminator
    // out entirely — every world looked lit on both sides, and the
    // player asked for the shadow back: some real darkness on the
    // night side, just not black. So the fill is rebalanced, not
    // removed: a modest ambient plus a soft hemisphere fill
    // (starlight / earthshine, in effect) keeps the night side at
    // roughly a fifth of the day side's brightness — a true
    // terminator you can watch a world turn through, with the
    // surface still legible in the gloom. The planets also carry a
    // faint emissive copy of their own map (below), so detail
    // survives on the dark side instead of flattening to one tone.
    const sunLight = new THREE.PointLight(0xfff2d8, 2.6, 0, 0);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x8fa3c7, 0.5));
    scene.add(new THREE.HemisphereLight(0x9db4d6, 0x1e2a3d, 0.3));

    // The Sun — a real photo of its boiling surface swaps in over the
    // warm base colour as soon as it loads.
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 48, 32), sunMat);
    swapInPhoto(sunMat, PHOTO_TEXTURES.sun!, true);
    scene.add(this.sun);
    const glowTex = discTexture("rgba(255,214,140,0.9)", "rgba(255,166,66,0.35)");
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    // Halo keeps its old proportion to the Sun (~3.53 radii across).
    glow.scale.setScalar(SUN_R * 3.53);
    scene.add(glow);
    this.sunGlow = glow;

    // No marker is drawn around the nav target in the flight view:
    // a ring or glow halo around a world reads as an aura hanging on
    // it, and the player asked for it gone. A set course is shown on
    // the mini-map instead (blinking ring + course line), where a
    // marker belongs.

    // The FULL MAP gets the same three marks, though: there the
    // worlds shrink to dots and the shuttle vanishes entirely, so a
    // set course and your own ship were impossible to find. The
    // marks below live in the main scene but are only visible in map
    // mode, and updateMapMarkers keeps them at a constant on-screen
    // size whatever the zoom. Geometry is unit-sized; the per-frame
    // scale does the sizing.
    this.mapTargetRingMat = new THREE.MeshBasicMaterial({
      // Depth-tested like everything else on the map (see the
      // near-plane note in updateMapMarkers): the far arc of the
      // ring passes behind its world and the world hides it —
      // nothing on the map renders through a planet. depthWrite
      // stays off so the mark never occludes the ship mark or
      // course line drawn after it.
      color: 0x6fd8e7, side: THREE.DoubleSide, transparent: true,
      depthTest: true, depthWrite: false,
    });
    this.mapTargetRing = new THREE.Mesh(
      // A hairline band, not a hoop: the inner edge sits at 0.95 of
      // the outer radius, so zoomed in on a world the mark reads as
      // a fine circle drawn around it instead of a thick cyan ring
      // painted across it.
      new THREE.RingGeometry(0.95, 1, 64),
      this.mapTargetRingMat,
    );
    this.mapTargetRing.rotation.x = -Math.PI / 2; // lie in the system's plane
    this.mapTargetRing.renderOrder = 19;
    this.mapTargetRing.visible = false;
    this.mapTargetRing.frustumCulled = false;
    scene.add(this.mapTargetRing);
    // Your ship on the full map: the actual shuttle model, flattened
    // (shipModel.buildShipMapMark) over its black silhouette twin —
    // it replaces the plain amber cone caret the player called a
    // carrot. The model is ~4.5 units nose-to-tail, so the inner
    // scale sizes the mark to the old caret's 1.2-unit length; the
    // group's per-frame scale (updateMapMarkers) does the rest. Nose
    // toward -Z at yaw 0, same convention the caret had.
    const shipGlyph = buildShipMapMark();
    shipGlyph.scale.setScalar(0.265);
    this.mapShipMark.add(shipGlyph);
    this.mapShipMark.visible = false;
    this.mapShipMark.frustumCulled = false;
    scene.add(this.mapShipMark);
    // The course line: the same straight cyan thread the mini-map
    // draws, from your ship to the targeted world.
    const courseGeo = new THREE.BufferGeometry();
    this.mapCoursePos = new THREE.BufferAttribute(new Float32Array(6), 3);
    this.mapCoursePos.setUsage(THREE.DynamicDrawUsage);
    courseGeo.setAttribute("position", this.mapCoursePos);
    this.mapCourseLine = new THREE.Line(
      courseGeo,
      new THREE.LineBasicMaterial({
        // Depth-tested: a planet crossing the thread hides the
        // stretch behind it, same as the ship mark and ring.
        color: 0x6fd8e7, transparent: true, opacity: 0.55,
        depthTest: true, depthWrite: false,
      }),
    );
    this.mapCourseLine.renderOrder = 18;
    this.mapCourseLine.visible = false;
    this.mapCourseLine.frustumCulled = false;
    scene.add(this.mapCourseLine);

    // The sky: a painted star texture — the real constellations at
    // their real places, a faint Milky Way, thousands of field stars
    // (see skyTexture). It replaces the old points shells, which were
    // so small at this scale the sky read as plain black. Painted
    // twice — figured and bare — so the map's constellations toggle
    // can hide the stick figures as well as the names (the swap
    // itself happens per frame in updateMapMarkers).
    this.skyWithFigures = skyTexture(true, this.liteMode);
    this.skyBare = skyTexture(false, this.liteMode);
    scene.background = this.skyWithFigures;

    // Constellation name labels for the map (see CONSTELLATION_LABELS
    // above): one sprite per figure, aimed at the figure's centroid
    // direction and nudged clear of its stars. Hidden until map
    // mode; updateMapMarkers positions them each frame.
    for (const label of CONSTELLATION_LABELS) {
      // A label with named stars rides their centroid; a bare
      // RA/Dec label (the Andromeda Galaxy) rides that direction.
      let dir: THREE.Vector3;
      if (label.raDeg !== undefined && label.decDeg !== undefined) {
        dir = skyDirection(
          label.raDeg + label.dRaDeg,
          label.decDeg + label.dDecDeg,
        );
      } else {
        const centroid = new THREE.Vector3();
        for (const key of label.stars) {
          const star = SKY_STARS[key];
          if (star) centroid.add(skyDirection(star[0] * 15, star[1]));
        }
        if (centroid.lengthSq() < 0.01) continue;
        centroid.normalize();
        const dec = Math.asin(THREE.MathUtils.clamp(centroid.y, -1, 1));
        let ra = Math.atan2(-centroid.z, centroid.x);
        if (ra < 0) ra += Math.PI * 2;
        dir = skyDirection(
          (ra * 180) / Math.PI + label.dRaDeg,
          (dec * 180) / Math.PI + label.dDecDeg,
        );
      }
      const { sprite, aspect } = constellationLabelSprite(label.name);
      // Constant on-screen size: the labels ride 80M from the camera
      // (see updateMapMarkers), so this scale is set once — the word
      // stands ~3% of the view height tall, quiet but legible, in
      // the same register as the stick figures themselves.
      const labelH = 80000000 * 0.03;
      sprite.scale.set(labelH * aspect, labelH, 1);
      sprite.visible = false;
      scene.add(sprite);
      this.mapConstellationLabels.push({ sprite, dir });
    }

    // Bodies.
    const haloTex = discTexture("rgba(205,240,255,0.95)", "rgba(111,216,231,0.30)");
    for (const def of BODIES) {
      const group = new THREE.Group();
      const r = displayRadius(def);
      const baseTex = planetTexture(def);
      const mat = new THREE.MeshStandardMaterial({
        map: baseTex,
        // Faint self-glow from the world's own texture: this is
        // what keeps continents, bands and craters legible on the
        // night side. Kept low (0.12, halved in the Dec 7 shadow
        // rebalance) so the dark side still reads as night against
        // the lit face.
        emissive: 0xffffff,
        emissiveMap: baseTex,
        emissiveIntensity: 0.12,
        roughness: 0.95,
        metalness: 0,
      });
      const mesh = new THREE.Mesh(bodyGeometry(def, r), mat);
      mesh.userData.bodyId = def.id;
      group.add(mesh);
      // The world's map halo: a soft holographic glow that rides
      // with the world but is only switched on in map mode, where
      // updateMapMarkers sizes it (a findable glowing node at
      // system range, a halo just wider than the world up close).
      // The flight view never sees it — same rule as the other
      // full-map marks above.
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTex, transparent: true, opacity: 0.22,
          // Depth-tested: the glow rings the world's limb instead
          // of washing over its face, and a world in front hides
          // the halo of one behind it.
          depthWrite: false, depthTest: true,
          blending: THREE.AdditiveBlending,
        }),
      );
      halo.renderOrder = 17;
      halo.visible = false;
      halo.frustumCulled = false;
      group.add(halo);
      this.mapHalos.set(def.id, halo);
      scene.add(group);
      this.pickMeshes.push(mesh);
      // The real photograph of this world, swapped in on load.
      const photo = PHOTO_TEXTURES[def.id];
      if (photo) swapInPhoto(mat, photo);

      if (def.id === "earth") {
        this.clouds = new THREE.Mesh(
          new THREE.SphereGeometry(r * 1.025, 48, 34),
          new THREE.MeshStandardMaterial({
            map: cloudTexture(), transparent: true, depthWrite: false,
            roughness: 1, opacity: 0.85,
          }),
        );
        this.clouds.renderOrder = 2;
        group.add(this.clouds);
        // Real satellite cloud cover: the photo is white clouds on
        // black, so it drives the alpha of a plain white shell.
        const clouds = this.clouds;
        loadPhotoTexture(PHOTO_TEXTURES.earthClouds!, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          const m = clouds.material as THREE.MeshStandardMaterial;
          m.map?.dispose();
          m.map = null;
          m.alphaMap = tex;
          m.opacity = 0.9;
          m.needsUpdate = true;
        });
      }
      if (def.id === "saturn") {
        const inner = r * 1.35;
        const outer = r * 2.4;
        const ringGeo = new THREE.RingGeometry(inner, outer, 96, 1);
        fixRingUVs(ringGeo, inner, outer);
        const ringMat = new THREE.MeshBasicMaterial({
          map: ringTexture(), side: THREE.DoubleSide, transparent: true, depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        // The real ring strip (Cassini imagery) over the painted one.
        swapInPhoto(ringMat, PHOTO_TEXTURES.saturnRing!);
        ring.rotation.x = -Math.PI / 2 + 0.32;
        ring.renderOrder = 1;
        group.add(ring);
        group.rotation.z = 0.18;
      }
      if (def.id === "uranus") group.rotation.z = 1.55; // tipped on its side

      const node: BodyNode = {
        def,
        group,
        mesh,
        angle: def.startAngle,
        orbitR: def.parent ? def.au : orbitRadius(def.au),
        vel: new THREE.Vector3(),
        realVel: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        prevInit: false,
      };
      this.nodes.set(def.id, node);
    }
    for (const node of this.nodes.values()) {
      if (node.def.parent) node.parentNode = this.nodes.get(node.def.parent);
      // A moon carrying a barycenterShare names itself as its
      // parent's wobble partner: the parent gets placed displaced
      // from the pair's centre, opposite the moon (placeBodies).
      if (node.def.barycenterShare && node.parentNode) {
        node.parentNode.wobbleMoon = node;
      }
    }

    // Orbit paths. Each path is sampled through the same
    // heliocentricPoint the bodies actually fly, so Pluto's ring is
    // its true tilted ellipse — the line and the world can never
    // disagree. The ellipse gets double the samples: uniform steps
    // in mean anomaly spread out where Pluto hurries at perihelion.
    for (const node of this.nodes.values()) {
      if (node.def.parent) continue;
      const pts: THREE.Vector3[] = [];
      const steps = node.def.eccentricity ? 256 : 128;
      for (let i = 0; i <= steps; i++) {
        const m = (i / steps) * Math.PI * 2;
        const [x, y, z] = heliocentricPoint(node.def, node.orbitR, m);
        pts.push(new THREE.Vector3(x, y, z));
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x2c4a66, transparent: true, opacity: 0.13, depthWrite: false }),
      );
      // Faint while flying — just enough to orient by; enterMap
      // brings the same lines up to full strength.
      line.visible = true;
      this.orbitLines.push(line);
      scene.add(line);
    }

    // No range-ring floor under the map: the player asked for any
    // ring that is not an orbit to go — the concentric distance
    // circles read as orbits with no world on them — so the only
    // rings left in the system are the orbit paths above, each one
    // with its world riding it.

    // The two debris belts — the asteroid belt between Mars and
    // Jupiter, and the Kuiper belt beyond Neptune. The asteroid
    // belt was effectively invisible (its rocks a few hundred
    // units across in a band millions wide, flat grey, unlabelled)
    // and the Kuiper belt was never built at all, so buildBelts
    // gives each one solid textured rocks to meet in flight, a
    // sparse dotted band and a name for the map.
    this.buildBelts(scene);

    this.buildShip();
    scene.add(this.ship);
    this.placeBodies(0);

    // Spawn IN ORBIT around Earth, in the cockpit (the player's
    // call, Dec 8): the game opens already orbit-captured on a
    // flat — equatorial — circle over Earth's equator, in first
    // person, so the first thing on screen is home turning below
    // the canopy and the first thing you do is fly a lap of it.
    // This replaces the old free-flight berth off the night side
    // (the Dec 5 opening shot, Earth and Sun in one chase view):
    // that framing belonged to a third-person start, and this
    // start is a pilot's.
    //
    // The berth is engageOrbit's own capture slot for Earth —
    // displayRadius × 1.9 + 1.5 from the centre — placed exactly
    // on the slot, in the equatorial plane on the SUNWARD side,
    // so the capture engages with no burn-in offset to close and
    // the cockpit faces Earth's fully lit day side (capture keeps
    // the nose on the world). The flat tilt from an in-plane
    // berth is a true equatorial circle: the orbit plane IS the
    // equatorial plane, the same construction a manual flat
    // capture from an equatorial approach has always flown.
    const earth = this.nodes.get("earth");
    if (earth) {
      const p = earth.group.position;
      const sunward = p.clone().normalize().multiplyScalar(-1); // Earth -> Sun, in the equatorial plane
      const orbitR = displayRadius(earth.def) * 1.9 + 1.5;
      this.shipPos.copy(p).addScaledVector(sunward, orbitR);
      this.rotateShuttle(0, 0);
      this.ship.position.copy(this.shipPos);
      this.camPos.copy(this.shipPos);
      // You launch FROM Earth, so you start with Earth's own
      // orbital velocity — the capture's first frame refines it
      // into the full orbital swing, but nothing drifts in
      // between.
      const speed = (Math.PI * 2 * earth.orbitR) / periodSeconds(earth.def.periodYears);
      this.vel.set(-Math.sin(earth.angle), 0, Math.cos(earth.angle)).multiplyScalar(speed);
      this.setViewMode("first");
      this.engageOrbit("earth", "flat");
    }
  }

  private buildShip() {
    // The Generation Ship's sharp shuttle (shipModel.ts): a pointed
    // lathe hull, glass canopy, swept delta wings, canted tail fins.
    // Its nose is -Z local; the flight quaternion adds a half-turn so
    // the nose leads.
    const model = buildShipModel();
    this.ship.add(model.group);
    this.flame = model.flame;
    this.retroL = model.retroL;
    this.retroR = model.retroR;
    this.sideL = model.sideL;
    this.sideR = model.sideR;
    // A light that rides with the shuttle so the craft reads in the dark.
    const light = new THREE.PointLight(0xfff1d6, 60, 160, 1.4);
    light.position.set(0, 4, -3);
    this.ship.add(light);
    this.ship.scale.setScalar(0.8);
    // Undrawn until spawned (see the spawned field); the chase
    // camera and the map path re-assert visibility from there.
    this.ship.visible = false;
  }

  /** The two debris belts, kept deliberately sparse — the player
   *  asked for visible, not packed. Radii are the game's orbit
   *  scale (orbitRadius): the asteroid belt keeps the band it has
   *  always flown in, 2.72M–4.32M units between Mars (2.17M) and
   *  Jupiter (5.25M); the Kuiper belt spans 19.6M–28.6M, the
   *  30–55 AU it really occupies, so Pluto's ellipse (16.9M
   *  perihelion to 28.2M aphelion) crosses it, as a Kuiper belt
   *  object's should. */
  private buildBelts(scene: THREE.Scene) {
    this.buildBelt(scene, {
      name: "ASTEROID BELT",
      inner: 2720000,
      outer: 4320000,
      thickness: 130000,
      count: 1100,
      dotCount: 2600,
      rockMin: 500,
      rockMax: 2100,
      tint: 0xffffff,
      dotColor: 0xcfc4ae,
      labelAngle: -0.7,
      spin: 0.004,
    });
    this.buildBelt(scene, {
      name: "KUIPER BELT",
      inner: 19600000,
      outer: 28600000,
      thickness: 1500000,
      count: 900,
      dotCount: 2600,
      rockMin: 700,
      rockMax: 2600,
      tint: 0xa8bfd4,
      dotColor: 0xafc6d8,
      labelAngle: 2.4,
      spin: 0.0012,
    });
  }

  /**
   * Build one belt into a slowly turning group of three parts:
   *
   * - The rocks: one instanced mesh of tumbling dodecahedra wearing
   *   the Generation Ship's granite (BELT_ROCK_TEXTURE — the dark
   *   mirror-tiled rock the landing surfaces wear would kaleidoscope
   *   on a tumbling rock, and the ship's plain granite is the better
   *   stone for it). Radii run into the low thousands of units —
   *   just under Ceres, the smallest world — so a rock is a thing
   *   you can fly up to, not the few-hundred-unit gravel that used
   *   to vanish against the band's millions-wide sprawl.
   * - The dotted band: soft points scattered through the same
   *   annulus. In flight they are small world-sized glints among
   *   the rocks; on the map updateMapMarkers switches them to a
   *   fixed pixel size, so the belt reads as scattered dots at any
   *   zoom — a dusting that marks the band without ever drawing a
   *   ring that could be mistaken for an orbit.
   * - The name: a constellation-style label sprite riding at a
   *   fixed spot on the band, shown and sized by updateMapMarkers
   *   on the map only.
   */
  private buildBelt(
    scene: THREE.Scene,
    opts: {
      name: string;
      inner: number;
      outer: number;
      thickness: number;
      count: number;
      dotCount: number;
      rockMin: number;
      rockMax: number;
      tint: number;
      dotColor: number;
      labelAngle: number;
      spin: number;
    },
  ) {
    const group = new THREE.Group();
    const mid = (opts.inner + opts.outer) / 2;

    const rockTex = loadPhotoTexture(BELT_ROCK_TEXTURE, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
    });
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ map: rockTex, color: opts.tint, roughness: 1 });
    const inst = new THREE.InstancedMesh(geo, mat, opts.count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    for (let i = 0; i < opts.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = opts.inner + Math.random() * (opts.outer - opts.inner);
      e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      q.setFromEuler(e);
      const sc = opts.rockMin + Math.random() * (opts.rockMax - opts.rockMin);
      // Slightly squashed, never a perfect ball of rock.
      s.set(sc, sc * (0.7 + Math.random() * 0.6), sc);
      m.compose(
        new THREE.Vector3(Math.cos(a) * r, (Math.random() - 0.5) * opts.thickness, Math.sin(a) * r),
        q,
        s,
      );
      inst.setMatrixAt(i, m);
    }
    inst.instanceMatrix.needsUpdate = true;
    // One mesh spanning millions of units: leave culling off rather
    // than trust a bounding sphere computed from unit geometry.
    inst.frustumCulled = false;
    group.add(inst);

    const dotPos = new Float32Array(opts.dotCount * 3);
    for (let i = 0; i < opts.dotCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = opts.inner + Math.random() * (opts.outer - opts.inner);
      dotPos[i * 3] = Math.cos(a) * r;
      dotPos[i * 3 + 1] = (Math.random() - 0.5) * opts.thickness;
      dotPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute("position", new THREE.BufferAttribute(dotPos, 3));
    const dotMat = new THREE.PointsMaterial({
      color: opts.dotColor,
      size: 700,
      map: discTexture("rgba(255,255,255,1)", "rgba(255,255,255,0.4)"),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const dots = new THREE.Points(dotGeo, dotMat);
    dots.frustumCulled = false;
    group.add(dots);
    this.beltDots.push(dotMat);

    const { sprite, aspect } = constellationLabelSprite(opts.name);
    sprite.position.set(
      Math.cos(opts.labelAngle) * mid,
      opts.thickness * 0.9,
      Math.sin(opts.labelAngle) * mid,
    );
    sprite.visible = false;
    group.add(sprite);
    this.beltLabels.push({ sprite, aspect });

    group.userData.spin = opts.spin;
    scene.add(group);
    this.beltGroups.push(group);
  }

  // ------------------------------------------------------------- simulation

  private placeBodies(dt: number) {
    // Every angle advances first, positions second: a barycentric
    // parent (Pluto) is placed from its moon's angle for THIS frame,
    // so the pair stays exactly opposite each other across their
    // shared centre of mass, with no frame of lag between them.
    for (const node of this.nodes.values()) {
      // Moons keep a stately pace (a floor of 480 s per orbit) — at
      // the wide moon-orbit radii their true periods would whip them
      // around far faster than reads well, a blur instead of a moon
      // you can fly alongside. The floor keeps the Moon travelling at
      // ~1,500 units/s. A second floor caps every moon's sweep at
      // ~6,000 units/s (period at least the circuit's circumference
      // over 6,000): it is what keeps the wide-orbit moons in the
      // same catchable band as the planets now that Saturn's family
      // rides at its real spacing — Titan on its 1,106,000-unit
      // circuit laps in ~1,160 s at the cap instead of sweeping at
      // ~14,500, and Iapetus on its 3,224,000-unit circuit in
      // ~3,380 s instead of ~32,600.
      const period = node.def.parent
        ? Math.max(
            periodSeconds(node.def.periodYears),
            480,
            (Math.PI * 2 * node.orbitR) / 6000,
          )
        : periodSeconds(node.def.periodYears);
      // A retrograde moon (Triton, the captured world) runs its
      // angle the other way — it circles its planet backwards,
      // as it does in life.
      node.angle +=
        ((dt * this.timeWarp * Math.PI * 2) / period) *
        (node.def.retrograde ? -1 : 1);
    }
    for (const node of this.nodes.values()) {
      // node.angle is the MEAN anomaly: it advances uniformly, and
      // heliocentricPoint turns it into the body's true place —
      // a circle in the plane for most worlds, Pluto's tilted
      // Kepler ellipse for Pluto (fast at perihelion, slow at
      // aphelion). A moon's local circle then rides on its parent's
      // real position, so Charon follows Pluto out of the plane.
      const local = new THREE.Vector3();
      if (node.parentNode) {
        local
          .set(
            Math.cos(node.angle) * node.orbitR,
            0,
            Math.sin(node.angle) * node.orbitR,
          )
          .add(node.parentNode.group.position);
      } else {
        const [x, y, z] = heliocentricPoint(node.def, node.orbitR, node.angle);
        local.set(x, y, z);
        // Barycentric wobble: a body with a wobbleMoon (Pluto, via
        // Charon) does not sit ON its heliocentric path — the pair's
        // shared centre of mass does. The body is displaced from
        // that centre by the moon's barycenterShare of the pair's
        // separation, on the opposite side from the moon, so Pluto
        // visibly circles the empty point between itself and Charon
        // while the centre rides Pluto's tilted Kepler ellipse.
        // Charon is then placed from Pluto's displaced position with
        // its usual local circle, so the pair's separation — and
        // Charon's period — are exactly what they always were; the
        // two bodies simply share the orbiting between them.
        const moon = node.wobbleMoon;
        if (moon) {
          const w = (moon.def.barycenterShare ?? 0) * moon.orbitR;
          local.x -= Math.cos(moon.angle) * w;
          local.z -= Math.sin(moon.angle) * w;
        }
      }
      // Track world velocity (a moon's includes its parent's motion) so
      // orbit capture can match speeds with whatever it circles.
      if (!node.prevInit) {
        node.prevPos.copy(local);
        node.prevInit = true;
      } else if (dt > 0) {
        // Velocity is the body's own (1×) speed, never the warped
        // displacement rate: at 20× warp the raw quotient is twenty
        // times the body's real sim speed, and anything that copies
        // node.vel (capture, warp-to, takeoff) would inherit that as
        // physics velocity. At warp 0 the body is frozen but its
        // intrinsic velocity is unchanged, so keep the last value.
        if (this.timeWarp > 0) {
          node.vel.copy(local).sub(node.prevPos).divideScalar(dt * this.timeWarp);
        }
        node.prevPos.copy(local);
      }
      // The same motion at REAL scale (km/s), for the velocity
      // readout only: take this frame's velocity relative to the
      // parent (the Sun, for a planet), keep its direction, set its
      // size to the body's real orbital speed, and ride it on the
      // parent's real velocity. Parents are placed before their
      // moons, so the parent's realVel is already this frame's.
      // The physics never reads this — it only changes what the
      // speedometer says.
      {
        const rel = new THREE.Vector3().copy(node.vel);
        if (node.parentNode) rel.sub(node.parentNode.vel);
        const len = rel.length();
        if (len > 1e-6) rel.multiplyScalar(node.def.realOrbitKms / len);
        else rel.set(0, 0, 0);
        node.realVel.copy(rel);
        if (node.parentNode) node.realVel.add(node.parentNode.realVel);
      }
      node.group.position.copy(local);
      // Spin: 0.05 rad/s (a ~126 s day). This was 0.15 — a ~42 s day,
      // near enough to the 40 s capture lap (ORBIT_PERIOD) that the
      // two nearly cancelled: the ground under a captured ship crept
      // at only ~0.4°/s, so an equatorial lap hovered over one region
      // for minutes (Africa to the Indian Ocean in ~2 minutes of
      // drift, a full circuit of the ground in ~15) and read as
      // floating in place. At 0.05 the lap outruns the spin by
      // ~6°/s: the ground sweeps a full circuit in about a minute
      // and every lap crosses new country, while the world still
      // turns visibly under free flight.
      node.mesh.rotation.y += dt * 0.05;
    }
    if (this.clouds) {
      // Clouds spin WITH the land: copy Earth's mesh rotation exactly,
      // then add the wind drift on top: 0.03 rad/s of drift relative
      // to the land (the rate picked Dec 6, kept unchanged when the
      // land's spin slowed to 0.05 — the drift IS the relative speed,
      // so a cloud bank still visibly crosses a continent in a couple
      // of minutes and a full drift revolution takes ~3.5 minutes of
      // watching). The old code turned the shell at a flat third of
      // the land's speed, so the continents slid underneath
      // nearly-still clouds.
      this.cloudDrift += dt * 0.03;
      const earthMesh = this.nodes.get("earth")?.mesh;
      this.clouds.rotation.y =
        (earthMesh ? earthMesh.rotation.y : this.clouds.rotation.y) +
        this.cloudDrift;
    }
    for (const g of this.beltGroups) {
      g.rotation.y += dt * this.timeWarp * (g.userData.spin as number);
    }
    this.sun.rotation.y += dt * 0.01;
  }

  bodyPosition(id: string): THREE.Vector3 | null {
    const node = this.nodes.get(id);
    return node ? node.group.position.clone() : null;
  }

  shipPosition(): THREE.Vector3 {
    return this.shipPos.clone();
  }

  /** Whether the shuttle has spawned yet (START EXPLORING or a
   *  pre-start WARP TO). The corner mini-map asks before drawing
   *  its ship mark and course line, matching the full map. */
  hasSpawned(): boolean {
    return this.spawned;
  }

  /** World-space velocity (units/s) — the mini-map's caret points
   *  along it, so the arrow shows the direction of travel. */
  shipVelocity(): THREE.Vector3 {
    return this.vel.clone();
  }

  getTargetDistance(): number | null {
    if (!this.target) return null;
    return this.shipPos.distanceTo(this.target.group.position);
  }

  /** Generation Ship attitude: accumulate yaw/pitch, rebuild the
   *  quaternion. The roll term is orbit capture's alone (stepCapture
   *  sets it; free flight eases it back to zero), so steering itself
   *  stays roll-free exactly as before. */
  private rotateShuttle(yawDelta: number, pitchDelta: number) {
    // Pitch is NOT clamped: past vertical the shuttle's up inverts, so
    // the yaw sign flips (cos(pitch) < 0) and a turn always reads the
    // same way to the pilot, at full strength.
    this.shipYaw += yawDelta * (Math.cos(this.shipPitch) >= 0 ? 1 : -1);
    this.shipPitch += pitchDelta;
    this.shipQuat.setFromEuler(new THREE.Euler(this.shipPitch, this.shipYaw, this.shipRoll, "YXZ"));
    // The model's nose is -Z; the flight frame's forward is +Z.
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    this.ship.quaternion.copy(this.shipQuat).multiply(flip);
  }

  private forward(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, 1).applyQuaternion(this.shipQuat);
  }

  private step(dt: number) {
    this.placeBodies(dt);
    this.updateMapMarkers();

    if (this.mode === "flight") this.stepFlight(dt);
    else if (this.mode === "landing" || this.mode === "takeoff") this.stepLanding(dt);
    else if (this.mode === "surface") this.stepSurface(dt);
    // In map mode a held orbit capture keeps flying the ship
    // around its world (holdOnly: no input can break it from the
    // map), so the orbit is exactly where it was left when the
    // map closes — the map never releases it.
    else if (this.mode === "map" && this.capture) this.stepCapture(dt, true);

    if (this.mode !== "map" && this.mode !== "surface") this.updateProximity();
    this.updateTargetInfo();
    this.updateOrbitInfo();
    this.updateVelocityInfo();

    // Sound follows the mode: burn + flight hum while aboard (the map
    // is aboard too, just with no burn), muffled hum while on foot.
    if (this.mode === "surface") this.audio.update(0, "surface");
    else this.audio.update(this.mode === "map" ? 0 : this.soundThrust, "flight");
  }

  /** Swept segment-vs-sphere push-out against every body and the Sun:
   *  the ship slides around surfaces instead of passing through them.
   *  Forgiving by design — no damage, no bounce; only the inward
   *  radial velocity (relative to the body) is removed, so tangential
   *  flight along a limb keeps its speed. The segment test catches a
   *  fast ship whose frame step jumps clean across a small world, and
   *  a capture burn-in whose intercept line crosses the body. */
  private resolveCollisions(prev: THREE.Vector3) {
    const seg = this.shipPos.clone().sub(prev);
    const segLenSq = seg.lengthSq();
    const test = (center: THREE.Vector3, radius: number, bodyVel: THREE.Vector3) => {
      const floor = radius + 2;
      const rel = prev.clone().sub(center);
      let t = 0;
      if (segLenSq > 1e-9) {
        t = THREE.MathUtils.clamp(-rel.dot(seg) / segLenSq, 0, 1);
      }
      const closest = prev.clone().addScaledVector(seg, t);
      const off = closest.clone().sub(center);
      const dist = off.length();
      if (dist >= floor) return;
      // Push out along the closest-approach normal; if the segment
      // passes through the centre, fall back to the current offset,
      // then to straight up.
      let normal = off;
      if (dist < 1e-6) {
        normal = this.shipPos.clone().sub(center);
        if (normal.lengthSq() < 1e-6) normal.set(0, 1, 0);
      }
      normal.normalize();
      this.shipPos.copy(center).addScaledVector(normal, floor);
      const relVel = this.vel.clone().sub(bodyVel);
      const inward = relVel.dot(normal);
      if (inward < 0) this.vel.addScaledVector(normal, -inward);
    };
    test(ZERO_VEL, SUN_R, ZERO_VEL);
    for (const node of this.nodes.values()) {
      test(node.group.position, displayRadius(node.def), node.vel);
    }
    this.ship.position.copy(this.shipPos);
  }

  /** NaN/infinity guard: if physics ever produces a non-finite ship
   *  state, recover beside Earth instead of vanishing forever. */
  private guardShipState() {
    const ok =
      Number.isFinite(this.shipPos.x) && Number.isFinite(this.shipPos.y) &&
      Number.isFinite(this.shipPos.z) && Number.isFinite(this.vel.x) &&
      Number.isFinite(this.vel.y) && Number.isFinite(this.vel.z);
    if (ok) return;
    const earth = this.nodes.get("earth");
    if (earth) {
      this.shipPos.copy(earth.group.position).add(new THREE.Vector3(34000, 12000, 37000));
      this.vel.copy(earth.vel);
    } else {
      this.shipPos.set(0, 4, 80);
      this.vel.set(0, 0, 0);
    }
    this.capture = null;
    this.ship.position.copy(this.shipPos);
  }

  private stepFlight(dt: number) {
    // Orbit capture flies the ship; manual input inside stepCapture
    // breaks it and hands control back.
    if (this.capture && this.stepCapture(dt)) return;
    let yawIn = 0;
    let pitchIn = 0;
    let thrust = 0;
    const k = this.keys;
    // Keys: A/D + arrows steer, W/S thrust & retro (Generation Ship).
    if (k.has("a") || k.has("arrowleft")) yawIn += 1;
    if (k.has("d") || k.has("arrowright")) yawIn -= 1;
    if (k.has("arrowup")) pitchIn -= 1;
    if (k.has("arrowdown")) pitchIn += 1;
    // Left floating stick: X yaws, Y (up) thrusts.
    yawIn -= this.stickL.x;
    thrust += -this.stickL.y;
    if (this.lookSteer === "steer") {
      // Drag steering: pixels since last frame convert at
      // STEER_DRAG_PER_PX — drag speed maps to turn rate.
      yawIn -= THREE.MathUtils.clamp(this.steerDragYaw * STEER_DRAG_PER_PX, -1, 1);
      pitchIn += THREE.MathUtils.clamp(this.steerDragPitch * STEER_DRAG_PER_PX, -1, 1);
      // Right floating stick: X yaws, Y pitches (push up = nose up).
      yawIn -= this.stickR.x;
      pitchIn += this.stickR.y;
    }
    this.steerDragYaw = 0;
    this.steerDragPitch = 0;
    if (k.has("w")) thrust += 1;
    if (k.has("s")) thrust -= 1;
    yawIn = THREE.MathUtils.clamp(yawIn, -1, 1);
    pitchIn = THREE.MathUtils.clamp(pitchIn, -1, 1);
    thrust = THREE.MathUtils.clamp(thrust, -1, 1);

    // Orbit capture's roll belongs to the capture: back in free
    // flight it eases away over about half a second, so leaving an
    // inclined orbit levels the view gently instead of snapping it
    // flat the frame control returns.
    if (this.shipRoll !== 0) {
      this.shipRoll *= Math.exp(-2.2 * dt);
      if (Math.abs(this.shipRoll) < 0.002) this.shipRoll = 0;
    }

    this.rotateShuttle(yawIn * SHUTTLE_YAW_RATE * dt, pitchIn * SHUTTLE_PITCH_RATE * dt);
    const fwd = this.forward();
    this.vel.addScaledVector(fwd, thrust * SHUTTLE_THRUST * dt);
    // No ambient drag: coasting keeps your velocity. The ANCHOR kills it.
    if (this.brakeHeld || k.has(" ") || k.has("b")) {
      this.vel.multiplyScalar(Math.max(0, 1 - BRAKE_RATE * dt));
    }
    const prevPos = this.shipPos.clone();
    this.shipPos.addScaledVector(this.vel, dt);
    this.resolveCollisions(prevPos);
    this.guardShipState();
    if (this.shipPos.length() > WORLD_LIMIT) {
      this.shipPos.setLength(WORLD_LIMIT);
      this.vel.multiplyScalar(0.4);
    }
    this.ship.position.copy(this.shipPos);

    // Thruster visuals, Generation Ship style.
    this.flame.visible = thrust > 0.05;
    this.soundThrust = thrust;
    if (this.flame.visible) this.animateFlame(dt);
    this.retroL.visible = this.retroR.visible = thrust < -0.05;
    this.sideR.visible = yawIn > 0.05; // left turn fires the right pod
    this.sideL.visible = yawIn < -0.05;

    this.updateChaseCamera(fwd);
  }

  /**
   * One frame of the plasma burn's life. The flame is three layered
   * cones (halo, flame, white-hot core — shipModel) wearing a
   * streaked texture; here the whole flame flickers in length and
   * width (a fast sine shiver under per-frame randomness), each
   * layer's brightness breathes around its base opacity, and each
   * layer's texture offset scrolls so the streaks stream away from
   * the nozzle — the core fastest, the halo slowest, so the plume
   * churns instead of sliding as one sheet. Called every frame the
   * flame is lit: main thrust, takeoff, and the capture burn.
   */
  private animateFlame(dt: number) {
    const t = performance.now() / 1000;
    const len =
      0.92 + Math.sin(t * 43) * 0.07 + Math.sin(t * 17.3) * 0.05 + Math.random() * 0.22;
    const wid = 0.95 + Math.sin(t * 31) * 0.04 + Math.random() * 0.09;
    this.flame.scale.set(wid, len, wid);
    let layer = 0;
    this.flame.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mat = o.material as THREE.MeshBasicMaterial;
      if (mat.map) {
        // Stream speed per layer: outer flame 2.4/s, halo 1.2/s,
        // core 3.6/s (traversal order is flame, halo, core).
        const speed = layer === 0 ? 2.4 : layer === 1 ? 1.2 : 3.6;
        mat.map.offset.y -= dt * speed;
        mat.map.offset.x = Math.sin(t * 9 + layer * 2.1) * 0.012;
      }
      const base = (mat.userData.baseOpacity as number | undefined) ?? mat.opacity;
      mat.opacity = base * (0.86 + Math.sin(t * 37 + layer * 1.7) * 0.08 + Math.random() * 0.12);
      layer++;
    });
  }

  private updateChaseCamera(fwd: THREE.Vector3) {
    // Rigid chase camera, Generation Ship pattern (its Dec 4 fix):
    // the camera is pinned to the SHIP, never the velocity, and
    // NOTHING about it is smoothed. The offset direction (behind +
    // above the nose, swung by any LOOK offsets) is recomputed from
    // the shuttle's current attitude every frame and the camera is
    // placed exactly on it. This build used to smooth the offset
    // direction with a 10/s lerp, and that was the drag bug: the
    // smoothed forward chased the true one a beat behind, so at
    // speed the view hung back along the direction of travel, and
    // dragging in LOOK mode to swing the camera around — all the
    // way behind the ship — dragged the smoothed vector through the
    // near-zero midpoint between opposite directions, where it
    // whipped and wallowed instead of following the drag. With no
    // lag anywhere, the camera answers a drag exactly, the same at
    // full burn as at a standstill, and steering (which never
    // touches the LOOK offsets in STEER mode) can't fight it.
    const upS = new THREE.Vector3(0, 1, 0).applyQuaternion(this.shipQuat);
    const camFwd = fwd.clone().applyAxisAngle(upS, this.camYaw);
    const camRight = new THREE.Vector3().crossVectors(upS, camFwd).normalize();
    camFwd.applyAxisAngle(camRight, -this.camPitch);
    const camUp = upS.clone().applyAxisAngle(camRight, -this.camPitch);
    if (this.viewMode === "first") {
      // First person: sit in the cockpit. The camera rides at the
      // canopy — up on the spine, a step behind the nose point
      // (canopy local spot (0, 0.30, -0.75) in shipModel) — looking
      // along the same camFwd the chase camera uses, so LOOK drags
      // still swing the view exactly as they do outside. The ship
      // itself hides: from inside, its own hull would fill the
      // frame and clip through the near plane; the cockpit frame
      // the HUD draws (App) sells the seat instead. Visibility is
      // restored by the third-person branch below and by the
      // landing / surface / map paths, which all show the ship.
      this.ship.visible = false;
      const cockpit = new THREE.Vector3(0, 0.32, -0.85).applyQuaternion(
        this.ship.quaternion,
      );
      this.camPos.copy(this.shipPos).add(cockpit);
      this.flightCam.position.copy(this.camPos);
      this.flightCam.up.copy(camUp);
      this.flightCam.lookAt(
        this.camPos.clone().add(camFwd),
      );
      return;
    }
    this.ship.visible = this.spawned;
    this.camPos
      .copy(this.shipPos)
      .addScaledVector(camFwd, -CAM_BACK)
      .addScaledVector(camUp, CAM_UP);
    this.flightCam.position.copy(this.camPos);
    this.flightCam.up.copy(camUp);
    this.flightCam.lookAt(this.shipPos);
  }

  private stepLanding(dt: number) {
    // Landing / takeoff are watched from outside, cockpit or not.
    this.ship.visible = true;
    const duration = this.mode === "landing" ? 3.2 : 2.6;
    this.landAnim += dt / duration;
    const t = Math.min(1, this.landAnim);
    const eased = t * t * (3 - 2 * t);
    const body = this.landedBody;
    if (body) {
      // Body-relative endpoints, re-anchored to the live centre: the
      // ship stays glued to the moving world through the whole
      // descent/ascent instead of aiming at where it used to be.
      const center = body.group.position;
      const rel = this.landFrom.clone().lerp(this.landTo, eased);
      this.shipPos.copy(center).add(rel);
      // Velocity = the body's own + the eased path's derivative, so
      // at touchdown/liftoff-complete the ship is travelling WITH
      // the world — takeoff used to zero the velocity and leave the
      // ship at Sun-rest while the planet receded.
      const dEased = (6 * t * (1 - t)) / duration;
      this.vel
        .copy(body.vel)
        .addScaledVector(this.landTo.clone().sub(this.landFrom), dEased);
    }
    this.ship.position.copy(this.shipPos);
    this.guardShipState();
    this.flame.visible = this.mode === "takeoff";
    if (this.flame.visible) this.animateFlame(dt);
    this.soundThrust = this.mode === "takeoff" ? 1 : 0;
    if (body) {
      const center = body.group.position;
      const out = this.landOut;
      const camAt = this.shipPos.clone().addScaledVector(out, 7).add(new THREE.Vector3(3.5, 2, 0));
      // Rigid here too (same rule as the chase camera): the framing
      // point is derived from the ship's current position, and the
      // ship's own path is already eased, so copying it outright
      // still moves smoothly — lerping toward it only trailed the
      // camera behind the rising ship on takeoff.
      this.camPos.copy(camAt);
      this.flightCam.position.copy(this.camPos);
      this.flightCam.up.copy(out);
      const horizon = center.clone().add(out.clone().multiplyScalar(displayRadius(body.def) + 60));
      this.flightCam.lookAt(horizon.x, this.shipPos.y + 1, horizon.z);
    }
    if (t >= 1) {
      if (this.mode === "landing" && this.landedBody) {
        this.enterSurface(this.landedBody);
      } else {
        this.mode = "flight";
        // Departure velocity: the body's own, plus a gentle push
        // away from the surface so the ship clears the world it
        // just left instead of hovering at matched speed in its path.
        if (body) {
          this.vel.copy(body.vel).addScaledVector(this.landOut, 600);
        }
        this.landedBody = null;
        this.flame.visible = false;
        // No camera hand-off work: the rigid chase camera re-derives
        // itself from the nose on the very next flight frame.
      }
    }
  }

  private enterSurface(body: BodyNode) {
    // The parked shuttle stands beside the landing site — visible
    // even if the flight view was first-person.
    this.ship.visible = true;
    this.surface?.dispose();
    this.surface = new SurfaceWorld(body.def, this.landOut, {
      onDiscoveryFound: (index) => {
        if (this.surface) {
          this.events.onDiscoveryFound(body.def, index, this.surface.foundCount);
        }
      },
    }, {
      lite: this.liteMode,
      // Already logged by landing: discoveries stay found, no re-arm.
      alreadyFound: this.loggedLanded.has(body.def.id),
    });
    this.surface.setAspect(this.flightCam.aspect);
    this.mode = "surface";
    this.events.onEnterSurface(body.def, this.surface.foundCount);
  }

  private stepSurface(dt: number) {
    // Keep the parked ship glued to its landing spot as the planet
    // orbits, so takeoff starts where the player left it.
    const body = this.landedBody;
    if (body) {
      const r = displayRadius(body.def);
      this.shipPos.copy(body.group.position).addScaledVector(this.landOut, r + 0.4);
      this.ship.position.copy(this.shipPos);
      const upM = new THREE.Matrix4().lookAt(
        new THREE.Vector3(0, 0, 0),
        this.landOut.clone().negate(),
        new THREE.Vector3(0, 1, 0),
      );
      this.ship.quaternion.setFromRotationMatrix(upM);
    }
    if (!this.surface) return;
    let moveFwd = 0;
    let moveRight = 0;
    const k = this.keys;
    if (k.has("w")) moveFwd += 1;
    if (k.has("s")) moveFwd -= 1;
    if (k.has("a")) moveRight -= 1;
    if (k.has("d")) moveRight += 1;
    moveFwd += -this.stickL.y;
    moveRight += this.stickL.x;
    // Arrow keys turn / look, planet-game style.
    let stickLookX = this.stickR.x;
    let stickLookY = this.stickR.y;
    if (k.has("arrowleft")) stickLookX -= 0.6;
    if (k.has("arrowright")) stickLookX += 0.6;
    if (k.has("arrowup")) stickLookY -= 0.6;
    if (k.has("arrowdown")) stickLookY += 0.6;
    const jump = this.jumpHeld || this.jumpLatch || k.has(" ");
    this.jumpLatch = false;
    const ctl: SurfaceControl = {
      moveFwd,
      moveRight,
      lookDX: this.lookDragYaw,
      lookDY: this.lookDragPitch,
      lookStickX: stickLookX,
      lookStickY: stickLookY,
      sprint: this.sprintHeld || k.has("shift"),
      jump,
    };
    this.lookDragYaw = 0;
    this.lookDragPitch = 0;
    this.surface.frame(dt, ctl);
  }

  private updateProximity() {
    let best: BodyNode | null = null;
    let bestDist = Infinity;
    for (const node of this.nodes.values()) {
      const d = this.shipPos.distanceTo(node.group.position) - displayRadius(node.def);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    const inRange =
      best && bestDist < displayRadius(best.def) * (best.def.landable ? LANDABLE_APPROACH : SCAN_APPROACH)
        ? best
        : null;
    const id = inRange?.def.id ?? null;
    if (id !== this.lastProxId) {
      this.lastProxId = id;
      this.nearBody = inRange;
      this.events.onProximity(
        inRange ? { body: inRange.def, distance: Math.max(0, bestDist) } : null,
      );
    } else {
      this.nearBody = inRange;
    }
  }

  private updateTargetInfo() {
    if (!this.target) return;
    this.events.onTarget(this.target.def, this.shipPos.distanceTo(this.target.group.position));
  }

  // ------------------------------------------------------- orbit capture

  /**
   * The body orbit capture can take right now: the body whose SURFACE
   * you are closest to, among those in capture range. The locked
   * target deliberately does NOT get priority — the Moon orbits well
   * inside Earth's generous capture range, so target-first picking
   * hijacked every Moon approach into an Earth capture. Nearest by
   * surface distance is also what "orbit the world in front of me"
   * means when a planet and its moon are both in range. Range is
   * generous — capture exists so you don't have to thread a needle at
   * full speed just to stay with a moving world.
   */
  private captureCandidate(): BodyNode | null {
    let best: BodyNode | null = null;
    let bestSurf = Infinity;
    for (const node of this.nodes.values()) {
      const r = displayRadius(node.def);
      const d = this.shipPos.distanceTo(node.group.position);
      if (d < captureRange(r) && d - r < bestSurf) {
        bestSurf = d - r;
        best = node;
      }
    }
    return best;
  }

  private updateOrbitInfo() {
    const captured = this.capture?.node.def ?? null;
    const available =
      !this.capture && this.mode === "flight"
        ? (this.captureCandidate()?.def ?? null)
        : null;
    const key = `${captured?.id ?? ""}|${available?.id ?? ""}`;
    if (key !== this.lastOrbitKey) {
      this.lastOrbitKey = key;
      this.events.onOrbitInfo({ available, captured });
    }
  }

  /**
   * The flight velocity readout, Generation Ship style: the shuttle's
   * speed as one plain number, always on while flying, so the pilot
   * can SEE whether they're moving — and whether they need the
   * anchor — instead of guessing from the starfield. There is no drag
   * in space, so a coasting shuttle keeps every bit of this speed
   * until the anchor kills it; the readout is what makes that visible.
   * Anchoring reads the same inputs the anchor itself does (button,
   * Space, B), so the HUD state can never disagree with the physics.
   *
   * The numbers are DISPLAY-ONLY real scale (the player's ask,
   * Dec 6): the sim compresses every world's speed into a
   * 5,000–7,700 units/s band the drive can match, which made the
   * old readout (units/s ÷ 1000) call Earth ~7 km/s when the real
   * Earth flies at 29.8. So the readout re-expresses the shuttle's
   * velocity through the frame of the world it is moving with —
   * the body whose sim velocity sits closest to the shuttle's:
   * that world's real velocity (realVel, tracked in placeBodies)
   * plus the shuttle's motion relative to it, rescaled by the same
   * real/sim ratio as the world's own circling. The result is the
   * shuttle's true heliocentric velocity, and its length is the
   * SUN number: riding with Earth reads ≈ 29.8 km/s, with Mercury
   * ≈ 47.4, with Neptune ≈ 5.4; a shuttle at rest against the Sun
   * reads exactly 0.
   *
   * The HEADLINE number is the Sun number — except while an orbit
   * is held (the player's ask, Dec 7). Circling a world, the Sun
   * number swings widely as the world's own motion takes turns
   * adding to and subtracting from the shuttle's, which reads as
   * the gauge misbehaving; what a pilot in orbit actually flies is
   * their speed around the world beneath them, so while captured
   * the headline shows the speed relative to the captured body —
   * one steady number for the whole orbit — and the Sun number
   * rides beside it on the same line, labelled. Nothing about the
   * flight itself changes — same drift, same speeds, only the
   * numbers on the glass are honest about the real system.
   *
   * The captured number is measured from the actual circle being
   * flown (the player's fix, Dec 7). The first version rescaled
   * the shuttle's circling motion by the captured world's OWN
   * real/sim ratio — Io's speed around Jupiter — which yardstick
   * belongs to a different orbit entirely and read ~11× too fast
   * (15.0 km/s around Io, where a real orbit that close flies at
   * ≈ 1.3). Now the circle itself sets the number: the capture
   * radius, expressed in the world's real kilometres (the same
   * share of its real radius as the sim circle is of its drawn
   * radius), gives the real circular-orbit speed for that world,
   * √(μ/r) from its real gravitational parameter — ≈ 1.3 km/s at
   * Io's capture altitude, ≈ 5.7 skimming Earth. The shuttle's
   * sim circling vector is rescaled onto that speed, so the
   * headline is the true circling speed and holds steady for the
   * whole orbit. The Sun number beside it, while captured, is
   * likewise one steady number (the player's ask, Dec 7): the
   * orbited body's orbital speed around the Sun — its own
   * realOrbitKms for a planet, its parent planet's for a moon —
   * with none of the shuttle's circling added in, so it cannot
   * vary as the shuttle circles or briefly flies against the
   * orbit direction. For the tiniest asteroids the true circling
   * speed is centimetres per second and honestly reads 0.0 at
   * this scale.
   */
  private updateVelocityInfo() {
    if (this.mode !== "flight") return;
    const anchoring = this.brakeHeld || this.keys.has(" ") || this.keys.has("b");
    const captured = this.capture?.node ?? null;
    let sunKms: number;
    let speedKms: number;
    if (captured && this.capture) {
      // The real radius of the circle being flown: the capture
      // radius as a share of the world's drawn radius, applied to
      // its real radius — then Kepler's circular speed at that
      // radius under the world's real gravity.
      const cap = this.capture;
      const rRealKm =
        (cap.orbitR / displayRadius(captured.def)) *
        captured.def.radiusEarth *
        EARTH_RADIUS_KM;
      const realCircKms = Math.sqrt(captured.def.muKm3s2 / rRealKm);
      // The sim circle's own speed (radius × angular rate), so the
      // shuttle's sim circling vector can be rescaled onto the real
      // circling speed while keeping its true direction.
      const simCirc = cap.orbitR * ((Math.PI * 2) / ORBIT_PERIOD);
      const relReal = new THREE.Vector3()
        .copy(this.vel)
        .sub(captured.vel)
        .multiplyScalar(simCirc > 1e-9 ? realCircKms / simCirc : 0);
      speedKms = relReal.length();
      // REL. TO THE SUN, while captured, is one steady number
      // (the player's ask, Dec 7): the speed the orbited body's
      // whole system travels around the Sun — for a planet, its
      // own real orbital speed (Earth 29.8, Mercury 47.4, Neptune
      // 5.4); for a moon, its parent planet's (Io rides Jupiter's
      // 13.1). The shuttle's own circling around the body must
      // NOT leak into it: adding the circling vector made the
      // number breathe up and down every time the shuttle swung
      // to the far side of its circle or flew briefly against
      // the orbit direction, which is exactly the variation the
      // player called out. `realOrbitKms` is a constant of the
      // body's data, so this cannot move while the capture holds.
      sunKms = captured.parentNode
        ? captured.parentNode.def.realOrbitKms
        : captured.def.realOrbitKms;
    } else {
      let ref: BodyNode | null = null;
      let refDiff = Infinity;
      for (const node of this.nodes.values()) {
        const d = this.vel.distanceToSquared(node.vel);
        if (d < refDiff) {
          refDiff = d;
          ref = node;
        }
      }
      if (ref) {
        // The reference world's real heliocentric velocity plus the
        // shuttle's rescaled motion relative to it: the shuttle's own
        // heliocentric velocity, whose length is its speed relative
        // to the Sun.
        const parentVel = ref.parentNode ? ref.parentNode.vel : ZERO_VEL;
        const simOrbit = ref.vel.distanceTo(parentVel) / 1000;
        const ratio = simOrbit > 1e-9 ? ref.def.realOrbitKms / simOrbit : 1;
        const disp = new THREE.Vector3()
          .copy(this.vel)
          .sub(ref.vel)
          .multiplyScalar(ratio / 1000)
          .add(ref.realVel);
        sunKms = disp.length();
      } else {
        sunKms = this.vel.length() / 1000;
      }
      speedKms = sunKms;
    }
    const key = `${anchoring ? "A" : "-"}|${captured ? captured.def.id : ""}|${Math.round(speedKms * 20)}|${Math.round(sunKms * 20)}`;
    if (key === this.lastVelKey) return;
    const now = performance.now();
    if (now - this.lastVelSentAt < 100) return;
    this.lastVelKey = key;
    this.lastVelSentAt = now;
    this.events.onVelocity({ speedKms, sunKms, anchoring });
  }

  /**
   * Settle into a matched-velocity orbit. With no argument it takes
   * the nearest world in range; with a body id (the approach card's
   * ORBIT button) it captures exactly that body, provided it's in
   * capture range — so the world named on the card is the world you
   * orbit, even with its parent planet nearby.
   *
   * `tilt` is the orbit plane the player picked in the tilt chooser:
   * the circle is built around an axis derived from it (see below),
   * so flat / tilted / polar are reachable on purpose instead of
   * depending on the angle of approach. With tilt "approach" — or
   * with no tilt given (the O key, unchanged) — the plane comes
   * from the approach trajectory instead, as it always did before
   * the chooser existed: the chooser's APPROACH TRAJECTORY option
   * and the O key are the same capture.
   */
  engageOrbit(bodyId?: string, tilt?: OrbitTilt) {
    if (this.mode !== "flight") return;
    if (this.capture) {
      if (bodyId && this.capture.node.def.id === bodyId) return;
      this.releaseOrbit();
    }
    let cand: BodyNode | null = null;
    if (bodyId) {
      const node = this.nodes.get(bodyId) ?? null;
      if (
        node &&
        this.shipPos.distanceTo(node.group.position) <
          captureRange(displayRadius(node.def))
      ) {
        cand = node;
      }
    } else {
      cand = this.captureCandidate();
    }
    if (!cand) return;
    const center = cand.group.position;
    const radial = this.shipPos.clone().sub(center);
    if (radial.lengthSq() < 0.01) radial.set(0, 0, 1);
    radial.normalize();
    // The orbit plane, and the slot on its circle the capture
    // starts from: `entry`, a unit direction from the centre. The
    // circle travels from the slot along `tangent`, and `axis`
    // (entry × tangent) is the plane's normal.
    //
    // A tilt the player PICKED is a promise about the plane itself,
    // so a picked plane is built from the body's spin axis (+Y —
    // the axis every construction here uses), never from wherever
    // the ship happens to be sitting:
    //   flat:   the equatorial plane itself (normal +Y) — a true
    //           equatorial circle from ANY approach.
    //   polar:  the meridian plane through the ship's own
    //           longitude — it contains the spin axis, so the
    //           circle runs straight over both poles: down one
    //           meridian and up the opposite one.
    //   tilted: the normal leans 45° from +Y toward that meridian
    //           plane's normal — a true 45° inclination.
    // The slot is the point of the picked circle nearest the ship
    // (the ship's direction projected into the plane), so the
    // burn-in below closes only the plane change, never a swing
    // around to the far side of the world. This matters most
    // right after a release from a POLAR orbit: the ship is still
    // up on the polar circle, and the old construction — the
    // flattest circle THROUGH the ship's position — answered a
    // FLAT pick there with a circle inclined by the ship's whole
    // latitude, and from over the pole with another polar circle
    // outright: picking equatorial just put you back in a
    // polar-style orbit. From an equatorial approach the picked
    // planes below reduce to exactly the circles the old
    // construction flew, so nothing changes there.
    //
    // With tilt "approach" picked in the chooser — or with NO
    // tilt picked at all (the O key, unchanged) — the plane
    // comes from the approach trajectory, as it always did
    // before the chooser existed: the flattest circle through
    // the ship's position, built from MERIDIAN (the spin axis
    // +Y projected perpendicular to radial — "north" along the
    // surface from where the ship sits) and PROGRADE
    // (+Y × radial, the flat circling direction).
    const UP = new THREE.Vector3(0, 1, 0);
    let axis: THREE.Vector3;
    let tangent: THREE.Vector3;
    let entry = radial;
    if (tilt && tilt !== "approach") {
      // The ship's longitude direction — its bearing around the
      // spin axis — anchors every picked plane. Over a pole there
      // is no longitude of its own; borrow the travel direction's
      // bearing, then world +X as the last resort.
      let azimuth = radial.clone().addScaledVector(UP, -radial.y);
      if (azimuth.lengthSq() < 1e-6) {
        const relVel = this.vel.clone().sub(cand.vel);
        azimuth = relVel.addScaledVector(UP, -relVel.y);
      }
      if (azimuth.lengthSq() < 1e-6) azimuth.set(1, 0, 0);
      azimuth.normalize();
      // The meridian plane through the ship's longitude has this
      // horizontal normal; it is also the direction flat's normal
      // leans toward for the tilted plane.
      const meridianNormal = new THREE.Vector3()
        .crossVectors(azimuth, UP)
        .normalize();
      if (tilt === "flat") {
        axis = UP.clone();
      } else if (tilt === "polar") {
        axis = meridianNormal.clone();
      } else {
        axis = UP.clone()
          .multiplyScalar(Math.SQRT1_2)
          .addScaledVector(meridianNormal, Math.SQRT1_2)
          .normalize();
      }
      // The slot: the ship's direction projected into the picked
      // plane and normalised back onto the circle. For polar the
      // ship's direction already lies in its own meridian plane,
      // so the slot is the ship's direction itself, as before.
      entry = radial.clone().addScaledVector(axis, -radial.dot(axis));
      if (entry.lengthSq() < 1e-6) {
        // The ship sits on the picked plane's axis itself (over
        // the pole, picking flat): enter at its own longitude.
        entry = azimuth.clone();
      }
      entry.normalize();
      tangent = new THREE.Vector3().crossVectors(axis, entry).normalize();
    } else {
      const meridian = UP.clone().addScaledVector(radial, -radial.y);
      const prograde = new THREE.Vector3().crossVectors(UP, radial);
      if (meridian.lengthSq() < 0.01) {
        // The ship sits on the spin axis itself: meridian and
        // prograde both collapse, and every great circle through
        // here is a meridian circle anyway. Take a fixed travel
        // direction; the approach has nothing left to lean on.
        tangent = new THREE.Vector3(1, 0, 0);
        axis = new THREE.Vector3().crossVectors(radial, tangent).normalize();
      } else {
        meridian.normalize();
        prograde.normalize();
        axis = meridian.clone();
        tangent = prograde.clone();
      }
    }
    const r = displayRadius(cand.def);
    // Inside landing / scan range, clear of the surface — and, for
    // Saturn, clear of the rings, which reach out to 2.4 radii.
    const orbitR = cand.def.id === "saturn" ? r * 2.55 + 6 : r * 1.9 + 1.5;
    const orbitPos = center.clone().addScaledVector(entry, orbitR);
    const residual = this.shipPos.clone().sub(orbitPos);
    // The burn-in: capture is a burn, not a teleport. How long the
    // intercept takes scales with how far off the orbit slot you
    // were when you engaged — roughly a second per 8,000 units to
    // close, floored at 1.5 s so even a close capture is a burn you
    // can feel, and capped at 8 s so it never drags toward the full
    // 65 s orbit. The rate below shrinks the offset to
    // ~2% over that span (ln 50 ≈ 3.91 of exponential decay).
    const burnSecs = THREE.MathUtils.clamp(residual.length() / 8000, 1.5, 8);
    this.capture = {
      node: cand,
      radial: entry,
      tangent,
      axis,
      angle: 0,
      orbitR,
      residual,
      settleRate: Math.log(50) / burnSecs,
      attFrom: this.shipQuat.clone(),
      attBlend: 0,
    };
    // Captured: drop into LOOK mode automatically. In STEER mode a
    // drag is a steering input, and steering is exactly what breaks
    // the capture — so looking around to admire the world you just
    // caught would throw you out of its orbit. In LOOK the same drag
    // only moves the camera, and the capture holds — in the cockpit
    // too, where the toggle is always on hand to switch back.
    if (this.lookSteer !== "look") {
      this.lookSteer = "look";
      this.events.onLookSteerChange("look");
    }
  }

  /** Break orbit capture, keeping the matched velocity. */
  releaseOrbit() {
    if (!this.capture) return;
    this.capture = null;
    this.flame.visible = false;
  }

  /**
   * Fly one frame of orbit capture. Returns false when manual input
   * broke the capture this frame, so normal flight resumes at once.
   * With holdOnly (the map is open) the frame still flies the ship
   * around its world but no input can break the capture.
   */
  private stepCapture(dt: number, holdOnly = false): boolean {
    const cap = this.capture;
    if (!cap) return false;
    const k = this.keys;
    const manual =
      k.has("w") || k.has("s") || k.has(" ") || k.has("b") || this.brakeHeld ||
      Math.abs(this.stickL.x) > 0.3 || Math.abs(this.stickL.y) > 0.3 ||
      Math.abs(this.stickR.x) > 0.3 || Math.abs(this.stickR.y) > 0.3 ||
      (this.lookSteer === "steer" &&
        (Math.abs(this.steerDragYaw) > 4 || Math.abs(this.steerDragPitch) > 4));
    if (manual && !holdOnly) {
      this.releaseOrbit();
      return false;
    }
    const omega = (Math.PI * 2) / ORBIT_PERIOD;
    cap.angle += omega * dt;
    const dir = cap.radial
      .clone()
      .multiplyScalar(Math.cos(cap.angle))
      .addScaledVector(cap.tangent, Math.sin(cap.angle));
    const center = cap.node.group.position;
    // The intercept burn: whatever offset you captured from decays
    // away while the orbit point itself rides along with the moving
    // body, at the rate engageOrbit set from the capture distance —
    // a real burn-in from far off, a quick settle from close in.
    cap.residual.multiplyScalar(Math.exp(-cap.settleRate * dt));
    if (cap.residual.lengthSq() < 0.002) cap.residual.set(0, 0, 0);
    const prevPos = this.shipPos.clone();
    this.shipPos.copy(center).addScaledVector(dir, cap.orbitR).add(cap.residual);
    // Velocity = the body's own + the orbital swing, so releasing the
    // capture leaves you travelling alongside the world, not behind it.
    const swing = new THREE.Vector3()
      .crossVectors(cap.axis, dir)
      .multiplyScalar(cap.orbitR * omega);
    this.vel.copy(cap.node.vel).add(swing);
    // The burn-in intercept must not cut through the body (or a
    // neighbour): slide around the surface while the residual decays.
    this.resolveCollisions(prevPos);
    this.guardShipState();
    this.ship.position.copy(this.shipPos);
    // Nose on the world: you circle facing what you're about to land on.
    const to = center.clone().sub(this.shipPos);
    if (to.lengthSq() > 0.001) {
      const nose = to.normalize();
      const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
      // The frame the lap is flown in: nose on the centre, UP ALONG
      // THE ORBIT AXIS. The position path was always a true great
      // circle, but the attitude used to be rebuilt roll-free —
      // yaw/pitch only — which keeps the ship's up leaning toward
      // world +Y all the way around. With the nose glued to the
      // centre and up pinned like that, the pole hangs near the top
      // of the frame for the whole lap and the planet reads as
      // nodding up and down beneath a viewpoint that barely travels:
      // an inclined lap looked like wandering between the poles on
      // the same side instead of going up and over and down the
      // other side. The orbit axis is ONE fixed direction for the
      // entire lap, so an up locked to it never rolls or flips —
      // the ship just stays at the angle it's going, and the world
      // sweeps through the view exactly as the circle carries it:
      // a pole crosses the frame and goes behind you, the far side
      // swings in, and the lap reads as the journey it is. For a
      // flat orbit the axis is ~world +Y, so nothing changes there.
      // The frame is slerped in from the attitude at capture over
      // the intercept burn, the same span the position settles over,
      // so entering orbit rolls the view onto the frame gently.
      const xAxis = new THREE.Vector3().crossVectors(cap.axis, nose);
      const qTarget = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(xAxis, cap.axis, nose),
      );
      const burnSecs = Math.log(50) / cap.settleRate;
      cap.attBlend = Math.min(1, cap.attBlend + dt / burnSecs);
      const q = cap.attFrom.clone().slerp(qTarget, cap.attBlend);
      // Decompose the result back into yaw/pitch/roll — from the
      // blended quaternion's OWN nose, so the rebuild is faithful
      // mid-blend too (the nose eases onto the centre along with
      // the up) — so rotateShuttle stays the single attitude
      // writer and breaking the capture hands free flight exactly
      // this attitude (its roll then eases back to zero there —
      // see stepFlight).
      const noseQ = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const pitchQ = Math.asin(THREE.MathUtils.clamp(-noseQ.y, -1, 1));
      const yawQ =
        this.shipYaw + wrapPi(Math.atan2(noseQ.x, noseQ.z) - this.shipYaw);
      const qFree = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(pitchQ, yawQ, 0, "YXZ"),
      );
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const rightFree = new THREE.Vector3(1, 0, 0).applyQuaternion(qFree);
      const upFree = new THREE.Vector3(0, 1, 0).applyQuaternion(qFree);
      this.shipYaw = yawQ;
      this.shipPitch = pitchQ;
      this.shipRoll = Math.atan2(-up.dot(rightFree), up.dot(upFree));
      this.rotateShuttle(0, 0);
    }
    // The intercept flame shows while the ship settles onto its
    // orbit path, but the BURN SOUND only covers the first stretch of
    // the settle — while there is still real distance to close. Once
    // the offset is small the capture goes quiet: a held orbit is
    // just the low flight hum, not a burn you have to listen to the
    // whole time you're circling a world.
    const closing = cap.residual.length();
    this.flame.visible = closing > 0.25;
    if (this.flame.visible) this.animateFlame(dt);
    this.soundThrust = closing > 2500 ? 0.7 : 0;
    this.retroL.visible = this.retroR.visible = false;
    this.sideL.visible = this.sideR.visible = false;
    this.updateChaseCamera(this.forward());
    return true;
  }

  // ------------------------------------------------------------- public API

  /** Start/resume the ship sound. Call from a user gesture (the
   *  START EXPLORING tap) so the AudioContext is allowed to run. */
  unlockAudio() {
    this.audio.unlock();
  }

  getLiteMode(): boolean {
    return this.liteMode;
  }

  /** Lite mode: render the identical game at a capped resolution
   *  with no MSAA on the scene target, so a slow classroom board's
   *  GPU can keep up. Rendering only — flight, timing, worlds,
   *  controls and layout are all exactly as they were. Applies on
   *  the next frame: the pixel ratio drops (resize does the math)
   *  and the scene target is rebuilt without samples, since a
   *  target's sample count is fixed at allocation. */
  setLiteMode(on: boolean) {
    if (this.liteMode === on) return;
    this.liteMode = on;
    try {
      localStorage.setItem(LITE_KEY, on ? "1" : "0");
    } catch {
      // storage unavailable: the setting just won't persist
    }
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.renderTarget.dispose();
    this.renderTarget = this.makeRenderTarget(size.x, size.y);
    if (this.warpMat) {
      this.warpMat.uniforms.tDiffuse!.value = this.renderTarget.texture;
    }
    // The sky paintings shrink/grow with lite mode too: two 4096×2048
    // canvases are ~64 MB of GPU texture a weak board does not need.
    // Terrain detail follows on the next landing (SurfaceWorld reads
    // the flag at build); the pixel-ratio cap applies in resize now.
    const oldFigured = this.skyWithFigures;
    const oldBare = this.skyBare;
    this.skyWithFigures = skyTexture(true, on);
    this.skyBare = skyTexture(false, on);
    if (this.scene.background === oldFigured) this.scene.background = this.skyWithFigures;
    else if (this.scene.background === oldBare) this.scene.background = this.skyBare;
    oldFigured.dispose();
    oldBare.dispose();
    this.resize();
  }

  /** The scene render target, with graceful fallbacks: HalfFloat +
   *  4×MSAA where the GPU supports them, plain 8-bit / no samples
   *  where it does not — never a black screen over a missing
   *  extension. Lite mode always takes the cheap path. */
  private makeRenderTarget(w: number, h: number): THREE.WebGLRenderTarget {
    const gl2 = this.renderer.capabilities.isWebGL2;
    let halfFloat = false;
    try {
      halfFloat =
        this.renderer.extensions.has("EXT_color_buffer_float") ||
        this.renderer.extensions.has("EXT_color_buffer_half_float");
    } catch {
      halfFloat = false;
    }
    const attempts: THREE.RenderTargetOptions[] = [
      {
        type: halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: this.liteMode || !gl2 ? 0 : 4,
      },
      { type: THREE.UnsignedByteType, samples: 0 },
    ];
    for (const opts of attempts) {
      try {
        return new THREE.WebGLRenderTarget(w, h, opts);
      } catch {
        // Try the plainer target.
      }
    }
    return new THREE.WebGLRenderTarget(w, h);
  }

  setVolume(v: number) {
    this.audio.setVolume(v);
  }

  getVolume(): number {
    return this.audio.getVolume();
  }

  setBrake(on: boolean) {
    this.brakeHeld = on;
  }

  setSprint(on: boolean) {
    this.sprintHeld = on;
  }

  setJump(on: boolean) {
    this.jumpHeld = on;
    if (on) this.jumpLatch = true;
  }

  /**
   * Feed look-drag pixels that never touched the canvas: the RUN
   * button hands its drag over once the finger slides off it, so a
   * player can hold RUN and steer from the right side of the screen
   * in the same touch. Surface mode only — the deltas land in the
   * same accumulator the canvas drag feeds.
   */
  addSurfaceLook(dx: number, dy: number) {
    if (this.mode !== "surface") return;
    this.lookDragYaw += dx;
    this.lookDragPitch += dy;
  }

  /**
   * Where the surface walk's points of interest lie, for the surface
   * map: each discovery site's bearing (radians, 0 = straight ahead,
   * positive = to the right) and angular distance from the walker,
   * plus the same for the parked shuttle. Null off the surface.
   */
  surfaceNav(): {
    sites: { index: number; bearing: number; dist: number; found: boolean }[];
    home: { bearing: number; dist: number };
  } | null {
    if (this.mode !== "surface" || !this.surface) return null;
    return this.surface.navInfo();
  }

  toggleLookSteer() {
    this.lookSteer = this.lookSteer === "steer" ? "look" : "steer";
    if (this.lookSteer === "steer") {
      this.camYaw = 0;
      this.camPitch = 0;
    }
    this.events.onLookSteerChange(this.lookSteer);
  }

  /** Switch between the chase camera (third person) and the
   *  cockpit (first person). Flight only in effect — the chase
   *  camera derives its seat from this every flight frame, so the
   *  change lands on the very next frame with no hand-off.
   *  The STEER/LOOK mode carries across the switch untouched:
   *  the cockpit keeps the same toggle as the chase view, so a
   *  drag from the pilot's seat steers or looks exactly as the
   *  mode says. */
  setViewMode(mode: ViewMode) {
    if (this.viewMode === mode) return;
    this.viewMode = mode;
    if (mode === "third") this.ship.visible = this.spawned;
    this.events.onViewModeChange(mode);
  }

  toggleViewMode() {
    this.setViewMode(this.viewMode === "third" ? "first" : "third");
  }

  /**
   * Apply the start card's two choices — camera (first / third
   * person) and starting place (in orbit / observation point) —
   * and put the shuttle on the chosen berth. Called once, from
   * the START EXPLORING tap, while the engine is still in its
   * opening flight state.
   *
   * ORBIT re-runs the buildScene spawn exactly: the shuttle sits
   * on engageOrbit's capture slot for Earth, on the sunward side
   * in the equatorial plane, with Earth's own orbital velocity,
   * and a flat capture engages — the only difference from the
   * old fixed open is that the camera is the one picked.
   *
   * OBSERVATION hangs the shuttle back from the Earth–Moon pair
   * so BOTH worlds are in the frame together. The viewpoint sits
   * off the pair's midpoint along a direction with no component
   * along the Earth→Moon axis (so the pair's full separation
   * reads across the view, never foreshortened into an overlap),
   * lifted above the plane and swung sunward so both faces are
   * lit. The distance is 1.75× the pair's current separation
   * (~196,000 units at the Moon's 112,000-unit circuit): at the
   * flight camera's field of view the two worlds hang well
   * inside the frame with sky around them. The shuttle is NOT
   * captured — it arrives travelling with the pair (Earth's
   * velocity plus half the Moon's motion around Earth, the
   * midpoint's own velocity), nose on the midpoint, in STEER
   * mode, free to fly the moment the card lifts.
   */
  applyStartOptions(viewMode: ViewMode, startLocation: StartLocation) {
    const earth = this.nodes.get("earth");
    if (!earth || this.mode !== "flight") return;
    // START EXPLORING is the spawn: from here the shuttle is
    // drawn everywhere it belongs (flight, both maps).
    this.spawned = true;
    if (startLocation === "orbit") {
      this.capture = null;
      const p = earth.group.position;
      const sunward = p.clone().normalize().multiplyScalar(-1);
      const orbitR = displayRadius(earth.def) * 1.9 + 1.5;
      this.shipPos.copy(p).addScaledVector(sunward, orbitR);
      this.shipYaw = 0;
      this.shipPitch = 0;
      this.shipRoll = 0;
      this.rotateShuttle(0, 0);
      this.ship.position.copy(this.shipPos);
      this.camPos.copy(this.shipPos);
      const speed =
        (Math.PI * 2 * earth.orbitR) / periodSeconds(earth.def.periodYears);
      this.vel
        .set(-Math.sin(earth.angle), 0, Math.cos(earth.angle))
        .multiplyScalar(speed);
      this.setViewMode(viewMode);
      this.engageOrbit("earth", "flat");
      return;
    }
    // Observation point — the Earth–Moon pair together.
    const moon = this.nodes.get("moon");
    this.capture = null;
    this.flame.visible = false;
    this.camYaw = 0;
    this.camPitch = 0;
    if (this.lookSteer !== "steer") {
      this.lookSteer = "steer";
      this.events.onLookSteerChange("steer");
    }
    const earthPos = earth.group.position.clone();
    const moonPos = moon ? moon.group.position.clone() : earthPos.clone();
    const mid = earthPos.clone().add(moonPos).multiplyScalar(0.5);
    const axis = moonPos.clone().sub(earthPos);
    const separation = Math.max(axis.length(), 1);
    axis.normalize();
    const up = new THREE.Vector3(0, 1, 0);
    // Sunward in the plane (the Sun sits at the origin).
    const sunward = mid.clone();
    sunward.y = 0;
    if (sunward.lengthSq() < 0.001) sunward.set(-1, 0, 0);
    sunward.normalize();
    // Horizontal direction perpendicular to the Earth→Moon axis.
    const perp = new THREE.Vector3().crossVectors(up, axis);
    if (perp.lengthSq() < 0.001) perp.set(1, 0, 0);
    perp.normalize();
    const viewpointDir = perp
      .multiplyScalar(0.62)
      .addScaledVector(sunward, 0.55)
      .addScaledVector(up, 0.55)
      .normalize();
    const dist = separation * 1.75;
    this.shipPos.copy(mid).addScaledVector(viewpointDir, dist);
    this.ship.position.copy(this.shipPos);
    this.camPos.copy(this.shipPos);
    // Travel with the pair: Earth's velocity plus half the
    // Moon's motion around it is the midpoint's velocity. Node
    // velocities are live by the time a player can tap START;
    // if one reads zero (a tap on the very first frame), fall
    // back to Earth's analytic orbital velocity alone — the pair
    // still stays in frame while the player gets their bearings.
    if (earth.vel.lengthSq() > 1 && moon) {
      this.vel.copy(earth.vel).add(moon.vel).multiplyScalar(0.5);
    } else {
      const speed =
        (Math.PI * 2 * earth.orbitR) / periodSeconds(earth.def.periodYears);
      this.vel
        .set(-Math.sin(earth.angle), 0, Math.cos(earth.angle))
        .multiplyScalar(speed);
    }
    const to = mid.clone().sub(this.shipPos);
    this.shipYaw = Math.atan2(to.x, to.z);
    this.shipPitch = Math.asin(
      THREE.MathUtils.clamp(-to.y / Math.max(to.length(), 1), -1, 1),
    );
    this.shipRoll = 0;
    this.rotateShuttle(0, 0);
    this.setViewMode(viewMode);
  }

  setTimeWarp(w: number) {
    this.timeWarp = Number.isFinite(w) ? THREE.MathUtils.clamp(w, 0, 20) : 1;
  }

  /** Keep the logged-by-landing set in sync (App owns the log). */
  setLoggedLanded(ids: Iterable<string>) {
    this.loggedLanded = new Set(ids);
  }

  setTargetById(id: string | null) {
    this.target = id ? (this.nodes.get(id) ?? null) : null;
    this.events.onTarget(this.target?.def ?? null, this.target ? this.getTargetDistance() ?? 0 : 0);
  }

  getTargetId(): string | null {
    return this.target?.def.id ?? null;
  }

  /** Point the nose at the current target (the "point at it" aid). */
  aimAtTarget() {
    if (!this.target) return;
    const to = this.target.group.position.clone().sub(this.shipPos);
    if (to.lengthSq() < 0.001) return;
    this.shipYaw = Math.atan2(to.x, to.z);
    this.shipPitch = Math.asin(THREE.MathUtils.clamp(-to.y / to.length(), -1, 1));
    this.shipRoll = 0;
    this.rotateShuttle(0, 0);
  }

  /** Reposition the ship near Earth (used by "return to Earth"). */
  returnToEarth() {
    const earth = this.nodes.get("earth");
    if (!earth) return;
    if (this.surface) {
      this.surface.dispose();
      this.surface = null;
      this.landedBody = null;
    }
    // Leaving the map by this route must stand the map down too:
    // OrbitControls disabled, orbit lines back to flight strength,
    // pinch state cleared — otherwise the controls keep answering
    // drags in flight view.
    if (this.mode === "map") {
      this.mapPointers.clear();
      this.mapPinchDist = null;
      this.controls.enabled = false;
      for (const line of this.orbitLines) {
        (line.material as THREE.LineBasicMaterial).opacity = 0.13;
      }
    }
    this.landAnim = 0;
    this.flame.visible = false;
    const p = earth.group.position;
    this.shipPos.set(p.x + 34000, p.y + 12000, p.z + 37000);
    this.ship.position.copy(this.shipPos);
    this.vel.copy(earth.vel); // arrive travelling with Earth, not left behind
    this.capture = null;
    const to = p.clone().sub(this.shipPos);
    this.shipYaw = Math.atan2(to.x, to.z);
    this.shipPitch = Math.asin(THREE.MathUtils.clamp(-to.y / to.length(), -1, 1));
    this.shipRoll = 0;
    this.rotateShuttle(0, 0);
    this.mode = "flight";
    // Teleported: the rigid chase camera re-anchors behind the nose
    // on the next frame by construction; camPos is only pre-seeded
    // so nothing reads a stale spot in between.
    this.camPos.copy(this.shipPos).add(new THREE.Vector3(0, 2000, 6400));
  }

  /**
   * Warp the ship straight to a body (the discovery log's WARP TO):
   * the worlds are spread over millions of units and a new pilot can
   * hunt for one a long time, so the log offers the jump outright.
   * The berth sits three radii out on the body's SUNWARD side,
   * tilted up out of the orbital plane and a step sideways, so the
   * world hangs lit in front of the nose at a size worth arriving
   * for — and three radii is already inside approach range, so
   * ENTER ORBIT / LAND / SCAN are on offer the moment you arrive.
   * The ship arrives with the body's own velocity, riding along
   * beside it instead of watching it sail away. Works from anywhere:
   * on foot (the surface is packed up first), in the map (the map
   * closes), or mid-flight.
   */
  warpTo(id: string) {
    const node = this.nodes.get(id);
    if (!node) return;
    // A pre-start WARP TO starts the flight at the destination
    // (App's doWarp), so it spawns the shuttle just as START
    // EXPLORING does.
    this.spawned = true;
    if (this.surface) {
      this.surface.dispose();
      this.surface = null;
    }
    this.landedBody = null;
    if (this.mode === "map") {
      this.controls.enabled = false;
      for (const line of this.orbitLines) {
        (line.material as THREE.LineBasicMaterial).opacity = 0.13;
      }
    }
    this.capture = null;
    this.landAnim = 0;
    const p = node.group.position;
    const r = displayRadius(node.def);
    const sunward = p.clone().multiplyScalar(-1);
    sunward.y = 0;
    if (sunward.lengthSq() < 0.001) sunward.set(1, 0, 0);
    sunward.normalize();
    const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunward).normalize();
    const berth = sunward
      .multiplyScalar(0.78)
      .addScaledVector(side, 0.38)
      .add(new THREE.Vector3(0, 0.34, 0))
      .normalize();
    this.shipPos.copy(p).addScaledVector(berth, r * 3);
    this.ship.position.copy(this.shipPos);
    this.vel.copy(node.vel); // arrive travelling with the body, not left behind
    const to = p.clone().sub(this.shipPos);
    this.shipYaw = Math.atan2(to.x, to.z);
    this.shipPitch = Math.asin(THREE.MathUtils.clamp(-to.y / to.length(), -1, 1));
    this.shipRoll = 0;
    this.rotateShuttle(0, 0);
    this.mode = "flight";
    // Teleported: the rigid chase camera re-anchors behind the nose
    // on the next frame by construction; camPos is only pre-seeded
    // so nothing reads a stale spot in between.
    this.camPos.copy(this.shipPos).add(new THREE.Vector3(0, 2000, 6400));
  }

  /** The headline approach action for the body in range. A landable
   *  world can also be scanned from orbit — scan or land to learn —
   *  but landing is the headline; a scan-only world headlines SCAN. */
  approachAction(): "land" | "scan" | null {
    if (!this.nearBody || this.mode !== "flight") return null;
    return this.nearBody.def.landable ? "land" : "scan";
  }

  nearBodyDef(): BodyDef | null {
    return this.nearBody?.def ?? null;
  }

  /**
   * Land on a specific body (the one named on the approach card). When
   * two bodies are in range at once — Earth and the Moon, often — the
   * nearest can flip between the card rendering and the tap, so the
   * card's body is passed explicitly and is the one that lands.
   */
  beginLanding(bodyId?: string): boolean {
    const body = bodyId ? (this.nodes.get(bodyId) ?? null) : this.nearBody;
    if (!body || this.mode !== "flight") return false;
    // Never land on a scan-only world (Venus, the giants), however
    // this is called — the approach card hides LAND there, but the
    // engine is the last line of defence.
    if (!body.def.landable) return false;
    if (bodyId) {
      const surfaceDist =
        this.shipPos.distanceTo(body.group.position) - displayRadius(body.def);
      const limit =
        displayRadius(body.def) * LANDABLE_APPROACH * 1.15;
      if (surfaceDist > limit) return false;
    }
    this.capture = null;
    const center = body.group.position.clone();
    const out = this.shipPos.clone().sub(center);
    if (out.lengthSq() < 0.01) out.set(0, 1, 0);
    out.normalize();
    const r = displayRadius(body.def);
    this.landOut.copy(out);
    // Offsets from the centre (see landFrom): stepLanding tracks the
    // moving body, so the touchdown point travels with it.
    this.landFrom.copy(this.shipPos).sub(center);
    this.landTo.copy(out).multiplyScalar(r + 0.4);
    this.landedBody = body;
    this.landAnim = 0;
    this.mode = "landing";
    return true;
  }

  takeOff(): boolean {
    const body = this.landedBody;
    if (!body || this.mode !== "surface") return false;
    // Takeoff puts you back in STEER mode. Orbit capture drops
    // you into LOOK automatically (so admiring a world can't
    // steer you out of its orbit), and that setting otherwise
    // survives the landing and the walk — so you'd lift off
    // dragging the camera when you meant to steer. Reset the
    // LOOK offsets too, the same way the toggle does when it
    // switches to STEER, so the chase camera starts dead behind
    // the nose.
    this.camYaw = 0;
    this.camPitch = 0;
    if (this.lookSteer !== "steer") {
      this.lookSteer = "steer";
      this.events.onLookSteerChange("steer");
    }
    this.surface?.dispose();
    this.surface = null;
    const r = displayRadius(body.def);
    // Body-relative, like landing: the ascent rides the moving world.
    this.landFrom.copy(this.landOut).multiplyScalar(r + 0.4);
    this.shipPos.copy(body.group.position).add(this.landFrom);
    this.landTo.copy(this.landOut).multiplyScalar(r * 4 + 10);
    // Face away from the planet once airborne.
    this.shipYaw = Math.atan2(this.landOut.x, this.landOut.z);
    this.shipPitch = Math.asin(THREE.MathUtils.clamp(-this.landOut.y, -1, 1));
    this.shipRoll = 0;
    this.rotateShuttle(0, 0);
    this.landAnim = 0;
    this.mode = "takeoff";
    return true;
  }

  enterMap(): boolean {
    if (this.mode !== "flight") return false;
    // The map is a VIEW, not a state change: an orbit capture is
    // NOT released here (it used to be — opening the map quietly
    // threw the shuttle out of its orbit). The capture keeps
    // flying the ship while the map is open (see the map branch
    // in step()), so closing the map finds the orbit exactly as
    // it was left. Before the first spawn there is no ship to
    // show at all — the pre-start map is just the chart.
    this.ship.visible = this.spawned;
    this.mode = "map";
    for (const line of this.orbitLines) {
      (line.material as THREE.LineBasicMaterial).opacity = 0.65;
    }
    // Frame the whole system.
    this.resetMapView();
    this.controls.enabled = true;
    this.controls.update();
    return true;
  }

  exitMap() {
    if (this.mode !== "map") return;
    this.mapPointers.clear();
    this.mapPinchDist = null;
    this.controls.enabled = false;
    this.mode = "flight";
    // Back to the faint in-flight strength — visible, but only just.
    for (const line of this.orbitLines) {
      (line.material as THREE.LineBasicMaterial).opacity = 0.13;
    }
    // The rigid chase camera re-derives itself behind the nose on
    // the first flight frame; pre-seed camPos there so nothing
    // reads a stale spot in between.
    const fwd = this.forward();
    this.camPos.copy(this.shipPos).addScaledVector(fwd, -CAM_BACK).add(new THREE.Vector3(0, CAM_UP, 0));
  }

  // ------------------------------------------------------------- map marks

  /**
   * The radius a world is DRAWN at on the full map, from the map
   * camera's distance to it. True display radius is the floor —
   * the map never shrinks a world — but at system range a true
   * world is a sub-pixel point: the player reported the planets
   * "just look like stars until you zoom in far enough", and the
   * zoom where a true Earth finally reads as a disc (~500k units
   * out) is a ~100× dolly from the opening frame. So the map
   * exaggerates, with square-root attenuation: the drawn radius
   * grows as √(true radius × camera distance), which means its
   * on-screen size still grows as the player zooms in — just from
   * a far bigger start. At the opening frame the worlds read as
   * small coloured discs (Earth ≈ 8 px, Jupiter ≈ 17 px on an
   * 800 px-tall map) inside their findable halos instead of
   * points of light; by a moderate zoom on a world (a few million
   * units out, a couple of pinch steps instead of a hundredfold
   * dolly) it is a textured disc tens of pixels across; and close
   * in, where the true radius overtakes the formula, the drawing
   * is the true world at true scale, so the last stretch of zoom
   * and the handoff back to flight are seamless. A moon's drawn
   * radius is also capped at 45% of its separation from its
   * parent, so an exaggerated moon can never swell across the
   * parent it circles. Map mode only — flight always flies the
   * true scale, and updateMapMarkers restores scale 1 the moment
   * the map closes.
   */
  private mapBodyRadius(node: BodyNode, camDist: number): number {
    const r = displayRadius(node.def);
    let eff = Math.sqrt(r * camDist * 0.14);
    if (node.def.parent) eff = Math.min(eff, node.def.au * 0.45);
    return Math.max(r, eff);
  }

  /**
   * Give every moon room beside its planet on the map. The map
   * exaggerates the planets (mapBodyRadius) but leaves the moons
   * riding at their true separations, so at system range the drawn
   * planet outgrows the gap: Saturn's disc — and its rings, which
   * reach 2.4 drawn radii — swallows even Titan whole, and Mars's
   * disc touches Phobos. So on the map only, each moon is drawn at
   * the greater of its true separation and the distance that clears
   * its planet's drawn edge (rings included for Saturn), its own
   * drawn radius, and a small breathing gap — just enough that no
   * moon is swallowed or touching, no more: the map is a chart, not
   * a scale model, and the player asked for a little space, not a
   * respaced system. Moons of one planet are placed innermost
   * first, each also clearing the moon inside it, so a family fans
   * out in its true order instead of piling onto one ring. The
   * nudge is along the moon's own direction from its planet, so it
   * stays on its own bearing; and it lives only in the map —
   * placeBodies re-derives every position from the orbital angles
   * each frame, so flight never sees it.
   */
  private spreadMapMoons() {
    const drawn = new Map<string, number>();
    for (const node of this.nodes.values()) {
      drawn.set(
        node.def.id,
        this.mapBodyRadius(node, this.mapCam.position.distanceTo(node.group.position)),
      );
    }
    const byParent = new Map<string, BodyNode[]>();
    for (const node of this.nodes.values()) {
      if (!node.parentNode) continue;
      const list = byParent.get(node.parentNode.def.id) ?? [];
      list.push(node);
      byParent.set(node.parentNode.def.id, list);
    }
    const dir = new THREE.Vector3();
    for (const [parentId, moons] of byParent) {
      const parent = this.nodes.get(parentId);
      if (!parent) continue;
      // The edge a moon must clear: the planet's drawn disc, and
      // for Saturn the rings too — they are drawn geometry at
      // 2.4 radii (buildScene), and a moon inside them is hidden
      // behind the ring strip even where the disc itself ends.
      let edge = (drawn.get(parentId) ?? displayRadius(parent.def)) * (parentId === "saturn" ? 2.4 : 1);
      moons.sort((a, b) => a.orbitR - b.orbitR);
      for (const moon of moons) {
        const moonR = drawn.get(moon.def.id) ?? displayRadius(moon.def);
        const camDist = this.mapCam.position.distanceTo(moon.group.position);
        // A little space, not a lot: half the moon's own drawn
        // radius, or a couple of pixels of view height, whichever
        // is bigger — enough to read as a gap at any zoom.
        const gap = Math.max(moonR * 0.5, camDist * 0.0016);
        dir.copy(moon.group.position).sub(parent.group.position);
        const trueSep = dir.length();
        if (trueSep < 1e-6) continue;
        const sep = Math.max(trueSep, edge + gap + moonR);
        // Never spread the world the ship is captured around: the
        // capture flies the ship around the node's group position,
        // so nudging it would teleport the ship with the moon.
        if (sep > trueSep && this.capture?.node !== moon) {
          moon.group.position
            .copy(parent.group.position)
            .addScaledVector(dir.normalize(), sep);
        }
        edge = sep + moonR;
      }
    }
  }

  /**
   * Feed the full-map markers (built in buildScene): the blinking
   * ring on the targeted world, the course line, and your ship's
   * mark. Map mode only — every other mode hides all three, so the
   * flight view keeps the clean look the player asked for. Sizes
   * derive from the map camera's distance to each mark, holding
   * them at a roughly constant on-screen size: at whole-system
   * zoom the ring spans ~5% of the view height around a world that
   * is itself a sub-pixel dot, and zoomed in on a world the ring
   * hugs it at 1.7 radii instead of ballooning.
   */
  private updateMapMarkers() {
    const inMap = this.mode === "map";
    // The worlds' halos are map dressing: on in map mode, off
    // everywhere else, sized like the other marks so a world reads
    // as a glowing node at any zoom.
    // The constellations themselves: map only, and only while the
    // player's toggle is on. The names are sprites (below), but the
    // stick figures are painted INTO the sky texture, so hiding the
    // whole figures means swapping the background to the bare
    // painting — same stars, no lines. Flight always gets the
    // figured sky, whatever the toggle says: the toggle lives in
    // the map panel and governs the map.
    const skyWanted =
      inMap && !this.showConstellations ? this.skyBare : this.skyWithFigures;
    if (this.scene.background !== skyWanted) {
      this.scene.background = skyWanted;
    }
    // Constellation names: map only, ridden at a fixed 80M from the
    // camera along each figure's direction so they stay registered
    // on the painted sky (a background texture has no parallax to
    // anchor a fixed system point to). 80M sits inside the map
    // camera's 112M far plane yet beyond everything in the system,
    // so the names read as sky, behind the worlds.
    for (const { sprite, dir } of this.mapConstellationLabels) {
      sprite.visible = inMap && this.showConstellations;
      if (sprite.visible) {
        sprite.position.copy(this.mapCam.position).addScaledVector(dir, 80000000);
      }
    }
    // The belts' dots and names. On the map the dot fields switch
    // to a fixed pixel size, so both bands read as dotted, labelled
    // bands at any zoom — scattered dots, never a drawn ring — and
    // each name holds the constellation labels' register, ~3% of
    // the view height, scaled off the camera's distance to it. In
    // flight the dots go back to small world-sized glints among
    // the rocks and the names hide: flight keeps its clean sky,
    // and the rocks themselves carry the belt there.
    for (const dotMat of this.beltDots) {
      if (inMap) {
        dotMat.sizeAttenuation = false;
        dotMat.size = 2.4;
        dotMat.opacity = 0.75;
      } else {
        dotMat.sizeAttenuation = true;
        dotMat.size = 700;
        dotMat.opacity = 0.5;
      }
    }
    for (const { sprite, aspect } of this.beltLabels) {
      sprite.visible = inMap;
      if (inMap) {
        const camDist = this.mapCam.position.distanceTo(sprite.getWorldPosition(this.beltLabelTmp));
        const h = camDist * 0.03;
        sprite.scale.set(h * aspect, h, 1);
      }
    }
    // Moons get their breathing room first (map only), so the
    // scaling below — and the target ring and picking, which read
    // the same group positions — all work from the places the
    // moons are actually drawn at.
    if (inMap) this.spreadMapMoons();
    // The map camera's near plane rides the zoom, and this is
    // load-bearing for occlusion. The camera was built with the
    // flight camera's near/far (0.5 / 112M) so the whole system
    // fits one frustum, but a 24-bit depth buffer spread over
    // that range quantises brutally at map distances: zoomed in
    // on Saturn from ~1M units out, one depth step is ~100,000
    // units — about the drawn planet's whole radius — so the
    // rings, moons and orbit lines BEHIND the disc quantised to
    // the same depth as its face and leaked through it in
    // blocky patches (the player's Dec 11 screenshot: a ghost
    // band of ring segments across Saturn). The worlds are
    // opaque and depth-tested; the buffer just could not tell
    // front from back. So the near plane sits at a thousandth
    // of the distance to the controls target — at that ratio a
    // depth step at the target is a few dozen units, far finer
    // than any drawn radius, and a planet hides everything
    // behind it: its far ring arc, its moons, the ship mark.
    // The cap by half the nearest drawn surface keeps a world
    // the camera is skimming (or one drifting through the
    // foreground while the target sits far away) from being
    // clipped open by its own near plane; skimming is the one
    // moment precision at the far target can afford to give.
    if (inMap) {
      const targetDist = this.mapCam.position.distanceTo(this.controls.target);
      let nearestSurface = this.mapCam.position.length() - this.sunDrawnR;
      for (const node of this.nodes.values()) {
        const camDist = this.mapCam.position.distanceTo(node.group.position);
        nearestSurface = Math.min(
          nearestSurface,
          camDist - this.mapBodyRadius(node, camDist),
        );
      }
      const near = THREE.MathUtils.clamp(
        Math.min(targetDist * 0.001, nearestSurface * 0.5),
        0.5,
        60000,
      );
      if (Math.abs(near - this.mapCam.near) > this.mapCam.near * 0.02) {
        this.mapCam.near = near;
        this.mapCam.updateProjectionMatrix();
      }
    }
    // The Sun on the map, drawn against Jupiter AS THE MAP DRAWS
    // IT: the square-root exaggeration swells Jupiter to ≈743,000
    // at the opening framing, so a Sun left at its flight radius
    // (≈71,594, Jupiter's flight size) would read at a tenth of
    // Jupiter here. The player's Dec 11 call — the Sun the same
    // size as Jupiter — holds on the map too, so in map mode the
    // Sun's drawn radius is SUN_MAP_FACTOR (1) × Jupiter's map
    // radius figured at the Sun's own range from the camera (the
    // equal-range comparison), and it breathes with the zoom
    // exactly as Jupiter's does, the match holding at every stop.
    // The glow keeps its flight proportion to the drawn disc.
    // Flight restores the true SUN_R the moment the map closes,
    // like the worlds below.
    // One cheat the size still forces: at the opening framing the
    // disc's radius is ≈743,000, just inside Mercury's whole orbit
    // radius (≈808,000), and Mercury's own exaggerated disc
    // reaches back across the Sun's edge — plain depth would clip
    // the overlap. On the map the Sun therefore paints first and
    // writes no depth — every world, ring and halo draws over its
    // face instead of vanishing inside it. The map is a chart, not
    // a scale model: a world crossing the Sun's face stays
    // findable, which is the map's whole job. (Picking never
    // raycast the Sun — it is not in pickMeshes — and the zoom
    // guard reads sunDrawnR, so both follow the drawn size on
    // their own.)
    const sunMat = this.sun.material as THREE.MeshBasicMaterial;
    if (inMap) {
      const camDist = this.mapCam.position.length(); // the Sun sits at the origin
      const jupiter = this.nodes.get("jupiter");
      const jupiterR = jupiter ? this.mapBodyRadius(jupiter, camDist) : 0;
      const drawn = Math.max(SUN_R, SUN_MAP_FACTOR * jupiterR);
      this.sunDrawnR = drawn;
      this.sun.scale.setScalar(drawn / SUN_R);
      this.sunGlow.scale.setScalar(drawn * 3.53);
      sunMat.depthWrite = false;
      this.sun.renderOrder = -10;
    } else if (this.sunDrawnR !== SUN_R) {
      this.sunDrawnR = SUN_R;
      this.sun.scale.setScalar(1);
      this.sunGlow.scale.setScalar(SUN_R * 3.53);
      sunMat.depthWrite = true;
      this.sun.renderOrder = 0;
    }
    for (const node of this.nodes.values()) {
      const halo = this.mapHalos.get(node.def.id);
      if (!halo) continue;
      halo.visible = inMap;
      if (inMap) {
        const camDist = this.mapCam.position.distanceTo(node.group.position);
        // Draw the world itself at the map's exaggerated radius
        // (see mapBodyRadius): every surface child of the group —
        // the sphere, Earth's cloud shell, Saturn's rings — takes
        // the same factor, so the world grows as one piece; the
        // halo sprite is sized separately below and skipped here.
        const effR = this.mapBodyRadius(node, camDist);
        const s = effR / displayRadius(node.def);
        for (const child of node.group.children) {
          if (child !== halo) child.scale.setScalar(s);
        }
        halo.scale.setScalar(
          Math.max(displayRadius(node.def) * 3.0, effR * 2.4, camDist * 0.042),
        );
      } else {
        // Off the map the worlds are true scale, always: undo any
        // exaggeration the map left on the surface children.
        for (const child of node.group.children) {
          if (child !== halo && child.scale.x !== 1) child.scale.setScalar(1);
        }
      }
    }
    if (inMap && this.target) {
      const tp = this.target.group.position;
      this.mapTargetRing.position.copy(tp);
      const camDist = this.mapCam.position.distanceTo(tp);
      const r = Math.max(
        displayRadius(this.target.def) * 1.7,
        this.mapBodyRadius(this.target, camDist) * 1.35,
        camDist * 0.028,
      );
      this.mapTargetRing.scale.setScalar(r);
      // A soft blink, dimmer than the mini-map's: there the ring
      // circles a dot, but here it circles the world itself, so at
      // full opacity it shouted over the planet. Peaking at 0.5 the
      // mark stays findable while the world shows through it.
      this.mapTargetRingMat.opacity = performance.now() % 1000 < 620 ? 0.5 : 0.08;
      this.mapTargetRing.visible = true;
      // The ring alone shows before the spawn — marking a world
      // from the pre-start map is allowed, but the course line
      // runs FROM the ship, and there is no ship yet.
      this.mapCoursePos.setXYZ(0, this.shipPos.x, this.shipPos.y, this.shipPos.z);
      this.mapCoursePos.setXYZ(1, tp.x, tp.y, tp.z);
      this.mapCoursePos.needsUpdate = true;
      this.mapCourseLine.visible = this.spawned;
    } else {
      this.mapTargetRing.visible = false;
      this.mapCourseLine.visible = false;
    }
    if (inMap && this.spawned) {
      this.mapShipMark.position.copy(this.shipPos);
      // Point along the direction of travel; below ~0.5 km/s the
      // heading is noise, so fall back to the nose — the same rule
      // the mini-map's ship follows.
      const v = this.vel;
      if (Math.hypot(v.x, v.z) > 500) {
        this.mapCaretYaw = Math.atan2(-v.x, -v.z);
      } else {
        const f = this.forward();
        if (Math.hypot(f.x, f.z) > 0.01) this.mapCaretYaw = Math.atan2(-f.x, -f.z);
      }
      this.mapShipMark.rotation.y = this.mapCaretYaw;
      const camDist = this.mapCam.position.distanceTo(this.shipPos);
      // The mini-map's breathing pulse too: your mark is the one
      // that moves, so it stays findable among the still worlds.
      // Both the size (5% → 3.8% of camera distance) and the pulse
      // (±18% fast → ±7% slow) were dialled down together with the
      // mini-map's mark after the player called the shuttle's
      // presence on the map "quite intense" (Dec 10); the shared
      // softening — thinner outline, slightly translucent hull —
      // lives in buildShipMapMark.
      const pulse = 1 + 0.07 * Math.sin(performance.now() / 650);
      this.mapShipMark.scale.setScalar(camDist * 0.038 * pulse);
      this.mapShipMark.visible = true;
    } else {
      this.mapShipMark.visible = false;
    }
  }

  /**
   * The spot in the system a screen point is pointing at, for the
   * aimed zoom gestures (pinch midpoint, double tap). Computed in
   * display space and converted through the Panini helpers exactly
   * like tap picking, so the aim is where the fingers really are on
   * the warped picture — not where the raw render camera would put
   * them.
   *
   * A world near the point wins over the plane crossing: when a
   * body's centre projects within a finger's breadth of the point,
   * the aim is that body's own position, out-of-plane height and
   * all. The plane crossing alone could never centre Pluto — its
   * tilted orbit carries it up to ~4.1M units off the plane, so a
   * ray through Pluto meets y = 0 millions of units past it, and
   * the dolly converged on that empty plane point while Pluto
   * stayed out of reach (the player's "can't get far in on things
   * near the edge"). Aiming at the body itself lets the dolly —
   * and guardMapApproach's skim stop — work on Pluto exactly as
   * they do on a world sitting in the plane near the centre.
   *
   * Otherwise the aim is where the point's ray crosses the system's
   * plane (y = 0). Null when the ray runs too edge-on to the plane
   * to meet it usefully, or meets it behind the camera.
   */
  private mapPlaneAim(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const baseFov = this.mapCam.fov;
    const p = paniniParams(baseFov, this.mapCam.aspect);
    displayToRenderNdc(this.pointerNdc, baseFov, this.mapCam.aspect, this.pickRenderNdc);
    this.mapCam.fov = fovDegFromTan(p.tanVr);
    this.mapCam.updateProjectionMatrix();
    try {
      // A world near the point is the aim — its real position, not
      // the plane crossing below or beyond it. Same projection
      // search as tap picking's near-miss fallback, a touch more
      // generous: a pinch midpoint brackets its world rather than
      // landing dead on it.
      let bestPos: THREE.Vector3 | null = null;
      let bestDist = 0.15; // NDC units, ~7.5% of the screen from the point
      const v = new THREE.Vector3();
      for (const node of this.nodes.values()) {
        v.copy(node.group.position).project(this.mapCam);
        if (v.z > 1) continue; // behind the camera
        this.pickRenderNdc.set(v.x, v.y);
        renderToDisplayNdc(
          this.pickRenderNdc,
          baseFov,
          this.mapCam.aspect,
          this.pickDisplayNdc,
        );
        const d = Math.hypot(
          this.pickDisplayNdc.x - this.pointerNdc.x,
          this.pickDisplayNdc.y - this.pointerNdc.y,
        );
        if (d < bestDist) {
          bestDist = d;
          bestPos = node.group.position;
        }
      }
      if (bestPos) return bestPos.clone();
      // The search above borrowed pickRenderNdc for the projections;
      // rebuild the point's own render NDC before casting its ray.
      displayToRenderNdc(this.pointerNdc, baseFov, this.mapCam.aspect, this.pickRenderNdc);
      this.raycaster.setFromCamera(this.pickRenderNdc, this.mapCam);
      const o = this.raycaster.ray.origin;
      const d = this.raycaster.ray.direction;
      if (Math.abs(d.y) <= 0.05) return null;
      const t = -o.y / d.y;
      if (t <= 0) return null;
      const aim = o.clone().addScaledVector(d, t);
      aim.y = 0;
      // A loose sanity bound only, well past the far edge of the
      // system (Pluto's aphelion is ~28.2M units): it keeps a
      // near-parallel ray's crossing from flinging the view into
      // empty space without ever pulling a real edge aim inward
      // the way the old 15M clamp did.
      const flat = Math.hypot(aim.x, aim.z);
      if (flat > 50000000) aim.multiplyScalar(50000000 / flat);
      return aim;
    } finally {
      this.mapCam.fov = baseFov;
      this.mapCam.updateProjectionMatrix();
    }
  }

  /**
   * One aimed dolly step, shared by the pinch, the double tap, and
   * the wheel: shrink (or grow) the camera's distance to the
   * controls target
   * toward `wantDist`, gliding the target toward the aimed spot by
   * the same fraction the distance shrinks, so the view lands
   * centred on where the player pointed. Zooming OUT never steers
   * (it pulls straight back from wherever you are). Applied
   * directly here, inside the gesture's own event — not measured
   * across a render-loop update, so it always engages (see the
   * header note on the old loop-time glide).
   */
  private applyMapDolly(aim: THREE.Vector3 | null, wantDist: number) {
    const target0 = this.controls.target.clone();
    const cam0 = this.mapCam.position.clone();
    const offset = cam0.clone().sub(target0);
    const dist = offset.length();
    if (dist < 1) return;
    const newDist = THREE.MathUtils.clamp(
      wantDist,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    const target1 = target0.clone();
    if (aim && newDist < dist) {
      target1.add(aim.clone().sub(target0).multiplyScalar(1 - newDist / dist));
    }
    let cam1 = target1.clone().addScaledVector(offset.normalize(), newDist);
    let targetF = target1;
    // Never carry the camera inside the world being approached:
    // if this step would cross just above its surface, apply only
    // the fraction of the step that stops there.
    const t = this.guardMapApproach(cam0, cam1, aim);
    if (t !== null) {
      cam1 = cam0.clone().lerp(cam1, t);
      targetF = target0.clone().lerp(target1, t);
    }
    this.controls.target.copy(targetF);
    this.mapCam.position.copy(cam1);
    this.controls.update();
  }

  /**
   * The body a map zoom gesture is aimed at, if any: the world
   * whose centre sits within three radii of the aim point (the Sun
   * counts, at the origin). Returns the fraction of a dolly step
   * that may be applied before the camera would come within 1.3
   * radii of that centre — skimming distance — or null when the
   * step needs no guard.
   */
  private guardMapApproach(
    cam0: THREE.Vector3,
    cam1: THREE.Vector3,
    aim: THREE.Vector3 | null,
  ): number | null {
    if (!aim) return null;
    let centre: THREE.Vector3 | null = null;
    let radius = 0;
    let best = Infinity;
    for (const node of this.nodes.values()) {
      const r = displayRadius(node.def);
      const d = node.group.position.distanceTo(aim);
      if (d < r * 3 && d < best) {
        best = d;
        centre = node.group.position;
        radius = r;
      }
    }
    const sunD = aim.length();
    if (sunD < this.sunDrawnR * 3 && sunD < best) {
      centre = new THREE.Vector3(0, 0, 0);
      radius = this.sunDrawnR;
    }
    if (!centre) return null;
    const floor = radius * 1.3;
    const dNow = cam0.distanceTo(centre);
    const dCand = cam1.distanceTo(centre);
    if (dCand >= floor || dNow <= floor) return null;
    return THREE.MathUtils.clamp((dNow - floor) / Math.max(1, dNow - dCand), 0, 1);
  }

  /**
   * A pinch move on the map (called from the pointermove handler
   * whenever both tracked fingers have moved): turn the change in
   * finger spread into a dolly toward the fingers' midpoint. The
   * raw ratio is softened and each event's step is capped, so the
   * zoom eases continuously instead of answering every tremor —
   * and because the step is applied here, in the event, it cannot
   * miss the way the old loop-time glide did.
   */
  private pinchMapDrag() {
    const pts = [...this.mapPointers.values()];
    const [p0, p1] = pts;
    if (!p0 || !p1) return;
    const distNow = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    const prev = this.mapPinchDist;
    this.mapPinchDist = distNow;
    if (prev === null) return;
    // Fingers nearly together: the spread ratio is all noise.
    if (prev < 24 || distNow < 24) return;
    const ratio = distNow / prev;
    if (Math.abs(ratio - 1) < 0.002) return;
    const step = THREE.MathUtils.clamp(Math.pow(ratio, 0.9), 0.93, 1.08);
    const aim = this.mapPlaneAim((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
    const distBefore = this.mapCam.position.distanceTo(this.controls.target);
    this.applyMapDolly(aim, distBefore / step);
    if (step > 1 && aim) {
      const distAfter = this.mapCam.position.distanceTo(this.controls.target);
      if (
        distAfter >= distBefore - 0.01 &&
        distBefore <= this.controls.minDistance + 1
      ) {
        // At the closest floor and still pinching in: the dolly has
        // nowhere left to shrink, so glide the whole view toward
        // the pinched spot at a fixed distance — a world far from
        // the current target stays reachable instead of the zoom
        // dead-stopping the way stock zoomToCursor did here.
        const gap = aim.clone().sub(this.controls.target);
        const gapLen = gap.length();
        if (gapLen > distBefore) {
          const shift = gap.multiplyScalar(
            Math.min(gapLen * 0.16, distBefore * 0.4) / gapLen,
          );
          this.controls.target.add(shift);
          this.mapCam.position.add(shift);
          this.controls.update();
        }
      }
    }
  }

  /**
   * Double-tap on the map: one zoom step IN toward the spot tapped —
   * the tap-sized sibling of the pinch and of the panel's + button
   * (same ×0.55 step, through the same aimed dolly).
   */
  doubleTapMapZoom(clientX: number, clientY: number) {
    if (this.mode !== "map") return;
    const aim = this.mapPlaneAim(clientX, clientY);
    if (!aim) {
      this.zoomMapStep("in");
      return;
    }
    const dist = this.mapCam.position.distanceTo(this.controls.target);
    this.applyMapDolly(aim, dist * 0.55);
  }

  /**
   * A mouse wheel (or trackpad scroll) on the map: an aimed dolly
   * through the same helper as the pinch and the double tap, so the
   * wheel zooms where the cursor points — edge worlds included —
   * instead of stock zoomToCursor's centre-biased raw-render aim
   * (the fault the header note records for pinch). The scroll
   * amount becomes an exponential distance factor (line-mode
   * wheels report lines, not pixels), capped per event so a fast
   * flick eases rather than lurches; applyMapDolly clamps the
   * result to the controls' own distance limits.
   */
  private wheelMapZoom(ev: WheelEvent) {
    if (this.mode !== "map") return;
    const dy = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaY;
    if (dy === 0) return;
    const factor = THREE.MathUtils.clamp(Math.exp(dy * 0.0018), 0.5, 2);
    const aim = this.mapPlaneAim(ev.clientX, ev.clientY);
    const dist = this.mapCam.position.distanceTo(this.controls.target);
    this.applyMapDolly(aim, dist * factor);
  }

  /**
   * Step the map zoom by a fixed factor toward (in) or away from
   * (out) wherever the free view currently sits — the button
   * alternative to pinching, kept for mouse users. Clamped to the
   * controls' own distance limits, so a step at the closest floor
   * or at whole-system range is a no-op rather than a jump.
   */
  /** The SYSTEM MAP panel's constellation toggle: show or hide the
   *  whole constellations in the map — the stick figures (by way of
   *  the background swap) as well as the name labels. Takes effect
   *  on the next frame's updateMapMarkers. */
  setShowConstellations(on: boolean) {
    this.showConstellations = on;
  }

  zoomMapStep(dir: "in" | "out") {
    if (this.mode !== "map") return;
    const offset = this.mapCam.position.clone().sub(this.controls.target);
    const dist = offset.length();
    if (dist < 1) return;
    const next = THREE.MathUtils.clamp(
      dir === "in" ? dist * 0.55 : dist * 1.8,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    this.mapCam.position
      .copy(this.controls.target)
      .addScaledVector(offset.normalize(), next);
    this.controls.update();
  }

  /** The map's opening framing only: the whole system, centred on
   *  the Sun. Nothing stays locked to it — from here every pinch,
   *  scroll, pan, and double tap moves the view freely. The berth
   *  sits farther back than it used to: Pluto's ellipse reaches a
   *  ~28.2M aphelion since the Dec 8 doubling (its old circle
   *  stopped at ~11.3M), and the opening view has to hold the full
   *  tilted loop. */
  resetMapView() {
    this.controls.target.set(0, 0, 0);
    this.mapCam.position.set(0, 35200000, 42400000);
    this.mapLastTap = null;
    if (this.mode === "map") this.controls.update();
  }

  // ------------------------------------------------------------- sticks

  /** Floating joysticks, Generation Ship style: each appears where the
   *  thumb lands (left half = stick 1, right half = stick 2) and steers
   *  by held deflection. */
  private buildSticks() {
    const parent = this.canvas.parentElement ?? document.body;
    const make = (): Stick => {
      const el = document.createElement("div");
      el.setAttribute("aria-hidden", "true");
      el.style.cssText =
        "position:absolute;z-index:5;display:none;width:120px;height:120px;border-radius:50%;" +
        "background:rgba(255,255,255,0.10);border:1px solid rgba(255,255,255,0.30);" +
        "box-shadow:0 6px 18px rgba(0,0,0,0.30), inset 0 0 24px rgba(255,255,255,0.06);" +
        "touch-action:none;user-select:none;-webkit-user-select:none;pointer-events:none;";
      const knob = document.createElement("div");
      knob.style.cssText =
        "position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;" +
        "border-radius:50%;background:rgba(255,255,255,0.40);border:1px solid rgba(255,255,255,0.55);" +
        "box-shadow:0 4px 12px rgba(0,0,0,0.35);";
      el.appendChild(knob);
      parent.appendChild(el);
      return { el, knob, pointerId: null, cx: 0, cy: 0, rad: 60, x: 0, y: 0 };
    };
    this.stickL = make();
    this.stickR = make();
  }

  private stickShow(stick: Stick, clientX: number, clientY: number) {
    const parent = this.canvas.parentElement;
    const rect = parent?.getBoundingClientRect();
    const px = rect ? clientX - rect.left : clientX;
    const py = rect ? clientY - rect.top : clientY;
    stick.rad = 60;
    stick.cx = clientX;
    stick.cy = clientY;
    stick.el.style.display = "block";
    stick.el.style.left = `${px - stick.rad}px`;
    stick.el.style.top = `${py - stick.rad}px`;
    stick.x = 0;
    stick.y = 0;
    stick.knob.style.transform = "translate(0px, 0px)";
  }

  private stickMove(stick: Stick, clientX: number, clientY: number) {
    let dx = (clientX - stick.cx) / stick.rad;
    let dy = (clientY - stick.cy) / stick.rad;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    stick.x = dx;
    stick.y = dy;
    stick.knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
  }

  private stickHide(stick: Stick) {
    stick.pointerId = null;
    stick.x = 0;
    stick.y = 0;
    stick.el.style.display = "none";
  }

  // ------------------------------------------------------------- input

  private inputDisposers: Array<() => void> = [];
  /** Register a listener and remember how to remove it: dispose()
   *  must leave no anonymous pointer/key handlers behind. */
  private listen(
    target: EventTarget,
    type: string,
    handler: EventListener,
    opts?: AddEventListenerOptions,
  ) {
    target.addEventListener(type, handler, opts);
    this.inputDisposers.push(() => target.removeEventListener(type, handler, opts));
  }

  private bindInput() {
    const el = this.canvas;
    el.style.touchAction = "none";

    // The wheel is the engine's own map zoom (wheelMapZoom);
    // OrbitControls' zoom is disabled, so nothing else answers it.
    // Not passive: the page must not scroll under the map.
    this.listen(
      el,
      "wheel",
      ((ev: WheelEvent) => {
        if (this.mode !== "map") return;
        ev.preventDefault();
        this.wheelMapZoom(ev);
      }) as EventListener,
      { passive: false },
    );

    this.listen(el, "pointerdown", ((ev: PointerEvent) => {
      if (this.mode === "map") {
        // Track every finger on the canvas: two of them are a
        // pinch, and pinchMapDrag dollies from their spread on the
        // move events. Only the first finger can start a tap-pick,
        // and the second finger landing cancels that tap outright —
        // if it didn't, lifting a finger after a pinch could "pick"
        // a world the player was only pinching past. OrbitControls
        // still receives the same events for what it owns: one
        // finger rotates, and two fingers PAN (its touches.TWO is
        // PAN, so it never dollies a pinch itself).
        this.mapPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (this.mapPointers.size === 2) {
          const [p0, p1] = [...this.mapPointers.values()];
          if (p0 && p1) {
            this.mapPinchDist = Math.hypot(p0.x - p1.x, p0.y - p1.y);
          }
          this.mapTapStart = null;
        } else if (ev.isPrimary) {
          this.mapTapStart = { x: ev.clientX, y: ev.clientY, pointerId: ev.pointerId };
        }
        return;
      }
      if (this.mode !== "flight" && this.mode !== "surface") return;
      if (ev.pointerType === "touch") {
        // Left half = stick 1, right half = stick 2 (or a look drag in
        // LOOK flight mode, where the right side only moves the camera).
        const leftHalf = ev.clientX <= window.innerWidth * 0.5;
        if (leftHalf) {
          if (this.stickL.pointerId !== null) return;
          this.stickL.pointerId = ev.pointerId;
          this.stickShow(this.stickL, ev.clientX, ev.clientY);
        } else if (this.mode === "flight" && this.lookSteer === "look") {
          this.dragPointerId = ev.pointerId;
          this.lastDrag = { x: ev.clientX, y: ev.clientY };
        } else {
          if (this.stickR.pointerId !== null) return;
          this.stickR.pointerId = ev.pointerId;
          this.stickShow(this.stickR, ev.clientX, ev.clientY);
        }
        return;
      }
      // Mouse: drag steers (STEER), looks (LOOK), or looks on foot.
      this.dragPointerId = ev.pointerId;
      this.lastDrag = { x: ev.clientX, y: ev.clientY };
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        // capture is a nicety, not a requirement
      }
    }) as EventListener);

    this.listen(window, "pointermove", ((ev: PointerEvent) => {
      if (this.mode === "map" && this.mapPointers.has(ev.pointerId)) {
        this.mapPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (this.mapPointers.size === 2) this.pinchMapDrag();
      }
      if (ev.pointerId === this.stickL.pointerId) {
        this.stickMove(this.stickL, ev.clientX, ev.clientY);
        return;
      }
      if (ev.pointerId === this.stickR.pointerId) {
        this.stickMove(this.stickR, ev.clientX, ev.clientY);
        return;
      }
      if (ev.pointerId !== this.dragPointerId) return;
      const dx = ev.clientX - this.lastDrag.x;
      const dy = ev.clientY - this.lastDrag.y;
      this.lastDrag = { x: ev.clientX, y: ev.clientY };
      if (this.mode === "flight") {
        if (this.lookSteer === "steer") {
          this.steerDragYaw += dx;
          this.steerDragPitch += dy;
        } else {
          this.camYaw -= dx * 0.005;
          this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * 0.004, -1.1, 1.1);
        }
      } else if (this.mode === "surface") {
        this.lookDragYaw += dx;
        this.lookDragPitch += dy;
      }
    }) as EventListener);

    const endPointer = (ev: PointerEvent) => {
      this.mapPointers.delete(ev.pointerId);
      if (this.mapPointers.size < 2) this.mapPinchDist = null;
      if (ev.pointerId === this.stickL.pointerId) this.stickHide(this.stickL);
      if (ev.pointerId === this.stickR.pointerId) this.stickHide(this.stickR);
      if (ev.pointerId === this.dragPointerId) this.dragPointerId = null;
      if (
        this.mode === "map" &&
        this.mapTapStart &&
        ev.pointerId === this.mapTapStart.pointerId
      ) {
        const moved = Math.hypot(ev.clientX - this.mapTapStart.x, ev.clientY - this.mapTapStart.y);
        // A tap tolerates a wobbly finger: up to 16px of drift still
        // counts as a tap (the old 6px cutoff turned most real taps
        // into tiny rotates and the pick never fired).
        if (moved < 16) {
          // A second tap landing right where the last one did, soon
          // after it, is a double tap: zoom a step toward the spot
          // instead of picking again. The first tap already picked
          // (and centred) anything tappable there, so nothing is
          // lost by the second one zooming.
          const last = this.mapLastTap;
          const now = performance.now();
          if (
            last &&
            now - last.t < 350 &&
            Math.hypot(ev.clientX - last.x, ev.clientY - last.y) < 48
          ) {
            this.mapLastTap = null;
            this.doubleTapMapZoom(ev.clientX, ev.clientY);
          } else {
            this.mapLastTap = { x: ev.clientX, y: ev.clientY, t: now };
            this.pickAt(ev.clientX, ev.clientY);
          }
        }
        this.mapTapStart = null;
      }
    };
    this.listen(window, "pointerup", endPointer as EventListener);
    this.listen(window, "pointercancel", endPointer as EventListener);

    this.listen(window, "keydown", ((ev: KeyboardEvent) => {
      const k = ev.key.toLowerCase();
      this.keys.add(k);
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) ev.preventDefault();
      if (k === "o" && !ev.repeat) {
        if (this.capture) this.releaseOrbit();
        else this.engageOrbit();
      }
      if (k === " " && this.mode === "surface") this.jumpLatch = true;
    }) as EventListener);
    this.listen(window, "keyup", ((ev: KeyboardEvent) => {
      this.keys.delete(ev.key.toLowerCase());
    }) as EventListener);
    this.listen(window, "blur", this.onBlur);
    this.listen(window, "resize", this.onResize);
    this.listen(window, "orientationchange", this.onOrientation);
    // The visual viewport is what the WebView actually shows; its
    // resize fires for rotations and chrome changes the window event
    // can lag or miss.
    if (window.visualViewport) {
      this.listen(window.visualViewport, "resize", this.onResize);
    }
    // The hum must not drone on in a background tab.
    this.listen(document, "visibilitychange", this.onVisibility);
    // Return signals for the context recovery (see
    // recoverAfterReturn): a WebView foregrounding does not always
    // deliver visibilitychange, so pageshow (which also covers a
    // bfcache restore) and focus carry the same check.
    this.listen(window, "pageshow", this.onPageShow);
    this.listen(window, "focus", this.onPageShow);
    this.listen(this.canvas, "webglcontextlost", this.onContextLost);
    this.listen(this.canvas, "webglcontextrestored", this.onContextRestored);
  }

  private pickAt(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    // The tap lands on the Panini display, but the scene was rendered
    // with the widened perspective camera — convert the tap into
    // that render space for the raycast, and compare the fallback
    // projections back in display space, where the finger-sized
    // radius is measured. The camera wears its widened field of view
    // for the duration, as it does in renderView.
    const baseFov = this.mapCam.fov;
    const p = paniniParams(baseFov, this.mapCam.aspect);
    displayToRenderNdc(
      this.pointerNdc,
      baseFov,
      this.mapCam.aspect,
      this.pickRenderNdc,
    );
    this.mapCam.fov = fovDegFromTan(p.tanVr);
    this.mapCam.updateProjectionMatrix();
    try {
      this.raycaster.setFromCamera(this.pickRenderNdc, this.mapCam);
      const hits = this.raycaster.intersectObjects(this.pickMeshes, false);
      const hit = hits[0];
      if (hit) {
        const id = hit.object.userData.bodyId as string;
        // Tapping a world marks it as the course target (ring +
        // course line) — and nothing else. The free map's camera
        // never moves on a tap; zooming in on it is the player's
        // own pinch, aimed wherever they point it.
        this.setTargetById(id);
        return;
      }
      // Worlds are specks a few pixels wide at whole-system range, so a
      // fingertip almost never lands exactly on one. Fall back to the
      // world whose centre projects nearest the tap, within a generous
      // finger-sized radius — a near miss still counts as picking it.
      let bestId: string | null = null;
      let bestDist = 0.12; // NDC units, ~6% of the screen from the tap
      const v = new THREE.Vector3();
      for (const node of this.nodes.values()) {
        v.copy(node.group.position).project(this.mapCam);
        if (v.z > 1) continue; // behind the camera
        this.pickRenderNdc.set(v.x, v.y);
        renderToDisplayNdc(
          this.pickRenderNdc,
          baseFov,
          this.mapCam.aspect,
          this.pickDisplayNdc,
        );
        const d = Math.hypot(
          this.pickDisplayNdc.x - this.pointerNdc.x,
          this.pickDisplayNdc.y - this.pointerNdc.y,
        );
        if (d < bestDist) {
          bestDist = d;
          bestId = node.def.id;
        }
      }
      if (bestId) this.setTargetById(bestId);
    } finally {
      this.mapCam.fov = baseFov;
      this.mapCam.updateProjectionMatrix();
    }
  }

  /**
   * Renders one view through the Panini display pass: the scene goes
   * into the target with the camera's field of view widened by the
   * headroom the warp's corners need, then the warp quad reprojects
   * it to the screen at the camera's own field of view. The camera's
   * fov is restored before returning — game logic (and the map's
   * tap picking, via the helpers above) works in display space and
   * converts where it must.
   */
  /** Dynamic near plane for the flight camera, the map's fix brought
   *  to flight: at the old fixed 0.5/112M, one depth step at 1M units
   *  is ~120,000 units, so Saturn's far ring arc and orbit lines
   *  quantised to the disc's own depth and leaked through it. The
   *  near plane now rides at a quarter of the distance to the nearest
   *  drawn surface (capped), giving depth steps of a few units at
   *  planet range. The ship itself is exempted by renderView's second
   *  pass — the chase camera sits metres from it, so a near plane
   *  scaled to the planets would clip the shuttle away. In the debris
   *  belts the cap tightens so nearby rocks are not clipped. */
  private flightNear(): number {
    let nearest = this.flightCam.position.length() - SUN_R;
    for (const node of this.nodes.values()) {
      const d =
        this.flightCam.position.distanceTo(node.group.position) -
        displayRadius(node.def);
      if (d < nearest) nearest = d;
    }
    const radial = Math.hypot(this.flightCam.position.x, this.flightCam.position.z);
    const inBelt =
      (radial > 2400000 && radial < 4700000 && Math.abs(this.flightCam.position.y) < 400000) ||
      (radial > 18000000 && radial < 31000000 && Math.abs(this.flightCam.position.y) < 3000000);
    const cap = inBelt ? 1200 : 60000;
    return THREE.MathUtils.clamp(nearest * 0.25, 0.5, cap);
  }

  private renderView(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const p = paniniParams(cam.fov, cam.aspect);
    const baseFov = cam.fov;
    const baseNear = cam.near;
    cam.fov = fovDegFromTan(p.tanVr);
    this.renderer.setRenderTarget(this.renderTarget);
    try {
      if (scene === this.scene && cam === this.flightCam) {
        cam.near = this.flightNear();
        cam.updateProjectionMatrix();
        if (this.ship.visible) {
          // Pass 1: the world, with the dynamic near plane, ship held
          // out. Pass 2: depth cleared, near back to 0.5, only the
          // ship — so occlusion among planets/rings/lines is exact at
          // any range and the shuttle metres from the camera is never
          // clipped. (A planet between camera and ship cannot occur:
          // collision keeps the ship outside every surface and the
          // camera rides 8.5 units behind it.)
          this.ship.visible = false;
          try {
            this.renderer.render(scene, cam);
          } finally {
            this.ship.visible = true;
          }
          const hidden: THREE.Object3D[] = [];
          for (const child of scene.children) {
            if (child !== this.ship && child.visible && !(child instanceof THREE.Light)) {
              child.visible = false;
              hidden.push(child);
            }
          }
          cam.near = 0.5;
          cam.updateProjectionMatrix();
          this.renderer.autoClear = false;
          // The sky background is a depth-test-free quad three.js
          // draws first; left in place it would paint over pass 1.
          const bg = scene.background;
          scene.background = null;
          try {
            this.renderer.clearDepth();
            this.renderer.render(scene, cam);
          } finally {
            scene.background = bg;
            this.renderer.autoClear = true;
            for (const child of hidden) child.visible = true;
          }
        } else {
          this.renderer.render(scene, cam);
        }
      } else {
        cam.updateProjectionMatrix();
        this.renderer.render(scene, cam);
      }
    } finally {
      // Restore even on a render fault, so a thrown frame cannot
      // compound the widened fov into the next one.
      cam.fov = baseFov;
      cam.near = baseNear;
      cam.updateProjectionMatrix();
    }
    const u = this.warpMat.uniforms;
    u.uTanV!.value = p.tanV;
    u.uTanH!.value = p.tanH;
    u.uTanVr!.value = p.tanVr;
    u.uTanHr!.value = p.tanHr;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.warpScene, this.warpCam);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.fittedW = this.canvas.clientWidth;
    this.fittedH = this.canvas.clientHeight;
    // Lite mode's only lever on size: the pixel ratio shrinks so the
    // drawing buffer's long edge stays at LITE_MAX_EDGE device
    // pixels. The CSS box — and therefore the layout, the camera
    // aspect, and every tap target — is untouched.
    const baseRatio = Math.min(window.devicePixelRatio || 1, 2);
    const ratio = this.liteMode
      ? Math.min(baseRatio, LITE_MAX_EDGE / Math.max(w, h))
      : baseRatio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.renderTarget.setSize(buffer.x, buffer.y);
    const aspect = w / h;
    this.flightCam.aspect = aspect;
    // A portrait frame squeezes the horizontal field of view: at the
    // landscape 58° vertical angle an iPhone-width screen sees barely
    // 29° across, so worlds the wide frame holds easily fall out of
    // it sideways. In portrait, widen the vertical angle until the
    // frame is ~53° across (capped at 96° vertical) — the narrow
    // screen gets back the sideways vision the wide one takes for
    // granted. Landscape keeps the original 58°.
    this.flightCam.fov =
      aspect >= 1
        ? 58
        : Math.min(
            96,
            Math.max(
              58,
              THREE.MathUtils.radToDeg(
                2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(26.5)) / aspect),
              ),
            ),
          );
    this.flightCam.updateProjectionMatrix();
    this.mapCam.aspect = w / h;
    this.mapCam.updateProjectionMatrix();
    this.surface?.setAspect(w / h);
  }

  /**
   * Coming back to the screen. iOS purges the GPU process while an
   * app is backgrounded, which drops the WebGL context — and in the
   * iPhone app's WebView the browser then frequently never fires
   * webglcontextrestored when the player returns. three.js recovers
   * only on that event; without it every render silently no-ops and
   * the canvas stays black for good (the player's "use the screen,
   * come back to it, it's just black"). So every return signal runs
   * this check and actively asks for the context back. If two asks
   * don't revive it, reload the page once: the discovery log lives
   * on the server, so a fresh page costs only the current flight,
   * and the timestamp guard keeps a genuinely dead GPU from
   * looping the reload.
   */
  private recoverAfterReturn() {
    if (this.disposed) return;
    if (this.contextIsLost()) {
      this.restoreWithRetries();
    } else {
      // The purge can also land a beat after the return signal;
      // one deferred re-check catches a loss that arrives late.
      this.armRecoverTimer(600, () => {
        if (this.contextIsLost()) this.restoreWithRetries();
      });
    }
  }

  private restoreWithRetries() {
    this.clearRecoverTimers();
    this.tryRestoreContext();
    this.armRecoverTimer(1200, () => {
      if (!this.contextIsLost()) return;
      this.tryRestoreContext();
      this.armRecoverTimer(2500, () => {
        if (this.contextIsLost()) this.reloadOnce();
      });
    });
  }

  private contextIsLost(): boolean {
    try {
      return this.renderer.getContext().isContextLost();
    } catch {
      return this.contextLost;
    }
  }

  private tryRestoreContext() {
    try {
      this.renderer.forceContextRestore();
    } catch {
      // No WEBGL_lose_context extension to ask with; the reload
      // fallback in restoreWithRetries is the remaining way back.
    }
  }

  private armRecoverTimer(ms: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.recoverTimers = this.recoverTimers.filter((t) => t !== id);
      fn();
    }, ms);
    this.recoverTimers.push(id);
  }

  private clearRecoverTimers() {
    for (const id of this.recoverTimers) window.clearTimeout(id);
    this.recoverTimers = [];
  }

  private reloadOnce() {
    const KEY = "sol-context-reload-at";
    try {
      const last = Number(sessionStorage.getItem(KEY) ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return; // no storage → never risk a reload loop
    }
    window.location.reload();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const disposeListener of this.inputDisposers) disposeListener();
    this.inputDisposers = [];
    this.clearRecoverTimers();
    this.audio.dispose();
    this.controls.dispose();
    this.renderTarget.dispose();
    this.warpMat.dispose();
    this.warpScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.surface?.dispose();
    this.stickL?.el.remove();
    this.stickR?.el.remove();
    this.renderer.dispose();
  }
}
