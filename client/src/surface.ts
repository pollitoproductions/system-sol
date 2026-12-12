// Surface exploration — the planet-game mode (Vocabulario Español's globe,
// rebuilt for each landable world in System: Sol).
//
// The world is a sphere you walk on first-person: the player is a unit
// normal on the sphere plus a yaw/pitch, terrain height comes from a
// seeded noise function, and the camera rides at terrain height + eye
// height with "up" = the surface normal — exactly the planet game's
// model. Over the noise sits a seeded field of impact craters —
// rimmed bowls with ejecta aprons, dense on the old airless worlds
// (the Moon, Callisto, the asteroids), sparse and shallow where the
// real surface is young or resurfaced (Europa, Titan, Deimos), none
// at all on volcanic Io or eroded Earth. Scenery (pines, rocks, ice
// crystals) is scattered over the surface along the normals, and the
// body's two discoveries stand out in the landscape as tall light
// beacons: walk to one to log it.

import * as THREE from "three";
import type { BodyDef } from "./planets";
import { buildShipModel } from "./shipModel";
import {
  BARK_TEXTURE,
  FOLIAGE_TEXTURE,
  GRASS_TEXTURE,
  ICE_TEXTURE,
  ROCK_TEXTURE,
  WATER_TEXTURE,
  loadPhotoTexture,
} from "./textures";

// ---------------------------------------------------------------------
// Ground textures: real photographs, loaded from the local
// texture folder (see DATA-PLAN.md). The tiles load by stable
// relative paths — textures/<filename>, wired up in
// ./textures.ts — they
// used to be packed there as base64 data URIs so the text-only
// repo push could carry them as source. The grass, foliage, rock,
// water and bark tiles are the Vocabulario Español planet game's
// own surface textures (512×512 mirror-tiled photographs, lifted
// from the class build's game.html at the player's request); the
// ice tile is an aerial photograph of Lake Baikal's cracked ice
// sheet — the one tile still packed as a data URI in textures.ts,
// because the local texture package holds no ice ground tile.
// All tile seamlessly under mirrored repeat. The water
// tile is the planet game's liquid-water photograph: on Earth it
// skins the sea sphere and the discovery lake, the way the planet
// game skins its own lakes (white tint, repeat 24×12). The bark
// tile skins the pine trunks, as it does every trunk there.
//
// A texture MULTIPLIES the terrain's vertex colours, and the photos
// are not equally bright — the grass averages ~0.79 luminance, the ice
// ~0.43, the rock ~0.25 — so each palette carries a `boost` that
// brings its ground back to the brightness the flat colours had, and
// differs per ice world so Europa, Enceladus and Pluto don't share
// one uniform ice: the boost and the palette's own vertex colours
// together give Europa paler, warmer ice, Enceladus the brightest
// white-blue, Pluto a dimmer cream.

const textureCache = new Map<string, THREE.Texture>();

