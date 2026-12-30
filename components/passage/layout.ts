import * as THREE from "three";

/** All measurements are metres. The passage runs along -Z; bay 0 is centred on the origin. */
export const BAY_COUNT = 6;
export const BAY_PITCH = 12;
export const HALF_LENGTH = 5.5;
export const HALF_WIDTH = 5.4;
export const THROAT = 3;
export const WALL_TOP = 7.4;
export const DOME_RISE = 4.4;
export const OCULUS_RADIUS = 1.35;
export const OCULUS_Y = WALL_TOP + DOME_RISE;
export const PASSAGE_END = -(BAY_PITCH * (BAY_COUNT - 1) + 6);
export const COURT_END = PASSAGE_END - 32;
export const COURT_HALF_WIDTH = 12;
export const POOL = { x: 0, z: PASSAGE_END - 14, halfWidth: 1.9, halfLength: 5 };

/** Horizontal drift of sunlight per metre of fall. */
export const SUN_SHEAR = { x: -0.27, z: -0.18 };
export const SUN_DIRECTION = new THREE.Vector3(-SUN_SHEAR.x, 1, -SUN_SHEAR.z).normalize();

export const STOP_COUNT = 8; // opening, six levels, courtyard
export const LAST_STOP = STOP_COUNT - 1;

export const bayCentre = (bay: number) => -bay * BAY_PITCH;

/** Plan of one bay, clockwise from the far-left throat corner when seen from above. */
export const PLAN: ReadonlyArray<readonly [number, number]> = [
  [-THROAT, -HALF_LENGTH],
  [THROAT, -HALF_LENGTH],
  [HALF_WIDTH, -3.1],
  [HALF_WIDTH, 3.1],
  [THROAT, HALF_LENGTH],
  [-THROAT, HALF_LENGTH],
  [-HALF_WIDTH, 3.1],
  [-HALF_WIDTH, -3.1],
];

export const SIDE = { far: 0, farRight: 1, right: 2, nearRight: 3, near: 4, nearLeft: 5, left: 6, farLeft: 7 } as const;

/** Each vault keeps the same bones but gets its own ribs, light and amount of glaze. */
export type BayCharacter = {
  /** [points on the perimeter, points skipped per rib, starting offset] */
  ribs: ReadonlyArray<readonly [number, number, number]>;
  lattice: ReadonlyArray<readonly [number, number]>;
  pattern: number;
  wainscot: number;
  tint: readonly [number, number, number];
  sky: readonly [number, number, number];
  bounce: readonly [number, number, number];
  shaft: number;
};

export const BAYS: ReadonlyArray<BayCharacter> = [
  { ribs: [[8, 3, 0]], lattice: [[8, 3]], pattern: 0, wainscot: 0, tint: [0.98, 0.9, 0.82], sky: [5.5, 4.2, 3.0], bounce: [6.2, 3.5, 1.7], shaft: 1.0 },
  { ribs: [[8, 3, 0.5]], lattice: [[8, 2]], pattern: 1, wainscot: 0.55, tint: [1.02, 0.86, 0.76], sky: [5.0, 3.7, 3.1], bounce: [6.6, 3.3, 1.9], shaft: 0.8 },
  { ribs: [[16, 6, 0]], lattice: [[8, 3], [8, 2]], pattern: 2, wainscot: 0.8, tint: [1.04, 0.95, 0.8], sky: [6.4, 5.2, 3.4], bounce: [7.4, 4.8, 2.1], shaft: 1.25 },
  { ribs: [[8, 3, 0], [8, 2, 0.5]], lattice: [[16, 7]], pattern: 3, wainscot: 1.15, tint: [1.0, 0.96, 0.9], sky: [5.6, 5.6, 5.2], bounce: [6.4, 4.4, 2.6], shaft: 0.9 },
  { ribs: [[16, 5, 0]], lattice: [[16, 6]], pattern: 4, wainscot: 1.5, tint: [1.08, 0.98, 0.88], sky: [5.4, 6.2, 6.0], bounce: [6.6, 5.0, 3.2], shaft: 1.1 },
  { ribs: [[16, 6, 0], [16, 4, 0]], lattice: [[8, 3], [16, 6]], pattern: 5, wainscot: 1.9, tint: [1.2, 1.12, 1.0], sky: [8.4, 7.8, 6.6], bounce: [8.6, 6.6, 4.4], shaft: 1.35 },
];
