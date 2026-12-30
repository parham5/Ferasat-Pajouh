"use client";

import { useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { LANGUAGES, LEVELS, type Language, type Level } from "@/content/levels";
import { useExperience } from "@/lib/store";
import {
  ARCH_RISE,
  buildCourt,
  buildDrum,
  buildFloor,
  buildPortal,
  buildRibs,
  buildShell,
  buildSkylight,
  buildVault,
  buildWainscot,
  CROWN,
  sideFrame,
  WORD_NICHE,
} from "./geometry";
import { BAY_COUNT, bayCentre, BAYS, COURT_END, COURT_HALF_WIDTH, OCULUS_Y, PASSAGE_END, POOL, SIDE, SUN_SHEAR } from "./layout";
import {
  applyField,
  createDustMaterial,
  createField,
  createShaftMaterial,
  createSkyMaterial,
  createSun,
  createWaterMaterial,
} from "./materials";
import { Rig } from "./Rig";
import { inscription, loadInscriptionFonts, screenLattice, starTile } from "./textures";

type Quality = "standard" | "cinematic";

const SETS = ["brick_wall_005", "red_brick_03", "stone_floor"] as const;

const urlsFor = (quality: Quality) =>
  SETS.flatMap((name) => [
    `/textures/${quality === "cinematic" ? "2k" : "1k"}/${name}_diff.webp`,
    `/textures/${quality === "cinematic" ? "2k" : "1k"}/${name}_nor_gl.webp`,
    `/textures/1k/${name}_arm.webp`,
  ]);

/** Builds every material once and disposes of them together. */
function useMaterials(quality: Quality) {
  const loaded = useLoader(THREE.TextureLoader, urlsFor(quality));
  const gl = useThree((s) => s.gl);
  const materials = useMemo(() => {
    const field = createField();
    const anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), quality === "cinematic" ? 16 : 4);
    const tileSizes = [1.5, 1.2, 2.6]; // metres covered by one repeat
    loaded.forEach((texture, i) => {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.setScalar(1 / tileSizes[Math.floor(i / 3)]);
      texture.anisotropy = anisotropy;
      texture.colorSpace = i % 3 === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.needsUpdate = true;
    });
    const surface = (set: number, normalScale: number, roughness: number) =>
      new THREE.MeshStandardMaterial({
        map: loaded[set * 3],
        normalMap: loaded[set * 3 + 1],
        normalScale: new THREE.Vector2(normalScale, normalScale),
        roughnessMap: loaded[set * 3 + 2],
        aoMap: loaded[set * 3 + 2],
        aoMapIntensity: 0.8,
        roughness,
        metalness: 0,
      });
    const star = starTile(anisotropy);
    star.repeat.setScalar(1 / 1.12);
    const glazed = () => new THREE.MeshStandardMaterial({ map: star, bumpMap: star, bumpScale: 1.6, roughness: 0.26 });
    const screen = screenLattice(anisotropy);
    screen.colour.repeat.setScalar(1 / 1.3);
    screen.light.repeat.setScalar(1 / 1.3);

    const wall = applyField(surface(0, 1.1, 1), field, "brick");
    const trim = applyField(surface(1, 0.9, 1), field, "trim");
    const vault = applyField(surface(1, 1, 1), field, "vault");
    vault.shadowSide = THREE.DoubleSide;
    const stone = applyField(surface(2, 0.8, 0.9), field, "stone", { shine: 0.35 });
    const paving = applyField(surface(2, 0.55, 0.62), field, "stone", { paving: true });
    const tile = applyField(glazed(), field, "tile");
    const lattice = applyField(
      new THREE.MeshStandardMaterial({
        map: screen.colour,
        bumpMap: screen.colour,
        bumpScale: 2,
        emissiveMap: screen.light,
        emissive: new THREE.Color("#ff9a45"),
        emissiveIntensity: 0.62,
        roughness: 0.7,
      }),
      field,
      "plain",
    );
    const bars = new THREE.MeshBasicMaterial({ color: "#2b1c10" });
    const opening = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 4.6, 3.6), side: THREE.DoubleSide });
    const brass = applyField(new THREE.MeshStandardMaterial({ color: "#8a5a24", roughness: 0.35, metalness: 0.55 }), field, "plain", { shine: 0.8 });
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.1, 0.75) });
    const steps = quality === "cinematic" ? 26 : 9;
    const shafts = BAYS.map((bay) => {
      const shaft = createShaftMaterial(field, steps);
      shaft.uniforms.uStrength.value = bay.shaft * (quality === "cinematic" ? 1.05 : 0.85);
      return shaft;
    });
    return {
      field,
      anisotropy,
      wall,
      trim,
      vault,
      stone,
      paving,
      tile,
      lattice,
      bars,
      opening,
      brass,
      flame,
      shafts,
      dust: createDustMaterial(field),
      sky: createSkyMaterial(),
      water: createWaterMaterial(field),
      owned: [star, screen.colour, screen.light] as THREE.Texture[],
    };
  }, [gl, loaded, quality]);

  useEffect(
    () => () => {
      const { field: _field, anisotropy: _anisotropy, shafts, owned, ...rest } = materials;
      Object.values(rest).forEach((material) => {material.dispose()});
      shafts.forEach((material) => {material.dispose()});
      owned.forEach((texture) => {texture.dispose()});
      loaded.forEach((texture) => {texture.dispose()});
      useLoader.clear(THREE.TextureLoader, urlsFor(quality));
    },
    [loaded, materials, quality],
  );
  return materials;
}

