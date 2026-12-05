// The corner mini-map: a small live 3D model of the whole solar system.
// Top-down three.js scene fed each frame from the main engine's body
// positions. Tapping it opens the full-screen map.

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { BODIES } from "./planets";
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
    cam.position.set(0, 22400000, 0.001);
    cam.lookAt(0, 0, 0);

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(102400, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }),
    );
    scene.add(sun);

    const dots = new Map<string, THREE.Mesh>();
    const ringMat = new THREE.LineBasicMaterial({ color: 0x2c4a66, transparent: true, opacity: 0.6 });
    for (const def of BODIES) {
      if (!def.parent) {
        const pts: THREE.Vector3[] = [];
        const r = 800000 * Math.pow(def.au, 0.72);
        for (let i = 0; i <= 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        }
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
      }
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(32000, 32000 * Math.pow(def.radiusEarth, 0.62)), 12, 10),
        new THREE.MeshBasicMaterial({ color: def.color }),
      );
      scene.add(dot);
      dots.set(def.id, dot);
    }
    const shipMark = new THREE.Mesh(
      new THREE.OctahedronGeometry(20000),
      new THREE.MeshBasicMaterial({ color: 0xf2b544 }),
    );
    scene.add(shipMark);
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(70400, 83200, 32),
      new THREE.MeshBasicMaterial({ color: 0x6fd8e7, side: THREE.DoubleSide, transparent: true }),
    );
    targetRing.rotation.x = -Math.PI / 2;
    scene.add(targetRing);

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
        shipMark.rotation.y += 0.05;
        if (targetId) {
          const tp = engine.bodyPosition(targetId);
          if (tp) {
            targetRing.position.copy(tp);
            targetRing.visible = true;
          }
        } else {
          targetRing.visible = false;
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
