// System: Sol — three.js engine.
//
// Flight is modelled on the Generation Ship's shuttle, the controls
// Brant already knows:
//  - Roll-free attitude: shipYaw/shipPitch are the single source of
//    truth, rebuilt each frame as Euler(pitch, yaw, 0, 'YXZ'), so
//    combined steering can never accumulate roll. Pitch is unclamped;
//    past vertical the yaw sign flips so a turn always reads the same
//    way to the pilot.
//  - One main drive along the nose. Velocity PERSISTS — there is no
//    ambient drag in space — and the BRAKE (button, Space, or B) is
//    what kills your speed.
//  - Steering: A/D and arrow keys, a floating left stick (yaw +
//    thrust), a floating right stick (yaw + pitch), or drag in STEER
//    mode (drag speed maps to turn rate). The LOOK/STEER toggle swaps
//    drag and the right stick between steering and looking around.
//  - The camera never leaves the shuttle: it sits behind the NOSE
//    (never the velocity, so reversing thrust can't flip the view) at
//    a fixed height above the craft, looking down at it. Its position
//    is anchored to the shuttle's current position every frame and
//    only its orientation is smoothed, in the shuttle's own frame —
//    an earlier build lerped the camera position in world space, and
//    at speed that lag grew until the camera trailed the VELOCITY
//    vector instead of the nose, so the pilot couldn't swing the
//    view around to look behind the ship no matter how they steered.
//
// Map mode: OrbitControls (pinch / two-finger zoom, drag to rotate).
// Zoom runs at double speed and, with no centre locked, dives toward
// the spot under your fingers (zoomToCursor) instead of tunnelling
// into the Sun — the system is so spread out now that a Sun-anchored
// zoom could never reach a planet at all. Tap a world (or pick one
// from the list) and the controls re-centre on it, land close, let
// pinch get down to just above its surface, and follow it along its
// orbit. Buttons in the map panel re-centre on the Sun, the shuttle,
// or the whole system instead.
//
// Landing drops into the planet-game surface mode (surface.ts): a
// walkable spherical world per body, first-person on foot, with the
// body's discoveries standing in the landscape as light beacons.
//
// Catching a moving world is the hard part of flying here, so getting
// close to any body — moons included — offers ORBIT CAPTURE: the
// shuttle matches the body's own velocity and settles into a slow
// prograde circle around it, nose on the world, well inside landing /
// scan range. From there LAND (or SCAN) is a tap. Any manual thrust,
// brake, or hard stick input breaks the capture and hands control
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
// Venus's orbit. The orbit radii have since been quadrupled AGAIN
// (bodies keep the size they had), so every gap between neighbouring
// orbits — the Moon's orbit around Earth and Titan's around Saturn
// included — is four times the empty space it was: the Moon's closest
// approach to Venus's orbit now clears it by some 54,000 units
// instead of grazing distance.
//   display orbit radius = 800000 * AU^0.72  (Neptune ≈ 9,276,000
//                                             units out, Pluto ≈
//                                             11,284,000)
//   orbital period       = 720 s * periodYears^0.55 at 1x time warp
//   display radius       = 8000 * radiusEarth^0.62 (min 2560)
// The wide orbits made the planets FAST in units/s — at the old
// 90 s base period Earth swept along at ~56,000 units/s, and even
// launching with Earth's own velocity you watched it curve away
// faster than the drive could answer. The periods are now eight
// times longer, so tangential speeds sit in a band the drive can
// actually match: Earth ≈ 7,000 units/s, Mercury (the quickest)
// ≈ 7,700, Neptune ≈ 4,900. A second or two of burn matches any
// world's speed, there is still no top-speed cap, and orbit
// capture does the fine matching once you're close. The planets
// still visibly travel — Earth laps the Sun in twelve minutes at
// 1x, and the warp buttons are there when you want them hurrying.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { BODIES, type BodyDef } from "./planets";
import { SurfaceWorld, type SurfaceControl } from "./surface";
import { buildShipModel } from "./shipModel";
/** Real photo maps for every sphere, keyed by body id (plus "sun",
 *  "earthClouds" and "saturnRing"). Built from NASA mission imagery —
 *  see DATA-PLAN.md for sources.
 *
 *  The photos load from the web at runtime; no photo files ship with
 *  the game. The original hosts (Solar System Scope, Omnilude) don't
 *  send the CORS headers WebGL needs, so each request goes through
 *  the images.weserv.nl cache, which serves the same photo with
 *  `Access-Control-Allow-Origin: *`. Each sphere starts on its
 *  procedural canvas texture and swaps the photograph in the moment
 *  it has loaded, so a slow connection never leaves a world blank
 *  and a failed photo leaves the painted texture. */
const SSS_TEXTURE =
  "https://images.weserv.nl/?url=www.solarsystemscope.com%2Ftextures%2Fdownload%2F";
const OMNILUDE_TEXTURE =
  "https://images.weserv.nl/?url=omnilude.com%2Ftextures%2Fcosmos%2F";