function groundTexture(url: string, rx: number, ry: number): THREE.Texture {
  const key = `${url}|${rx}|${ry}`;
  const hit = textureCache.get(key);
  if (hit) return hit;
  const tex = loadPhotoTexture(url);
  tex.wrapS = THREE.MirroredRepeatWrapping;
  tex.wrapT = THREE.MirroredRepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

type GroundKind = "grass" | "rock" | "ice";

const GROUND_URL: Record<GroundKind, string> = {
  grass: GRASS_TEXTURE,
  rock: ROCK_TEXTURE,
  ice: ICE_TEXTURE,
};

export interface SurfaceControl {
  /** -1..1 forward/back movement (W/S, left stick). */
  moveFwd: number;
  /** -1..1 strafe (A/D, left stick). */
  moveRight: number;
  /** Mouse-drag look deltas accumulated since last frame (pixels). */
  lookDX: number;
  lookDY: number;
  /** Right stick, -1..1, screen coords (down = positive Y). */
  lookStickX: number;
  lookStickY: number;
  sprint: boolean;
  /** Held to jump (Space or the JUMP button), planet-game style. */
  jump: boolean;
}

interface Palette {
  low: number;
  mid: number;
  high: number;
  peak: number;
  water: number | null;
  waterColor: number;
  sky: number;
  scatter: "pine" | "rock" | "crystal";
  scatterColor: number;
  scatterAccent: number;
  /** Which photograph the ground wears (see groundTexture). */
  ground: GroundKind;
  /** Brightness compensation for that photograph (see above). */
  boost: number;
}

const PALETTES: Record<string, Palette> = {
  earth: {
    low: 0xc9b078, mid: 0x3f9142, high: 0x707a68, peak: 0xeef3f6,
    water: 0.30, waterColor: 0x1d5fae, sky: 0x87b5e5,
    scatter: "pine", scatterColor: 0x2c6e35, scatterAccent: 0x7d7468,
    ground: "grass", boost: 1.15,
  },
  mars: {
    low: 0x7e3520, mid: 0xb3552f, high: 0xd08050, peak: 0xecd3ac,
    water: null, waterColor: 0, sky: 0x2a140c,
    scatter: "rock", scatterColor: 0x8a4526, scatterAccent: 0x6e3a20,
    ground: "rock", boost: 2.6,
  },
  moon: {
    low: 0x5f5f5a, mid: 0x8f8f89, high: 0xb5b5ad, peak: 0xdeded6,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x8f8f89, scatterAccent: 0x6a6a64,
    ground: "rock", boost: 2.6,
  },
  mercury: {
    low: 0x5d5044, mid: 0x857463, high: 0xab9a83, peak: 0xcfc0a8,
    water: null, waterColor: 0, sky: 0x0a0806,
    scatter: "rock", scatterColor: 0x7a6a58, scatterAccent: 0x5d5044,
    ground: "rock", boost: 2.6,
  },
  titan: {
    low: 0x8a4d16, mid: 0xc07f2a, high: 0xdda347, peak: 0xf4d488,
    water: 0.30, waterColor: 0x274b4f, sky: 0x4a2f10,
    scatter: "rock", scatterColor: 0x9c6a24, scatterAccent: 0x75501c,
    ground: "rock", boost: 2.6,
  },
  ceres: {
    low: 0x554c42, mid: 0x7d7264, high: 0xa29885, peak: 0xd8cfb8,
    water: null, waterColor: 0, sky: 0x070605,
    scatter: "rock", scatterColor: 0x776c5e, scatterAccent: 0x554c42,
    ground: "rock", boost: 2.6,
  },
  io: {
    low: 0x8a6d1f, mid: 0xc9a227, high: 0xe3cf6a, peak: 0xf7ecc8,
    water: null, waterColor: 0, sky: 0x0a0803,
    scatter: "rock", scatterColor: 0x4a3a20, scatterAccent: 0xd96c2c,
    ground: "rock", boost: 2.6,
  },
  europa: {
    low: 0x9a8a76, mid: 0xcfc0a8, high: 0xe8e0cc, peak: 0xffffff,
    water: null, waterColor: 0, sky: 0x060608,
    scatter: "crystal", scatterColor: 0xdfe8ee, scatterAccent: 0xb08954,
    ground: "ice", boost: 1.9,
  },
  ganymede: {
    low: 0x5d564c, mid: 0x8a8175, high: 0xb5ab9c, peak: 0xe8e2d4,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x7d7466, scatterAccent: 0x5d564c,
    ground: "rock", boost: 2.6,
  },
  callisto: {
    low: 0x4a423a, mid: 0x6e6459, high: 0x948a7c, peak: 0xcfc6b4,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x655b4f, scatterAccent: 0x4a423a,
    ground: "rock", boost: 2.6,
  },
  enceladus: {
    low: 0xb9c8d4, mid: 0xdfe9f2, high: 0xf2f7fb, peak: 0xffffff,
    water: null, waterColor: 0, sky: 0x04060a,
    scatter: "crystal", scatterColor: 0xeaf4fc, scatterAccent: 0x9fc4de,
    ground: "ice", boost: 2.4,
  },
  charon: {
    low: 0x5f564c, mid: 0x877c6e, high: 0xada191, peak: 0xd9d0bf,
    water: null, waterColor: 0, sky: 0x070608,
    scatter: "rock", scatterColor: 0x7a7061, scatterAccent: 0x5f564c,
    ground: "rock", boost: 2.6,
  },
  triton: {
    low: 0x8a6a52, mid: 0xbd9a76, high: 0xdec7a6, peak: 0xf8eeda,
    water: null, waterColor: 0, sky: 0x090608,
    scatter: "crystal", scatterColor: 0xe9dcc6, scatterAccent: 0x9a7a5c,
    ground: "ice", boost: 2.1,
  },
  pluto: {
    low: 0x7d6244, mid: 0xab8c60, high: 0xdbc49c, peak: 0xf8efdb,
    water: null, waterColor: 0, sky: 0x0b0d12,
    scatter: "crystal", scatterColor: 0xcfe4f2, scatterAccent: 0xab8c60,
    ground: "ice", boost: 2.0,
  },
  vesta: {
    low: 0x5a5049, mid: 0x847a6e, high: 0xaaa091, peak: 0xd9d2c2,
    water: null, waterColor: 0, sky: 0x070605,
    scatter: "rock", scatterColor: 0x7d7466, scatterAccent: 0x554c42,
    ground: "rock", boost: 2.6,
  },
  phobos: {
    low: 0x4c423a, mid: 0x6f6154, high: 0x948678, peak: 0xc4b6a4,
    water: null, waterColor: 0, sky: 0x060505,
    scatter: "rock", scatterColor: 0x6a5a4c, scatterAccent: 0x453a31,
    ground: "rock", boost: 2.6,
  },
  deimos: {
    // The smooth sister: one quiet grey-brown dust tone end to
    // end, a touch paler than Phobos — the blanket that filled
    // its craters in, as terrain.
    low: 0x554a41, mid: 0x7d6f61, high: 0xa2937f, peak: 0xd8cbb4,
    water: null, waterColor: 0, sky: 0x060505,
    scatter: "rock", scatterColor: 0x776857, scatterAccent: 0x554a41,
    ground: "rock", boost: 2.6,
  },
  mimas: {
    low: 0x9aa4ac, mid: 0xc3ccd2, high: 0xe6ecef, peak: 0xffffff,
    water: null, waterColor: 0, sky: 0x04060a,
    scatter: "crystal", scatterColor: 0xdfe7ec, scatterAccent: 0x9fb2c0,
    ground: "ice", boost: 2.2,
  },
  iapetus: {
    // Two-tone underfoot too: dark coal-brown lows rising to bright
    // icy highs, the moon's split personality in the terrain itself.
    low: 0x3e362e, mid: 0x7a6f60, high: 0xb5aa98, peak: 0xf2ead9,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x6e6152, scatterAccent: 0x3e362e,
    ground: "rock", boost: 2.6,
  },
  eros: {
    low: 0x66543c, mid: 0x8f764f, high: 0xb59a6d, peak: 0xddc491,
    water: null, waterColor: 0, sky: 0x070503,
    scatter: "rock", scatterColor: 0x84683f, scatterAccent: 0x5d4a2c,
    ground: "rock", boost: 2.6,
  },
  bennu: {
    low: 0x35322e, mid: 0x55524c, high: 0x7a766e, peak: 0xa8a49a,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x4c4a45, scatterAccent: 0x35322e,
    ground: "rock", boost: 2.6,
  },
  ryugu: {
    low: 0x3a352f, mid: 0x5d564d, high: 0x847e72, peak: 0xada696,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x514c44, scatterAccent: 0x3a352f,
    ground: "rock", boost: 2.6,
  },
};

const R = 260; // surface-world sphere radius (world units)
const TERRAIN_H = 30; // terrain height amplitude
const BASE_FRAC = 0.34; // height fraction that maps to radius R
const EYE = 2.4; // eye height above the terrain
const WALK_ANG = 0.045; // rad/s walking (angular, like the planet game)
const SPRINT_MULT = 2.3;
const COLLECT_ANG = 0.05; // rad from a beacon centre that counts as found
// Jumping, planet-game style: one takeoff speed everywhere, but each
// world's gravity decides how high and floaty the hop feels — a small
// hop on Earth, a long slow bound on the Moon or Pluto.
const JUMP_V = 9; // units/s at takeoff
const GRAVITY: Record<string, number> = {
  earth: 22, mars: 11, moon: 6, mercury: 10, titan: 7, pluto: 4.5,
  ceres: 5, io: 7, europa: 6, ganymede: 6, callisto: 6, enceladus: 4, charon: 4.5, triton: 5,
  // The newest worlds: the little rubble piles (Bennu, Ryugu)
  // barely hold a walker down at all — the longest, floatiest
  // bounds in the game — and Phobos and Eros are nearly as weak.
  vesta: 5, phobos: 3, deimos: 2.5, mimas: 4, iapetus: 4.5, eros: 3, bennu: 2.5, ryugu: 2.5,
};
const DEFAULT_GRAVITY = 14;

// ---------------------------------------------------------------------
// Ambient crater fields: the craters scattered all over a world,
// beyond the two sculpted discovery features below. Each world gets
// the density its real surface carries — the Moon and Callisto are
// saturated, Mars carries a moderate scattering (its southern
// highlands are heavily cratered, its northern plains much less),
// the asteroids and small moons are cratered end to end, and the
// young or resurfaced worlds stay nearly clean: Europa's ice is too
// young, Titan's craters are few and eroded, Deimos's are filled in
// by its dust blanket (many, but shallow and soft), Io has none at
// all (volcanoes pave it over) and Earth's are erased by erosion and
// oceans. `count` craters are seeded over the whole sphere with
// radii between `min` and `max` radians (skewed small, the way real
// size distributions run: many little ones, a few big basins),
// `depth` scales how deep they cut, and `rough` adds fine noise
// octaves so the ground between craters has varied topography under-
// foot instead of reading smooth. At R = 260 a 0.05 rad crater is
// ~26 units across and cuts ~3 units deep — a landform you walk
// down into, not a dimple.

interface CraterFieldSpec {
  count: number;
  min: number;
  max: number;
  depth: number;
  rough: number;
  /** Ultra-massive basins on top of the regular field: a handful
   *  of giants with rim radius 0.15 rad up to `giantMax` — over a
   *  hundred units across, the Hellas / South Pole–Aitken class of
   *  landform you cross like a country, not a bowl. */
  giants?: number;
  giantMax?: number;
}

const CRATER_FIELDS: Record<string, CraterFieldSpec> = {
  earth: { count: 0, min: 0.032, max: 0.11, depth: 1, rough: 0 },
  mars: { count: 115, min: 0.035, max: 0.13, depth: 0.85, rough: 1.15, giants: 4, giantMax: 0.23 },
  moon: { count: 200, min: 0.032, max: 0.125, depth: 1, rough: 1.25, giants: 5, giantMax: 0.23 },
  mercury: { count: 185, min: 0.032, max: 0.12, depth: 1, rough: 1.25, giants: 5, giantMax: 0.22 },
  titan: { count: 16, min: 0.035, max: 0.10, depth: 0.5, rough: 0.25, giants: 1, giantMax: 0.17 },
  ceres: { count: 135, min: 0.032, max: 0.115, depth: 0.9, rough: 1.1, giants: 3, giantMax: 0.19 },
  io: { count: 0, min: 0.032, max: 0.11, depth: 1, rough: 0.45 },
  europa: { count: 14, min: 0.03, max: 0.07, depth: 0.55, rough: 0.3 },
  ganymede: { count: 115, min: 0.032, max: 0.11, depth: 0.8, rough: 1.0, giants: 3, giantMax: 0.20 },
  callisto: { count: 215, min: 0.032, max: 0.125, depth: 0.9, rough: 1.25, giants: 6, giantMax: 0.23 },
  enceladus: { count: 55, min: 0.03, max: 0.09, depth: 0.7, rough: 0.5 },
  charon: { count: 95, min: 0.032, max: 0.11, depth: 0.85, rough: 1.1, giants: 2, giantMax: 0.18 },
  triton: { count: 25, min: 0.03, max: 0.08, depth: 0.6, rough: 0.55 },
  pluto: { count: 75, min: 0.032, max: 0.11, depth: 0.8, rough: 0.9, giants: 2, giantMax: 0.19 },
  vesta: { count: 145, min: 0.032, max: 0.12, depth: 0.95, rough: 1.2, giants: 2, giantMax: 0.18 },
  phobos: { count: 125, min: 0.03, max: 0.10, depth: 0.9, rough: 1.1, giants: 1, giantMax: 0.16 },
  deimos: { count: 75, min: 0.03, max: 0.09, depth: 0.38, rough: 0.35 },
  mimas: { count: 175, min: 0.032, max: 0.11, depth: 0.95, rough: 1.2, giants: 2, giantMax: 0.18 },
  iapetus: { count: 155, min: 0.032, max: 0.12, depth: 0.9, rough: 1.15, giants: 3, giantMax: 0.20 },
  eros: { count: 85, min: 0.03, max: 0.10, depth: 0.8, rough: 1.0, giants: 1, giantMax: 0.16 },
  bennu: { count: 50, min: 0.03, max: 0.08, depth: 0.7, rough: 1.2 },
  ryugu: { count: 60, min: 0.03, max: 0.09, depth: 0.75, rough: 1.15 },
};

const DEFAULT_CRATER_FIELD: CraterFieldSpec = {
  count: 90, min: 0.032, max: 0.11, depth: 0.85, rough: 0.9,
};

/** One ambient crater, precomputed for the height-field query. */
interface Crater {
  x: number;
  y: number;
  z: number;
  /** Rim radius, radians (≈ chord on the unit sphere). */
  size: number;
  /** Bowl depth in height-frac units. */
  depth: number;
  /** Raised-rim height in height-frac units. */
  rim: number;
  /** Rim width as a fraction of size: fresh craters sharp, old soft. */
  sigma: number;
  /** Central-peak height (big craters only), height-frac units. */
  peak: number;
  /** How strongly the ejecta brightens / floor darkens the ground. */
  tintScale: number;
  /** cos(reach): a point with a smaller dot product is untouched. */
  cosReach: number;
}

// Craters are bucketed into a coarse 3D grid so a height query only
// tests the handful of craters in neighbouring cells instead of the
// whole field — the terrain build asks ~140k times. The cell is
// wider than a regular crater's reach (0.13 × 1.75 ≈ 0.23), so the
// 27 neighbouring cells always cover every regular crater that can
// matter; the few ultra-massive giants reach farther than a cell,
// so they sit outside the grid and are tested on every query.
const CRATER_CELL = 0.24;
const CRATER_GRID_N = 10; // cells per axis, covering [-1.2, 1.2]

/** For each grid cell, the keys of itself and its 26 neighbours —
 *  precomputed once so a height query is a flat loop over keys. */
const CRATER_NEIGHBORS: number[][] = (() => {
  const lists: number[][] = [];
  for (let ix = 0; ix < CRATER_GRID_N; ix++) {
    for (let iy = 0; iy < CRATER_GRID_N; iy++) {
      for (let iz = 0; iz < CRATER_GRID_N; iz++) {
        const keys: number[] = [];
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              const jx = ix + dx, jy = iy + dy, jz = iz + dz;
              if (jx < 0 || jy < 0 || jz < 0) continue;
              if (jx >= CRATER_GRID_N || jy >= CRATER_GRID_N || jz >= CRATER_GRID_N) continue;
              keys.push((jx * CRATER_GRID_N + jy) * CRATER_GRID_N + jz);
            }
          }
        }
        lists.push(keys);
      }
    }
  }
  return lists;
})();

// ---------------------------------------------------------------------
// Discovery features: most of each world's two discoveries are real terrain,
// sculpted into the height field at the beacon sites — not just a
// beam of light over flat ground. Olympus Mons is a broad shield
// volcano with a caldera you climb; Valles Marineris is a canyon you
// can walk down into; Caloris and Valhalla are craters (Valhalla with
// its concentric rings); Europa's red cracks and Enceladus's tiger
// stripes are grooves cut into the ice and tinted; Sputnik Planitia
// is a smooth bright basin; Mordor is a dark cap. Sizes are angular
// (radians on the surface sphere): at R = 260 a 0.10 rad feature is
// ~26 units across and a 0.40 height-frac is ~12 units tall — land-
// forms that read at walking scale, rising or dropping away as you
// approach, not pebbles and not planet-wide swells. `size` is the
// feature's radius (a canyon's half-width), `height` its strength in
// height-frac units, `length` the half-length of the linear features,
// `angle` their direction in the site's tangent plane.

type FeatureKind =
  | "mountain" | "crater" | "rings" | "canyon" | "crack" | "stripes"
  | "lake" | "geyser" | "mare" | "heart" | "darkcap" | "grove"
  | "caldera" | "spots";

interface FeatureSpec {
  kind: FeatureKind;
  size: number;
  height: number;
  length?: number;
  angle?: number;
  caldera?: boolean;
  tint?: number;
  tintAmt?: number;
}

