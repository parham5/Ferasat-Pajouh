"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import type { AvatarLook } from "./look";

type Props = {
  look: AvatarLook;
  /** Fixed rotation in radians when spin is off. */
  rotationY?: number;
  spin?: boolean;
  spinSpeed?: number;
  animate?: boolean;
  scale?: number;
};

const SKIN = "#e8b98f";
const TROUSER = "#2f2b27";

/** A stylised, fully procedural 3D learner figure driven by the student's real equipped items. */
export function AvatarFigure({ look, rotationY = 0, spin = false, spinSpeed = 0.55, animate = true, scale = 1 }: Props) {
  const root = useRef<THREE.Group>(null);
  const angle = useRef(rotationY);
  const seeded = useRef(false);

  useFrame((state, delta) => {
    const group = root.current;
    if (!group) return;
    if (!seeded.current) {
      angle.current = rotationY;
      seeded.current = true;
    }
    if (spin) {
      angle.current += delta * spinSpeed;
    } else {
      const diff = rotationY - angle.current;
      angle.current += diff * Math.min(1, delta * 8);
    }
    group.rotation.y = angle.current;
    const t = state.clock.elapsedTime;
    group.position.y = animate ? Math.sin(t * 1.7) * 0.018 : 0;
    group.rotation.z = animate ? Math.sin(t * 0.9) * 0.012 : 0;
  });

  const hair = look.hair || "#2b1d16";
  const outfit = look.outfit || "#5c554a";
  const hatKind = look.hatKind ?? "";
  const accessoryKind = look.accessoryKind ?? "";

  return (
    <group ref={root} scale={scale} position={[0, 0, 0]}>
      {/* legs */}
      <mesh position={[-0.13, 0.4, 0]}>
        <capsuleGeometry args={[0.11, 0.48, 4, 12]} />
        <meshStandardMaterial color={TROUSER} roughness={0.85} />
      </mesh>
      <mesh position={[0.13, 0.4, 0]}>
        <capsuleGeometry args={[0.11, 0.48, 4, 12]} />
        <meshStandardMaterial color={TROUSER} roughness={0.85} />
      </mesh>
      {/* shoes */}
      <mesh position={[-0.13, 0.06, 0.04]}>
        <boxGeometry args={[0.2, 0.12, 0.32]} />
        <meshStandardMaterial color="#1c1a18" roughness={0.7} />
      </mesh>
      <mesh position={[0.13, 0.06, 0.04]}>
        <boxGeometry args={[0.2, 0.12, 0.32]} />
        <meshStandardMaterial color="#1c1a18" roughness={0.7} />
      </mesh>

      {/* torso */}
      <mesh position={[0, 1.06, 0]}>
        <capsuleGeometry args={[0.29, 0.46, 6, 18]} />
        <meshStandardMaterial color={outfit} roughness={0.78} />
      </mesh>
      {/* collar */}
      <mesh position={[0, 1.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.15, 0.035, 8, 20]} />
        <meshStandardMaterial color="#f7f3ea" roughness={0.6} />
      </mesh>

      {/* arms */}
      <mesh position={[-0.44, 1.06, 0]} rotation={[0, 0, -0.16]}>
        <capsuleGeometry args={[0.085, 0.5, 4, 12]} />
        <meshStandardMaterial color={outfit} roughness={0.78} />
      </mesh>
      <mesh position={[0.44, 1.06, 0]} rotation={[0, 0, 0.16]}>
        <capsuleGeometry args={[0.085, 0.5, 4, 12]} />
        <meshStandardMaterial color={outfit} roughness={0.78} />
      </mesh>
      <mesh position={[-0.485, 0.7, 0.02]}>
        <sphereGeometry args={[0.085, 14, 12]} />
        <meshStandardMaterial color={SKIN} roughness={0.65} />
      </mesh>
      <mesh position={[0.485, 0.7, 0.02]}>
        <sphereGeometry args={[0.085, 14, 12]} />
        <meshStandardMaterial color={SKIN} roughness={0.65} />
      </mesh>

      {/* neck & head */}
      <mesh position={[0, 1.48, 0]}>
        <cylinderGeometry args={[0.085, 0.1, 0.14, 14]} />
        <meshStandardMaterial color={SKIN} roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.74, 0]}>
        <sphereGeometry args={[0.27, 26, 20]} />
        <meshStandardMaterial color={SKIN} roughness={0.62} />
      </mesh>
      {/* ears */}
      <mesh position={[-0.27, 1.74, 0]}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial color={SKIN} roughness={0.65} />
      </mesh>
      <mesh position={[0.27, 1.74, 0]}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial color={SKIN} roughness={0.65} />
      </mesh>
      {/* eyes */}
      <mesh position={[-0.095, 1.76, 0.245]}>
        <sphereGeometry args={[0.03, 12, 10]} />
        <meshStandardMaterial color="#1d1a17" roughness={0.3} />
      </mesh>
      <mesh position={[0.095, 1.76, 0.245]}>
        <sphereGeometry args={[0.03, 12, 10]} />
        <meshStandardMaterial color="#1d1a17" roughness={0.3} />
      </mesh>
      {/* smile */}
      <mesh position={[0, 1.65, 0.255]} rotation={[0.25, 0, 0]}>
        <torusGeometry args={[0.055, 0.012, 6, 14, Math.PI]} />
        <meshStandardMaterial color="#8a4b3a" roughness={0.6} />
      </mesh>

      {/* hair cap */}
      <mesh position={[0, 1.78, -0.02]} scale={[1.04, 0.92, 1.04]}>
        <sphereGeometry args={[0.285, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
        <meshStandardMaterial color={hair} roughness={0.82} />
      </mesh>

      {/* hats */}
      {look.hat && hatKind.includes("turban") && (
        <group position={[0, 1.95, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.2, 0.095, 12, 24]} />
            <meshStandardMaterial color={look.hat} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <sphereGeometry args={[0.16, 18, 14]} />
            <meshStandardMaterial color={look.hat} roughness={0.7} />
          </mesh>
        </group>
      )}
      {look.hat && hatKind.includes("cap") && (
        <group position={[0, 1.99, 0]}>
          <mesh>
            <sphereGeometry args={[0.29, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
            <meshStandardMaterial color={look.hat} roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.02, 0.25]} rotation={[-0.12, 0, 0]}>
            <cylinderGeometry args={[0.27, 0.27, 0.025, 24, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color={look.hat} roughness={0.75} />
          </mesh>
        </group>
      )}
      {look.hat && hatKind.includes("traditional") && (
        <group position={[0, 1.98, 0]}>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.39, 0.39, 0.035, 26]} />
            <meshStandardMaterial color={look.hat} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.17, 0]}>
            <coneGeometry args={[0.25, 0.3, 22]} />
            <meshStandardMaterial color={look.hat} roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.2, 0.04, 10, 22]} />
            <meshStandardMaterial color="#e9b872" roughness={0.45} metalness={0.35} />
          </mesh>
        </group>
      )}
      {look.hat && !hatKind.includes("turban") && !hatKind.includes("cap") && !hatKind.includes("traditional") && (
        <mesh position={[0, 2.0, 0]}>
          <cylinderGeometry args={[0.26, 0.3, 0.16, 22]} />
          <meshStandardMaterial color={look.hat} roughness={0.75} />
        </mesh>
      )}

      {/* accessories */}
      {look.accessory && accessoryKind.includes("scarf") && (
        <group position={[0, 1.39, 0.02]}>
          <mesh rotation={[Math.PI / 2 - 0.14, 0, 0]}>
            <torusGeometry args={[0.22, 0.075, 12, 26]} />
            <meshStandardMaterial color={look.accessory} roughness={0.85} />
          </mesh>
          <mesh position={[0.13, -0.2, 0.2]} rotation={[0.12, 0, 0.08]}>
            <boxGeometry args={[0.13, 0.38, 0.05]} />
            <meshStandardMaterial color={look.accessory} roughness={0.85} />
          </mesh>
        </group>
      )}
      {look.accessory && accessoryKind.includes("satchel") && (
        <group>
          <mesh position={[0.36, 0.86, 0.1]} rotation={[0, 0, 0.06]}>
            <boxGeometry args={[0.14, 0.3, 0.36]} />
            <meshStandardMaterial color={look.accessory} roughness={0.7} />
          </mesh>
          <mesh position={[0.31, 0.96, 0.02]} rotation={[0, 0, 0.16]}>
            <boxGeometry args={[0.16, 0.12, 0.37]} />
            <meshStandardMaterial color={look.accessory} roughness={0.66} />
          </mesh>
          <mesh position={[0.13, 1.12, 0]} rotation={[0, 0, -0.55]}>
            <boxGeometry args={[0.05, 0.94, 0.04]} />
            <meshStandardMaterial color={look.accessory} roughness={0.7} />
          </mesh>
        </group>
      )}
      {look.accessory && !accessoryKind.includes("scarf") && !accessoryKind.includes("satchel") && (
        <mesh position={[0, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.21, 0.06, 10, 22]} />
          <meshStandardMaterial color={look.accessory} roughness={0.8} />
        </mesh>
      )}
    </group>
  );
}
