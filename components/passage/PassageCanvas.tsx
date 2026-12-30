"use client";

import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useExperience } from "@/lib/store";
import { Scene } from "./Scene";

const Effects = dynamic(() => import("./Effects"), { ssr: false });

type Props = {
  quality: "standard" | "cinematic";
  active: boolean;
  reduced: boolean;
  rtl: boolean;
  onReady: () => void;
  onLost: () => void;
};

export default function PassageCanvas({ quality, active, reduced, rtl, onReady, onLost }: Props) {
  const [ceiling] = useState(() => {
    const device = window.devicePixelRatio || 1;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    return Math.min(device, quality === "cinematic" ? 2 : touch ? 1.4 : 1.6);
  });
  const floor = Math.min(ceiling, quality === "cinematic" ? 0.85 : 0.65);
  const [dpr, setDpr] = useState(Math.min(ceiling, quality === "cinematic" ? 1.5 : 1.25));
  const slow = useRef(0);
  const graphics = useExperience((s) => s.graphics);
  const setResolved = useExperience((s) => s.setResolved);
  const setFallback = useExperience((s) => s.setFallback);

  const lost = useRef(onLost);
  useEffect(() => {
    lost.current = onLost;
  }, [onLost]);

  const declined = useCallback(
    (fps: number, factor: number) => {
      setDpr(THREE.MathUtils.lerp(floor, ceiling, factor));
      // Automatic only gives up on 3D once resolution has already been reduced as far as it goes.
      if (graphics === "auto" && factor <= 0.05 && fps < 24 && ++slow.current >= 2) {
        setFallback("slow");
        setResolved("light");
      }
    },
    [ceiling, floor, graphics, setFallback, setResolved],
  );

  return (
    <Canvas
      dpr={dpr}
      frameloop={active ? "always" : "never"}
      shadows="percentage"
      gl={{ antialias: quality === "standard", powerPreference: "high-performance", stencil: false, alpha: false }}
      camera={{ fov: 50, near: 0.1, far: 260, position: [0, 1.75, 17] }}
      style={{ touchAction: "pan-y" }}
      aria-hidden="true"
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.setClearColor("#151412");
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          // Unmounting the canvas also loses the context; only react while it is on the page.
          if (gl.domElement.isConnected) lost.current();
        });
      }}
    >
      <PerformanceMonitor
        factor={0.6}
        bounds={() => [42, 57]}
        onIncline={({ factor }) => setDpr(THREE.MathUtils.lerp(floor, ceiling, factor))}
        onDecline={({ fps, factor }) => declined(fps, factor)}
      />
      <Suspense fallback={null}>
        <Scene quality={quality} reduced={reduced} rtl={rtl} onReady={onReady} />
      </Suspense>
      {quality === "cinematic" && <Effects />}
    </Canvas>
  );
}