/** Index-matched to each body's two discoveries in planets.ts. */
const FEATURES: Record<string, [FeatureSpec, FeatureSpec]> = {
  mercury: [
    { kind: "crater", size: 0.13, height: 0.30 },
    { kind: "crater", size: 0.09, height: 0.26, tint: 0xdff2ff, tintAmt: 0.6 },
  ],
  earth: [
    { kind: "grove", size: 0.11, height: 0.10, tint: 0x2e7d32, tintAmt: 0.5 },
    { kind: "lake", size: 0.10, height: 0.16 },
  ],
  moon: [
    { kind: "mare", size: 0.13, height: 0, tint: 0x3a3a38, tintAmt: 0.65 },
    { kind: "crater", size: 0.10, height: 0.28 },
  ],
  mars: [
    // Olympus Mons is the tallest volcano in the solar system, so in
    // game it is HUGE on purpose: ~48 units of summit above the
    // surrounding plains (eye height is 2.4) — it towers over the
    // walker and takes a real climb, not a stroll up a rise.
    { kind: "mountain", size: 0.15, height: 1.6, caldera: true },
    { kind: "canyon", size: 0.055, height: 0.34, length: 0.30, angle: 0.7, tint: 0x6e2f1a, tintAmt: 0.45 },
  ],
  ceres: [
    { kind: "spots", size: 0.10, height: 0.26 },
    { kind: "mountain", size: 0.105, height: 0.62, caldera: true },
  ],
  io: [
    { kind: "caldera", size: 0.11, height: 0.24 },
    { kind: "mountain", size: 0.12, height: 0.55 },
  ],
  europa: [
    { kind: "mare", size: 0.12, height: 0, tint: 0xe8eef2, tintAmt: 0.35 },
    { kind: "crack", size: 0.028, height: 0.10, length: 0.26, angle: -0.5, tint: 0x9a4a26, tintAmt: 0.8 },
  ],
  ganymede: [
    { kind: "mountain", size: 0.12, height: 0.6 },
    { kind: "crater", size: 0.10, height: 0.26 },
  ],
  callisto: [
    { kind: "rings", size: 0.085, height: 0.30 },
    { kind: "crater", size: 0.11, height: 0.28 },
  ],
  enceladus: [
    { kind: "stripes", size: 0.030, height: 0.09, length: 0.24, angle: 0.3, tint: 0xa8d8ff, tintAmt: 0.55 },
    { kind: "geyser", size: 0.05, height: 0.05, tint: 0xeaf6ff, tintAmt: 0.5 },
  ],
  titan: [
    { kind: "mare", size: 0.12, height: 0, tint: 0x8a6a3a, tintAmt: 0.4 },
    { kind: "lake", size: 0.11, height: 0.15 },
  ],
  pluto: [
    { kind: "heart", size: 0.17, height: 0, tint: 0xf4ead2, tintAmt: 0.5 },
    { kind: "mountain", size: 0.115, height: 0.62 },
  ],
  charon: [
    { kind: "darkcap", size: 0.14, height: 0.03, tint: 0x4a2c1c, tintAmt: 0.7 },
    { kind: "canyon", size: 0.05, height: 0.30, length: 0.26, angle: 1.1 },
  ],
  triton: [
    { kind: "crater", size: 0.11, height: 0.26, tint: 0x8a9455, tintAmt: 0.5 },
    { kind: "geyser", size: 0.05, height: 0.05, tint: 0x3a3129, tintAmt: 0.65 },
  ],
  vesta: [
    // Rheasilvia first, then the older Veneneia basin beneath it:
    // two great craters, one nested in the other.
    { kind: "crater", size: 0.16, height: 0.34 },
    { kind: "crater", size: 0.12, height: 0.28 },
  ],
  phobos: [
    // Stickney, then the grooves radiating away from it.
    { kind: "crater", size: 0.15, height: 0.32 },
    { kind: "crack", size: 0.026, height: 0.09, length: 0.26, angle: 0.4, tint: 0x3a3129, tintAmt: 0.5 },
  ],
  deimos: [
    // Swift, the biggest of the filled-in craters: a shallow,
    // softened bowl — the dust blanket has done its work, so it
    // stands far lower than Stickney or Herschel. Then the
    // bright patches: pale dust showing through, tinted bright
    // over a barely-there rise.
    { kind: "crater", size: 0.11, height: 0.15 },
    { kind: "spots", size: 0.12, height: 0.07, tint: 0xf5ecd9, tintAmt: 0.6 },
  ],
  mimas: [
    // Herschel, a third of the moon wide; a plainer crater field
    // keeps the second beacon company.
    { kind: "crater", size: 0.16, height: 0.36 },
    { kind: "crater", size: 0.10, height: 0.26 },
  ],
  iapetus: [
    // The dark hemisphere as a coal-brown cap, then the equatorial
    // ridge as a climbable mountain wall.
    { kind: "darkcap", size: 0.16, height: 0.02, tint: 0x2e2118, tintAmt: 0.8 },
    { kind: "mountain", size: 0.13, height: 0.5 },
  ],
  eros: [
    // Index-matched to the discoveries: first the smooth dust
    // "pond" NEAR came down beside (first orbit, first landing),
    // then Himeros, the great saddle.
    { kind: "mare", size: 0.12, height: 0, tint: 0xc9ae7d, tintAmt: 0.35 },
    { kind: "crater", size: 0.14, height: 0.30 },
  ],
  bennu: [
    // Index-matched to the discoveries: first the equatorial bulge
    // of the spinning top itself (a top made of rubble), then
    // Nightingale's crater.
    { kind: "mountain", size: 0.12, height: 0.4 },
    { kind: "crater", size: 0.11, height: 0.26 },
  ],
  ryugu: [
    // The equatorial ridge first — the top's rim — then the
    // artificial crater Hayabusa2 blasted out.
    { kind: "mountain", size: 0.13, height: 0.45 },
    { kind: "crater", size: 0.11, height: 0.26 },
  ],
};

const DEFAULT_FEATURES: [FeatureSpec, FeatureSpec] = [
  { kind: "crater", size: 0.10, height: 0.28 },
  { kind: "mountain", size: 0.115, height: 0.6 },
];

interface FeatureFrame {
  spec: FeatureSpec;
  anchor: THREE.Vector3;
  east: THREE.Vector3;
  north: THREE.Vector3;
  /** Beyond this angular distance the feature has no effect. */
  reach: number;
  /** cos(reach) with margin, for a cheap dot-product reject before
   *  the local-frame math — the terrain build asks ~140k times and
   *  almost every point is far from both features. */
  cosReach: number;
  /** cos(size) with margin, the same reject for the tint damp. */
  cosSize: number;
  /** cos/sin of the feature's long-axis angle, precomputed. */
  ca: number;
  sa: number;
  tintColor: THREE.Color | null;
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFromId(id: string): number {
  let s = 11;
  for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) % 100000;
  return s;
}

/** Uniform direction on the sphere from a seeded RNG — geography
 *  drawn this way is identical on every visit. (THREE's
 *  randomDirection is unseeded: peaks/bowls/scatter drawn with it
 *  moved between landings and could sit on a discovery or the
 *  shuttle.) */
function seededDirection(rnd: () => number): THREE.Vector3 {
  const z = rnd() * 2 - 1;
  const phi = rnd() * Math.PI * 2;
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  return new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), z);
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

interface Beacon {
  normal: THREE.Vector3;
  index: number;
  found: boolean;
  group: THREE.Group;
  gem: THREE.Mesh;
}

export class SurfaceWorld {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  foundCount = 0;

  private def: BodyDef;
  private palette: Palette;
  private craterSpec: CraterFieldSpec;
  private craters: Crater[] = [];
  /** The ultra-massive basins, tested on every height query. */
  private giantCraters: Crater[] = [];
  private craterGrid: (number[] | null)[] = [];
  private heightFrac: (nx: number, ny: number, nz: number) => number;
  /** Height plus the crater field's ground tint (bright ejecta,
   *  dark floors) at the same point, for the terrain colouring. */
  private heightParts: (
    nx: number, ny: number, nz: number,
  ) => { frac: number; tint: number };
  private landingNormal: THREE.Vector3;
  private flatFrac: number;

  private playerNormal: THREE.Vector3;
  private sphereYaw = 0;
  private spherePitch = 0;
  private jumpH = 0; // height above the terrain while airborne
  private jumpV = 0; // vertical velocity while airborne
  private persistentEast = new THREE.Vector3(1, 0, 0);
  private smoothCamR = -1;

  private beacons: Beacon[] = [];
  private featureFrames: FeatureFrame[] = [];
  private plumes: { group: THREE.Group; mats: THREE.MeshBasicMaterial[]; phase: number }[] = [];
  private lavaMats: THREE.MeshBasicMaterial[] = [];
  private suitLight: THREE.PointLight | null = null;
  private time = 0;
  private disposables: { dispose: () => void }[] = [];

  private lite: boolean;
  private alreadyFound: boolean;

