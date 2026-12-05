// Surface exploration — the planet-game mode (Vocabulario Español's globe,
// rebuilt for each landable world in System: Sol).
//
// The world is a sphere you walk on first-person: the player is a unit
// normal on the sphere plus a yaw/pitch, terrain height comes from a
// seeded noise function, and the camera rides at terrain height + eye
// height with "up" = the surface normal — exactly the planet game's
// model. Scenery (pines, rocks, ice crystals) is scattered over the
// surface along the normals, and the body's two discoveries stand out
// in the landscape as tall light beacons: walk to one to log it.

import * as THREE from "three";
import type { BodyDef } from "./planets";
import { buildShipModel } from "./shipModel";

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
}

const PALETTES: Record<string, Palette> = {
  earth: {
    low: 0xc9b078, mid: 0x3f9142, high: 0x707a68, peak: 0xeef3f6,
    water: 0.30, waterColor: 0x1d5fae, sky: 0x87b5e5,
    scatter: "pine", scatterColor: 0x2c6e35, scatterAccent: 0x7d7468,
  },
  mars: {
    low: 0x7e3520, mid: 0xb3552f, high: 0xd08050, peak: 0xecd3ac,
    water: null, waterColor: 0, sky: 0x2a140c,
    scatter: "rock", scatterColor: 0x8a4526, scatterAccent: 0x6e3a20,
  },
  moon: {
    low: 0x5f5f5a, mid: 0x8f8f89, high: 0xb5b5ad, peak: 0xdeded6,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x8f8f89, scatterAccent: 0x6a6a64,
  },
  mercury: {
    low: 0x5d5044, mid: 0x857463, high: 0xab9a83, peak: 0xcfc0a8,
    water: null, waterColor: 0, sky: 0x0a0806,
    scatter: "rock", scatterColor: 0x7a6a58, scatterAccent: 0x5d5044,
  },
  titan: {
    low: 0x8a4d16, mid: 0xc07f2a, high: 0xdda347, peak: 0xf4d488,
    water: 0.30, waterColor: 0x274b4f, sky: 0x4a2f10,
    scatter: "rock", scatterColor: 0x9c6a24, scatterAccent: 0x75501c,
  },
  ceres: {
    low: 0x554c42, mid: 0x7d7264, high: 0xa29885, peak: 0xd8cfb8,
    water: null, waterColor: 0, sky: 0x070605,
    scatter: "rock", scatterColor: 0x776c5e, scatterAccent: 0x554c42,
  },
  io: {
    low: 0x8a6d1f, mid: 0xc9a227, high: 0xe3cf6a, peak: 0xf7ecc8,
    water: null, waterColor: 0, sky: 0x0a0803,
    scatter: "rock", scatterColor: 0x4a3a20, scatterAccent: 0xd96c2c,
  },
  europa: {
    low: 0x9a8a76, mid: 0xcfc0a8, high: 0xe8e0cc, peak: 0xffffff,
    water: null, waterColor: 0, sky: 0x060608,
    scatter: "crystal", scatterColor: 0xdfe8ee, scatterAccent: 0xb08954,
  },
  ganymede: {
    low: 0x5d564c, mid: 0x8a8175, high: 0xb5ab9c, peak: 0xe8e2d4,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x7d7466, scatterAccent: 0x5d564c,
  },
  callisto: {
    low: 0x4a423a, mid: 0x6e6459, high: 0x948a7c, peak: 0xcfc6b4,
    water: null, waterColor: 0, sky: 0x050505,
    scatter: "rock", scatterColor: 0x655b4f, scatterAccent: 0x4a423a,
  },
  enceladus: {
    low: 0xb9c8d4, mid: 0xdfe9f2, high: 0xf2f7fb, peak: 0xffffff,
    water: null, waterColor: 0, sky: 0x04060a,
    scatter: "crystal", scatterColor: 0xeaf4fc, scatterAccent: 0x9fc4de,
  },
  charon: {
    low: 0x5f564c, mid: 0x877c6e, high: 0xada191, peak: 0xd9d0bf,
    water: null, waterColor: 0, sky: 0x070608,
    scatter: "rock", scatterColor: 0x7a7061, scatterAccent: 0x5f564c,
  },
  pluto: {
    low: 0x7d6244, mid: 0xab8c60, high: 0xdbc49c, peak: 0xf8efdb,
    water: null, waterColor: 0, sky: 0x0b0d12,
    scatter: "crystal", scatterColor: 0xcfe4f2, scatterAccent: 0xab8c60,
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
  ceres: 5, io: 7, europa: 6, ganymede: 6, callisto: 6, enceladus: 4, charon: 4.5,
};
const DEFAULT_GRAVITY = 14;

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
  private heightFrac: (nx: number, ny: number, nz: number) => number;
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
  private suitLight: THREE.PointLight | null = null;
  private time = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor(
    def: BodyDef,
    landingNormal: THREE.Vector3,
    private events: { onDiscoveryFound: (index: number) => void },
  ) {
    this.def = def;
    this.palette = PALETTES[def.id] ?? PALETTES.moon!;
    this.landingNormal = landingNormal.clone().normalize();
    this.playerNormal = this.landingNormal.clone();

    // --- seeded terrain height field (planet-game style trig noise) ---
    const seed = seedFromId(def.id);
    const rnd = mulberry(seed * 7919 + 13);
    const s1 = rnd() * 6.28, s2 = rnd() * 6.28, s3 = rnd() * 6.28;
    const peaks: { d: THREE.Vector3; h: number; w: number }[] = [];
    for (let i = 0; i < 6; i++) {
      peaks.push({
        d: new THREE.Vector3().randomDirection(),
        h: 0.22 + rnd() * 0.3,
        w: 0.1 + rnd() * 0.07,
      });
    }
    const bowls: { d: THREE.Vector3; h: number; w: number }[] = [];
    for (let i = 0; i < 3; i++) {
      bowls.push({
        d: new THREE.Vector3().randomDirection(),
        h: 0.3 + rnd() * 0.18,
        w: 0.14 + rnd() * 0.06,
      });
    }
    const rawFrac = (nx: number, ny: number, nz: number): number => {
      const u = nx * 3.7 + ny * 1.3 + s1;
      const v = nz * 3.7 + ny * 2.1 + s2;
      const w = nx * 2.1 + nz * 1.7 + s3;
      let h = 0.36;
      h += Math.sin(u * 4.1) * Math.cos(v * 4.1) * 0.2;
      h += Math.sin(u * 7.2 + 1.2) * Math.cos(v * 7.2 + 2.5) * 0.055;
      h += Math.sin(u * 14 + 3.7) * Math.cos(v * 14 + 1.1) * 0.018;
      h += Math.sin(w * 5.5 + 5.1) * Math.cos(u * 5.5 + 6.3) * 0.06;
      const ridge = Math.abs(Math.sin(u * 3.2 + v * 1.6) * Math.cos(v * 3.2 - u * 1.6));
      h += ridge * ridge * 0.2;
      for (const p of peaks) {
        const d2 = (nx - p.d.x) ** 2 + (ny - p.d.y) ** 2 + (nz - p.d.z) ** 2;
        h += p.h * Math.exp(-d2 / (p.w * p.w));
      }
      for (const b of bowls) {
        const d2 = (nx - b.d.x) ** 2 + (ny - b.d.y) ** 2 + (nz - b.d.z) ** 2;
        h -= b.h * Math.exp(-d2 / (b.w * b.w));
      }
      return Math.max(0.02, Math.min(1.15, h));
    };
    this.flatFrac = rawFrac(this.landingNormal.x, this.landingNormal.y, this.landingNormal.z);
    // Flatten around the landing site so the shuttle sits on level ground.
    this.heightFrac = (nx, ny, nz) => {
      const dot = Math.max(-1, Math.min(1,
        nx * this.landingNormal.x + ny * this.landingNormal.y + nz * this.landingNormal.z,
      ));
      const ang = Math.acos(dot);
      const f = smoothstep(0.05, 0.18, ang);
      return this.flatFrac + (rawFrac(nx, ny, nz) - this.flatFrac) * f;
    };

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 7000);
    this.buildWorld(rnd);
    this.updateTangents();
    this.updateCamera(0, true);
  }

  // ------------------------------------------------------------ world build

  private radiusAt(n: THREE.Vector3): number {
    return R + (this.heightFrac(n.x, n.y, n.z) - BASE_FRAC) * TERRAIN_H;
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
    // still crosses into night, but the fill below and the suit
    // light keep even that readable — dim, never a black void.
    const { north } = this.tangentsFor(this.landingNormal);
    const sunDir = this.landingNormal.clone()
      .addScaledVector(north, 0.85)
      .normalize();
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
    sun.position.copy(sunDir).multiplyScalar(600);
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xbdd3ff, 0x33261a, 1.25));
    // Direction-independent floor: hemisphere light shades by the
    // world-space normal, so on a sphere world it alone leaves the
    // underside unlit. The ambient guarantees a minimum everywhere.
    scene.add(new THREE.AmbientLight(0x8fa3c7, 0.5));
    // Suit light: a soft lamp that rides with the camera (position
    // synced in updateCamera), so the ground at your feet is always
    // lit, day side or night side.
    this.suitLight = new THREE.PointLight(0xfff1d6, 14, 80, 1.7);
    scene.add(this.suitLight);

    // Terrain: displaced, vertex-coloured sphere.
    const geo = new THREE.SphereGeometry(R, 150, 110);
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
      const frac = this.heightFrac(n.x, n.y, n.z);
      const r = R + (frac - BASE_FRAC) * TERRAIN_H;
      pos.setXYZ(i, n.x * r, n.y * r, n.z * r);
      if (frac < waterFrac + 0.02) tmpC.copy(cLow);
      else if (frac < 0.56) tmpC.copy(cMid);
      else if (frac < 0.82) tmpC.copy(cHigh);
      else tmpC.copy(cPeak);
      const jitter = 0.92 + 0.16 * ((Math.sin(n.x * 91.7 + n.y * 57.3 + n.z * 73.9) + 1) / 2);
      colors.set([tmpC.r * jitter, tmpC.g * jitter, tmpC.b * jitter], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }),
    );
    scene.add(terrain);
    this.disposables.push(geo, terrain.material as THREE.Material);

    // Water / methane lakes: a smooth sphere at the water level.
    if (pal.water !== null) {
      const wGeo = new THREE.SphereGeometry(R + (pal.water - BASE_FRAC) * TERRAIN_H + 0.4, 96, 64);
      const wMat = new THREE.MeshStandardMaterial({
        color: pal.waterColor, transparent: true, opacity: 0.88, roughness: 0.3, metalness: 0.1,
      });
      const water = new THREE.Mesh(wGeo, wMat);
      scene.add(water);
      this.disposables.push(wGeo, wMat);
    }

    // Stars for the airless / thin-sky worlds.
    if (this.def.id !== "earth" && this.def.id !== "titan") {
      const count = 900;
      const sp = new Float32Array(count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        v.randomDirection().multiplyScalar(3200);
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
  }

  private buildScatter(rnd: () => number) {
    const pal = this.palette;
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const place = (
      mesh: THREE.InstancedMesh,
      count: number,
      minFrac: number,
      sMin: number,
      sMax: number,
    ) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard++ < count * 30) {
        const dir = new THREE.Vector3().randomDirection();
        if (dir.angleTo(this.landingNormal) < 0.09) continue;
        const frac = this.heightFrac(dir.x, dir.y, dir.z);
        if (frac < minFrac) continue;
        const r = this.radiusAt(dir);
        dummy.position.copy(dir).multiplyScalar(r - 0.2);
        dummy.quaternion.setFromUnitVectors(up, dir);
        dummy.rotateY(rnd() * Math.PI * 2);
        const s = sMin + rnd() * (sMax - sMin);
        dummy.scale.set(s, s * (0.8 + rnd() * 0.5), s);
        dummy.updateMatrix();
        mesh.setMatrixAt(placed, dummy.matrix);
        placed++;
      }
      mesh.count = placed;
      mesh.instanceMatrix.needsUpdate = true;
      this.scene.add(mesh);
      this.disposables.push(mesh.geometry, mesh.material as THREE.Material);
    };

    const waterFrac = pal.water ?? 0;
    if (pal.scatter === "pine") {
      const coneGeo = new THREE.ConeGeometry(1.6, 5.2, 7);
      coneGeo.translate(0, 3.4, 0);
      const coneMat = new THREE.MeshStandardMaterial({ color: pal.scatterColor, roughness: 1 });
      place(new THREE.InstancedMesh(coneGeo, coneMat, 420), 420, waterFrac + 0.03, 0.8, 1.7);
    }
    const rockGeo = new THREE.DodecahedronGeometry(1.1);
    const rockMat = new THREE.MeshStandardMaterial({
      color: pal.scatter === "pine" ? pal.scatterAccent : pal.scatterColor,
      roughness: 1,
      emissive: pal.scatter === "crystal" ? 0x3d7ea6 : 0x000000,
      emissiveIntensity: pal.scatter === "crystal" ? 0.5 : 0,
    });
    const rockGeoUsed = pal.scatter === "crystal"
      ? new THREE.OctahedronGeometry(1.2)
      : rockGeo;
    if (pal.scatter === "crystal") rockGeo.dispose();
    place(
      new THREE.InstancedMesh(rockGeoUsed, rockMat, 320),
      320,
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
    const { east, north } = this.tangentsFor(this.landingNormal);
    const dirs = [
      this.landingNormal.clone().addScaledVector(east, Math.tan(0.5)).normalize(),
      this.landingNormal.clone()
        .addScaledVector(east, -Math.tan(0.62))
        .addScaledVector(north, -Math.tan(0.62))
        .normalize(),
    ];
    dirs.forEach((dir, index) => {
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
      this.beacons.push({ normal: dir, index, found: false, group, gem });
    });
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
