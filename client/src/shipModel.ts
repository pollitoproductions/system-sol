// The shuttle model — the Generation Ship's sharp ship: a sleek dart
// with a lathe-turned pointed hull, a glass canopy, swept delta wings
// and canted tail fins, in white / dark metal / orange. Shared by the
// flight engine (which drives the flame and thruster glows) and the
// surface mode (which parks the same ship beside the landing site).
//
// Local frame: nose leads along -Z, tail at +Z, wings span X.

import * as THREE from "three";

export interface ShipModel {
  group: THREE.Group;
  flame: THREE.Mesh;
  retroL: THREE.Mesh;
  retroR: THREE.Mesh;
  sideL: THREE.Mesh;
  sideR: THREE.Mesh;
}

/**
 * The Generation Ship's exterior metal, as a canvas texture: fine
 * horizontal brushing, panel seams with rivets, and soft tonal
 * patches, drawn in light neutral grey so each material's own colour
 * tints it. One shared image feeds the map, the roughness map (seams
 * and scuffs catch light differently) and a whisper of bump.
 */
function brushedMetalTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#c9ccd2";
  g.fillRect(0, 0, S, S);
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Soft tonal patches — plating is never perfectly uniform.
  for (let i = 0; i < 46; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 30 + rnd() * 110;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = rnd() > 0.5 ? "255,255,255" : "70,76,88";
    grad.addColorStop(0, `rgba(${tone},${0.05 + rnd() * 0.07})`);
    grad.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // The brushing itself: thousands of faint horizontal streaks.
  for (let i = 0; i < 5200; i++) {
    const y = rnd() * S;
    const x = rnd() * S;
    const len = 20 + rnd() * 130;
    g.strokeStyle =
      rnd() > 0.5
        ? `rgba(255,255,255,${0.03 + rnd() * 0.09})`
        : `rgba(52,58,68,${0.03 + rnd() * 0.09})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + len, y);
    g.stroke();
  }
  // Panel seams + rivets.
  const seam = (x0: number, y0: number, x1: number, y1: number) => {
    g.strokeStyle = "rgba(40,45,54,0.55)";
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.35)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x0, y0 + 1.6);
    g.lineTo(x1, y1 + 1.6);
    g.stroke();
    const steps = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 26);
    g.fillStyle = "rgba(52,58,68,0.6)";
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      g.beginPath();
      g.arc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 3.5, 1.4, 0, Math.PI * 2);
      g.fill();
    }
  };
  seam(0, 128, S, 128);
  seam(0, 340, S, 340);
  seam(150, 0, 150, S);
  seam(388, 0, 388, S);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Plasma exhaust texture: a vertical ramp from a white-hot base
 * through electric cyan to deep plasma blue, broken up by ragged
 * longitudinal streaks and speckles so the cone never reads as a
 * flat solid. Drawn along the canvas Y axis; the cone's V runs
 * along its length, and the engine scrolls each layer's offset
 * every frame so the streaks stream away from the nozzle — the
 * burn moves. Each layer gets its own instance (own offset), so
 * core, flame and halo stream at different rates.
 */
function plasmaTexture(seedStart: number): THREE.CanvasTexture {
  const W = 128;
  const H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  let seed = seedStart;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Base ramp: white-hot at the nozzle (bottom of the canvas,
  // which the cone samples at its base) to deep blue at the tip.
  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, "rgba(240,252,255,1)");
  grad.addColorStop(0.22, "rgba(160,225,255,0.95)");
  grad.addColorStop(0.55, "rgba(64,165,255,0.75)");
  grad.addColorStop(0.85, "rgba(30,90,255,0.35)");
  grad.addColorStop(1, "rgba(20,60,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // Ragged streaks running the length of the plume: brighter
  // filaments and darker gaps, wobbling as they go, brightest
  // near the base and tearing apart toward the tip.
  for (let i = 0; i < 46; i++) {
    const bright = rnd() > 0.42;
    let x = rnd() * W;
    const w = 1 + rnd() * 3.2;
    g.strokeStyle = bright
      ? `rgba(230,250,255,${0.12 + rnd() * 0.3})`
      : `rgba(10,40,160,${0.1 + rnd() * 0.24})`;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, H);
    const segs = 5;
    for (let s = 1; s <= segs; s++) {
      x += (rnd() - 0.5) * 9;
      g.lineTo(x, H - (H * s) / segs);
    }
    g.stroke();
  }
  // Speckle: little torn-off blobs of plasma, denser near the base.
  for (let i = 0; i < 130; i++) {
    const y = H - Math.pow(rnd(), 1.6) * H;
    const x = rnd() * W;
    const r = 0.8 + rnd() * 2.6;
    g.fillStyle =
      rnd() > 0.4
        ? `rgba(210,245,255,${0.15 + rnd() * 0.35})`
        : `rgba(20,70,220,${0.12 + rnd() * 0.25})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildShipModel(): ShipModel {
  const group = new THREE.Group();
  // The hull wears the Generation Ship's brushed-metal skin. Metalness
  // stays short of mirror: with no environment map, a very metallic
  // hull goes near-black on any face turned from the light — the
  // parked ship on a planet's surface has no fill light of its own.
  // The brushing lives in the maps, so the metal reads even where the
  // light is flat.
  const metal = brushedMetalTexture();
  const white = new THREE.MeshStandardMaterial({
    map: metal, roughnessMap: metal, bumpMap: metal, bumpScale: 0.25,
    color: 0xf4f6fa, roughness: 0.62, metalness: 0.72,
  });
  const dark = new THREE.MeshStandardMaterial({
    map: metal, roughnessMap: metal, bumpMap: metal, bumpScale: 0.25,
    color: 0x59626f, roughness: 0.7, metalness: 0.78,
  });
  const orange = new THREE.MeshStandardMaterial({
    map: metal, roughnessMap: metal, bumpMap: metal, bumpScale: 0.25,
    color: 0xe07a35, roughness: 0.66, metalness: 0.68,
  });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8e7, roughness: 0.08, metalness: 0.9 });

  // Fuselage: a lathe profile running from a broad tail to a sharp
  // point, so the ship reads as a dart, not a capsule. Lathe axis is
  // +Y (tail at -1.72, tip at +2.55); rotateX(-90°) lays the tip onto -Z.
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.72),
    new THREE.Vector2(0.34, -1.7),
    new THREE.Vector2(0.48, -1.45),
    new THREE.Vector2(0.53, -0.9),
    new THREE.Vector2(0.52, -0.2),
    new THREE.Vector2(0.46, 0.5),
    new THREE.Vector2(0.36, 1.2),
    new THREE.Vector2(0.22, 1.85),
    new THREE.Vector2(0.09, 2.3),
    new THREE.Vector2(0.0, 2.55),
  ];
  const hullGeo = new THREE.LatheGeometry(profile, 24);
  hullGeo.rotateX(-Math.PI / 2);
  group.add(new THREE.Mesh(hullGeo, white));

  // Orange band around the nose, just behind the point.
  const bandGeo = new THREE.CylinderGeometry(0.245, 0.27, 0.2, 20);
  bandGeo.rotateX(Math.PI / 2);
  const band = new THREE.Mesh(bandGeo, orange);
  band.position.z = -1.82;
  group.add(band);

  // Canopy: a stretched glass teardrop riding the spine.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), glass);
  canopy.scale.set(0.85, 0.5, 2.4);
  canopy.position.set(0, 0.3, -0.75);
  group.add(canopy);

  // Delta wing: one swept planform extruded thin, tips well behind the
  // root's leading edge. Shape Y maps to -Z after the rotation, so the
  // shape is drawn with +Y as "forward". The planform stops at the
  // hinge line (|x| = 1.70, where the leading edge sits at Y -0.568
  // and the trailing edge at Y -1.074); the outboard piece is built
  // separately and folded up, below.
  const HINGE = 1.7;
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.3, 0.15);
  wingShape.lineTo(-HINGE, -0.568);
  wingShape.lineTo(-HINGE, -1.074);
  wingShape.lineTo(-0.3, -1.18);
  wingShape.lineTo(0.3, -1.18);
  wingShape.lineTo(HINGE, -1.074);
  wingShape.lineTo(HINGE, -0.568);
  wingShape.lineTo(0.3, 0.15);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.07, bevelEnabled: false });
  wingGeo.rotateX(-Math.PI / 2);
  const wing = new THREE.Mesh(wingGeo, orange);
  wing.position.y = -0.1;
  group.add(wing);

  // Wingtips folded up 90°: each tip is the planform outboard of the
  // hinge, drawn flat in hinge-local coords, then its group is rotated
  // about Z so the panel stands vertical. The panel is 0.72 long, so
  // its top edge reaches y ≈ 0.65 — about the tail fins' height. The
  // slab is centred on the hinge plane so the fold reads as one wing
  // bent upward, not a fin glued on beside it.
  for (const side of [-1, 1] as const) {
    const tipShape = new THREE.Shape();
    tipShape.moveTo(0, -0.568);
    tipShape.lineTo(side * 0.55, -0.85);
    tipShape.lineTo(side * 0.72, -1.02);
    tipShape.lineTo(0, -1.074);
    tipShape.closePath();
    const tipGeo = new THREE.ExtrudeGeometry(tipShape, { depth: 0.07, bevelEnabled: false });
    tipGeo.rotateX(-Math.PI / 2);
    tipGeo.translate(0, -0.035, 0);
    const tip = new THREE.Mesh(tipGeo, orange);
    const hingeGroup = new THREE.Group();
    hingeGroup.position.set(side * HINGE, -0.065, 0);
    hingeGroup.rotation.z = (side * Math.PI) / 2;
    hingeGroup.add(tip);
    group.add(hingeGroup);
  }

  // Twin tail fins, canted outward. The profile is drawn in (aft, up)
  // and baked into the ZY plane.
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.78, 0.02);
  finShape.lineTo(0.64, 0.68);
  finShape.lineTo(0.18, 0.52);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.06, bevelEnabled: false });
  finGeo.translate(0, 0, -0.03);
  finGeo.rotateY(-Math.PI / 2); // shape +X (aft) -> +Z, thickness -> X
  for (const side of [-1, 1] as const) {
    const fin = new THREE.Mesh(finGeo, orange);
    fin.position.set(side * 0.3, 0.02, 0.92);
    fin.rotation.z = side * -0.5; // tops lean outward
    group.add(fin);
  }

  // Engine nozzle + main flame (lit by the engine under thrust).
  const nozzleGeo = new THREE.CylinderGeometry(0.3, 0.42, 0.35, 16);
  nozzleGeo.rotateX(Math.PI / 2);
  const nozzle = new THREE.Mesh(nozzleGeo, dark);
  nozzle.position.z = 1.8;
  group.add(nozzle);
  // The burn is PLASMA BLUE and layered, so it reads as moving
  // exhaust, not a solid cone: a deep-blue outer flame, a wider
  // faint halo around it, and a white-hot core hugging the nozzle.
  // Every layer wears the streaked plasma texture (plasmaTexture);
  // the engine scrolls the layers' texture offsets and flickers
  // the whole flame's length, width and brightness each frame it
  // burns (engine.animateFlame), and each layer's base opacity is
  // stashed in userData so that flicker scales from it. The layers
  // are children of the main flame mesh, in its un-rotated local
  // frame (cone axis +Y, tip up): they inherit its rotation, its
  // position, its visibility and its flicker scale.
  const plasmaMat = (seed: number, opacity: number) => {
    const mat = new THREE.MeshBasicMaterial({
      map: plasmaTexture(seed), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide,
    });
    mat.userData.baseOpacity = opacity;
    return mat;
  };
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 2.3, 16, 1, true),
    plasmaMat(777, 0.9),
  );
  const flameHalo = new THREE.Mesh(
    new THREE.ConeGeometry(0.54, 2.8, 16, 1, true),
    plasmaMat(31337, 0.22),
  );
  flameHalo.position.y = 0.12;
  flame.add(flameHalo);
  const flameCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.17, 1.6, 12, 1, true),
    plasmaMat(4242, 0.95),
  );
  flameCore.position.y = -0.35; // bright core stays near the nozzle
  flame.add(flameCore);
  flame.rotation.x = Math.PI / 2; // cone tip trails behind (+Z)
  flame.position.z = 2.9;
  flame.visible = false;
  group.add(flame);

  // Retro thrusters: twin nose-side glows, lit on reverse thrust.
  const glowMat = () => new THREE.MeshBasicMaterial({
    color: 0x7fd4ff, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const retroGeo = new THREE.SphereGeometry(0.12, 10, 8);
  const retroL = new THREE.Mesh(retroGeo, glowMat());
  retroL.position.set(-0.3, 0.05, -1.45);
  const retroR = new THREE.Mesh(retroGeo, glowMat());
  retroR.position.set(0.3, 0.05, -1.45);
  retroL.visible = retroR.visible = false;
  group.add(retroL, retroR);
  // RCS side pods at the base of each folded wingtip: mounted at the
  // hinge line where the tip folds up (y at the wing plane), not up at
  // the tip's top edge; the far-side pod fires on a turn.
  const sideGeo = new THREE.SphereGeometry(0.13, 10, 8);
  const sideL = new THREE.Mesh(sideGeo, glowMat());
  sideL.position.set(-1.7, -0.08, 0.94);
  const sideR = new THREE.Mesh(sideGeo, glowMat());
  sideR.position.set(1.7, -0.08, 0.94);
  sideL.visible = sideR.visible = false;
  group.add(sideL, sideR);

  return { group, flame, retroL, retroR, sideL, sideR };
}

/**
 * The ship as a map mark: the real shuttle model, flattened for the
 * system maps. The maps used to draw a plain cone caret for the ship;
 * the player asked for the actual ship instead. The model's lit
 * materials are swapped for flat basic ones in the same colours (the
 * mini-map's scene has no lights, and a map mark should read as a
 * symbol, not a shaded model), laid over a slightly larger all-black
 * twin as an outline so the white hull reads against bright planet
 * dots and pale orbit rings alike. The mark is depth-tested like
 * any real object on the maps: a planet between the map camera and
 * the ship hides it (the player's Dec 11 call — nothing renders
 * through a planet). That is safe now in a way it was not for the
 * old round blip, which spawned inside Earth's dot and vanished:
 * the shuttle mark is drawn far wider than any planet dot or disc
 * it rides beside, so a world can only ever hide the part of it
 * that is genuinely behind that world. Nose leads along -Z, exactly like the
 * flight model — and like the caret it replaces — so the existing
 * yaw math at both map sites points it unchanged. Thruster glows and
 * the flame stay hidden, as the model builds them.
 */
export function buildShipMapMark(): THREE.Group {
  const { group } = buildShipModel();
  const wrap = new THREE.Group();

  // The mark's outline twin hugs the ship closely (1.12×, was
  // 1.22×): the fat black halo was half of what made the shuttle
  // shout on the map — the player called the representation
  // "quite intense" (Dec 10) — so the outline is a rim now, not
  // a shadow twice the ship's visual weight.
  const silhouette = group.clone();
  silhouette.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = new THREE.MeshBasicMaterial({
        // Depth-tested against the worlds, but writes no depth:
        // the twin is inflated toward the camera too, so if it
        // wrote depth the hull drawn after it would fail the test
        // against its own outline and the mark would render as a
        // black blob.
        color: 0x04060d, depthTest: true, depthWrite: false, transparent: true,
      });
      o.renderOrder = 19;
    }
  });
  silhouette.scale.setScalar(1.12);
  wrap.add(silhouette);

  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const m = o.material as THREE.MeshBasicMaterial;
      o.material = new THREE.MeshBasicMaterial({
        // Slightly translucent (0.88) for the same reason: the
        // mark sits ON the map rather than standing off it.
        // Depth-tested and depth-writing, so the hull occludes
        // itself correctly and a planet in front hides it whole.
        color: m.color, map: m.map ?? null, depthTest: true, depthWrite: true,
        transparent: true, opacity: 0.88,
      });
      o.renderOrder = 20;
    }
  });
  wrap.add(group);
  return wrap;
}