function useGeometry() {
  const geometry = useMemo(() => {
    const shaft = new THREE.CylinderGeometry(1.34, 1.34, OCULUS_Y, 20, 1, true);
    shaft.translate(0, OCULUS_Y / 2, 0);
    const position = shaft.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const fall = OCULUS_Y - position.getY(i);
      position.setX(i, position.getX(i) + fall * SUN_SHEAR.x);
      position.setZ(i, position.getZ(i) + fall * SUN_SHEAR.z);
    }
    shaft.computeBoundingSphere();

    const lamp = new THREE.LatheGeometry(
      [[0.02, 0.5], [0.05, 0.46], [0.05, 0.4], [0.14, 0.34], [0.2, 0.24], [0.21, 0.2], [0.17, 0.2], [0.19, 0.04], [0.16, 0], [0.08, -0.08], [0.015, -0.14], [0, -0.15]].map(
        ([x, y]) => new THREE.Vector2(x, y),
      ),
      14,
    );
    lamp.setAttribute("aAo", new THREE.Float32BufferAttribute(new Float32Array(lamp.getAttribute("position").count).fill(1), 1));

    const lens = new THREE.BufferGeometry();
    const motes = 130;
    const seeds = new Float32Array(motes * 3);
    const heights = new Float32Array(motes * 3);
    for (let i = 0; i < motes; i++) {
      seeds.set([(i * 0.754877) % 1, (i * 0.569841) % 1, (i * 0.381966) % 1], i * 3);
      heights[i * 3 + 1] = ((i * 0.618034) % 1) * 11;
    }
    lens.setAttribute("position", new THREE.BufferAttribute(heights, 3));
    lens.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
    lens.boundingSphere = new THREE.Sphere(new THREE.Vector3(-1.5, 6, -1), 8);

    return {
      shell: buildShell(),
      vault: buildVault(),
      drum: buildDrum(),
      ribs: BAYS.map((_, i) => buildRibs(i)),
      skylights: BAYS.map((_, i) => buildSkylight(i)),
      wainscots: BAYS.map((bay) => (bay.wainscot > 0 ? buildWainscot(bay.wainscot) : null)),
      portal: buildPortal(),
      court: buildCourt(),
      passageFloor: buildFloor(6, 26, PASSAGE_END),
      thresholdFloor: buildFloor(24, 26, 6),
      courtFloor: buildFloor(COURT_HALF_WIDTH, PASSAGE_END, COURT_END - 3),
      opening: new THREE.CircleGeometry(1.5, 8),
      water: new THREE.PlaneGeometry(POOL.halfWidth * 2, POOL.halfLength * 2),
      sky: new THREE.SphereGeometry(140, 24, 12),
      occluder: new THREE.PlaneGeometry(60, 24),
      crown: new THREE.PlaneGeometry(CROWN.half * 2, CROWN.y1 - CROWN.y0),
      niche: new THREE.PlaneGeometry(WORD_NICHE.half * 2, WORD_NICHE.spring + WORD_NICHE.half * ARCH_RISE - WORD_NICHE.sill),
      shaft,
      dust: lens,
      lamp,
      flame: new THREE.SphereGeometry(0.075, 10, 8),
      chain: new THREE.CylinderGeometry(0.008, 0.008, 2.2, 5),
    };
  }, []);

  useEffect(
    () => () => {
      const visit = (item: unknown) => {
        if (item instanceof THREE.BufferGeometry) item.dispose();
        else if (Array.isArray(item)) item.forEach(visit);
        else if (item && typeof item === "object") Object.values(item).forEach(visit);
      };
      visit(geometry);
    },
    [geometry],
  );
  return geometry;
}

