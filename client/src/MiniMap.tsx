// The corner mini-map: a small live 3D model of the whole solar system.
// Top-down three.js scene fed each frame from the main engine's body
// positions. Tapping it opens the full-screen map.

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { BODIES, heliocentricPoint } from "./planets";
import { buildShipMapMark } from "./shipModel";
import type { ExplorerEngine } from "./engine";

export function MiniMap({
  engineRef,
  targetId,
  onOpen,
  disabled = false,
}: {
  engineRef: React.RefObject<ExplorerEngine | null>;
  targetId: string | null;
  onOpen: () => void;
  disabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The marked world, read by the frame loop through a ref: retargeting
  // must NEVER rebuild the renderer. This effect used to depend on
  // targetId, so every retarget tore the WebGL renderer down and built
  // a new one — and cleanup only called renderer.dispose(), leaking
  // the geometries, materials and the context itself. iOS Safari has a
  // tight WebGL context/GPU-memory budget, so each rebuild burned more
  // of it until the tab crashed — exactly the reported crash on
  // leaving the map / recentering, the moments that retarget. Now the
  // renderer and scene are created once for the component's lifetime
  // (App also keeps this component mounted, hidden, while the full map
  // or surface is up, so map open/close allocates nothing), retargeting
  // only updates this ref, and unmount disposes everything properly.
  const targetRef = useRef<string | null>(targetId);
  targetRef.current = targetId;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      // No WebGL for the corner map: the button still opens the full
      // map (which reports its own trouble), it just draws nothing.
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    // 104px, trimmed down from 132 (the player's call, Dec 10):
    // on the start screen the 132px box hung low enough to overlap
    // the start card's DEEP SPACE NAVIGATION line; at 104 its
    // bottom edge clears it. The camera below is untouched, so the
    // map still frames the same ~62M units — everything on it just
    // draws a step smaller.
    renderer.setSize(104, 104, false);
    const scene = new THREE.Scene();
    // Near/far hug the one fixed framing (camera 60M overhead,
    // everything it draws 50M–70M away) instead of the flight
    // camera's 0.5/112M: spread over that range the depth buffer
    // quantised to steps of ~200M units up here, so nothing on
    // this map could occlude anything — a planet dot could not
    // hide the ship mark behind it, nor a moon behind its planet.
    // At 2M/160M a depth step at the system plane is ~100 units,
    // far finer than any dot, and occlusion is real. The far
    // plane still leaves room for a ship flown well past Pluto.
    const cam = new THREE.PerspectiveCamera(55, 1, 2000000, 160000000);
    // The camera sits higher than it used to (60M, was 30M, and
    // 22.4M before that): Pluto's real ellipse reaches a ~28.2M
    // aphelion since the Dec 8 doubling of every orbit radius,
    // where its old ~11.3M circle just fitted the original frame —
    // the wider berth keeps the whole tilted loop on the map. The
    // marks below grew by the same factor of two so they keep
    // their on-screen size.
    cam.position.set(0, 60000000, 0.001);
    cam.lookAt(0, 0, 0);

    // The Sun here is sized against Jupiter's DOT, not the flight
    // Sun: the dots below exaggerate (Jupiter's works out to
    // ≈788,000), so a Sun at its flight radius would read at a
    // tenth of Jupiter on this map. The player's Dec 11 call —
    // the Sun the same size as Jupiter — holds here too, so the
    // Sun's sphere takes Jupiter's dot radius itself, figured by
    // the same formula the dots use. The camera rides straight
    // overhead, so every world sits at nearly the same range and
    // the drawn match IS the apparent one. Like the full map's
    // Sun it paints first and writes no depth: this disc's radius
    // (≈788,000) sits just inside Mercury's whole orbit
    // (≈808,000) and Mercury's dot reaches back across its edge,
    // so the inner worlds' dots draw over its face instead of
    // vanishing inside it — on a schematic map a world crossing
    // the Sun stays findable.
    const dotRadiusFor = (def: (typeof BODIES)[number]) =>
      Math.max(88000, 88000 * Math.pow(def.radiusEarth, 0.62)) * (def.sizeScale ?? 1);
    const jupiterDef = BODIES.find((def) => def.id === "jupiter");
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(jupiterDef ? dotRadiusFor(jupiterDef) : 787532, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, depthWrite: false }),
    );
    sun.renderOrder = -1;
    scene.add(sun);

    const dots = new Map<string, THREE.Mesh>();
    const dotRadius = new Map<string, number>();
    const ringMat = new THREE.LineBasicMaterial({ color: 0x2c4a66, transparent: true, opacity: 0.6, depthWrite: false });
    for (const def of BODIES) {
      if (!def.parent) {
        // Sampled through the same heliocentricPoint the engine
        // flies, so Pluto's ring here is its tilted ellipse too.
        const pts: THREE.Vector3[] = [];
        const r = 1600000 * Math.pow(def.au, 0.72);
        const steps = def.eccentricity ? 128 : 72;
        for (let i = 0; i <= steps; i++) {
          const m = (i / steps) * Math.PI * 2;
          const [x, y, z] = heliocentricPoint(def, r, m);
          pts.push(new THREE.Vector3(x, y, z));
        }
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
      }
      const radius = dotRadiusFor(def);
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 12, 10),
        new THREE.MeshBasicMaterial({ color: def.color }),
      );
      scene.add(dot);
      dots.set(def.id, dot);
      dotRadius.set(def.id, radius);
    }
    // The two debris belts as sparse dotted bands — the same radii
    // the engine builds them at (asteroid 2.72M–4.32M, Kuiper
    // 19.6M–28.6M). Dots, never a stroked ring: a ring here would
    // read as an orbit with no world on it, which is exactly what
    // the player had removed from the full map. Fixed pixel size,
    // so the dusting reads at this map's one fixed zoom. Kept
    // deliberately thin (player's call, Dec 10): at this scale the
    // asteroid belt's annulus is only a few pixels wide, so a few
    // hundred dots at full strength filled it in solid — fewer,
    // smaller, fainter dots leave it a dusting with gaps.
    const beltDots = (inner: number, outer: number, count: number, color: number) => {
      const pos = new Float32Array(count * 3);
      // Fixed-seed dusting: the same specks every visit, never a reshuffle.
      let rngState = (inner ^ count) >>> 0;
      const rand = () => {
        rngState = (rngState * 1664525 + 1013904223) >>> 0;
        return rngState / 4294967296;
      };
      for (let i = 0; i < count; i++) {
        const a = rand() * Math.PI * 2;
        const r = inner + rand() * (outer - inner);
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = 0;
        pos[i * 3 + 2] = Math.sin(a) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const points = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.38, depthWrite: false,
        }),
      );
      points.frustumCulled = false;
      scene.add(points);
    };
    beltDots(2720000, 4320000, 210, 0xcfc4ae);
    beltDots(19600000, 28600000, 230, 0xafc6d8);
    // Moon families, innermost first: the frame loop below fans
    // each family out beside its planet so no moon dot hides
    // inside its planet's much bigger dot.
    const moonFamilies = new Map<string, typeof BODIES>();
    for (const def of BODIES) {
      if (!def.parent) continue;
      const list = moonFamilies.get(def.parent) ?? [];
      list.push(def);
      moonFamilies.set(def.parent, list);
    }
    for (const list of moonFamilies.values()) {
      list.sort((a, b) => a.au - b.au);
    }
    // Your blip is the ship itself — the real shuttle model, flattened
    // (shipModel.buildShipMapMark) — not a dot and not the plain cone
    // caret it replaces: it POINTS along your direction of travel, so
    // the map answers "which way am I going" as well as "where am I".
    // It is depth-tested like everything else here (the player's
    // Dec 11 call: a planet between the camera and the ship hides
    // it — nothing renders through a planet). The old round blip
    // spawned inside Earth's much bigger dot and was swallowed by
    // it, but the shuttle mark below is drawn ~3.2M units long
    // against Earth's ~176k-wide dot, so a world can only ever
    // cover the part of the mark genuinely behind it.
    // SIZE IS LOAD-BEARING: the camera frames ~62 million units
    // across 104 px (~596k units per pixel), so a mark under ~3M
    // units long draws at a couple of pixels and is for all practical
    // purposes invisible (worse in landscape, where the map shrinks
    // to 92 px). The model is ~4.5 units nose-to-tail, so the inner
    // scale below makes the mark ~3.2M long (~5 px). It was ~4.2M
    // until the player called the shuttle's presence on the
    // map "quite intense" (Dec 10) — this is as small as it can go
    // while staying clearly findable, and the softening is shared
    // with the full map: a thinner outline twin and a slightly
    // translucent hull in buildShipMapMark, and a gentler pulse
    // in the frame loop below.
    const shipMark = new THREE.Group();
    const shipGlyph = buildShipMapMark();
    shipGlyph.scale.setScalar(712000);
    shipMark.add(shipGlyph);
    // No ship until the player spawns (START EXPLORING or a
    // pre-start warp): this corner map sits on the start screen,
    // and the frame loop only switches the mark on once the
    // engine says the shuttle exists — the same rule the full
    // map follows.
    shipMark.visible = false;
    scene.add(shipMark);
    let caretYaw = 0; // kept while nearly stopped, so the arrow holds its heading
    const targetRingMat = new THREE.MeshBasicMaterial({
      // Depth-tested (a planet dot hides the arc behind it),
      // depth-write off so the ring never occludes the ship mark.
      color: 0x6fd8e7, side: THREE.DoubleSide, transparent: true,
      depthTest: true, depthWrite: false,
    });
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(520000, 640000, 40),
      targetRingMat,
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.renderOrder = 19;
    scene.add(targetRing);
    // The course line: a straight cyan thread from your blip to the
    // target's, so "where am I, where is it, which way do I fly" is
    // one glance — the two endpoints are the whole answer.
    const courseGeo = new THREE.BufferGeometry();
    const coursePos = new THREE.BufferAttribute(new Float32Array(6), 3);
    coursePos.setUsage(THREE.DynamicDrawUsage);
    courseGeo.setAttribute("position", coursePos);
    const courseLine = new THREE.Line(
      courseGeo,
      new THREE.LineBasicMaterial({
        color: 0x6fd8e7, transparent: true, opacity: 0.55, depthWrite: false,
      }),
    );
    courseLine.visible = false;
    scene.add(courseLine);

    let raf = 0;
    let disposed = false;
    const loop = () => {
      if (disposed) return;
      raf = requestAnimationFrame(loop);
      // Hidden while the full map / surface is up (App keeps this
      // mounted so the context survives): skip the draw entirely.
      if (canvas.getClientRects().length === 0) return;
      const engine = engineRef.current;
      if (engine) {
        for (const def of BODIES) {
          const p = engine.bodyPosition(def.id);
          const dot = dots.get(def.id);
          if (p && dot) dot.position.copy(p);
        }
        // Give every moon a little room beside its planet, the
        // same treatment as the full map (spreadMapMoons in the
        // engine): the dots are drawn far bigger than true scale,
        // so at true separations the small moons sit INSIDE their
        // planet's dot — Saturn's dot alone is wider than Mimas's
        // whole orbit. Each moon is nudged out along its own
        // bearing from the planet, innermost first, until its dot
        // clears the planet's edge (and the moon inside it) with a
        // small gap to spare. Dots are re-placed from the engine
        // every frame, so the nudge never accumulates.
        for (const [parentId, moons] of moonFamilies) {
          const parentDot = dots.get(parentId);
          if (!parentDot) continue;
          let edge = dotRadius.get(parentId) ?? 0;
          for (const moonDef of moons) {
            const dot = dots.get(moonDef.id);
            if (!dot) continue;
            const mr = dotRadius.get(moonDef.id) ?? 0;
            const dx = dot.position.x - parentDot.position.x;
            const dy = dot.position.y - parentDot.position.y;
            const dz = dot.position.z - parentDot.position.z;
            const d = Math.hypot(dx, dy, dz);
            if (d < 1e-3) continue;
            const sep = Math.max(d, edge + mr * 0.5 + mr);
            if (sep > d) {
              dot.position.set(
                parentDot.position.x + (dx / d) * sep,
                parentDot.position.y + (dy / d) * sep,
                parentDot.position.z + (dz / d) * sep,
              );
            }
            edge = sep + mr;
          }
        }
        const spawned = engine.hasSpawned();
        shipMark.visible = spawned;
        const sp = engine.shipPosition();
        shipMark.position.copy(sp);
        // Point the ship along the horizontal direction of travel.
        // Below ~0.5 km/s the heading is noise, so the last real
        // heading is kept — an anchored ship's arrow stays put
        // instead of spinning on rounding error.
        const v = engine.shipVelocity();
        if (Math.hypot(v.x, v.z) > 500) {
          caretYaw = Math.atan2(-v.x, -v.z);
        }
        shipMark.rotation.y = caretYaw;
        // A slow, shallow breathing pulse on your own blip — it's
        // the one mark on this map that is YOU, it should be
        // findable at a glance among eleven still dots. It used to
        // swell ±18% four times a second; with the smaller mark
        // above, ±7% over a ~4 s swell is presence without shouting
        // (the player's "quite intense" note, Dec 10).
        shipMark.scale.setScalar(1 + 0.07 * Math.sin(performance.now() / 650));
        const markedId = targetRef.current;
        if (markedId) {
          // The ring circles the dot as DRAWN — a targeted moon's
          // dot may have been nudged out beside its planet above.
          const tp = dots.get(markedId)?.position ?? engine.bodyPosition(markedId);
          if (tp) {
            targetRing.position.copy(tp);
            targetRing.visible = true;
            // The marked world BLINKS — a hard on/off, not a fade —
            // so the eye catches it among the steady planet dots.
            targetRingMat.opacity = performance.now() % 1000 < 620 ? 1 : 0.07;
            coursePos.setXYZ(0, sp.x, sp.y, sp.z);
            coursePos.setXYZ(1, tp.x, tp.y, tp.z);
            coursePos.needsUpdate = true;
            // The ring marks the world even before the spawn;
            // the line runs from the ship, so it waits for one.
            courseLine.visible = spawned;
          }
        } else {
          targetRing.visible = false;
          courseLine.visible = false;
        }
      }
      renderer.render(scene, cam);
    };
    loop();
    // The mini-map owns a second WebGL context, exposed to the same
    // iOS loss as the main engine's (see recoverAfterReturn there):
    // WebKit drops contexts while the app is backgrounded and does
    // not always restore them on return, leaving this canvas black.
    // Ask for it back on every return signal; on a real restore,
    // re-assert the fixed buffer size so the first frame is whole.
    const recoverContext = () => {
      if (document.hidden) return;
      try {
        if (renderer.getContext().isContextLost()) {
          renderer.forceContextRestore();
        }
      } catch {
        // No extension to ask with: the map stays dark until the
        // browser restores the context on its own.
      }
    };
    const onRestored = () => renderer.setSize(104, 104, false);
    // preventDefault on loss is what allows the browser to restore
    // the context at all; without it the loss is permanent.
    const onLost = (ev: Event) => ev.preventDefault();
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    document.addEventListener("visibilitychange", recoverContext);
    window.addEventListener("pageshow", recoverContext);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      document.removeEventListener("visibilitychange", recoverContext);
      window.removeEventListener("pageshow", recoverContext);
      // Release every GPU buffer, then the context itself — a bare
      // renderer.dispose() left both behind, which is what burned
      // iOS Safari's context budget on every rebuild.
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (obj as THREE.Mesh).material as
          | THREE.Material
          | THREE.Material[]
          | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // Already gone: nothing left to release.
      }
    };
    // Once for the component's lifetime — see targetRef above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineRef]);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onOpen}
      aria-label="Open full system map"
      className="pointer-events-auto block h-[104px] w-[104px] overflow-hidden rounded-md border border-[#22314d] bg-[#04060d]/80 shadow-[0_0_18px_rgba(0,0,0,0.6)]"
    >
      <canvas ref={canvasRef} className="h-full w-full" width={104} height={104} />
    </button>
  );
}
