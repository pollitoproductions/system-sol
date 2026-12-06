// The corner mini-map: a small live 3D model of the whole solar system.
// Top-down three.js scene fed each frame from the main engine's body
// positions. Tapping it opens the full-screen map.

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { BODIES, heliocentricPoint } from "./planets";
import type { ExplorerEngine } from "./engine";

export function MiniMap({
  engineRef,
  targetId,
  onOpen,
}: {
  engineRef: React.RefObject<ExplorerEngine | null>;
  targetId: string | null;
  onOpen: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(132, 132, false);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(55, 1, 1, 56000000);
    // The camera sits higher than it used to (30M, was 22.4M):
    // Pluto's real ellipse reaches a ~14.1M aphelion where its old
    // ~11.3M circle just fitted the frame — the wider berth keeps
    // the whole tilted loop on the map. The marks below grew by
    // the same ~1.34 factor so they keep their on-screen size.
    cam.position.set(0, 30000000, 0.001);
    cam.lookAt(0, 0, 0);

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(140000, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }),
    );
    scene.add(sun);

    const dots = new Map<string, THREE.Mesh>();
    const ringMat = new THREE.LineBasicMaterial({ color: 0x2c4a66, transparent: true, opacity: 0.6 });
    for (const def of BODIES) {
      if (!def.parent) {
        // Sampled through the same heliocentricPoint the engine
        // flies, so Pluto's ring here is its tilted ellipse too.
        const pts: THREE.Vector3[] = [];
        const r = 800000 * Math.pow(def.au, 0.72);
        const steps = def.eccentricity ? 128 : 72;
        for (let i = 0; i <= steps; i++) {
          const m = (i / steps) * Math.PI * 2;
          const [x, y, z] = heliocentricPoint(def, r, m);
          pts.push(new THREE.Vector3(x, y, z));
        }
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
      }
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(44000, 44000 * Math.pow(def.radiusEarth, 0.62)) * (def.sizeScale ?? 1), 12, 10),
        new THREE.MeshBasicMaterial({ color: def.color }),
      );
      scene.add(dot);
      dots.set(def.id, dot);
    }
    // Your blip is a caret — a flat arrowhead lying in the system's
    // plane — not a dot: it POINTS along your direction of travel, so
    // the map answers "which way am I going" as well as "where am I".
    // It renders on top of everything (no depth test): the old round
    // blip spawned inside Earth's much bigger dot and was swallowed
    // by it, so your own mark was the one thing the map hid.
    // SIZE IS LOAD-BEARING: the camera frames ~31 million units
    // across 132 px (~237k units per pixel), so the first caret —
    // 420k long, 240k wide — drew at barely 2×1 px and was for all
    // practical purposes invisible (worse in landscape, where the
    // map shrinks to 92 px). This one is ~1.7M long (~7 px) with a
    // slightly larger near-black twin underneath as an outline, so
    // the amber head reads against bright planet dots and the pale
    // orbit rings alike. (It grew from ~1.3M when the camera pulled
    // back to fit Pluto's aphelion — same on-screen size.)
    const shipMark = new THREE.Group();
    const outlineGeo = new THREE.ConeGeometry(670000, 2090000, 20);
    outlineGeo.rotateX(-Math.PI / 2); // tip from +Y to -Z: up-screen at yaw 0
    const outline = new THREE.Mesh(
      outlineGeo,
      new THREE.MeshBasicMaterial({ color: 0x04060d, depthTest: false, transparent: true }),
    );
    outline.renderOrder = 19;
    shipMark.add(outline);
    const caretGeo = new THREE.ConeGeometry(510000, 1740000, 20);
    caretGeo.rotateX(-Math.PI / 2); // tip from +Y to -Z: up-screen at yaw 0
    const caret = new THREE.Mesh(
      caretGeo,
      new THREE.MeshBasicMaterial({ color: 0xf2b544, depthTest: false, transparent: true }),
    );
    caret.renderOrder = 20;
    shipMark.add(caret);
    scene.add(shipMark);
    let caretYaw = 0; // kept while nearly stopped, so the arrow holds its heading
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0x6fd8e7, side: THREE.DoubleSide, transparent: true, depthTest: false,
    });
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(260000, 320000, 40),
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
      new THREE.LineBasicMaterial({ color: 0x6fd8e7, transparent: true, opacity: 0.55 }),
    );
    courseLine.visible = false;
    scene.add(courseLine);

    let raf = 0;
    let disposed = false;
    const loop = () => {
      if (disposed) return;
      raf = requestAnimationFrame(loop);
      const engine = engineRef.current;
      if (engine) {
        for (const def of BODIES) {
          const p = engine.bodyPosition(def.id);
          const dot = dots.get(def.id);
          if (p && dot) dot.position.copy(p);
        }
        const sp = engine.shipPosition();
        shipMark.position.copy(sp);
        // Point the caret along the horizontal direction of travel.
        // Below ~0.5 km/s the heading is noise, so the last real
        // heading is kept — an anchored ship's arrow stays put
        // instead of spinning on rounding error.
        const v = engine.shipVelocity();
        if (Math.hypot(v.x, v.z) > 500) {
          caretYaw = Math.atan2(-v.x, -v.z);
        }
        shipMark.rotation.y = caretYaw;
        // A gentle breathing pulse on your own blip — it's the one
        // mark on this map that is YOU, it should be findable at a
        // glance among eleven still dots.
        shipMark.scale.setScalar(1 + 0.18 * Math.sin(performance.now() / 280));
        if (targetId) {
          const tp = engine.bodyPosition(targetId);
          if (tp) {
            targetRing.position.copy(tp);
            targetRing.visible = true;
            // The marked world BLINKS — a hard on/off, not a fade —
            // so the eye catches it among the steady planet dots.
            targetRingMat.opacity = performance.now() % 1000 < 620 ? 1 : 0.07;
            coursePos.setXYZ(0, sp.x, sp.y, sp.z);
            coursePos.setXYZ(1, tp.x, tp.y, tp.z);
            coursePos.needsUpdate = true;
            courseLine.visible = true;
          }
        } else {
          targetRing.visible = false;
          courseLine.visible = false;
        }
      }
      renderer.render(scene, cam);
    };
    loop();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, [engineRef, targetId]);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open full system map"
      className="pointer-events-auto block h-[132px] w-[132px] overflow-hidden rounded-md border border-[#22314d] bg-[#04060d]/80 shadow-[0_0_18px_rgba(0,0,0,0.6)]"
    >
      <canvas ref={canvasRef} className="h-full w-full" width={132} height={132} />
    </button>
  );
}
