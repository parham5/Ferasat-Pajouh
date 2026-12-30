"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, Sparkles, Stars } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Locale } from "@/content/levels";
import { AvatarFigure } from "./AvatarFigure";
import { seasonColor, type AvatarLook, type VirtualZone } from "./look";

export type SceneLevel = { level: string; status: "COMPLETED" | "CURRENT" | "LOCKED" };

type SceneProps = {
  locale: Locale;
  zone: VirtualZone;
  onZone: (zone: VirtualZone) => void;
  night: boolean;
  look: AvatarLook;
  levels: SceneLevel[];
  seasonTheme: string | null;
  lowPower: boolean;
  reducedMotion: boolean;
  onCreated?: (state: { gl: THREE.WebGLRenderer }) => void;
};

type StationDef = { zone: VirtualZone; x: number; z: number; color: string };

const STATIONS: StationDef[] = [
  { zone: "reading", x: -6.4, z: 2.4, color: "#4bbdb6" },
  { zone: "writing", x: 6.4, z: 2.4, color: "#e9b872" },
  { zone: "speaking", x: -5.2, z: 6.2, color: "#ff8b3d" },
  { zone: "listening", x: 5.2, z: 6.2, color: "#8fb4ff" },
  { zone: "achievements", x: -8.4, z: -2.2, color: "#e9b872" },
  { zone: "certificates", x: 8.4, z: -2.2, color: "#4bbdb6" },
  { zone: "shop", x: -3.4, z: 7.4, color: "#e07a5f" },
  { zone: "missions", x: 3.4, z: 7.4, color: "#ff6b00" },
];

const GATE_RADIUS = 8.3;
const GATE_ANGLES = [-86, -52, -18, 18, 52, 86];

const STATUS_COLOR: Record<SceneLevel["status"], string> = {
  COMPLETED: "#4bbdb6",
  CURRENT: "#ff6b00",
  LOCKED: "#6f665b",
};

const ZONE_LABEL: Record<VirtualZone, [string, string]> = {
  hall: ["میدان آکادمی", "Academy court"],
  path: ["مسیر شش‌سطحی", "Six-level path"],
  reading: ["مهارت خواندن", "Reading"],
  writing: ["مهارت نوشتن", "Writing"],
  speaking: ["مهارت گفتار", "Speaking"],
  listening: ["مهارت شنیدار", "Listening"],
  achievements: ["تالار دستاوردها", "Achievement hall"],
  certificates: ["گالری گواهی‌ها", "Certificate gallery"],
  avatar: ["استودیوی آواتار", "Avatar studio"],
  shop: ["فروشگاه جایزه", "Reward shop"],
  missions: ["مرکز مأموریت‌ها", "Mission center"],
  seasons: ["فصل‌ها", "Seasons"],
};

function cameraFor(zone: VirtualZone): { pos: [number, number, number]; target: [number, number, number] } {
  if (zone === "hall") return { pos: [0, 5.6, 14.2], target: [0, 2.3, -0.6] };
  if (zone === "path") return { pos: [0, 5.2, 6.4], target: [0, 2.6, -8] };
  if (zone === "avatar") return { pos: [0, 2.05, 4.5], target: [0, 1.35, 0] };
  const station = STATIONS.find((s) => s.zone === zone);
  if (!station) return { pos: [0, 5.6, 14.2], target: [0, 2.3, -0.6] };
  const len = Math.hypot(station.x, station.z) || 1;
  const dx = station.x / len;
  const dz = station.z / len;
  return {
    pos: [station.x + dx * 4.4, 3.1, station.z + dz * 4.4],
    target: [station.x, 1.15, station.z],
  };
}