type Materials = ReturnType<typeof useMaterials>;
type Geometry = ReturnType<typeof useGeometry>;

const nicheHeight = WORD_NICHE.spring + WORD_NICHE.half * ARCH_RISE - WORD_NICHE.sill;

/** Where each language sits: Persian over the arch, English and Turkish in the corner niches. */
function placement(language: Language, bay: number) {
  const f = sideFrame(language === "fa" ? SIDE.far : language === "en" ? SIDE.farRight : SIDE.farLeft);
  const depth = language === "fa" ? CROWN.depth : WORD_NICHE.depth;
  const y = language === "fa" ? (CROWN.y0 + CROWN.y1) / 2 : WORD_NICHE.sill + nicheHeight / 2;
  const position = f.origin.clone().addScaledVector(f.normal, -depth + 0.004).setY(y);
  position.z += bayCentre(bay);
  const lamp = f.origin.clone().addScaledVector(f.normal, language === "fa" ? 0.7 : 0.35).setY(language === "fa" ? CROWN.y0 - 0.1 : 1.5);
  lamp.z += bayCentre(bay);
  return { position, rotation: Math.atan2(f.normal.x, f.normal.z), lamp };
}

function Inscriptions({ materials, geometry, scale }: { materials: Materials; geometry: Geometry; scale: number }) {
  const { field, anisotropy } = materials;
  const [hovered, setHovered] = useState<string | null>(null);
  const niche = useExperience((s) => s.niche);
  const chooseNiche = useExperience((s) => s.chooseNiche);
  const invalidateCursor = useThree((s) => s.gl.domElement);

  const items = useMemo(
    () =>
      LEVELS.flatMap((level: Level, bay) =>
        LANGUAGES.map((language) => {
          const texture = inscription(level, language, scale, anisotropy);
          const base = new THREE.MeshStandardMaterial({
            map: texture,
            bumpMap: texture,
            bumpScale: 2.2,
            roughness: 0.3,
            emissiveMap: texture,
            emissive: new THREE.Color("#ffd9a0"),
            emissiveIntensity: 0.1,
          });
          return { key: `${level}-${language}`, level, language, bay, material: applyField(base, field, "tile", { shine: 0.5 }), texture, ...placement(language, bay) };
        }),
      ),
    [anisotropy, field, scale],
  );

  useEffect(
    () => () =>
      items.forEach((item) => {
        item.texture.dispose();
        item.material.dispose();
      }),
    [items],
  );

  useEffect(() => {
    invalidateCursor.style.cursor = hovered ? "pointer" : "";
  }, [hovered, invalidateCursor]);

  const chosen = niche ? `${niche.level}-${niche.language}` : null;
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.1);
    [hovered, chosen].forEach((key, slot) => {
      const lamp = field.uLamp.value[slot];
      const item = items.find((candidate) => candidate.key === key);
      if (item) {
        // A lamp that was elsewhere starts dark at its new niche instead of sliding through walls.
        if (Math.hypot(lamp.x - item.lamp.x, lamp.y - item.lamp.y, lamp.z - item.lamp.z) > 0.01) {
          lamp.set(item.lamp.x, item.lamp.y, item.lamp.z, 0);
        }
      }
      lamp.w = THREE.MathUtils.damp(lamp.w, item ? (slot === 0 ? 0.75 : 1) : 0, 6, step);
    });
    for (const item of items) {
      const goal = item.key === chosen ? 0.42 : item.key === hovered ? 0.3 : 0.1;
      item.material.emissiveIntensity = THREE.MathUtils.damp(item.material.emissiveIntensity, goal, 6, step);
    }
  });

  // Walls carry no handlers, so reach is limited to keep far niches from answering through them.
  const within = (event: ThreeEvent<PointerEvent | MouseEvent>) => event.distance < 15;

  return items.map((item) => (
    /* biome-ignore lint/a11y/noStaticElementInteractions: Three.js mesh pointer events, not a DOM element */
    <mesh
      key={item.key}
      geometry={item.language === "fa" ? geometry.crown : geometry.niche}
      material={item.material}
      position={item.position}
      rotation-y={item.rotation}
      onPointerMove={(event) => {
        event.stopPropagation();
        setHovered(within(event) ? item.key : null);
      }}
      onPointerOut={() => setHovered((current) => (current === item.key ? null : current))}
      onClick={(event) => {
        if (!within(event)) return;
        event.stopPropagation();
        chooseNiche(item.language, item.level);
      }}
    />
  ));
}

