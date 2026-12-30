"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { AvatarFigure } from "./AvatarFigure";
import type { AvatarLook } from "./look";

type Props = {
  look: AvatarLook;
  reducedMotion: boolean;
  lowPower: boolean;
  labels: { left: string; right: string; spinOn: string; spinOff: string; hint: string; scene: string };
};

function Stage({ look, rotationY, spin, reducedMotion }: { look: AvatarLook; rotationY: number; spin: boolean; reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(0, 1.45, 4.5);
    camera.lookAt(0, 1.12, 0);
  }, [camera]);
  return (
    <>
      <color attach="background" args={["#1b1916"]} />
      <ambientLight intensity={0.7} />
      <hemisphereLight intensity={0.55} color="#fff1da" groundColor="#3a2c22" />
      <directionalLight position={[3.5, 5.5, 4.5]} intensity={2.2} color="#fff0d8" />
      <directionalLight position={[-4, 3, -3]} intensity={0.8} color="#8fd0cc" />
      <group position={[0, -0.95, 0]}>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[1.25, 40]} />
          <meshStandardMaterial color="#2b2622" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.98, 1.08, 48]} />
          <meshStandardMaterial color="#e9b872" roughness={0.4} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.18, 1.26, 48]} />
          <meshStandardMaterial color="#167d78" roughness={0.5} />
        </mesh>
        <AvatarFigure look={look} rotationY={rotationY} spin={spin && !reducedMotion} animate={!reducedMotion} scale={1.08} />
      </group>
    </>
  );
}

export default function AvatarStage({ look, reducedMotion, lowPower, labels }: Props) {
  const [rotationY, setRotationY] = useState(0.35);
  const [spin, setSpin] = useState(!reducedMotion);
  const drag = useRef<{ active: boolean; x: number }>({ active: false, x: 0 });

  return (
    <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--line)" }}>
      <div
        className="relative h-[22rem] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing sm:h-[26rem]"
        role="img"
        aria-label={labels.scene}
        onPointerDown={(e) => {
          drag.current = { active: true, x: e.clientX };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setSpin(false);
        }}
        onPointerMove={(e) => {
          if (!drag.current.active) return;
          const dx = e.clientX - drag.current.x;
          drag.current.x = e.clientX;
          setRotationY((r) => r + dx * 0.012);
        }}
        onPointerUp={() => {
          drag.current.active = false;
        }}
        onPointerCancel={() => {
          drag.current.active = false;
        }}
      >
        <Canvas dpr={[1, lowPower ? 1.25 : 1.75]} camera={{ fov: 34, near: 0.1, far: 40 }} gl={{ antialias: true }} style={{ touchAction: "pan-y" }}>
          <Stage look={look} rotationY={rotationY} spin={spin} reducedMotion={reducedMotion} />
        </Canvas>
        <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[11px] text-ivory/70">{labels.hint}</div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 border-t p-3" style={{ borderColor: "var(--line)", background: "var(--panel-2)" }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            setSpin(false);
            setRotationY((r) => r - Math.PI / 8);
          }}
        >
          ⟲ {labels.left}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            setSpin(false);
            setRotationY((r) => r + Math.PI / 8);
          }}
        >
          {labels.right} ⟳
        </button>
        <button type="button" className={`btn btn-sm ${spin ? "" : "btn-outline"}`} aria-pressed={spin} onClick={() => setSpin((s) => !s)}>
          {spin ? labels.spinOn : labels.spinOff}
        </button>
      </div>
    </div>
  );
}