const PHOTO_TEXTURES: Record<string, string> = {
  sun: `${SSS_TEXTURE}2k_sun.jpg`,
  mercury: `${SSS_TEXTURE}2k_mercury.jpg`,
  venus: `${SSS_TEXTURE}2k_venus_atmosphere.jpg`,
  earth: `${SSS_TEXTURE}2k_earth_daymap.jpg`,
  earthClouds: `${SSS_TEXTURE}2k_earth_clouds.jpg`,
  moon: `${SSS_TEXTURE}2k_moon.jpg`,
  mars: `${SSS_TEXTURE}2k_mars.jpg`,
  jupiter: `${SSS_TEXTURE}2k_jupiter.jpg`,
  saturn: `${SSS_TEXTURE}2k_saturn.jpg`,
  saturnRing: `${SSS_TEXTURE}2k_saturn_ring_alpha.png&output=png`,
  titan: `${OMNILUDE_TEXTURE}titan.jpg`,
  uranus: `${SSS_TEXTURE}2k_uranus.jpg`,
  neptune: `${SSS_TEXTURE}2k_neptune.jpg`,
  pluto: `${OMNILUDE_TEXTURE}pluto.jpg`,
};

/** Load a photo map and swap it onto a material when it arrives. */
function swapInPhoto(
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial,
  url: string,
  untint = false,
) {
  new THREE.TextureLoader().load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const old = mat.map;
    mat.map = tex;
    if (untint) mat.color.set(0xffffff);
    mat.needsUpdate = true;
    old?.dispose();
  });
}

export interface ProximityInfo {
  body: BodyDef;
  distance: number;
}

export interface OrbitInfo {
  /** Body close enough to offer orbit capture (null while captured). */
  available: BodyDef | null;
  /** Body the shuttle is currently captured into orbit around. */
  captured: BodyDef | null;
}

/** What the full-screen map's zoom is centred on. Null = whole system. */
export type MapFocus =
  | { type: "body"; body: BodyDef }
  | { type: "ship" }
  | { type: "sun" }
  | null;

export interface EngineEvents {
  onProximity: (info: ProximityInfo | null) => void;
  onTarget: (body: BodyDef | null, distance: number) => void;
  onOrbitInfo: (info: OrbitInfo) => void;
  onEnterSurface: (body: BodyDef) => void;
  onDiscoveryFound: (body: BodyDef, index: number, foundCount: number) => void;
  onLookSteerChange: (mode: "steer" | "look") => void;
  onMapFocus: (focus: MapFocus) => void;
  onError: (message: string) => void;
}

const orbitRadius = (au: number) => 800000 * Math.pow(au, 0.72);
const displayRadius = (re: number) => Math.max(2560, 8000 * Math.pow(re, 0.62));
const periodSeconds = (years: number) => 720 * Math.pow(years, 0.55);

const SUN_R = 54400;
const LANDABLE_APPROACH = 3.2; // multiples of body radius
const SCAN_APPROACH = 4.2;
const WORLD_LIMIT = 14400000; // soft wall, far past Pluto's orbit (~11284000)
const ORBIT_PERIOD = 26; // seconds per revolution once orbit-captured
const captureRange = (r: number) => r * 9 + 16000; // centre distance that offers capture

// Generation Ship shuttle numbers. The DRIVE stays at 5000 and the
// PLANETS slowed down to meet it (see periodSeconds): with orbital
// periods eight times longer, every world travels at roughly
// 5,000–7,700 units/s, so a second or two of burn matches any of
// them. There is no top-speed cap and no drag, so a long burn still
// builds real velocity; BRAKE is what brings you back down. Orbit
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
    default: {
      // Rocky cratered worlds: Mercury, the Moon.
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
  angle: number;
  orbitR: number;
  parentNode?: BodyNode;
  /** World-space velocity (units/s), tracked so orbit capture can match it. */
  vel: THREE.Vector3;
  prevPos: THREE.Vector3;
  prevInit: boolean;
}

/** An active orbit capture: the shuttle circles `node`, riding its motion. */
interface Capture {
  node: BodyNode;
  radial: THREE.Vector3; // unit, ship -> outward at capture time
  tangent: THREE.Vector3; // unit, prograde direction of travel
  axis: THREE.Vector3; // unit, radial × tangent
  angle: number;
  orbitR: number;
  /** Leftover offset from the ideal orbit path; decays to zero (the intercept). */
  residual: THREE.Vector3;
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

export class ExplorerEngine {
  private renderer: THREE.WebGLRenderer;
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
  /** Orbit path rings: shown on the system map only, hidden while exploring. */
  private orbitLines: THREE.Line[] = [];
  private sun!: THREE.Mesh;
  private clouds?: THREE.Mesh;
  private belt!: THREE.InstancedMesh;

  // Shuttle state — Generation Ship model: yaw/pitch are the truth.
  private ship = new THREE.Group();
  private shipPos = new THREE.Vector3(0, 4, 80);
  private vel = new THREE.Vector3();
  private shipYaw = 0;
  private shipPitch = 0;
  private shipQuat = new THREE.Quaternion();
  private keys = new Set<string>();
  private camPos = new THREE.Vector3(0, 8, 100);
  private camYaw = 0; // LOOK-mode offsets, relative to the shuttle frame
  private camPitch = 0;
  // Chase-camera orientation, smoothed in the shuttle's frame (see
  // updateChaseCamera). Position is never smoothed in world space.
  private camFwdSmooth = new THREE.Vector3(0, 0, 1);
  private camUpSmooth = new THREE.Vector3(0, 1, 0);
  private camSmoothInit = false;
  lookSteer: "steer" | "look" = "steer";
  brakeHeld = false;
  sprintHeld = false;
  private flame!: THREE.Mesh;
  private flameMat!: THREE.MeshBasicMaterial;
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
  private mapTapStart: { x: number; y: number } | null = null;