  constructor(
    def: BodyDef,
    landingNormal: THREE.Vector3,
    private events: { onDiscoveryFound: (index: number) => void },
    opts: { lite?: boolean; alreadyFound?: boolean } = {},
  ) {
    this.lite = opts.lite ?? false;
    this.alreadyFound = opts.alreadyFound ?? false;
    this.def = def;
    this.palette = PALETTES[def.id] ?? PALETTES.moon!;
    this.craterSpec = CRATER_FIELDS[def.id] ?? DEFAULT_CRATER_FIELD;
    this.landingNormal = landingNormal.clone().normalize();
    this.playerNormal = this.landingNormal.clone();

    // --- seeded terrain height field (planet-game style trig noise) ---
    const seed = seedFromId(def.id);
    const rnd = mulberry(seed * 7919 + 13);
    const s1 = rnd() * 6.28, s2 = rnd() * 6.28, s3 = rnd() * 6.28;
    // Feature frames first, so peaks/bowls can be kept clear of the
    // discovery sites (and the landing spot) below.
    this.featureFrames = this.buildFeatureFrames();
    const keepClear = [
      this.landingNormal,
      ...this.featureFrames.map((f) => f.anchor),
    ];
    // A peak/bowl's strength fades out near a kept-clear site: the
    // mountain itself is seeded per body (same place every visit),
    // but it can never sit on a discovery or the shuttle, wherever
    // the player happens to touch down.
    const clearDamp = (d: THREE.Vector3) => {
      let damp = 1;
      for (const site of keepClear) {
        const ang = Math.acos(Math.max(-1, Math.min(1, d.dot(site))));
        damp = Math.min(damp, smoothstep(0.16, 0.42, ang));
      }
      return damp;
    };
    const peaks: { d: THREE.Vector3; h: number; w: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const d = seededDirection(rnd);
      peaks.push({
        d,
        h: (0.22 + rnd() * 0.3) * clearDamp(d),
        w: 0.1 + rnd() * 0.07,
      });
    }
    const bowls: { d: THREE.Vector3; h: number; w: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const d = seededDirection(rnd);
      bowls.push({
        d,
        h: (0.3 + rnd() * 0.18) * clearDamp(d),
        w: 0.14 + rnd() * 0.06,
      });
    }
    // Fine octaves scaled by the world's roughness (see
    // CRATER_FIELDS): the cratered worlds get varied ground between
    // craters; Earth (rough 0) keeps its exact old terrain.
    const rough = this.craterSpec.rough;
    const rawFrac = (nx: number, ny: number, nz: number): number => {
      const u = nx * 3.7 + ny * 1.3 + s1;
      const v = nz * 3.7 + ny * 2.1 + s2;
      const w = nx * 2.1 + nz * 1.7 + s3;
      let h = 0.36;
      h += Math.sin(u * 4.1) * Math.cos(v * 4.1) * 0.2;
      h += Math.sin(u * 7.2 + 1.2) * Math.cos(v * 7.2 + 2.5) * 0.055;
      h += Math.sin(u * 14 + 3.7) * Math.cos(v * 14 + 1.1) * (0.018 + 0.014 * rough);
      h += Math.sin(u * 26 + 0.9) * Math.cos(v * 26 + 4.2) * (0.015 * rough);
      h += Math.sin(w * 5.5 + 5.1) * Math.cos(u * 5.5 + 6.3) * 0.06;
      const ridge = Math.abs(Math.sin(u * 3.2 + v * 1.6) * Math.cos(v * 3.2 - u * 1.6));
      h += ridge * ridge * 0.2;
      // Peaks and bowls fade by exp(-d²/w²): past 3w the term is
      // under a ten-thousandth, so skip the exp entirely — most of
      // the sphere is far from most of them.
      for (const p of peaks) {
        const d2 = (nx - p.d.x) ** 2 + (ny - p.d.y) ** 2 + (nz - p.d.z) ** 2;
        if (d2 < 9 * p.w * p.w) h += p.h * Math.exp(-d2 / (p.w * p.w));
      }
      for (const b of bowls) {
        const d2 = (nx - b.d.x) ** 2 + (ny - b.d.y) ** 2 + (nz - b.d.z) ** 2;
        if (d2 < 9 * b.w * b.w) h -= b.h * Math.exp(-d2 / (b.w * b.w));
      }
      return Math.max(0.02, Math.min(1.15, h));
    };
    // The discovery features are sculpted into the height field
    // around their beacon sites (see FEATURES), over the ambient
    // crater field, so the featured height is what the landing
    // flattening and everything downstream (terrain mesh, walking,
    // the parked shuttle) all read. Craters go in BEFORE the
    // features: a mare or the Heart blending toward its plain then
    // floods the craters inside it the way the real lava and ice
    // did, and Olympus Mons rises out of cratered ground.
    const allCraters = this.buildCraters();
    this.giantCraters = allCraters.filter((c) => c.size > 0.13);
    this.craters = allCraters.filter((c) => c.size <= 0.13);
    this.buildCraterGrid();
    const featured = (nx: number, ny: number, nz: number) => {
      const cf = this.craterField(nx, ny, nz);
      return {
        h: this.applyFeatures(rawFrac(nx, ny, nz) + cf.dh, nx, ny, nz),
        tint: cf.tint,
      };
    };
    this.flatFrac = featured(
      this.landingNormal.x, this.landingNormal.y, this.landingNormal.z,
    ).h;
    // Flatten around the landing site so the shuttle sits on level
    // ground; the crater tint fades with the same blend so the pad
    // carries no ghost of a crater the flattening erased. The blend
    // ends at 0.11 rad (~29 units): the horizon at eye height is
    // ~35 units out, so crater rims and hills already show at the
    // edge of sight from the pad instead of the whole visible
    // ground reading flattened smooth.
    const cosFlatIn = Math.cos(0.05);
    const cosFlatOut = Math.cos(0.11);
    this.heightParts = (nx, ny, nz) => {
      const dot = Math.max(-1, Math.min(1,
        nx * this.landingNormal.x + ny * this.landingNormal.y + nz * this.landingNormal.z,
      ));
      // Only the small cap around the pad needs the angle itself;
      // everywhere else the blend is already 0 or 1.
      const f = dot <= cosFlatOut ? 1
        : dot >= cosFlatIn ? 0
        : smoothstep(0.05, 0.11, Math.acos(dot));
      const feat = featured(nx, ny, nz);
      let tint = feat.tint * f;
      if (tint !== 0) tint *= this.flatFeatureDamp(nx, ny, nz);
      return { frac: this.flatFrac + (feat.h - this.flatFrac) * f, tint };
    };
    this.heightFrac = (nx, ny, nz) => this.heightParts(nx, ny, nz).frac;

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 7000);
    this.buildWorld(rnd);
    this.updateTangents();
    this.updateCamera(0, true);
  }

  // ------------------------------------------------------------ world build

  private radiusAt(n: THREE.Vector3): number {
    return R + (this.heightFrac(n.x, n.y, n.z) - BASE_FRAC) * TERRAIN_H;
  }

  // ------------------------------------------------------- craters

  /** Seed this world's ambient crater field (see CRATER_FIELDS).
   *  The field is seeded from the body id alone, so the geography is
   *  the same on every visit; only the few craters that would land
   *  on the landing pad or swallow a discovery feature's core are
   *  turned away, and replacements are drawn until the count is met.
   *  Small craters may pepper a feature's flanks — Olympus Mons and
   *  the canyon walls carry them in reality too. */
  private buildCraters(): Crater[] {
    const spec = this.craterSpec;
    if (spec.count === 0) return [];
    const rnd = mulberry(seedFromId(this.def.id) * 104729 + 7);
    const chord = (x: number, y: number, z: number, p: THREE.Vector3) =>
      Math.sqrt(Math.max(0, 2 - 2 * (x * p.x + y * p.y + z * p.z)));
    const craters: Crater[] = [];
    const tryPlace = (size: number, giant: boolean): boolean => {
      // Uniform direction on the sphere.
      const z = rnd() * 2 - 1;
      const phi = rnd() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - z * z));
      const x = s * Math.cos(phi);
      const y = s * Math.sin(phi);
      // Freshness: fresh craters cut deep with a sharp rim and
      // bright ejecta; old ones are shallower, softer, and faded.
      const q = rnd();
      // Keep the landing pad out of a bowl's depths (a giant's
      // centre stays farther off than a small crater's).
      if (chord(x, y, z, this.landingNormal) < 0.085 + size * 0.3) return false;
      for (const f of this.featureFrames) {
        const d = chord(x, y, z, f.anchor);
        if (f.spec.kind === "lake" && d < f.spec.size + size * 0.8) return false;
        if (size > 0.06 && d < f.spec.size * 0.8 + Math.max(0, size - 0.13) * 0.8) return false;
      }
      // Giants are complex basins: a little shallower for their
      // width than a small simple crater would scale to, but still
      // cut deep in absolute terms — a 0.2 rad basin drops ~11
      // units below the plain with its rim ~5 above it — and they
      // carry a central peak. Their freshness floor is higher too:
      // a basin that size reads as a landform even when old.
      const depth = giant
        ? size * 2.3 * spec.depth * (0.75 + 0.25 * q) * 1.15
        : size * 2.3 * spec.depth * (0.5 + 0.5 * q);
      craters.push({
        x, y, z, size, depth,
        rim: depth * 0.42,
        // Rim width, with a floor so a small crater's rim still
        // spans a terrain vertex or two instead of aliasing away.
        sigma: Math.max(0.13 + 0.11 * (1 - q), 0.0085 / size),
        peak: size > 0.08 && q > (giant ? 0.15 : 0.3) ? depth * 0.38 : 0,
        // Ejecta tone fades with the world's depth scale too:
        // Deimos's dust-filled craters barely tint the ground.
        tintScale: (giant ? 0.35 + 0.65 * q * Math.sqrt(q) : q * Math.sqrt(q))
          * (0.3 + 0.7 * spec.depth),
        cosReach: Math.cos(size * 1.75),
      });
      return true;
    };
    // The ultra-massive basins first, then the regular field.
    // Regular sizes skew small: many little craters, a few big ones.
    const giants = spec.giants ?? 0;
    const giantMax = spec.giantMax ?? 0.2;
    let placedGiants = 0;
    let guard = 0;
    while (placedGiants < giants && guard++ < giants * 60 + 60) {
      const size = 0.15 + (giantMax - 0.15) * Math.pow(rnd(), 1.5);
      if (tryPlace(size, true)) placedGiants++;
    }
    let placed = 0;
    guard = 0;
    while (placed < spec.count && guard++ < spec.count * 30) {
      const size = spec.min * Math.pow(spec.max / spec.min, Math.pow(rnd(), 1.7));
      if (tryPlace(size, false)) placed++;
    }
    return craters;
  }

  private craterCell(x: number, y: number, z: number): [number, number, number] {
    const axis = (v: number) =>
      Math.max(0, Math.min(CRATER_GRID_N - 1, Math.floor((v + 1.2) / CRATER_CELL)));
    return [axis(x), axis(y), axis(z)];
  }

  private buildCraterGrid() {
    this.craterGrid = new Array<number[] | null>(CRATER_GRID_N ** 3).fill(null);
    this.craters.forEach((c, i) => {
      const [ix, iy, iz] = this.craterCell(c.x, c.y, c.z);
      const key = (ix * CRATER_GRID_N + iy) * CRATER_GRID_N + iz;
      const cell = this.craterGrid[key] ?? (this.craterGrid[key] = []);
      cell.push(i);
    });
  }

  /** One crater's contribution at a point, accumulated into `acc`:
   *  a bowl dipping below the surrounding plain, a rim rising a
   *  little above it, a low ejecta apron fading out beyond the
   *  rim, and — on the big ones — a central peak. */
  private craterContribution(
    c: Crater, nx: number, ny: number, nz: number,
    acc: { dh: number; tint: number },
  ) {
    const dot = nx * c.x + ny * c.y + nz * c.z;
    if (dot <= c.cosReach) return;
    const r = Math.sqrt(Math.max(0, 2 - 2 * dot));
    const t = r / c.size;
    if (t >= 1.75) return;
    // The gaussians are negligible outside their bands, so skip
    // the exp there — the terrain build evaluates this ~140k times
    // and most points sit in a bowl centre or a far apron.
    const bowl = -c.depth * (1 - smoothstep(0.35, 0.98, t));
    const rim = t > 0.5 && t < 1.6
      ? c.rim * Math.exp(-(((t - 1) / c.sigma) ** 2)) : 0;
    const ejecta = t > 0.65
      ? c.rim * 0.38 * Math.exp(-(((t - 1.38) / 0.34) ** 2)) : 0;
    const peak = c.peak > 0 && t < 0.55
      ? c.peak * Math.exp(-((t / 0.16) ** 2)) : 0;
    acc.dh += bowl + rim + ejecta + peak;
    acc.tint += c.tintScale * (
      (t > 0.3 ? 0.55 * Math.exp(-(((t - 1.12) / 0.42) ** 2)) : 0)
      - 0.38 * (1 - smoothstep(0.35, 0.95, t))
      + (c.peak > 0 && t < 0.6 ? 0.2 * Math.exp(-((t / 0.2) ** 2)) : 0)
    );
  }

  /** The crater field's contribution at a point: `dh` added to the
   *  height frac, `tint` brightening ejecta and darkening floors. */
  private craterField(nx: number, ny: number, nz: number): { dh: number; tint: number } {
    if (this.craters.length === 0 && this.giantCraters.length === 0) {
      return { dh: 0, tint: 0 };
    }
    const acc = { dh: 0, tint: 0 };
    for (const c of this.giantCraters) this.craterContribution(c, nx, ny, nz, acc);
    const [cx, cy, cz] = this.craterCell(nx, ny, nz);
    const neighbors = CRATER_NEIGHBORS[(cx * CRATER_GRID_N + cy) * CRATER_GRID_N + cz] ?? [];
    for (const key of neighbors) {
      const cell = this.craterGrid[key];
      if (!cell) continue;
      for (const idx of cell) {
        const c = this.craters[idx];
        if (c) this.craterContribution(c, nx, ny, nz, acc);
      }
    }
    let { dh, tint } = acc;
    // Overlapping craters saturate instead of stacking without
    // limit: a rim crossing another bowl stays a landform, not a
    // spike, and nested bowls don't dig a bottomless pit. The caps
    // sit beyond a single giant basin's own rim and floor, so a
    // giant keeps its full relief and only true overlaps saturate.
    if (dh > 0.18) dh = 0.18 + (dh - 0.18) * 0.35;
    else if (dh < -0.36) dh = -0.36 + (dh + 0.36) * 0.35;
    return { dh, tint: Math.max(-0.7, Math.min(0.9, tint)) };
  }

  /** How much of the crater tint survives inside a flat discovery
   *  feature: a mare, the Heart, or a lake floods its craters, so
   *  their bright ejecta shouldn't ghost through the plain. */
  private flatFeatureDamp(nx: number, ny: number, nz: number): number {
    let damp = 1;
    for (const f of this.featureFrames) {
      if (f.spec.kind !== "mare" && f.spec.kind !== "heart" && f.spec.kind !== "lake") continue;
      if (nx * f.anchor.x + ny * f.anchor.y + nz * f.anchor.z <= f.cosSize) continue;
      const { r } = this.featureLocal(f, nx, ny, nz);
      if (r > f.spec.size) continue;
      const mask = 1 - smoothstep(f.spec.size * 0.7, f.spec.size, r);
      damp *= 1 - mask * 0.85;
    }
    return damp;
  }

  // ------------------------------------------------------- features

  /** The two discovery sites sit where the beacons have always stood
   *  (the same offsets from the landing site buildBeacons used), each
   *  with its own tangent frame for shaping elongated features. */
  private buildFeatureFrames(): FeatureFrame[] {
    const { east, north } = this.tangentsFor(this.landingNormal);
    const anchors = [
      this.landingNormal.clone().addScaledVector(east, Math.tan(0.5)).normalize(),
      this.landingNormal.clone()
        .addScaledVector(east, -Math.tan(0.62))
        .addScaledVector(north, -Math.tan(0.62))
        .normalize(),
    ];
    const specs = FEATURES[this.def.id] ?? DEFAULT_FEATURES;
    return specs.map((spec, i) => {
      const anchor = anchors[i]!;
      const t = this.tangentsFor(anchor);
      const linear = spec.kind === "canyon" || spec.kind === "crack" || spec.kind === "stripes";
      const reach = spec.kind === "rings"
        ? spec.size * 2.7
        : linear
          ? (spec.length ?? spec.size) + spec.size * 2.4
          : spec.size * 1.8;
      return {
        spec,
        anchor,
        east: t.east,
        north: t.north,
        reach,
        cosReach: Math.cos(reach * 1.05),
        cosSize: Math.cos(spec.size * 1.05),
        ca: Math.cos(spec.angle ?? 0),
        sa: Math.sin(spec.angle ?? 0),
        tintColor: spec.tint ? new THREE.Color(spec.tint) : null,
      };
    });
  }

  /** A point in a feature's local frame: x/z are tangent-plane
   *  offsets (≈ radians), r their length, u/v the same offsets
   *  rotated onto the feature's long axis. */
  private featureLocal(f: FeatureFrame, nx: number, ny: number, nz: number) {
    const dx = nx - f.anchor.x;
    const dy = ny - f.anchor.y;
    const dz = nz - f.anchor.z;
    const x = dx * f.east.x + dy * f.east.y + dz * f.east.z;
    const z = dx * f.north.x + dy * f.north.y + dz * f.north.z;
    return {
      x, z, r: Math.hypot(x, z),
      u: x * f.ca + z * f.sa, v: -x * f.sa + z * f.ca,
    };
  }

  /** Sculpt one point of the height field: the base noise height
   *  with each feature's landform added (or, for the flat features —
   *  maria, the Heart — blended toward their plain). */
  private applyFeatures(base: number, nx: number, ny: number, nz: number): number {
    let h = base;
    for (const f of this.featureFrames) {
      if (nx * f.anchor.x + ny * f.anchor.y + nz * f.anchor.z <= f.cosReach) continue;
      const { r, u, v } = this.featureLocal(f, nx, ny, nz);
      if (r > f.reach) continue;
      const s = f.spec;
      switch (s.kind) {
        case "mountain": {
          // A real peak, not a swell: a straight conical flank running
          // the full footprint (so the slope stays steep all the way
          // up) crowned by a narrow Gaussian summit. The old profile
          // was one broad Gaussian — all shoulder, no peak — which is
          // why Olympus Mons read as a gentle hill from the ground.
          const flank = s.height * 0.62 * Math.max(0, 1 - r / s.size);
          const summit = s.height * Math.exp(-(((r / (s.size * 0.34)) ** 2)));
          h += Math.max(flank, summit);
          if (s.caldera) {
            h -= s.height * 0.5 * Math.exp(-(((r / (s.size * 0.22)) ** 2)));
          }
          break;
        }
        case "crater":
        case "spots": {
          h += s.height * 0.5 * Math.exp(-((((r - s.size) / (s.size * 0.17)) ** 2)));
          h -= s.height * (1 - smoothstep(s.size * 0.55, s.size * 0.95, r));
          break;
        }
        case "caldera": {
          h += s.height * 0.35 * Math.exp(-((((r - s.size) / (s.size * 0.17)) ** 2)));
          h -= s.height * 0.8 * (1 - smoothstep(s.size * 0.5, s.size * 0.9, r));
          break;
        }
        case "rings": {
          h -= s.height * 0.55 * (1 - smoothstep(s.size * 0.5, s.size * 0.9, r));
          h += s.height * 0.34 * Math.exp(-((((r - s.size * 1.5) / (s.size * 0.13)) ** 2)));
          h += s.height * 0.24 * Math.exp(-((((r - s.size * 2.15) / (s.size * 0.13)) ** 2)));
          break;
        }
        case "canyon": {
          const end = 1 - smoothstep((s.length ?? s.size) * 0.75, s.length ?? s.size, Math.abs(u));
          h -= s.height * end * (1 - smoothstep(s.size * 0.45, s.size, Math.abs(v)));
          h += s.height * 0.14 * end * Math.exp(-((((Math.abs(v) - s.size * 1.25) / (s.size * 0.3)) ** 2)));
          break;
        }
        case "crack": {
          const end = 1 - smoothstep((s.length ?? s.size) * 0.75, s.length ?? s.size, Math.abs(u));
          h -= s.height * end * Math.exp(-(((v / (s.size * 0.5)) ** 2)));
          break;
        }
        case "stripes": {
          const end = 1 - smoothstep((s.length ?? s.size) * 0.75, s.length ?? s.size, Math.abs(u));
          const dv = Math.min(Math.abs(v), Math.abs(v - s.size * 1.6), Math.abs(v + s.size * 1.6));
          h -= s.height * end * Math.exp(-(((dv / (s.size * 0.42)) ** 2)));
          break;
        }
        case "lake": {
          h -= s.height * (1 - smoothstep(s.size * 0.65, s.size, r));
          break;
        }
        case "geyser": {
          h += s.height * Math.exp(-(((r / (s.size * 0.5)) ** 2)));
          break;
        }
        case "grove": {
          h += s.height * Math.exp(-(((r / (s.size * 0.7)) ** 2)));
          break;
        }
        case "mare": {
          const m = 1 - smoothstep(s.size * 0.7, s.size, r);
          h += (0.3 - h) * m * 0.9;
          break;
        }
        case "heart": {
          const m = 1 - smoothstep(s.size * 0.72, s.size, r);
          h += (0.37 - h) * m * 0.92;
          break;
        }
        case "darkcap": {
          h -= s.height * (1 - smoothstep(s.size * 0.8, s.size, r));
          break;
        }
      }
    }
    return h;
  }

  /** Mix each feature's tint into a terrain vertex colour, with the
   *  same shapes the height field used — the red crack is red along
   *  the groove, Occator's spots are white inside their crater, the
   *  lava floor glows orange, Mordor is dark across its cap. */
  private applyFeatureTints(nx: number, ny: number, nz: number, c: THREE.Color) {
    for (const f of this.featureFrames) {
      if (!f.tintColor && f.spec.kind !== "spots" && f.spec.kind !== "caldera") continue;
      if (nx * f.anchor.x + ny * f.anchor.y + nz * f.anchor.z <= f.cosReach) continue;
      const { r, u, v } = this.featureLocal(f, nx, ny, nz);
      if (r > f.reach) continue;
      const s = f.spec;
      let mask = 0;
      let tint = f.tintColor;
      switch (s.kind) {
        case "crack":
        case "stripes": {
          const end = 1 - smoothstep((s.length ?? s.size) * 0.75, s.length ?? s.size, Math.abs(u));
          if (s.kind === "crack") {
            mask = end * Math.exp(-(((v / (s.size * 0.6)) ** 2)));
          } else {
            const dv = Math.min(Math.abs(v), Math.abs(v - s.size * 1.6), Math.abs(v + s.size * 1.6));
            mask = end * (Math.exp(-(((dv / (s.size * 0.55)) ** 2))) + 0.22 * (1 - smoothstep(s.size * 2.0, s.size * 3.4, Math.abs(v))));
          }
          break;
        }
        case "canyon": {
          const end = 1 - smoothstep((s.length ?? s.size) * 0.75, s.length ?? s.size, Math.abs(u));
          mask = end * (1 - smoothstep(s.size * 0.4, s.size * 1.15, Math.abs(v)));
          break;
        }
        case "crater": {
          mask = 1 - smoothstep(s.size * 0.55, s.size * 0.95, r);
          break;
        }
        case "caldera": {
          mask = 1 - smoothstep(s.size * 0.3, s.size * 0.52, r);
          tint = new THREE.Color(0xff5a1a);
          c.lerp(tint, Math.min(1, mask * 0.9));
          continue;
        }
        case "spots": {
          // Occator's bright spots: a bright heart and two companions,
          // straight from the Dawn photographs of the crater floor.
          const spot = (ox: number, oz: number, w: number) =>
            Math.exp(-(((Math.hypot(u - ox, v - oz)) / w) ** 2));
          mask = Math.min(1,
            spot(0, 0, s.size * 0.30) +
            0.75 * spot(s.size * 0.38, s.size * 0.15, s.size * 0.15) +
            0.75 * spot(-s.size * 0.30, -s.size * 0.28, s.size * 0.15));
          tint = new THREE.Color(0xffffff);
          c.lerp(tint, Math.min(1, mask * 0.85));
          continue;
        }
        case "mare":
        case "heart": {
          mask = 1 - smoothstep(s.size * 0.7, s.size, r);
          break;
        }
        case "darkcap": {
          mask = 1 - smoothstep(s.size * 0.8, s.size, r);
          break;
        }
        case "grove":
        case "geyser": {
          mask = Math.exp(-(((r / (s.size * 0.85)) ** 2)));
          break;
        }
        default:
          break;
      }
      if (tint && mask > 0) {
        c.lerp(tint, Math.min(1, mask * (s.tintAmt ?? 0.6)));
      }
    }
  }

  private buildWorld(rnd: () => number) {
    const scene = this.scene;
    const pal = this.palette;
    scene.background = new THREE.Color(pal.sky);
    scene.fog = new THREE.Fog(pal.sky, 90, this.def.id === "titan" ? 520 : 950);

    // The sun hangs high over the LANDING site, tilted toward local
    // north: you always touch down in daylight. It used to sit at one
    // fixed world direction, so a landing on the far side of it put
    // the whole walk on the night side — on Mercury and Mars, whose
    // skies and fog are near-black, that read as pitch dark with
    // nothing visible at all. Walking far enough around the sphere
    // still crosses into night, and the night side used to go pitch
    // black with it: the hemisphere fill shades by the WORLD-space
    // normal, so wherever local up points away from world +Y it
    // contributes only its dark ground colour, and the old ambient
    // floor was too faint against the dark rock albedo and the ACES
    // curve to lift the terrain out of black. The fill below is the
    // walked-surface version of the flight view's shadowed-never-
    // black terminator — starlight / earthshine, dim but legible.
    const { north } = this.tangentsFor(this.landingNormal);
    const sunDir = this.landingNormal.clone()
      .addScaledVector(north, 0.85)
      .normalize();
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
    sun.position.copy(sunDir).multiplyScalar(600);
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xbdd3ff, 0x33261a, 1.25));
    // Starlight fill from the anti-sun direction: it lights only
    // the night hemisphere (a surface facing the sun gets none of
    // it, so the day side is untouched), fades in smoothly through
    // the terminator as the sun fades out, and — being directional
    // — still shades crater walls and slopes, so the relief reads
    // at night instead of flattening to one dim tone the way a
    // pure ambient lift would. Pale blue, like earthshine.
    const starlight = new THREE.DirectionalLight(0xa9c2e0, 1.25);
    starlight.position.copy(sunDir).multiplyScalar(-600);
    scene.add(starlight);
    // Direction-independent floor: hemisphere light shades by the
    // world-space normal, so on a sphere world it alone leaves the
    // underside unlit. The ambient guarantees a minimum everywhere,
    // including the terminator band where neither the sun nor the
    // starlight fill reaches; against the day side's full sun its
    // lift is a few percent, so daylight keeps its feel.
    scene.add(new THREE.AmbientLight(0x8fa3c7, 0.8));
    // Suit light: a soft lamp that rides with the camera (position
    // synced in updateCamera), so the ground at your feet is always
    // lit, day side or night side.
    this.suitLight = new THREE.PointLight(0xfff1d6, 14, 80, 1.7);
    scene.add(this.suitLight);

    // Terrain: displaced, vertex-coloured sphere. Cratered worlds
    // get the finer mesh — at 448×320 a vertex step is ~0.014 rad
    // at the equator, so a small crater's bowl and rim (rim radius
    // ~0.03 rad) span several vertices instead of aliasing into a
    // single spike. Earth and Io, with no crater field to resolve,
    // keep the old 320×224 mesh and its quicker build.
    const geo = this.lite
      ? new THREE.SphereGeometry(R, 224, 160)
      : this.craterSpec.count > 0
        ? new THREE.SphereGeometry(R, 448, 320)
        : new THREE.SphereGeometry(R, 320, 224);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const n = new THREE.Vector3();
    const cLow = new THREE.Color(pal.low);
    const cMid = new THREE.Color(pal.mid);
    const cHigh = new THREE.Color(pal.high);
    const cPeak = new THREE.Color(pal.peak);
    const tmpC = new THREE.Color();
    const waterFrac = pal.water ?? 0.3;
    for (let i = 0; i < pos.count; i++) {
      n.fromBufferAttribute(pos, i).normalize();
      const { frac, tint } = this.heightParts(n.x, n.y, n.z);
      const r = R + (frac - BASE_FRAC) * TERRAIN_H;
      pos.setXYZ(i, n.x * r, n.y * r, n.z * r);
      if (frac < waterFrac + 0.02) tmpC.copy(cLow);
      else if (frac < 0.56) tmpC.copy(cMid);
      else if (frac < 0.82) tmpC.copy(cHigh);
      else tmpC.copy(cPeak);
      const jitter = 0.92 + 0.16 * ((Math.sin(n.x * 91.7 + n.y * 57.3 + n.z * 73.9) + 1) / 2);
      tmpC.multiplyScalar(jitter);
      // Crater ground reads by tone as well as shape: fresh ejecta
      // brightens around the rim, the bowl floor darkens — the way
      // a ray crater or a dark-floored basin shows from a distance,
      // before its relief does.
      if (tint !== 0) tmpC.multiplyScalar(1 + 0.36 * tint);
      // The discovery features tint their own ground (see
      // applyFeatureTints) on top of the height bands.
      this.applyFeatureTints(n.x, n.y, n.z, tmpC);
      colors[i * 3] = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
    }
    geo.computeVertexNormals();
    // Slope shading on the cratered worlds: steep ground — crater
    // walls above all — darkens in albedo, so the bowls keep their
    // definition even where the sun, hemisphere fill, and suit
    // light would otherwise wash the relief flat. Earth and Io,
    // with no crater field, keep their old colouring untouched.
    if (this.craterSpec.count > 0) {
      const nor = geo.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const inv = 1 / Math.max(1e-6, Math.sqrt(px * px + py * py + pz * pz));
        const dot = (nor.getX(i) * px + nor.getY(i) * py + nor.getZ(i) * pz) * inv;
        const shade = 1 - Math.min(0.38, Math.max(0, 1 - dot) * 1.5);
        colors[i * 3] = (colors[i * 3] ?? 0) * shade;
        colors[i * 3 + 1] = (colors[i * 3 + 1] ?? 0) * shade;
        colors[i * 3 + 2] = (colors[i * 3 + 2] ?? 0) * shade;
      }
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    // The ground wears its photograph (see the texture note at the
    // top of the file): grass on Earth, rock on the rocky worlds,
    // cracked ice on the icy ones — multiplied by the vertex colours
    // and lifted by the palette's boost, with the same photo as a
    // bump map so the grain catches the light.
    const gtex = groundTexture(GROUND_URL[pal.ground], 40, 20);
    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 1, metalness: 0,
        map: gtex, bumpMap: gtex, bumpScale: pal.ground === "grass" ? 0.5 : 1.1,
        color: new THREE.Color(pal.boost, pal.boost, pal.boost),
      }),
    );
    scene.add(terrain);
    this.disposables.push(geo, terrain.material as THREE.Material);

    // Water / methane lakes: a smooth sphere at the water level.
    // Earth's sea wears the planet game's liquid-water photograph
    // (white tint, its own 24×12 repeat, near-opaque with a low
    // roughness so the light sheens off it like liquid); Titan's
    // methane keeps its flat dark tint.
    if (pal.water !== null) {
      const wGeo = new THREE.SphereGeometry(R + (pal.water - BASE_FRAC) * TERRAIN_H + 0.4, 96, 64);
      const isEarth = this.def.id === "earth";
      const wMat = new THREE.MeshStandardMaterial({
        map: isEarth ? groundTexture(WATER_TEXTURE, 24, 12) : null,
        color: isEarth ? 0xffffff : pal.waterColor,
        transparent: true, opacity: isEarth ? 0.92 : 0.88,
        roughness: isEarth ? 0.18 : 0.3, metalness: 0.1,
      });
      const water = new THREE.Mesh(wGeo, wMat);
      scene.add(water);
      this.disposables.push(wGeo, wMat);
    }

    // Stars for the airless / thin-sky worlds.
    if (this.def.id !== "earth" && this.def.id !== "titan") {
      const count = this.lite ? 400 : 900;
      const sp = new Float32Array(count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        v.copy(seededDirection(rnd)).multiplyScalar(3200);
        sp.set([v.x, v.y, v.z], i * 3);
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
      const sMat = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 5, sizeAttenuation: true, fog: false });
      scene.add(new THREE.Points(sGeo, sMat));
      this.disposables.push(sGeo, sMat);
    }

    this.buildScatter(rnd);
    this.buildShuttleProp();
    this.buildBeacons();
    this.buildFeatureProps(rnd);
  }

  /** A pine, planet-game style: a bark-skinned trunk rooted at the
   *  geometry origin — base at y = 0, sunk into the ground by the
   *  placement offset — with the foliage cone seated over its top.
   *  The old lone cone floated: translated up 3.4 with a 5.2 height
   *  its base hovered ~0.6 above the soil with nothing under it.
   *  Here the trunk spans 0–2.6 and the cone 1.4–6.6, so a clear
   *  length of trunk stands on the ground below the canopy. The
   *  foliage and bark are the planet game's own photographs, the
   *  bark lifted warm so its furrows survive the multiply. */
  private pineParts() {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.4, 2.6, 6);
    trunkGeo.translate(0, 1.3, 0);
    const coneGeo = new THREE.ConeGeometry(1.6, 5.2, 7);
    coneGeo.translate(0, 4.0, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: groundTexture(BARK_TEXTURE, 2, 1), roughness: 1,
      color: new THREE.Color(1.8, 1.6, 1.4),
    });
    const coneMat = new THREE.MeshStandardMaterial({
      map: groundTexture(FOLIAGE_TEXTURE, 1, 1), roughness: 1,
      color: new THREE.Color(1.7, 2.0, 1.7),
    });
    return { trunkGeo, coneGeo, trunkMat, coneMat };
  }

  private buildScatter(rnd: () => number) {
    const pal = this.palette;
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const place = (
      mesh: THREE.InstancedMesh | THREE.InstancedMesh[],
      count: number,
      minFrac: number,
      sMin: number,
      sMax: number,
    ) => {
      const meshes = Array.isArray(mesh) ? mesh : [mesh];
      let placed = 0;
      let guard = 0;
      while (placed < count && guard++ < count * 30) {
        const dir = seededDirection(rnd);
        if (dir.angleTo(this.landingNormal) < 0.09) continue;
        if (this.featureFrames.some((f) => dir.angleTo(f.anchor) < 0.07)) continue;
        const frac = this.heightFrac(dir.x, dir.y, dir.z);
        if (frac < minFrac) continue;
        const r = this.radiusAt(dir);
        dummy.position.copy(dir).multiplyScalar(r - 0.2);
        dummy.quaternion.setFromUnitVectors(up, dir);
        dummy.rotateY(rnd() * Math.PI * 2);
        const s = sMin + rnd() * (sMax - sMin);
        dummy.scale.set(s, s * (0.8 + rnd() * 0.5), s);
        dummy.updateMatrix();
        for (const m of meshes) m.setMatrixAt(placed, dummy.matrix);
        placed++;
      }
      for (const m of meshes) {
        m.count = placed;
        m.instanceMatrix.needsUpdate = true;
        this.scene.add(m);
        this.disposables.push(m.geometry, m.material as THREE.Material);
      }
    };

    const waterFrac = pal.water ?? 0;
    if (pal.scatter === "pine") {
      // Trunk and canopy share every placement matrix, so each pine
      // stands on its own trunk, rooted 0.2 into the ground.
      const { trunkGeo, coneGeo, trunkMat, coneMat } = this.pineParts();
      const pineCount = this.lite ? 200 : 420;
      place(
        [
          new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount),
          new THREE.InstancedMesh(coneGeo, coneMat, pineCount),
        ],
        pineCount, waterFrac + 0.03, 0.8, 1.7,
      );
    }
    const rockGeo = new THREE.DodecahedronGeometry(1.1);
    // Boulders wear the rock photograph too, tinted by the palette's
    // scatter colour and lifted by the same ~2.6 the ground needed.
    const rockMat = new THREE.MeshStandardMaterial({
      map: pal.scatter === "crystal" ? null : groundTexture(ROCK_TEXTURE, 1, 1),
      color: new THREE.Color(pal.scatter === "pine" ? pal.scatterAccent : pal.scatterColor)
        .multiplyScalar(pal.scatter === "crystal" ? 1 : 2.6),
      roughness: 1,
      emissive: pal.scatter === "crystal" ? 0x3d7ea6 : 0x000000,
      emissiveIntensity: pal.scatter === "crystal" ? 0.5 : 0,
    });
    const rockGeoUsed = pal.scatter === "crystal"
      ? new THREE.OctahedronGeometry(1.2)
      : rockGeo;
    if (pal.scatter === "crystal") rockGeo.dispose();
    const rockCount = this.lite ? 150 : 320;
    place(
      new THREE.InstancedMesh(rockGeoUsed, rockMat, rockCount),
      rockCount,
      0.03,
      0.5,
      pal.scatter === "crystal" ? 2.2 : 1.6,
    );
  }

  private buildShuttleProp() {
    // The same sharp shuttle you flew in (shipModel.ts), parked.
    const { group } = buildShipModel();
    group.scale.setScalar(1.1);
    // The flight ship carries its own light; the parked one needs the
    // same help or its sun-away side reads as a black silhouette.
    const fill = new THREE.PointLight(0xfff1d6, 40, 30, 1.6);
    fill.position.set(0, 3.5, 0);
    group.add(fill);

    // Park the shuttle a few metres from the spawn point, nose along the
    // local "north" tangent, resting on the surface.
    const { east, north } = this.tangentsFor(this.landingNormal);
    const spot = this.landingNormal.clone()
      .addScaledVector(north, 0.045)
      .normalize();
    const r = this.radiusAt(spot);
    group.position.copy(spot).multiplyScalar(r + 0.65);
    // Side profile to the spawn point: the player spawns south of the
    // shuttle looking north, so park it nose-east. Right-handed basis:
    // X = north, Y = up, Z = -east (north × up = -east), nose (-Z) east.
    const m = new THREE.Matrix4().makeBasis(north, spot.clone(), east.clone().negate());
    group.quaternion.setFromRotationMatrix(m);
    this.scene.add(group);
  }

  private buildBeacons() {
    // The beacons stand at the heart of the sculpted features (the
    // frames' anchors) — the beam marks the landform; it no longer
    // has to be the landform.
    this.featureFrames.forEach((frame, index) => {
      const dir = frame.anchor;
      const group = new THREE.Group();
      const r = this.radiusAt(dir);
      group.position.copy(dir).multiplyScalar(r);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

      const beamMat = new THREE.MeshBasicMaterial({
        color: index === 0 ? 0x6fd8e7 : 0xf2b544,
        transparent: true, opacity: 0.32,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        fog: false,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 90, 10, 1, true), beamMat);
      beam.position.y = 45;
      group.add(beam);
      const gemMat = new THREE.MeshStandardMaterial({
        color: index === 0 ? 0x6fd8e7 : 0xf2b544,
        emissive: index === 0 ? 0x2b7d8c : 0x8c6414,
        emissiveIntensity: 1.4, roughness: 0.3,
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.5), gemMat);
      gem.position.y = 5;
      group.add(gem);
      const light = new THREE.PointLight(index === 0 ? 0x6fd8e7 : 0xf2b544, 60, 60, 1.6);
      light.position.y = 5;
      group.add(light);
      this.scene.add(group);
      this.disposables.push(beam.geometry, beamMat, gem.geometry, gemMat);
      // A body already logged by landing does not re-arm its
      // discoveries: the beacons start found (and hidden), and the
      // count starts full, matching the log.
      if (this.alreadyFound) {
        group.visible = false;
        this.foundCount++;
      }
      this.beacons.push({ normal: dir, index, found: this.alreadyFound, group, gem });
    });
  }

  /** The props a sculpted feature needs beyond shaped ground: a
   *  lake's water disc in its basin, a caldera's lava pool, a
   *  geyser's plume, and the grove's dense stand of pines. */
  private buildFeatureProps(rnd: () => number) {
    const pal = this.palette;
    const zAxis = new THREE.Vector3(0, 0, 1);
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (const f of this.featureFrames) {
      const s = f.spec;
      const anchor = f.anchor;
      if (s.kind === "lake") {
        // Water pooled in the sculpted basin: the disc floats a
        // little above the basin floor the height field carved.
        // Earth's lake wears the same liquid-water photograph as
        // its sea; Titan's methane lake keeps its flat tint.
        const floorFrac = this.heightFrac(anchor.x, anchor.y, anchor.z);
        const levelFrac = floorFrac + s.height * 0.38;
        const discGeo = new THREE.CircleGeometry(s.size * R * 0.74, 40);
        const isEarth = this.def.id === "earth";
        const discMat = new THREE.MeshStandardMaterial({
          map: isEarth ? groundTexture(WATER_TEXTURE, 3, 3) : null,
          color: isEarth ? 0xffffff : pal.waterColor,
          transparent: true, opacity: 0.92,
          roughness: isEarth ? 0.18 : 0.25, metalness: 0.1,
        });
        const disc = new THREE.Mesh(discGeo, discMat);
        disc.quaternion.setFromUnitVectors(zAxis, anchor);
        disc.position.copy(anchor).multiplyScalar(R + (levelFrac - BASE_FRAC) * TERRAIN_H + 0.15);
        this.scene.add(disc);
        this.disposables.push(discGeo, discMat);
      } else if (s.kind === "caldera") {
        // Loki Patera's lava lake: a glowing pool on the caldera
        // floor, pulsing slowly in frame().
        const floorFrac = this.heightFrac(anchor.x, anchor.y, anchor.z);
        const discGeo = new THREE.CircleGeometry(s.size * R * 0.45, 32);
        const discMat = new THREE.MeshBasicMaterial({ color: 0xff6a22 });
        const disc = new THREE.Mesh(discGeo, discMat);
        disc.quaternion.setFromUnitVectors(zAxis, anchor);
        disc.position.copy(anchor).multiplyScalar(R + (floorFrac - BASE_FRAC) * TERRAIN_H + 0.2);
        this.scene.add(disc);
        this.disposables.push(discGeo, discMat);
        this.lavaMats.push(discMat);
      } else if (s.kind === "geyser") {
        // A plume of ice vapour over the vent: two nested open cones,
        // additive and faint, breathing in frame().
        const group = new THREE.Group();
        group.quaternion.setFromUnitVectors(yAxis, anchor);
        group.position.copy(anchor).multiplyScalar(this.radiusAt(anchor) + 0.4);
        const mats: THREE.MeshBasicMaterial[] = [];
        for (const [rad, hgt, op] of [[2.4, 16, 0.26], [1.3, 11, 0.4]] as const) {
          const geo = new THREE.ConeGeometry(rad, hgt, 12, 1, true);
          geo.translate(0, hgt / 2, 0);
          const mat = new THREE.MeshBasicMaterial({
            color: 0xdff2ff, transparent: true, opacity: op,
            blending: THREE.AdditiveBlending, depthWrite: false,
            side: THREE.DoubleSide, fog: false,
          });
          const cone = new THREE.Mesh(geo, mat);
          group.add(cone);
          mats.push(mat);
          this.disposables.push(geo, mat);
        }
        this.scene.add(group);
        this.plumes.push({ group, mats, phase: rnd() * 6.28 });
      } else if (s.kind === "grove") {
        // Earth's "only known life": a dense stand of pines crowding
        // the hill, far thicker than the scattered forest — the same
        // trunked pines as the scattered forest (see pineParts).
        const { trunkGeo, coneGeo, trunkMat, coneMat } = this.pineParts();
        const mesh = new THREE.InstancedMesh(coneGeo, coneMat, 46);
        const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, 46);
        const dummy = new THREE.Object3D();
        let placed = 0;
        let guard = 0;
        while (placed < 46 && guard++ < 46 * 40) {
          const dir = anchor.clone()
            .addScaledVector(f.east, (rnd() * 2 - 1) * s.size * 0.62)
            .addScaledVector(f.north, (rnd() * 2 - 1) * s.size * 0.62)
            .normalize();
          if (dir.angleTo(this.landingNormal) < 0.09) continue;
          const frac = this.heightFrac(dir.x, dir.y, dir.z);
          if (frac < (pal.water ?? 0) + 0.02) continue;
          dummy.position.copy(dir).multiplyScalar(this.radiusAt(dir) - 0.2);
          dummy.quaternion.setFromUnitVectors(yAxis, dir);
          dummy.rotateY(rnd() * Math.PI * 2);
          const sc = 0.9 + rnd() * 1.1;
          dummy.scale.set(sc, sc * (0.85 + rnd() * 0.5), sc);
          dummy.updateMatrix();
          mesh.setMatrixAt(placed, dummy.matrix);
          trunkMesh.setMatrixAt(placed, dummy.matrix);
          placed++;
        }
        mesh.count = placed;
        mesh.instanceMatrix.needsUpdate = true;
        trunkMesh.count = placed;
        trunkMesh.instanceMatrix.needsUpdate = true;
        this.scene.add(mesh);
        this.scene.add(trunkMesh);
        this.disposables.push(coneGeo, coneMat, trunkGeo, trunkMat);
      }
    }
  }

  // ------------------------------------------------------------ player math

  private tangentsFor(norm: THREE.Vector3): { east: THREE.Vector3; north: THREE.Vector3 } {
    const east = this.persistentEast.clone();
    east.addScaledVector(norm, -east.dot(norm)).normalize();
    if (east.lengthSq() < 0.001) {
      const ref = Math.abs(norm.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      east.crossVectors(norm, ref).normalize();
    }
    const north = new THREE.Vector3().crossVectors(east, norm).normalize();
    return { east, north };
  }

  private updateTangents() {
    const dot = this.persistentEast.dot(this.playerNormal);
    this.persistentEast.addScaledVector(this.playerNormal, -dot);
    if (this.persistentEast.lengthSq() < 0.001) {
      const ref = Math.abs(this.playerNormal.z) < 0.9
        ? new THREE.Vector3(0, 0, 1)
        : new THREE.Vector3(1, 0, 0);
      this.persistentEast.crossVectors(this.playerNormal, ref);
    }
    this.persistentEast.normalize();
  }

  private maxNearbyR(norm: THREE.Vector3): number {
    const { east, north } = this.tangentsFor(norm);
    let r = this.radiusAt(norm);
    for (const d of [east, north, east.clone().negate(), north.clone().negate()]) {
      const p = norm.clone().addScaledVector(d, 0.004).normalize();
      r = Math.max(r, this.radiusAt(p));
    }
    return r;
  }

  private moveSphere(dFwd: number, dRight: number) {
    const { east, north } = this.tangentsFor(this.playerNormal);
    const headFwd = new THREE.Vector3()
      .addScaledVector(north, Math.cos(this.sphereYaw))
      .addScaledVector(east, Math.sin(this.sphereYaw));
    const headRight = new THREE.Vector3()
      .addScaledVector(north, Math.sin(this.sphereYaw))
      .addScaledVector(east, -Math.cos(this.sphereYaw));
    const curR = this.radiusAt(this.playerNormal);
    const MAX_STEP = 7;
    const candidate = this.playerNormal.clone()
      .addScaledVector(headFwd, dFwd)
      .addScaledVector(headRight, dRight)
      .normalize();
    if (this.radiusAt(candidate) - curR <= MAX_STEP) {
      this.playerNormal.copy(candidate);
      return;
    }
    if (dFwd !== 0) {
      const cf = this.playerNormal.clone().addScaledVector(headFwd, dFwd).normalize();
      if (this.radiusAt(cf) - curR <= MAX_STEP) {
        this.playerNormal.copy(cf);
        return;
      }
    }
    if (dRight !== 0) {
      const cr = this.playerNormal.clone().addScaledVector(headRight, dRight).normalize();
      if (this.radiusAt(cr) - curR <= MAX_STEP) this.playerNormal.copy(cr);
    }
  }

  private updateCamera(dt: number, snap = false) {
    const targetR = this.maxNearbyR(this.playerNormal) + EYE;
    if (snap || this.smoothCamR < 0) this.smoothCamR = targetR;
    else if (targetR > this.smoothCamR) {
      this.smoothCamR += (targetR - this.smoothCamR) * (1 - Math.exp(-14 * dt));
    } else {
      this.smoothCamR += (targetR - this.smoothCamR) * (1 - Math.exp(-1.2 * dt));
    }
    this.camera.position.copy(this.playerNormal).multiplyScalar(this.smoothCamR + this.jumpH);
    // The suit light rides at the camera, a step out along the
    // surface normal so it pools on the ground around the player.
    if (this.suitLight) {
      this.suitLight.position.copy(this.camera.position)
        .addScaledVector(this.playerNormal, 1.5);
    }
    const { east, north } = this.tangentsFor(this.playerNormal);
    const localFwd = new THREE.Vector3()
      .addScaledVector(north, Math.cos(this.sphereYaw))
      .addScaledVector(east, Math.sin(this.sphereYaw));
    const pitchFwd = new THREE.Vector3()
      .addScaledVector(localFwd, Math.cos(this.spherePitch))
      .addScaledVector(this.playerNormal, Math.sin(this.spherePitch));
    this.camera.up.copy(this.playerNormal);
    this.camera.lookAt(this.camera.position.clone().add(pitchFwd));
  }

  // ------------------------------------------------------------ per-frame

  frame(dt: number, ctl: SurfaceControl) {
    this.time += dt;

    // Look: right stick turns continuously; drag deltas apply once.
    this.sphereYaw -= ctl.lookStickX * 3.0 * dt;
    this.spherePitch -= ctl.lookStickY * 3.0 * dt;
    this.sphereYaw -= ctl.lookDX * 0.0042;
    this.spherePitch -= ctl.lookDY * 0.0042;
    const PITCH_LIM = Math.PI / 2 - 0.05;
    this.spherePitch = Math.max(-PITCH_LIM, Math.min(PITCH_LIM, this.spherePitch));

    // Walk.
    const spd = WALK_ANG * (ctl.sprint ? SPRINT_MULT : 1) * dt;
    const dFwd = THREE.MathUtils.clamp(ctl.moveFwd, -1, 1) * spd;
    const dRight = THREE.MathUtils.clamp(ctl.moveRight, -1, 1) * spd;
    if (dFwd !== 0 || dRight !== 0) this.moveSphere(dFwd, dRight);

    // Jump: leave the ground, arc, land. Gravity is per-world.
    if (ctl.jump && this.jumpH === 0) this.jumpV = JUMP_V;
    if (this.jumpV !== 0 || this.jumpH > 0) {
      this.jumpH += this.jumpV * dt;
      this.jumpV -= (GRAVITY[this.def.id] ?? DEFAULT_GRAVITY) * dt;
      if (this.jumpH <= 0) {
        this.jumpH = 0;
        this.jumpV = 0;
      }
    }
    this.updateTangents();
    this.updateCamera(dt);

    // Geyser plumes breathe; lava pools pulse.
    for (const p of this.plumes) {
      p.group.scale.y = 1 + 0.16 * Math.sin(this.time * 2.2 + p.phase);
      const glow = 0.8 + 0.25 * Math.sin(this.time * 3.7 + p.phase);
      p.mats.forEach((m, i) => {
        m.opacity = (i === 0 ? 0.26 : 0.4) * glow;
      });
    }
    for (const m of this.lavaMats) {
      m.color.setHex(0xff6a22).multiplyScalar(0.85 + 0.2 * Math.sin(this.time * 2.6));
    }

    // Beacons: bob, spin, and collect on arrival.
    for (const b of this.beacons) {
      if (b.found) continue;
      b.gem.position.y = 5 + Math.sin(this.time * 1.6 + b.index * 2.1) * 0.7;
      b.gem.rotation.y += dt * 1.4;
      const dot = Math.max(-1, Math.min(1, this.playerNormal.dot(b.normal)));
      if (Math.acos(dot) < COLLECT_ANG) {
        b.found = true;
        this.foundCount++;
        b.group.visible = false;
        this.events.onDiscoveryFound(b.index);
      }
    }
  }

  /**
   * For the surface map: each discovery site's bearing and angular
   * distance relative to where the walker faces (bearing 0 = straight
   * ahead, positive = to the right), and the same for the landing
   * site, where the shuttle waits.
   */
  navInfo(): {
    sites: { index: number; bearing: number; dist: number; found: boolean }[];
    home: { bearing: number; dist: number };
  } {
    const { east, north } = this.tangentsFor(this.playerNormal);
    const headFwd = new THREE.Vector3()
      .addScaledVector(north, Math.cos(this.sphereYaw))
      .addScaledVector(east, Math.sin(this.sphereYaw));
    const headRight = new THREE.Vector3()
      .addScaledVector(north, Math.sin(this.sphereYaw))
      .addScaledVector(east, -Math.cos(this.sphereYaw));
    const rel = (t: THREE.Vector3): { bearing: number; dist: number } => {
      const p = this.playerNormal;
      const dist = Math.acos(Math.max(-1, Math.min(1, p.dot(t))));
      const proj = t.clone().addScaledVector(p, -p.dot(t));
      if (proj.lengthSq() < 1e-8) return { bearing: 0, dist };
      proj.normalize();
      return { bearing: Math.atan2(proj.dot(headRight), proj.dot(headFwd)), dist };
    };
    return {
      sites: this.beacons.map((b) => ({ index: b.index, found: b.found, ...rel(b.normal) })),
      home: rel(this.landingNormal),
    };
  }

  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        const m = obj.material as THREE.Material | THREE.Material[];
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
  }
}
