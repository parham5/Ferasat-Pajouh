"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { journey } from "@/lib/store";
import { BAY_COUNT, bayCentre, COURT_END, LAST_STOP, PASSAGE_END } from "./layout";
import type { Field } from "./materials";

/**
 * Camera and gaze follow two Catmull-Rom curves whose even control points are the eight stops,
 * so a stop is always reached exactly and scrolling back retraces the same path.
 */
function buildPath(portrait: boolean) {
  const eye: THREE.Vector3[] = [];
  const gaze: THREE.Vector3[] = [];
  const back = portrait ? 5.2 : 4.7;
  const lift = portrait ? 4.5 : 4.15;
  eye.push(new THREE.Vector3(0, 1.75, portrait ? 19 : 17));
  gaze.push(new THREE.Vector3(0, portrait ? 4.2 : 3.75, 6));
  for (let bay = 0; bay < BAY_COUNT; bay++) {
    const z = bayCentre(bay);
    const sway = bay % 2 ? 0.55 : -0.55;
    eye.push(new THREE.Vector3(-sway * 0.5, 1.7, z + (bay === 0 ? 9 : 7.4)));
    gaze.push(new THREE.Vector3(sway * 0.3, 2.9, z - 3));
    eye.push(new THREE.Vector3(portrait ? 0 : sway, 1.66, z + back));
    gaze.push(new THREE.Vector3(portrait ? 0 : sway * 0.25, lift, z - 5.5));
  }
  eye.push(new THREE.Vector3(0, 1.7, PASSAGE_END + 3.4));
  gaze.push(new THREE.Vector3(0, 2.8, PASSAGE_END - 16));
  eye.push(new THREE.Vector3(portrait ? 0 : 1.1, 1.9, PASSAGE_END - 3.2));
  gaze.push(new THREE.Vector3(0, portrait ? 4.8 : 4.1, COURT_END));
  return { eye: new THREE.CatmullRomCurve3(eye), gaze: new THREE.CatmullRomCurve3(gaze) };
}

/** Lingers at each stop without ever holding the page still. */
const settle = (progress: number) => {
  const s = THREE.MathUtils.clamp(progress, 0, 1) * LAST_STOP;
  const i = Math.min(LAST_STOP - 1, Math.floor(s));
  const f = s - i;
  return (i + THREE.MathUtils.lerp(f, THREE.MathUtils.smootherstep(f, 0, 1), 0.72)) / LAST_STOP;
};

type Props = { field: Field; reduced: boolean; rtl: boolean };

export function Rig({ field, reduced, rtl }: Props) {
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const aspect = size.width / size.height;
  const portrait = aspect < 0.95;
  const path = useMemo(() => buildPath(portrait), [portrait]);
  const state = useRef({ t: -1, x: 0, y: 0 });
  const scratch = useMemo(() => ({ eye: new THREE.Vector3(), gaze: new THREE.Vector3() }), []);

  // Runs before the scene draws; the priority stays 0 so R3F keeps rendering for us.
  useFrame((three, rawDelta) => {
    const camera = three.camera as THREE.PerspectiveCamera;
    const delta = Math.min(rawDelta, 0.1);
    const s = state.current;
    const target = reduced ? Math.round(journey.progress * LAST_STOP) / LAST_STOP : settle(journey.progress);
    s.t = s.t < 0 || reduced ? target : THREE.MathUtils.damp(s.t, target, 4.2, delta);
    s.x = THREE.MathUtils.damp(s.x, reduced ? 0 : journey.pointerX, 2.6, delta);
    s.y = THREE.MathUtils.damp(s.y, reduced ? 0 : journey.pointerY, 2.6, delta);

    path.eye.getPoint(s.t, scratch.eye);
    path.gaze.getPoint(s.t, scratch.gaze);
    // A few centimetres of head movement: near piers slide against the far arches.
    scratch.eye.x += s.x * 0.2;
    scratch.eye.y += s.y * 0.08;
    scratch.gaze.x += s.x * 0.42;
    scratch.gaze.y += s.y * 0.2;
    camera.position.copy(scratch.eye);
    camera.lookAt(scratch.gaze);

    const opening = 1 - THREE.MathUtils.smoothstep(s.t * LAST_STOP, 0.1, 0.85);
    const court = THREE.MathUtils.smoothstep(s.t * LAST_STOP, 6.25, 7);
    const base = portrait ? THREE.MathUtils.clamp(92 - aspect * 26, 68, 82) : aspect < 1.4 ? 62 : 55;
    camera.fov = THREE.MathUtils.lerp(base, portrait ? 62 : 46, opening);
    // The opening is composed off-centre, leaving the dark pier free for the headline.
    const shift = opening * size.width * (portrait ? 0 : 0.17) * (rtl ? 1 : -1);
    const drop = opening * size.height * (portrait ? 0.17 : 0);
    camera.setViewOffset(size.width, size.height, shift, drop, size.width, size.height);
    camera.updateProjectionMatrix();

    gl.toneMappingExposure = THREE.MathUtils.lerp(1.12, 0.62, court);
    field.uHere.value = THREE.MathUtils.clamp(-(scratch.eye.z - 4) / 12, 0, BAY_COUNT - 1);
    field.uTime.value += reduced ? 0 : delta;
    gl.domElement.dataset.at = (s.t * LAST_STOP).toFixed(2);
  });
  return null;
}