/** A procedural brick tile drawn on a canvas so the court never waits for a remote texture. */
function useBrickTexture() {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#8f5538";
    ctx.fillRect(0, 0, 512, 512);
    const rows = 8;
    const brickH = 512 / rows;
    const brickW = 128;
    let seed = 7;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : brickW / 2;
      for (let c = -1; c < 5; c++) {
        const x = c * brickW + offset;
        const shade = 0.82 + rand() * 0.3;
        const base = [166, 95, 62];
        ctx.fillStyle = `rgb(${Math.round(base[0] * shade)}, ${Math.round(base[1] * shade)}, ${Math.round(base[2] * shade)})`;
        ctx.fillRect(x + 3, r * brickH + 3, brickW - 6, brickH - 6);
      }
    }
    ctx.strokeStyle = "rgba(247, 243, 234, 0.22)";
    ctx.lineWidth = 2;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * brickH);
      ctx.lineTo(512, r * brickH);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 10);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, []);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function CameraRig({ zone, reducedMotion }: { zone: VirtualZone; reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  // Leave space for the outer station labels on portrait and tablet viewports.
  const view = useMemo(() => {
    const next = cameraFor(zone);
    if (zone === "hall") {
      next.pos[2] = Math.max(14.2, Math.min(34, 5 + 21 / Math.max(0.5, aspect)));
      next.pos[1] += (next.pos[2] - 14.2) * 0.32;
    }
    return next;
  }, [zone, aspect]);
  const invalidate = useThree((s) => s.invalidate);
  const target = useRef(new THREE.Vector3(0, 2.3, -0.6));
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (reducedMotion) {
      camera.position.set(...view.pos);
      target.current.set(...view.target);
      camera.lookAt(target.current);
      invalidate();
    }
  }, [view, reducedMotion, camera, invalidate]);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    desiredPos.set(...view.pos);
    desiredTarget.set(...view.target);
    const k = 1 - Math.exp(-3.2 * delta);
    camera.position.lerp(desiredPos, k);
    target.current.lerp(desiredTarget, k);
    camera.lookAt(target.current);
  });
  return null;
}

function SkyAndLights({ night, reducedMotion }: { night: boolean; reducedMotion:boolean }) {
  const scene = useThree((s) => s.scene);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const ambient = useRef<THREE.AmbientLight>(null);
  const bg = useMemo(() => new THREE.Color("#e9dcc6"), []);
  const dayBg = useMemo(() => new THREE.Color("#e9dcc6"), []);
  const nightBg = useMemo(() => new THREE.Color("#0d1326"), []);
  const fog = useMemo(() => new THREE.Fog("#e9dcc6", 24, 52), []);

  useEffect(() => {
    scene.background = bg;
    const previousFog = scene.fog;
    scene.fog = fog;
    return () => {
      scene.fog = previousFog;
      if (scene.background === bg) scene.background = null;
    };
  }, [scene, bg, fog]);

  useFrame((_, delta) => {
    const k = reducedMotion ? 1 : Math.min(1, delta * 2.5);
    const goal = night ? nightBg : dayBg;
    bg.lerp(goal, k);
    fog.color.copy(bg);
    if (sun.current) {
      sun.current.intensity += ((night ? 1.2 : 2.3) - sun.current.intensity) * k;
    }
    if (hemi.current) hemi.current.intensity += ((night ? 0.85 : 0.95) - hemi.current.intensity) * k;
    if (ambient.current) ambient.current.intensity += ((night ? 0.72 : 0.48) - ambient.current.intensity) * k;
  });

  return (
    <>
      <ambientLight ref={ambient} intensity={0.35} />
      <hemisphereLight ref={hemi} intensity={0.85} color={night ? "#3a4a7a" : "#fff3df"} groundColor={night ? "#141a2c" : "#8a6a4f"} />
      <directionalLight ref={sun} position={night ? [7, 11, -6] : [-9, 13, 7]} intensity={2.3} color={night ? "#9fb4e8" : "#fff0d8"} />
    </>
  );
}

function Lamp({ position, night }: { position: [number, number, number]; night: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.05, 0.07, 1.1, 8]} />
        <meshStandardMaterial color="#2b2622" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 1.18, 0]}>
        <octahedronGeometry args={[0.17, 0]} />
        <meshStandardMaterial color="#ffd9a0" emissive="#ffb347" emissiveIntensity={night ? 1.8 : 0.15} roughness={0.4} />
      </mesh>
      <pointLight position={[0, 1.3, 0]} intensity={night ? 7 : 0} distance={8} decay={2} color="#ffc77a" />
    </group>
  );
}