function Lamps({ materials, geometry }: { materials: Materials; geometry: Geometry }) {
  const body = useRef<THREE.InstancedMesh>(null);
  const flame = useRef<THREE.InstancedMesh>(null);
  const chain = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(
    () => Array.from({ length: BAY_COUNT }, (_, bay) => [-2.75, 2.75].map((x) => new THREE.Vector3(x, 4.05, bayCentre(bay) - 4.75))).flat(),
    [],
  );
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach((p, i) => {
      body.current?.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
      flame.current?.setMatrixAt(i, m.makeTranslation(p.x, p.y + 0.1, p.z));
      chain.current?.setMatrixAt(i, m.makeTranslation(p.x, p.y + 1.6, p.z));
    });
    for (const mesh of [body.current, flame.current, chain.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [spots]);
  return (
    <>
      <instancedMesh ref={body} args={[geometry.lamp, materials.brass, spots.length]} />
      <instancedMesh ref={flame} args={[geometry.flame, materials.flame, spots.length]} />
      <instancedMesh ref={chain} args={[geometry.chain, materials.bars, spots.length]} />
    </>
  );
}

function Bay({ index, materials, geometry }: { index: number; materials: Materials; geometry: Geometry }) {
  const { shell } = geometry;
  const wainscot = geometry.wainscots[index];
  return (
    <group position-z={bayCentre(index)}>
      <mesh geometry={shell.walls} material={materials.wall} castShadow receiveShadow />
      <mesh geometry={shell.trim} material={materials.trim} receiveShadow />
      <mesh geometry={shell.stone} material={materials.stone} receiveShadow />
      <mesh geometry={shell.tile} material={materials.tile} receiveShadow />
      <mesh geometry={shell.lattice} material={materials.lattice} />
      {wainscot && <mesh geometry={wainscot} material={materials.tile} receiveShadow />}
      <mesh geometry={geometry.vault} material={materials.vault} castShadow />
      <mesh geometry={geometry.ribs[index]} material={materials.trim} />
      <mesh geometry={geometry.drum} material={materials.tile} castShadow />
      <mesh geometry={geometry.skylights[index]} material={materials.bars} castShadow />
      <mesh geometry={geometry.opening} material={materials.opening} position-y={OCULUS_Y + 0.93} rotation-x={Math.PI / 2} />
      <mesh geometry={geometry.shaft} material={materials.shafts[index]} renderOrder={2} />
      <points geometry={geometry.dust} material={materials.dust} renderOrder={3} />
    </group>
  );
}

type Props = { quality: Quality; reduced: boolean; rtl: boolean; onReady: () => void };

export function Scene({ quality, reduced, rtl, onReady }: Props) {
  const materials = useMaterials(quality);
  const geometry = useGeometry();
  const [fontsReady, setFontsReady] = useState(false);
  const compact = useThree((s) => s.size.width < 700);
  const pixelRatio = useThree((s) => s.viewport.dpr);
  const sun = useMemo(() => createSun({ shadow: 4096 }), []);
  const frames = useRef(0);
  const bays = useRef<(THREE.Group | null)[]>([]);

  useEffect(() => {
    let live = true;
    // Inscriptions still appear, in a system face, if the fonts cannot be loaded.
    loadInscriptionFonts().catch(() => undefined).then(() => live && setFontsReady(true));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => () => sun.dispose(), [sun]);
  useEffect(() => {
    materials.dust.uniforms.uScale.value = pixelRatio * (compact ? 2.4 : 3.2);
  }, [compact, materials, pixelRatio]);

  useFrame(({ camera, gl }) => {
    // Vaults behind the visitor are skipped entirely; the frustum handles the rest.
    // Everything stays visible for the first frames, because that is when the sun's shadows are baked.
    bays.current.forEach((group, i) => {
      if (group) group.visible = frames.current < 3 || bayCentre(i) - 7 < camera.position.z;
    });
    if (!fontsReady) return;
    frames.current += 1;
    if (frames.current === 3) onReady();
    gl.domElement.dataset.calls = String(gl.info.render.calls);
    gl.domElement.dataset.triangles = String(gl.info.render.triangles);
  });

  return (
    <>
      <fogExp2 attach="fog" args={["#7a5636", 0.0085]} />
      <Rig field={materials.field} reduced={reduced} rtl={rtl} />
      <primitive object={sun} />
      <primitive object={sun.target} />
      <mesh geometry={geometry.sky} material={materials.sky} position-z={PASSAGE_END} />

      {BAYS.map((bay, i) => (
        <group key={bay.pattern} ref={(node) => {bays.current[i] = node}}>
          <Bay index={i} materials={materials} geometry={geometry} />
        </group>
      ))}
      <Lamps materials={materials} geometry={geometry} />
      {fontsReady && <Inscriptions materials={materials} geometry={geometry} scale={quality === "cinematic" ? 1 : compact ? 0.5 : 0.75} />}

      <mesh geometry={geometry.portal.walls} material={materials.wall} receiveShadow />
      <mesh geometry={geometry.portal.trim} material={materials.trim} receiveShadow />
      <mesh geometry={geometry.portal.tile} material={materials.tile} receiveShadow />
      <mesh geometry={geometry.passageFloor} material={materials.paving} receiveShadow />
      <mesh geometry={geometry.thresholdFloor} material={materials.paving} position-y={-0.004} receiveShadow />
      {/* Keeps the forecourt in shade so the visitor starts in the dark, looking towards light. */}
      <mesh geometry={geometry.occluder} position={[0, 18, 18]} rotation-x={Math.PI / 2} castShadow>
        <meshBasicMaterial colorWrite={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      <mesh geometry={geometry.court.walls} material={materials.wall} castShadow receiveShadow />
      <mesh geometry={geometry.court.trim} material={materials.trim} castShadow receiveShadow />
      <mesh geometry={geometry.court.tile} material={materials.tile} receiveShadow />
      <mesh geometry={geometry.court.stone} material={materials.stone} castShadow receiveShadow />
      <mesh geometry={geometry.court.lattice} material={materials.lattice} />
      <mesh geometry={geometry.courtFloor} material={materials.paving} receiveShadow />
      <mesh geometry={geometry.water} material={materials.water} rotation-x={-Math.PI / 2} position={[POOL.x, 0.2, POOL.z]} />
    </>
  );
}