  private target: BodyNode | null = null;
  // Map zoom focus: the point OrbitControls zooms toward. Without one
  // the controls target stays at the origin, so every pinch zoom dives
  // straight at the Sun no matter where you're looking. A focus follows
  // its (moving) body or the ship frame by frame.
  private mapFocusBody: BodyNode | null = null;
  private mapFocusShip = false;
  private mapFocusSun = false;
  private mapFocusLast = new THREE.Vector3();
  private mapFocusInit = false;
  private nearBody: BodyNode | null = null;
  private lastProxId: string | null | undefined = undefined;
  private capture: Capture | null = null;
  private lastOrbitKey: string | null = null;
  jumpHeld = false;
  private jumpLatch = false; // a press, however brief, always buys one hop
  private landAnim = 0;
  private landFrom = new THREE.Vector3();
  private landTo = new THREE.Vector3();
  private landOut = new THREE.Vector3(0, 1, 0);
  private landedBody: BodyNode | null = null;
  private surface: SurfaceWorld | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  constructor(
    private canvas: HTMLCanvasElement,
    private events: EngineEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.flightCam = new THREE.PerspectiveCamera(58, 1, 0.5, 56000000);
    this.mapCam = new THREE.PerspectiveCamera(50, 1, 0.5, 56000000);
    this.mapCam.position.set(0, 12800000, 15600000);

    this.controls = new OrbitControls(this.mapCam, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 60000;
    this.controls.maxDistance = 30000000;
    this.controls.enabled = false;
    // The spread-out system spans a ~2000x range from the whole-system
    // view down to a world's surface, so default-speed zoom takes
    // dozens of pinches to get anywhere — it reads as "zoom barely
    // works". Double-speed zoom crosses the range in a few gestures.
    // Zoom-to-cursor makes a pinch or scroll DIVE toward the spot
    // under your fingers instead of always tunnelling into the Sun:
    // pinch over a planet and you fly down to it. While a focus is
    // locked, setMapFocus turns cursor zoom off — the dive is already
    // aimed at that world and the follow code owns the target.
    this.controls.zoomSpeed = 2;
    this.controls.zoomToCursor = true;

    this.buildScene();
    this.buildSticks();
    this.bindInput();
    this.resize();
    this.clock.start();
    const loop = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      try {
        const dt = Math.min(this.clock.getDelta(), 0.05);
        this.step(dt);
        if (this.mode === "map") {
          this.updateMapFollow();
          this.controls.update();
          this.renderer.render(this.scene, this.mapCam);
        } else if (this.mode === "surface" && this.surface) {
          this.renderer.render(this.surface.scene, this.surface.camera);
        } else {
          this.renderer.render(this.scene, this.flightCam);
        }
      } catch (err) {
        this.events.onError(err instanceof Error ? err.message : String(err));
      }
    };
    loop();
  }

  // ------------------------------------------------------------- scene build

  private buildScene() {
    const scene = this.scene;
    scene.background = new THREE.Color(0x04060d);

    // Sun light + a whisper of ambient so night sides aren't pure void.
    const sunLight = new THREE.PointLight(0xfff2d8, 2.6, 0, 0);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x445577, 1.0));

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
    glow.scale.setScalar(192000);
    scene.add(glow);

    // Starfield: two shells of soft points + a faint Milky Way band.
    const starTex = discTexture("rgba(255,255,255,1)", "rgba(200,215,255,0.4)");
    const mkStars = (count: number, rMin: number, rMax: number, size: number, opacity: number, band = false) => {
      const pos = new Float32Array(count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        if (band) {
          // Concentrate near a tilted galactic plane.
          const a = Math.random() * Math.PI * 2;
          const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 0.16;
          v.set(Math.cos(a), spread, Math.sin(a)).normalize();
        } else {
          v.randomDirection();
        }
        const r = rMin + Math.random() * (rMax - rMin);
        pos.set([v.x * r, v.y * r, v.z * r], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        map: starTex, size, transparent: true, opacity, depthWrite: false,
        sizeAttenuation: true, color: 0xdfe8ff,
      });
      const pts = new THREE.Points(geo, mat);
      pts.rotation.z = band ? 0.5 : 0;
      pts.rotation.x = band ? 0.35 : 0;
      scene.add(pts);
      return pts;
    };
    mkStars(2600, 13600000, 21600000, 44000, 0.95);
    mkStars(1600, 13200000, 20800000, 60000, 0.35, true);