function StationMarker({
  def,
  active,
  onZone,
}: {
  def: StationDef;
  active: boolean;
  onZone: (zone: VirtualZone) => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    /* biome-ignore lint/a11y/noStaticElementInteractions: Three.js group pointer events, not a DOM element */
    <group
      position={[def.x, 0, def.z]}
      onClick={(e) => {
        e.stopPropagation();
        onZone(def.zone);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "";
      }}
    >
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.72, 0.82, 0.28, 20]} />
        <meshStandardMaterial color="#cbb89c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.34, 0.44, 0.72, 16]} />
        <meshStandardMaterial color={active ? def.color : "#7a6a58"} roughness={0.75} />
      </mesh>
      <Float speed={1.4} rotationIntensity={0.3} floatIntensity={0.55}>
        <mesh position={[0, 1.55, 0]} scale={hovered || active ? 1.18 : 1}>
          <octahedronGeometry args={[0.3, 0]} />
          <meshStandardMaterial color={def.color} emissive={def.color} emissiveIntensity={active || hovered ? 0.85 : 0.25} roughness={0.35} metalness={0.15} />
        </mesh>
      </Float>

    </group>
  );
}

function Gate({
  level,
  angle,
  onSelect,
}: {
  level: SceneLevel;
  angle: number;
  onSelect: () => void;
}) {
  const rad = (angle * Math.PI) / 180;
  const x = Math.sin(rad) * GATE_RADIUS;
  const z = -Math.cos(rad) * GATE_RADIUS;
  const color = STATUS_COLOR[level.status];
  const orb = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!orb.current) return;
    const pulse = state.frameloop === "always" && level.status === "CURRENT" ? 1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.12 : 1;
    orb.current.scale.setScalar(pulse);
  });
  return (
    /* biome-ignore lint/a11y/noStaticElementInteractions: Three.js group pointer events, not a DOM element */
    <group
      position={[x, 0, z]}
      rotation={[0, -rad, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[2.3, 0.2, 1.2]} />
        <meshStandardMaterial color="#cbb89c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <boxGeometry args={[1.9, 0.06, 0.95]} />
        <meshStandardMaterial color="#167d78" roughness={0.55} />
      </mesh>
      <mesh position={[-0.78, 1.35, 0]}>
        <boxGeometry args={[0.36, 2.3, 0.36]} />
        <meshStandardMaterial color="#a65f3e" roughness={0.88} />
      </mesh>
      <mesh position={[0.78, 1.35, 0]}>
        <boxGeometry args={[0.36, 2.3, 0.36]} />
        <meshStandardMaterial color="#a65f3e" roughness={0.88} />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <torusGeometry args={[0.78, 0.17, 10, 28, Math.PI]} />
        <meshStandardMaterial color="#a65f3e" roughness={0.86} />
      </mesh>
      {/* inner tile panel */}
      <mesh position={[0, 2.0, 0.02]}>
        <boxGeometry args={[0.36, 0.5, 0.62]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={level.status === "CURRENT" ? 0.45 : 0.08} roughness={0.5} />
      </mesh>
      <mesh ref={orb} position={[0, 3.62, 0]}>
        <sphereGeometry args={[0.24, 18, 14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={level.status === "LOCKED" ? 0.05 : 0.9} roughness={0.3} />
      </mesh>

    </group>
  );
}

function Pavilion() {
  const columns = [30, 90, 150, 210, 270, 330].map((deg) => (deg * Math.PI) / 180);
  return (
    <group>
      {columns.map((a) => {
        const x = Math.sin(a) * 3.0;
        const z = Math.cos(a) * 3.0;
        return (
          <group key={a} position={[x, 0, z]}>
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[0.34, 0.4, 0.4, 16]} />
              <meshStandardMaterial color="#167d78" roughness={0.5} />
            </mesh>
            <mesh position={[0, 2.35, 0]}>
              <cylinderGeometry args={[0.17, 0.2, 3.9, 16]} />
              <meshStandardMaterial color="#d9c8ad" roughness={0.85} />
            </mesh>
            <mesh position={[0, 4.3, 0]}>
              <cylinderGeometry args={[0.3, 0.22, 0.3, 16]} />
              <meshStandardMaterial color="#167d78" roughness={0.5} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, 4.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.0, 0.16, 10, 48]} />
        <meshStandardMaterial color="#e9b872" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh position={[0, 4.55, 0]} scale={[1, 0.62, 1]}>
        <sphereGeometry args={[3.12, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#8f5336" roughness={0.9} />
      </mesh>
      <mesh position={[0, 6.4, 0]}>
        <cylinderGeometry args={[0.06, 0.1, 0.5, 10]} />
        <meshStandardMaterial color="#e9b872" roughness={0.4} metalness={0.4} />
      </mesh>
      <mesh position={[0, 6.72, 0]}>
        <sphereGeometry args={[0.16, 14, 12]} />
        <meshStandardMaterial color="#e9b872" roughness={0.35} metalness={0.45} />
      </mesh>
      {/* central plinth */}
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[1.15, 1.3, 0.18, 32]} />
        <meshStandardMaterial color="#cbb89c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.19, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.92, 0.035, 8, 40]} />
        <meshStandardMaterial color="#167d78" roughness={0.5} />
      </mesh>
    </group>
  );
}

function Court({
  zone,
  onZone,
  look,
  levels,
  night,
  reducedMotion,
}: {
  zone: VirtualZone;
  onZone: (zone: VirtualZone) => void;
  look: AvatarLook;
  levels: SceneLevel[];
  night: boolean;
  reducedMotion: boolean;
}) {
  const brick = useBrickTexture();
  const activeAway = zone !== "hall" && zone !== "path" && zone !== "avatar";

  return (
    <>
      <SkyAndLights night={night} reducedMotion={reducedMotion} />
      <CameraRig zone={zone} reducedMotion={reducedMotion} />
      {night && <Stars radius={55} depth={35} count={700} factor={3.5} saturation={0} fade speed={0.5} />}

      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[17, 56]} />
        <meshStandardMaterial map={brick} color="#e8d8c6" roughness={0.95} />
      </mesh>
      {/* court inlay ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[5.1, 5.35, 64]} />
        <meshStandardMaterial color="#167d78" roughness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[10.4, 10.65, 72]} />
        <meshStandardMaterial color="#e9b872" roughness={0.65} />
      </mesh>

      <Pavilion />

      {/* learner avatar at the heart of the court */}
      <group position={[0, 0.18, 0]}>
        <AvatarFigure look={look} animate={false} spin={false} rotationY={zone === "avatar" ? 0 : 0.25} />
      </group>

      {/* six level gates */}
      {levels.slice(0, 6).map((level, i) => (
        <Gate key={level.level} level={level} angle={GATE_ANGLES[i] ?? -86 + i * 34} onSelect={() => onZone("path")} />
      ))}

      {/* skill areas and halls */}
      {STATIONS.map((def) => (
        <StationMarker key={def.zone} def={def} active={zone === def.zone || (activeAway && zone === def.zone)} onZone={onZone} />
      ))}

      {/* path portal between court and the six gates */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Three.js group pointer events, not a DOM element */}
      <group
        position={[0, 0, -4.6]}
        onClick={(e) => {
          e.stopPropagation();
          onZone("path");
        }}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.95, 1.05, 0.16, 28]} />
          <meshStandardMaterial color="#167d78" roughness={0.55} />
        </mesh>
        <mesh position={[0, 1.4, 0]}>
          <boxGeometry args={[0.34, 2.5, 0.34]} />
          <meshStandardMaterial color="#e9b872" roughness={0.55} metalness={0.2} />
        </mesh>

      </group>

      {/* lanterns */}
      <Lamp position={[-2.8, 0, 5.2]} night={night} />
      <Lamp position={[2.8, 0, 5.2]} night={night} />
      <Lamp position={[-9.6, 0, 1.2]} night={night} />
      <Lamp position={[9.6, 0, 1.2]} night={night} />
    </>
  );
}

const destinations: StationDef[] = [...STATIONS, {zone:"path",x:0,z:-4.6,color:"#ff6b00"}];
const anchors = [
  ...GATE_ANGLES.map(angle => {
    const rad = angle * Math.PI / 180;
    return new THREE.Vector3(Math.sin(rad)*GATE_RADIUS,4.55,-Math.cos(rad)*GATE_RADIUS);
  }),
  ...destinations.map(({x,z,zone})=> new THREE.Vector3(x,zone==="path"?3.05:2.25,z))
];

function MarkerProjection({ labels }: { labels: { current: (HTMLButtonElement | null)[] } }) {
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(({camera, size}) => {
    camera.updateMatrixWorld();
    labels.current.forEach((node, i) => {
      if (!node) return;
      point.copy(anchors[i]).project(camera);
      const hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > .96 || Math.abs(point.y) > .96;
      if (node.hidden !== hidden) node.hidden = hidden;
      if (hidden) return;
      const x = Math.round((point.x + 1) * size.width / 2);
      const y = Math.round((1 - point.y) * size.height / 2);
      const transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      if (node.style.transform !== transform) node.style.transform = transform;
    });
  });
  return null;
}

export default function AcademyScene({ locale, zone, onZone, night, look, levels, seasonTheme, lowPower, reducedMotion, onCreated }: SceneProps) {
  const labels = useRef<(HTMLButtonElement|null)[]>([]);
  const color = seasonTheme ? seasonColor(seasonTheme) : null;
  return (
    <>
    <Canvas
      frameloop={reducedMotion ? "demand" : "always"}
      dpr={[1, lowPower ? 1.25 : 1.75]}
      camera={{ position: cameraFor(zone).pos, fov: 42, near: 0.1, far: 140 }}
      gl={{ antialias: !lowPower, powerPreference: lowPower ? "low-power" : "default" }}
      onCreated={onCreated}
      onPointerMissed={() => {
        document.body.style.cursor = "";
      }}
      aria-label={locale === "fa" ? "محوطهٔ سه‌بعدی آکادمی مجازی" : "3D court of the virtual academy"}
      style={{ touchAction: "pan-y" }}
    >
      <Court zone={zone} onZone={onZone} look={look} levels={levels} night={night} reducedMotion={reducedMotion} />
      <MarkerProjection labels={labels} />
      {color && (
        <Sparkles count={lowPower ? 40 : 90} scale={[20, 7, 20]} position={[0, 4.2, 0]} size={lowPower ? 2 : 3} speed={reducedMotion ? 0 : 0.28} color={color} opacity={0.7} />
      )}
    </Canvas>
    {levels.slice(0,6).map((level,index) => {
      const color = STATUS_COLOR[level.status];
  const statusFa = level.status === "COMPLETED" ? "طی‌شده" : level.status === "CURRENT" ? "سطح فعلی" : "قفل";
  const statusEn = level.status === "COMPLETED" ? "Completed" : level.status === "CURRENT" ? "Current" : "Locked";
      return (
        <button
          key={level.level}
          ref={node => { labels.current[index] = node; }}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onZone("path");
          }}
          className="absolute start-0 top-0 z-[6] whitespace-nowrap rounded-lg border px-2 py-1 text-center text-[11px] font-bold leading-tight shadow-sm"
          style={{ left: 0, right: "auto", background: "rgba(21,20,18,0.86)", color: "#f7f3ea", borderColor: color }}
        >
          <span className="block text-[13px]">{level.level}</span>
          <span className="block text-[10px] font-medium opacity-85">{locale === "fa" ? statusFa : statusEn}</span>
        </button>
      );
    })}
    {destinations.map((def,index)=>(
      <button key={def.zone} type="button"
        ref={node=>{labels.current[GATE_ANGLES.length+index]=node}}
        className="absolute top-0 z-[6] whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold shadow-sm"
        style={{left:0, background:zone===def.zone?def.color:"#fffdf8",color:"#211f1b",borderColor:def.color}}
        onClick={()=>onZone(def.zone)}>
        {ZONE_LABEL[def.zone][locale==="fa"?0:1]}
      </button>
    ))}
    </>
  );
}

/** Remounts the canvas after a lost WebGL context to recover the view. */
export function SceneHost({ onContextLost, ...props }: SceneProps & { onContextLost: () => void }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="absolute inset-0">
      <AcademyScene
        key={attempt}
        {...props}
        onCreated={({ gl }) => {
          props.onCreated?.({ gl });
          gl.domElement.addEventListener("webglcontextlost", (event) => {
            event.preventDefault();
            onContextLost();
            setAttempt((n) => n + 1);
          });
        }}
      />
    </div>
  );
}