    // Bodies.
    for (const def of BODIES) {
      const group = new THREE.Group();
      const r = displayRadius(def.radiusEarth);
      const mat = new THREE.MeshStandardMaterial({
        map: planetTexture(def),
        roughness: 0.95,
        metalness: 0,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 34), mat);
      mesh.userData.bodyId = def.id;
      group.add(mesh);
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
        new THREE.TextureLoader().load(PHOTO_TEXTURES.earthClouds!, (tex) => {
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
        prevPos: new THREE.Vector3(),
        prevInit: false,
      };
      this.nodes.set(def.id, node);
    }
    for (const node of this.nodes.values()) {
      if (node.def.parent) node.parentNode = this.nodes.get(node.def.parent);
    }

    // Orbit paths.
    for (const node of this.nodes.values()) {
      if (node.def.parent) continue;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * node.orbitR, 0, Math.sin(a) * node.orbitR));
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x2c4a66, transparent: true, opacity: 0.55 }),
      );
      line.visible = false; // the game starts in flight mode
      this.orbitLines.push(line);
      scene.add(line);
    }

    // Asteroid belt between Mars and Jupiter: thousands of tumbling rocks.
    {
      const count = 2600;
      const geo = new THREE.DodecahedronGeometry(150);
      const mat = new THREE.MeshStandardMaterial({ color: 0x8d8378, roughness: 1 });
      const inst = new THREE.InstancedMesh(geo, mat, count);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const s = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 1360000 + Math.random() * 800000;
        e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        q.setFromEuler(e);
        const sc = 0.4 + Math.random() * 1.8;
        s.set(sc, sc, sc);
        m.compose(
          new THREE.Vector3(Math.cos(a) * r, (Math.random() - 0.5) * 56000, Math.sin(a) * r),
          q, s,
        );
        inst.setMatrixAt(i, m);
      }
      inst.instanceMatrix.needsUpdate = true;
      scene.add(inst);
      this.belt = inst;
    }

    this.buildShip();
    scene.add(this.ship);
    this.placeBodies(0);

    // Spawn just off Earth, nose pointed at it — clear of the
    // approach ring around the (now much bigger) Earth, but well
    // inside its orbit-capture range.
    const earth = this.nodes.get("earth");
    if (earth) {
      const p = earth.group.position;
      this.shipPos.set(p.x + 34000, p.y + 12000, p.z + 37000);
      const to = p.clone().sub(this.shipPos);
      this.shipYaw = Math.atan2(to.x, to.z);
      this.shipPitch = Math.asin(THREE.MathUtils.clamp(-to.y / to.length(), -1, 1));
      this.rotateShuttle(0, 0);
      this.ship.position.copy(this.shipPos);
      this.camPos.copy(this.shipPos).add(new THREE.Vector3(0, 2000, 6400));
      // You launch FROM Earth, so you start with Earth's own orbital
      // velocity — home rides along beside you instead of instantly
      // flying off at thousands of units a second.
      const speed = (Math.PI * 2 * earth.orbitR) / periodSeconds(earth.def.periodYears);
      this.vel.set(-Math.sin(earth.angle), 0, Math.cos(earth.angle)).multiplyScalar(speed);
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
    this.flameMat = model.flame.material as THREE.MeshBasicMaterial;
    this.retroL = model.retroL;
    this.retroR = model.retroR;
    this.sideL = model.sideL;
    this.sideR = model.sideR;
    // A light that rides with the shuttle so the craft reads in the dark.
    const light = new THREE.PointLight(0xfff1d6, 60, 160, 1.4);
    light.position.set(0, 4, -3);
    this.ship.add(light);
    this.ship.scale.setScalar(0.8);
  }

  // ------------------------------------------------------------- simulation

  private placeBodies(dt: number) {
    for (const node of this.nodes.values()) {
      // Moons keep a stately pace (a floor of 480 s per orbit) — at
      // the wide moon-orbit radii their true periods would whip them
      // around far faster than reads well, a blur instead of a moon
      // you can fly alongside. The floor keeps the Moon travelling at
      // ~1,500 units/s and even Titan, on its huge 432,000-unit
      // circuit, at ~5,700 — in the same catchable band as the
      // planets instead of the ~22,600 units/s it used to sweep at.
      const period = node.def.parent
        ? Math.max(periodSeconds(node.def.periodYears), 480)
        : periodSeconds(node.def.periodYears);
      node.angle += (dt * this.timeWarp * Math.PI * 2) / period;
      const local = new THREE.Vector3(
        Math.cos(node.angle) * node.orbitR,
        0,
        Math.sin(node.angle) * node.orbitR,
      );
      if (node.parentNode) local.add(node.parentNode.group.position);
      // Track world velocity (a moon's includes its parent's motion) so
      // orbit capture can match speeds with whatever it circles.
      if (!node.prevInit) {
        node.prevPos.copy(local);
        node.prevInit = true;
      } else if (dt > 0) {
        node.vel.copy(local).sub(node.prevPos).divideScalar(dt);
        node.prevPos.copy(local);
      }
      node.group.position.copy(local);
      node.mesh.rotation.y += dt * 0.15;
    }
    if (this.clouds) this.clouds.rotation.y += dt * 0.05;
    if (this.belt) this.belt.rotation.y += dt * this.timeWarp * 0.004;
    this.sun.rotation.y += dt * 0.01;
  }

  bodyPosition(id: string): THREE.Vector3 | null {
    const node = this.nodes.get(id);
    return node ? node.group.position.clone() : null;
  }

  shipPosition(): THREE.Vector3 {
    return this.shipPos.clone();
  }

  getTargetDistance(): number | null {
    if (!this.target) return null;
    return this.shipPos.distanceTo(this.target.group.position);
  }

  /** Generation Ship attitude: accumulate yaw/pitch, rebuild roll-free. */
  private rotateShuttle(yawDelta: number, pitchDelta: number) {
    // Pitch is NOT clamped: past vertical the shuttle's up inverts, so
    // the yaw sign flips (cos(pitch) < 0) and a turn always reads the
    // same way to the pilot, at full strength.
    this.shipYaw += yawDelta * (Math.cos(this.shipPitch) >= 0 ? 1 : -1);
    this.shipPitch += pitchDelta;
    this.shipQuat.setFromEuler(new THREE.Euler(this.shipPitch, this.shipYaw, 0, "YXZ"));
    // The model's nose is -Z; the flight frame's forward is +Z.
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    this.ship.quaternion.copy(this.shipQuat).multiply(flip);
  }

  private forward(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, 1).applyQuaternion(this.shipQuat);
  }

  private step(dt: number) {
    this.placeBodies(dt);

    if (this.mode === "flight") this.stepFlight(dt);
    else if (this.mode === "landing" || this.mode === "takeoff") this.stepLanding(dt);
    else if (this.mode === "surface") this.stepSurface(dt);

    if (this.mode !== "map" && this.mode !== "surface") this.updateProximity();
    this.updateTargetInfo();
    this.updateOrbitInfo();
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

    this.rotateShuttle(yawIn * SHUTTLE_YAW_RATE * dt, pitchIn * SHUTTLE_PITCH_RATE * dt);
    const fwd = this.forward();
    this.vel.addScaledVector(fwd, thrust * SHUTTLE_THRUST * dt);
    // No ambient drag: coasting keeps your velocity. BRAKE kills it.
    if (this.brakeHeld || k.has(" ") || k.has("b")) {
      this.vel.multiplyScalar(Math.max(0, 1 - BRAKE_RATE * dt));
    }
    this.shipPos.addScaledVector(this.vel, dt);
    if (this.shipPos.length() > WORLD_LIMIT) {
      this.shipPos.setLength(WORLD_LIMIT);
      this.vel.multiplyScalar(0.4);
    }
    this.ship.position.copy(this.shipPos);

    // Thruster visuals, Generation Ship style.
    this.flame.visible = thrust > 0.05;
    if (this.flame.visible) {
      const s = 0.85 + Math.random() * 0.4;
      this.flame.scale.set(1, s, 1);
    }
    this.retroL.visible = this.retroR.visible = thrust < -0.05;
    this.sideR.visible = yawIn > 0.05; // left turn fires the right pod
    this.sideL.visible = yawIn < -0.05;

    this.updateChaseCamera(dt, fwd);
  }

  private updateChaseCamera(dt: number, fwd: THREE.Vector3) {
    // Chase camera anchored to the SHIP, not the velocity. The camera
    // offset (behind + above the nose, swung by any LOOK offsets) is
    // applied to the shuttle's CURRENT position every frame, so no
    // amount of speed can drag the camera around behind the direction
    // of travel. Only the offset's orientation is smoothed, and that
    // smoothing happens on the offset direction itself — its lag is
    // a few degrees behind the NOSE at turn rates, independent of how
    // fast the shuttle is moving, so steering the nose (or dragging
    // in LOOK mode all the way around to look behind the ship) works
    // the same at full burn as at a standstill.
    const upS = new THREE.Vector3(0, 1, 0).applyQuaternion(this.shipQuat);
    const camFwd = fwd.clone().applyAxisAngle(upS, this.camYaw);
    const camRight = new THREE.Vector3().crossVectors(upS, camFwd).normalize();
    camFwd.applyAxisAngle(camRight, -this.camPitch);
    const camUp = upS.clone().applyAxisAngle(camRight, -this.camPitch);
    if (!this.camSmoothInit) {
      this.camFwdSmooth.copy(camFwd);
      this.camUpSmooth.copy(camUp);
      this.camSmoothInit = true;
    } else if (dt > 0) {
      const t = 1 - Math.exp(-10 * dt);
      this.camFwdSmooth.lerp(camFwd, t);
      if (this.camFwdSmooth.lengthSq() < 1e-6) this.camFwdSmooth.copy(camFwd);
      this.camFwdSmooth.normalize();
      this.camUpSmooth.lerp(camUp, t);
      // Keep up perpendicular to forward so the frame can't twist.
      this.camUpSmooth.addScaledVector(
        this.camFwdSmooth,
        -this.camUpSmooth.dot(this.camFwdSmooth),
      );
      if (this.camUpSmooth.lengthSq() < 1e-6) this.camUpSmooth.copy(camUp);
      this.camUpSmooth.normalize();
    }
    this.camPos
      .copy(this.shipPos)
      .addScaledVector(this.camFwdSmooth, -CAM_BACK)
      .addScaledVector(this.camUpSmooth, CAM_UP);
    this.flightCam.position.copy(this.camPos);
    this.flightCam.up.copy(this.camUpSmooth);
    this.flightCam.lookAt(this.shipPos);
  }

  private stepLanding(dt: number) {
    this.landAnim += dt / (this.mode === "landing" ? 3.2 : 2.6);
    const t = Math.min(1, this.landAnim);
    const eased = t * t * (3 - 2 * t);
    this.shipPos.lerpVectors(this.landFrom, this.landTo, eased);
    this.ship.position.copy(this.shipPos);
    this.vel.set(0, 0, 0);
    this.flame.visible = this.mode === "takeoff";
    const body = this.landedBody;
    if (body) {
      const center = body.group.position;
      const out = this.landOut;
      const camAt = this.shipPos.clone().addScaledVector(out, 7).add(new THREE.Vector3(3.5, 2, 0));
      this.camPos.lerp(camAt, 1 - Math.pow(0.001, dt));
      this.flightCam.position.copy(this.camPos);
      this.flightCam.up.copy(out);
      const horizon = center.clone().add(out.clone().multiplyScalar(displayRadius(body.def.radiusEarth) + 60));
      this.flightCam.lookAt(horizon.x, this.shipPos.y + 1, horizon.z);
    }
    if (t >= 1) {
      if (this.mode === "landing" && this.landedBody) {
        this.enterSurface(this.landedBody);
      } else {
        this.mode = "flight";
        this.landedBody = null;
        this.flame.visible = false;
        this.camSmoothInit = false; // chase cam snaps back behind the nose
      }
    }
  }

  private enterSurface(body: BodyNode) {
    this.surface?.dispose();
    this.surface = new SurfaceWorld(body.def, this.landOut, {
      onDiscoveryFound: (index) => {
        if (this.surface) {
          this.events.onDiscoveryFound(body.def, index, this.surface.foundCount);
        }
      },
    });
    this.surface.setAspect(this.flightCam.aspect);
    this.mode = "surface";
    this.events.onEnterSurface(body.def);
  }

  private stepSurface(dt: number) {
    // Keep the parked ship glued to its landing spot as the planet
    // orbits, so takeoff starts where the player left it.
    const body = this.landedBody;
    if (body) {
      const r = displayRadius(body.def.radiusEarth);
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
      const d = this.shipPos.distanceTo(node.group.position) - displayRadius(node.def.radiusEarth);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    const inRange =
      best && bestDist < displayRadius(best.def.radiusEarth) * (best.def.landable ? LANDABLE_APPROACH : SCAN_APPROACH)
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
      const r = displayRadius(node.def.radiusEarth);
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
   * Settle into a matched-velocity orbit. With no argument it takes
   * the nearest world in range; with a body id (the approach card's
   * ORBIT button) it captures exactly that body, provided it's in
   * capture range — so the world named on the card is the world you
   * orbit, even with its parent planet nearby.
   */
  engageOrbit(bodyId?: string) {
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
          captureRange(displayRadius(node.def.radiusEarth))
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
    // Prograde: circle the same way the body itself travels (around +Y).
    const tangent = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), radial);
    if (tangent.lengthSq() < 0.01) tangent.set(1, 0, 0);
    tangent.normalize();
    const axis = new THREE.Vector3().crossVectors(radial, tangent).normalize();
    const r = displayRadius(cand.def.radiusEarth);
    // Inside landing / scan range, clear of the surface — and, for
    // Saturn, clear of the rings, which reach out to 2.4 radii.
    const orbitR = cand.def.id === "saturn" ? r * 2.55 + 6 : r * 1.9 + 1.5;
    const orbitPos = center.clone().addScaledVector(radial, orbitR);
    this.capture = {
      node: cand,
      radial,
      tangent,
      axis,
      angle: 0,
      orbitR,
      residual: this.shipPos.clone().sub(orbitPos),
    };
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
   */
  private stepCapture(dt: number): boolean {
    const cap = this.capture;
    if (!cap) return false;
    const k = this.keys;
    const manual =
      k.has("w") || k.has("s") || k.has(" ") || k.has("b") || this.brakeHeld ||
      Math.abs(this.stickL.x) > 0.3 || Math.abs(this.stickL.y) > 0.3 ||
      Math.abs(this.stickR.x) > 0.3 || Math.abs(this.stickR.y) > 0.3 ||
      (this.lookSteer === "steer" &&
        (Math.abs(this.steerDragYaw) > 4 || Math.abs(this.steerDragPitch) > 4));
    if (manual) {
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
    // The intercept: whatever offset you captured from decays away
    // while the orbit point itself rides along with the moving body.
    cap.residual.multiplyScalar(Math.exp(-1.6 * dt));
    if (cap.residual.lengthSq() < 0.002) cap.residual.set(0, 0, 0);
    this.shipPos.copy(center).addScaledVector(dir, cap.orbitR).add(cap.residual);
    // Velocity = the body's own + the orbital swing, so releasing the
    // capture leaves you travelling alongside the world, not behind it.
    const swing = new THREE.Vector3()
      .crossVectors(cap.axis, dir)
      .multiplyScalar(cap.orbitR * omega);
    this.vel.copy(cap.node.vel).add(swing);
    this.ship.position.copy(this.shipPos);
    // Nose on the world: you circle facing what you're about to land on.
    const to = center.clone().sub(this.shipPos);
    if (to.lengthSq() > 0.001) {
      this.shipYaw = Math.atan2(to.x, to.z);
      this.shipPitch = Math.asin(THREE.MathUtils.clamp(-to.y / to.length(), -1, 1));
      this.rotateShuttle(0, 0);
    }
    this.flame.visible = cap.residual.lengthSq() > 0.05; // burning during the intercept
    this.retroL.visible = this.retroR.visible = false;
    this.sideL.visible = this.sideR.visible = false;
    this.updateChaseCamera(dt, this.forward());
    return true;
  }

  // ------------------------------------------------------------- public API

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

  toggleLookSteer() {
    this.lookSteer = this.lookSteer === "steer" ? "look" : "steer";
    if (this.lookSteer === "steer") {
      this.camYaw = 0;
      this.camPitch = 0;
    }
    this.events.onLookSteerChange(this.lookSteer);
  }

  setTimeWarp(w: number) {
    this.timeWarp = w;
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
    const p = earth.group.position;
    this.shipPos.set(p.x + 34000, p.y + 12000, p.z + 37000);
    this.vel.copy(earth.vel); // arrive travelling with Earth, not left behind
    this.capture = null;
    const to = p.clone().sub(this.shipPos);
    this.shipYaw = Math.atan2(to.x, to.z);
    this.shipPitch = Math.asin(THREE.MathUtils.clamp(-to.y / to.length(), -1, 1));
    this.rotateShuttle(0, 0);
    this.mode = "flight";
    this.camSmoothInit = false; // teleported: chase cam re-anchors at once
    this.camPos.copy(this.shipPos).add(new THREE.Vector3(0, 2000, 6400));
  }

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
  beginLanding(bodyId?: string) {
    const body = bodyId ? (this.nodes.get(bodyId) ?? null) : this.nearBody;
    if (!body || this.mode !== "flight") return;
    if (bodyId) {
      const surfaceDist =
        this.shipPos.distanceTo(body.group.position) - displayRadius(body.def.radiusEarth);
      const limit =
        displayRadius(body.def.radiusEarth) * (body.def.landable ? LANDABLE_APPROACH : SCAN_APPROACH) * 1.15;
      if (surfaceDist > limit) return;
    }
    this.capture = null;
    const center = body.group.position.clone();
    const out = this.shipPos.clone().sub(center);
    if (out.lengthSq() < 0.01) out.set(0, 1, 0);
    out.normalize();
    const r = displayRadius(body.def.radiusEarth);
    this.landOut.copy(out);
    this.landFrom.copy(this.shipPos);
    this.landTo.copy(center).addScaledVector(out, r + 0.4);
    this.landedBody = body;
    this.landAnim = 0;
    this.mode = "landing";
  }

  takeOff() {
    const body = this.landedBody;
    if (!body || this.mode !== "surface") return;
    this.surface?.dispose();
    this.surface = null;
    const center = body.group.position.clone();
    const r = displayRadius(body.def.radiusEarth);
    this.landFrom.copy(center).addScaledVector(this.landOut, r + 0.4);
    this.shipPos.copy(this.landFrom);
    this.landTo.copy(center).addScaledVector(this.landOut, r * 4 + 10);
    // Face away from the planet once airborne.
    this.shipYaw = Math.atan2(this.landOut.x, this.landOut.z);
    this.shipPitch = Math.asin(THREE.MathUtils.clamp(-this.landOut.y, -1, 1));
    this.rotateShuttle(0, 0);
    this.landAnim = 0;
    this.mode = "takeoff";
  }

  enterMap() {
    if (this.mode !== "flight") return;
    this.capture = null;
    this.mode = "map";
    for (const line of this.orbitLines) line.visible = true;
    // Frame the whole system.
    this.resetMapView();
    this.controls.enabled = true;
    this.controls.update();
  }

  exitMap() {
    if (this.mode !== "map") return;
    this.controls.enabled = false;
    this.mode = "flight";
    for (const line of this.orbitLines) line.visible = false;
    // Snap the chase camera back behind the ship so there's no lurch.
    this.camSmoothInit = false;
    const fwd = this.forward();
    this.camPos.copy(this.shipPos).addScaledVector(fwd, -CAM_BACK).add(new THREE.Vector3(0, CAM_UP, 0));
  }

  // ------------------------------------------------------------- map focus

  private setMapFocus(body: BodyNode | null, ship: boolean, sun: boolean) {
    this.mapFocusBody = body;
    this.mapFocusShip = ship;
    this.mapFocusSun = sun;
    this.mapFocusInit = false;
    // With a locked centre the dive is already aimed at that world, so
    // zoom goes straight at it; with no centre, zoom dives toward the
    // spot under the player's fingers instead (see the constructor).
    this.controls.zoomToCursor = !body && !ship && !sun;
    if (body) this.events.onMapFocus({ type: "body", body: body.def });
    else if (ship) this.events.onMapFocus({ type: "ship" });
    else if (sun) this.events.onMapFocus({ type: "sun" });
    else this.events.onMapFocus(null);
  }

  private mapFocusPosition(out: THREE.Vector3): boolean {
    if (this.mapFocusBody) return out.copy(this.mapFocusBody.group.position), true;
    if (this.mapFocusShip) return out.copy(this.shipPos), true;
    if (this.mapFocusSun) return out.set(0, 0, 0), true;
    return false;
  }

  /**
   * Keep a focused map view glued to its moving centre: worlds orbit
   * while you study them, so each frame the camera and the controls
   * target ride along by exactly the amount the centre moved. Zoom
   * then closes in on that world instead of sliding back to the Sun.
   */
  private updateMapFollow() {
    const pos = new THREE.Vector3();
    if (!this.mapFocusPosition(pos)) return;
    if (!this.mapFocusInit) {
      this.mapFocusLast.copy(pos);
      this.mapFocusInit = true;
      return;
    }
    const delta = pos.clone().sub(this.mapFocusLast);
    if (delta.lengthSq() > 0) {
      this.mapCam.position.add(delta);
      this.controls.target.copy(pos);
      this.mapFocusLast.copy(pos);
    }
  }

  /** Direction to view a focus from: keep the angle you're already at. */
  private mapViewDir(): THREE.Vector3 {
    const dir = this.mapCam.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1) dir.set(0, 0.55, 1);
    return dir.normalize();
  }

  /**
   * Centre the map's zoom on one body and move in close enough to see
   * it properly. Also locks it as the nav target, matching the tap.
   */
  focusMapBody(id: string) {
    const node = this.nodes.get(id);
    if (!node || this.mode !== "map") return;
    this.setTargetById(id);
    const r = displayRadius(node.def.radiusEarth);
    const dist = THREE.MathUtils.clamp(r * 6 + 9000, 14000, 420000);
    this.controls.target.copy(node.group.position);
    this.mapCam.position
      .copy(node.group.position)
      .addScaledVector(this.mapViewDir(), dist);
    // Let pinch zoom get right down to THIS world (the whole-system
    // minimum of 60000 would stop far short of the Moon or Pluto, and
    // even for the big worlds it left them small on screen). 1.2 radii
    // puts you skimming the surface, world filling the view; Saturn
    // stays outside its rings, which reach 2.4 radii.
    this.controls.minDistance =
      node.def.id === "saturn" ? r * 2.8 : Math.max(1200, r * 1.2);
    this.setMapFocus(node, false, false);
    this.mapFocusLast.copy(node.group.position);
    this.mapFocusInit = true;
    this.controls.update();
  }

  /** Centre the map's zoom on the Sun itself. */
  focusMapSun() {
    if (this.mode !== "map") return;
    this.controls.target.set(0, 0, 0);
    this.mapCam.position.copy(this.mapViewDir().multiplyScalar(1200000));
    this.controls.minDistance = SUN_R * 1.2;
    this.setMapFocus(null, false, true);
    this.mapFocusLast.set(0, 0, 0);
    this.mapFocusInit = true;
    this.controls.update();
  }

  /** Centre the map's zoom on the shuttle, following it as it flies. */
  focusMapShip() {
    if (this.mode !== "map") return;
    this.controls.target.copy(this.shipPos);
    this.mapCam.position
      .copy(this.shipPos)
      .addScaledVector(this.mapViewDir(), 160);
    this.controls.minDistance = 10;
    this.setMapFocus(null, true, false);
    this.mapFocusLast.copy(this.shipPos);
    this.mapFocusInit = true;
    this.controls.update();
  }

  /** Back out to the whole system, centred on the Sun. */
  resetMapView() {
    this.controls.target.set(0, 0, 0);
    this.mapCam.position.set(0, 13600000, 16400000);
    this.controls.minDistance = 60000;
    this.setMapFocus(null, false, false);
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

  private bindInput() {
    const el = this.canvas;
    el.style.touchAction = "none";

    el.addEventListener("pointerdown", (ev) => {
      if (this.mode === "map") {
        this.mapTapStart = { x: ev.clientX, y: ev.clientY };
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
    });

    window.addEventListener("pointermove", (ev) => {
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
    });

    const endPointer = (ev: PointerEvent) => {
      if (ev.pointerId === this.stickL.pointerId) this.stickHide(this.stickL);
      if (ev.pointerId === this.stickR.pointerId) this.stickHide(this.stickR);
      if (ev.pointerId === this.dragPointerId) this.dragPointerId = null;
      if (this.mode === "map" && this.mapTapStart) {
        const moved = Math.hypot(ev.clientX - this.mapTapStart.x, ev.clientY - this.mapTapStart.y);
        if (moved < 6) this.pickAt(ev.clientX, ev.clientY);
        this.mapTapStart = null;
      }
    };
    window.addEventListener("pointerup", endPointer);
    window.addEventListener("pointercancel", endPointer);

    window.addEventListener("keydown", (ev) => {
      const k = ev.key.toLowerCase();
      this.keys.add(k);
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) ev.preventDefault();
      if (k === "o" && !ev.repeat) {
        if (this.capture) this.releaseOrbit();
        else this.engageOrbit();
      }
      if (k === " " && this.mode === "surface") this.jumpLatch = true;
    });
    window.addEventListener("keyup", (ev) => this.keys.delete(ev.key.toLowerCase()));
    window.addEventListener("resize", () => this.resize());
  }

  private pickAt(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.mapCam);
    const hits = this.raycaster.intersectObjects(this.pickMeshes, false);
    const hit = hits[0];
    if (hit) {
      const id = hit.object.userData.bodyId as string;
      // Tapping a world on the map also centres the zoom on it, so a
      // pinch zooms into that world — not back into the Sun.
      this.focusMapBody(id);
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
      const d = Math.hypot(v.x - this.pointerNdc.x, v.y - this.pointerNdc.y);
      if (d < bestDist) {
        bestDist = d;
        bestId = node.def.id;
      }
    }
    if (bestId) this.focusMapBody(bestId);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.flightCam.aspect = w / h;
    this.flightCam.updateProjectionMatrix();
    this.mapCam.aspect = w / h;
    this.mapCam.updateProjectionMatrix();
    this.surface?.setAspect(w / h);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.controls.dispose();
    this.surface?.dispose();
    this.stickL?.el.remove();
    this.stickR?.el.remove();
    this.renderer.dispose();
  }
}
