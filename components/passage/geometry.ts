import * as THREE from "three";
import {
  BAYS,
  COURT_END,
  COURT_HALF_WIDTH,
  DOME_RISE,
  OCULUS_RADIUS,
  OCULUS_Y,
  PASSAGE_END,
  PLAN,
  POOL,
  SIDE,
  WALL_TOP,
} from "./layout";

type Point = [number, number];
type Frame = { origin: THREE.Vector3; tangent: THREE.Vector3; normal: THREE.Vector3; length: number };

const UP = new THREE.Vector3(0, 1, 0);

/** Collects triangles with metric UVs, explicit normals and a baked occlusion value per vertex. */
class Mason {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private ao: number[] = [];
  private index: number[] = [];

  vertex(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, ao: number) {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.ao.push(ao);
    return this.ao.length - 1;
  }

  /** Winding follows the supplied normals, so callers never have to think about it. */
  triangle(a: number, b: number, c: number) {
    const at = (i: number) => new THREE.Vector3(this.position[i * 3], this.position[i * 3 + 1], this.position[i * 3 + 2]);
    const pa = at(a);
    const face = at(b).sub(pa).cross(at(c).sub(pa));
    const facing = face.x * this.normal[a * 3] + face.y * this.normal[a * 3 + 1] + face.z * this.normal[a * 3 + 2];
    if (facing >= 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }

  quad(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute("aAo", new THREE.Float32BufferAttribute(this.ao, 1));
    geometry.setIndex(this.index);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const place = (f: Frame, x: number, y: number, depth = 0) =>
  new THREE.Vector3().copy(f.origin).addScaledVector(f.tangent, x).addScaledVector(f.normal, -depth).setY(y);

const frameBetween = (a: readonly [number, number], b: readonly [number, number]): Frame => {
  const from = new THREE.Vector3(a[0], 0, a[1]);
  const to = new THREE.Vector3(b[0], 0, b[1]);
  const tangent = to.clone().sub(from);
  const length = tangent.length();
  tangent.normalize();
  return { origin: from.add(to).multiplyScalar(0.5), tangent, normal: tangent.clone().cross(UP), length };
};

export const sideFrame = (side: number) => frameBetween(PLAN[side], PLAN[(side + 1) % 8]);

/** Right half of a four-centred Persian arch, springing point to apex, for a half-width of 1. */
const ARCH_PROFILE: Point[] = (() => {
  const points: Point[] = [];
  const small = 0.62;
  const turn = Math.PI / 3;
  const large = 4;
  for (let i = 0; i <= 7; i++) {
    const a = (turn * i) / 7;
    points.push([1 - small + small * Math.cos(a), small * Math.sin(a)]);
  }
  const cx = 1 - small + (small - large) * Math.cos(turn);
  const cy = (small - large) * Math.sin(turn);
  const end = Math.acos(-cx / large);
  for (let i = 1; i <= 5; i++) {
    const a = turn + ((end - turn) * i) / 5;
    points.push([i === 5 ? 0 : cx + large * Math.cos(a), cy + large * Math.sin(a)]);
  }
  return points;
})();

export const ARCH_RISE = ARCH_PROFILE[ARCH_PROFILE.length - 1][1];

type Arch = { x: number; half: number; sill: number; spring: number; depth: number; band?: number };

/** Open polyline: bottom right, up over the apex, down to bottom left. */
const archLine = (arch: Arch, grow = 0): Point[] => {
  const half = arch.half + grow;
  const right = ARCH_PROFILE.map(([x, y]): Point => [arch.x + x * half, arch.spring + y * half]);
  const left = ARCH_PROFILE.slice(0, -1).reverse().map(([x, y]): Point => [arch.x - x * half, arch.spring + y * half]);
  return [[arch.x + half, arch.sill], ...right, ...left, [arch.x - half, arch.sill]];
};

const rectangle = (x0: number, x1: number, y0: number, y1: number): Point[] => [
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
];

const wallAo = (y: number, top: number) =>
  0.5 + 0.5 * Math.min(1, y / 1.6) - 0.22 * Math.max(0, 1 - (top - y) / 0.9);

function panel(m: Mason, f: Frame, outline: Point[], holes: Point[][], depth: number, ao: (y: number) => number) {
  const toVectors = (points: Point[]) => points.map(([x, y]) => new THREE.Vector2(x, y));
  const contour = toVectors(outline);
  const cut = holes.map(toVectors);
  const all = [contour, ...cut].flat();
  const ids = all.map((p) => m.vertex(place(f, p.x, p.y, depth), f.normal, p.x, p.y, ao(p.y)));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, cut)) m.triangle(ids[a], ids[b], ids[c]);
}

/** Sweeps a polyline into the wall, giving the reveal (inside faces) of an opening. */
function reveal(m: Mason, f: Frame, line: Point[], from: number, to: number, inward: boolean, aoFrom: number, aoTo: number) {
  let run = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const step = Math.hypot(bx - ax, by - ay);
    if (step < 1e-6) continue;
    // The line travels anticlockwise, so its left side is the inside of the opening.
    const sign = inward ? 1 : -1;
    const n = new THREE.Vector3()
      .addScaledVector(f.tangent, (-(by - ay) / step) * sign)
      .addScaledVector(UP, ((bx - ax) / step) * sign);
    const a = m.vertex(place(f, ax, ay, from), n, from, run, aoFrom);
    const b = m.vertex(place(f, bx, by, from), n, from, run + step, aoFrom);
    const c = m.vertex(place(f, bx, by, to), n, to, run + step, aoTo);
    const d = m.vertex(place(f, ax, ay, to), n, to, run, aoTo);
    m.quad(a, b, c, d);
    run += step;
  }
}

/** A proud ring of radially laid brick around an arch. */
function archivolt(m: Mason, f: Frame, arch: Arch, inner: number, outer: number, proud: number) {
  const a = archLine(arch, inner);
  const b = archLine(arch, outer);
  let run = 0;
  for (let i = 0; i < a.length - 1; i++) {
    const step = Math.hypot(a[i + 1][0] - a[i][0], a[i + 1][1] - a[i][1]);
    const p = m.vertex(place(f, a[i][0], a[i][1], -proud), f.normal, 0, run, 0.95);
    const q = m.vertex(place(f, a[i + 1][0], a[i + 1][1], -proud), f.normal, 0, run + step, 0.95);
    const r = m.vertex(place(f, b[i + 1][0], b[i + 1][1], -proud), f.normal, outer - inner, run + step, 0.95);
    const s = m.vertex(place(f, b[i][0], b[i][1], -proud), f.normal, outer - inner, run, 0.95);
    m.quad(p, q, r, s);
    run += step;
  }
  reveal(m, f, a, -proud, 0, true, 0.9, 0.7);
  reveal(m, f, b, -proud, 0, false, 0.9, 0.55);
}

/** Splits a wall run into the stretches left between floor-level openings. */
function stretches(length: number, openings: Arch[]): Point[] {
  const result: Point[] = [];
  let x = -length / 2;
  for (const o of openings.filter((arch) => arch.sill <= 0.01).sort((p, q) => p.x - q.x)) {
    const edge = o.half + (o.band ?? 0);
    if (o.x - edge > x) result.push([x, o.x - edge]);
    x = o.x + edge;
  }
  if (x < length / 2) result.push([x, length / 2]);
  return result;
}

function band(m: Mason, f: Frame, x0: number, x1: number, y0: number, y1: number, proud: number, ao: number) {
  const front = (x: number, y: number) => m.vertex(place(f, x, y, -proud), f.normal, x, y, ao * (y < 0.1 ? 0.6 : 1));
  m.quad(front(x0, y0), front(x1, y0), front(x1, y1), front(x0, y1));
  for (const [y, dir] of [[y1, 1], [y0, -1]] as const) {
    if (y <= 0.001) continue;
    const n = new THREE.Vector3(0, dir, 0);
    m.quad(
      m.vertex(place(f, x0, y, -proud), n, x0, 0, 0.9),
      m.vertex(place(f, x1, y, -proud), n, x1, 0, 0.9),
      m.vertex(place(f, x1, y, 0), n, x1, proud, 0.5),
      m.vertex(place(f, x0, y, 0), n, x0, proud, 0.5),
    );
  }
  for (const [x, dir] of [[x0, -1], [x1, 1]] as const) {
    const n = f.tangent.clone().multiplyScalar(dir);
    m.quad(
      m.vertex(place(f, x, y0, -proud), n, 0, y0, 0.8),
      m.vertex(place(f, x, y1, -proud), n, 0, y1, 0.8),
      m.vertex(place(f, x, y1, 0), n, proud, y1, 0.6),
      m.vertex(place(f, x, y0, 0), n, proud, y0, 0.6),
    );
  }
}

const THROAT_ARCH: Arch = { x: 0, half: 2.35, sill: 0, spring: 3, depth: 0.5, band: 0.34 };
export const WORD_NICHE: Arch = { x: 0, half: 1.12, sill: 0.95, spring: 3.05, depth: 0.55, band: 0.2 };
export const CROWN = { half: 2.05, y0: 5.48, y1: 6.78, depth: 0.16 };

const CANTED: Arch[] = [WORD_NICHE, { x: 0, half: 0.8, sill: 4.75, spring: 5.75, depth: 0.35, band: 0.12 }];
const LONG: Arch[] = [
  { x: 0, half: 1.3, sill: 0, spring: 2.75, depth: 0.8, band: 0.22 },
  { x: -2.22, half: 0.52, sill: 0.95, spring: 2.95, depth: 0.4, band: 0.12 },
  { x: 2.22, half: 0.52, sill: 0.95, spring: 2.95, depth: 0.4, band: 0.12 },
  { x: 0, half: 0.98, sill: 4.75, spring: 5.65, depth: 0.35, band: 0.12 },
  { x: -2.12, half: 0.78, sill: 4.75, spring: 5.75, depth: 0.35, band: 0.12 },
  { x: 2.12, half: 0.78, sill: 4.75, spring: 5.75, depth: 0.35, band: 0.12 },
];

export type ShellParts = {
  walls: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  stone: THREE.BufferGeometry;
  tile: THREE.BufferGeometry;
  lattice: THREE.BufferGeometry;
};

/** Everything below the vault. Shared by all six bays. */
export function buildShell(): ShellParts {
  const walls = new Mason();
  const trim = new Mason();
  const stone = new Mason();
  const tile = new Mason();
  const lattice = new Mason();

  for (let side = 0; side < 8; side++) {
    const f = sideFrame(side);
    const half = f.length / 2;
    const isThroat = side === SIDE.far || side === SIDE.near;
    const isLong = side === SIDE.left || side === SIDE.right;
    const arches = isThroat ? [THROAT_ARCH] : isLong ? LONG : CANTED;
    const holes = arches.map((arch) => archLine(arch));
    // Floor-level openings must not touch the outline, or triangulation fails.
    const outline = rectangle(-half, half, -0.02, WALL_TOP);
    if (side === SIDE.far) holes.push(rectangle(-CROWN.half, CROWN.half, CROWN.y0, CROWN.y1));
    panel(walls, f, outline, holes, 0, (y) => wallAo(Math.max(0, y), WALL_TOP));

    for (const arch of arches) {
      const line = archLine(arch);
      archivolt(trim, f, arch, 0, arch.band ?? 0.12, isThroat ? 0.09 : 0.05);
      if (isThroat) {
        reveal(trim, f, line, 0, arch.depth, true, 0.85, 0.6);
        continue;
      }
      reveal(trim, f, line, 0, arch.depth, true, 0.8, 0.4);
      const holdsWord = arch === WORD_NICHE && (side === SIDE.farLeft || side === SIDE.farRight);
      if (arch.sill > 0) {
        const floor = [
          walls.vertex(place(f, arch.x - arch.half, arch.sill, 0), UP, arch.x - arch.half, 0, 0.85),
          walls.vertex(place(f, arch.x + arch.half, arch.sill, 0), UP, arch.x + arch.half, 0, 0.85),
          walls.vertex(place(f, arch.x + arch.half, arch.sill, arch.depth), UP, arch.x + arch.half, arch.depth, 0.4),
          walls.vertex(place(f, arch.x - arch.half, arch.sill, arch.depth), UP, arch.x - arch.half, arch.depth, 0.4),
        ];
        walls.quad(floor[0], floor[1], floor[2], floor[3]);
      }
      if (!holdsWord) {
        const upper = arch.sill > 4;
        const back = arch.sill === 0 ? lattice : upper || arch === WORD_NICHE ? tile : walls;
        panel(back, f, line, [], arch.depth, () => 0.55);
      }
    }

    if (side === SIDE.far) {
      const recess = rectangle(-CROWN.half, CROWN.half, CROWN.y0, CROWN.y1);
      reveal(trim, f, [...recess, recess[0]], 0, CROWN.depth, true, 0.8, 0.5);
      const edge = 0.09;
      band(trim, f, -CROWN.half - edge, CROWN.half + edge, CROWN.y0 - edge, CROWN.y0, 0.06, 0.9);
      band(trim, f, -CROWN.half - edge, CROWN.half + edge, CROWN.y1, CROWN.y1 + edge, 0.06, 0.9);
    }

    for (const [x0, x1] of stretches(f.length, arches)) {
      band(stone, f, x0, x1, 0, 0.5, 0.09, 0.85);
      band(stone, f, x0, x1, 0.5, 0.58, 0.13, 0.95);
    }

    // String course between the two storeys, and the glazed band under the vault.
    if (!isThroat) band(trim, f, -half, half, 4.4, 4.52, 0.08, 0.9);
    band(tile, f, -half, half, 6.95, 7.24, 0.03, 0.8);
    band(trim, f, -half, half, 7.24, 7.34, 0.14, 0.9);
    band(trim, f, -half, half, 7.34, 7.42, 0.22, 0.9);
    const teeth = Math.round(f.length / 0.17);
    for (let i = 0; i < teeth; i += 2) {
      const x = -half + ((i + 0.5) * f.length) / teeth;
      band(trim, f, x - 0.045, x + 0.045, 6.86, 6.95, 0.07, 0.75);
    }
  }
  return { walls: walls.build(), trim: trim.build(), stone: stone.build(), tile: tile.build(), lattice: lattice.build() };
}

/** Glazed dado between the wall niches; its height grows from vault to vault. */
export function buildWainscot(height: number) {
  const m = new Mason();
  for (let side = 0; side < 8; side++) {
    const f = sideFrame(side);
    const isThroat = side === SIDE.far || side === SIDE.near;
    const isLong = side === SIDE.left || side === SIDE.right;
    const arches = isThroat ? [THROAT_ARCH] : isLong ? LONG : CANTED;
    const top = 0.58 + height;
    // Raised niches interrupt the dado as soon as it climbs past their sill.
    const cut = arches.map((arch) => (arch.sill > 0 && arch.sill < top && arch.sill < 4 ? { ...arch, sill: 0 } : arch));
    for (const [x0, x1] of stretches(f.length, cut)) band(m, f, x0, x1, 0.58, top, 0.035, 0.9);
    if (cut.some((arch, i) => arch !== arches[i])) {
      for (const arch of arches) {
        if (arch.sill > 0 && arch.sill < 4) band(m, f, arch.x - arch.half - (arch.band ?? 0), arch.x + arch.half + (arch.band ?? 0), 0.58, arch.sill, 0.035, 0.9);
      }
    }
  }
  return m.build();
}

const OCULUS: Point[] = PLAN.map((_, i): Point => {
  const a = ((-112.5 + 45 * i) * Math.PI) / 180;
  return [Math.cos(a) * OCULUS_RADIUS, Math.sin(a) * OCULUS_RADIUS];
});

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Maps (perimeter position 0..8, 1 at the wall to 0 at the oculus) onto the vault surface. */
function vault(a: number, k: number) {
  const wrapped = ((a % 8) + 8) % 8;
  const i = Math.floor(wrapped) % 8;
  const j = (i + 1) % 8;
  const t = wrapped - Math.floor(wrapped);
  const x = mix(mix(OCULUS[i][0], OCULUS[j][0], t), mix(PLAN[i][0], PLAN[j][0], t), k);
  const z = mix(mix(OCULUS[i][1], OCULUS[j][1], t), mix(PLAN[i][1], PLAN[j][1], t), k);
  return new THREE.Vector3(x, WALL_TOP + DOME_RISE * Math.max(0, 1 - k ** 1.75) ** 0.62, z);
}

function vaultNormal(a: number, k: number) {
  const t = a - Math.floor(a);
  // Stay on one facet when sampling next to a groin.
  const a0 = t < 0.02 ? a : a - 0.01;
  const kSafe = Math.min(0.985, Math.max(0.01, k));
  const du = vault(a0 + 0.01, kSafe).sub(vault(a0, kSafe));
  const dk = vault(a0, kSafe + 0.01).sub(vault(a0, kSafe - 0.01));
  const n = du.cross(dk).normalize();
  const inward = new THREE.Vector3(0, WALL_TOP, 0).sub(vault(a0, kSafe));
  return n.dot(inward) < 0 ? n.negate() : n;
}

/** Ceiling surface. UVs are metric within each of the eight gores so brick courses stay true. */
export function buildVault() {
  const m = new Mason();
  const across = 6;
  const along = 22;
  for (let side = 0; side < 8; side++) {
    let run = 0;
    let previous: number[] = [];
    let last = vault(side + 0.5, 1);
    for (let row = 0; row <= along; row++) {
      const k = 1 - (row / along) ** 1.35;
      const middle = vault(side + 0.5, k);
      run += middle.distanceTo(last);
      last = middle;
      const width = vault(side, k).distanceTo(vault(side + 0.9999, k));
      const current: number[] = [];
      for (let col = 0; col <= across; col++) {
        const t = Math.min(0.9999, col / across);
        const n = vaultNormal(side + Math.min(0.97, t), k);
        const crease = 1 - 0.28 * Math.abs(t * 2 - 1) ** 6;
        current.push(m.vertex(vault(side + t, k), n, (t - 0.5) * width, run, crease * (row === 0 ? 0.6 : 1)));
      }
      if (row > 0) for (let col = 0; col < across; col++) m.quad(previous[col], previous[col + 1], current[col + 1], current[col]);
      previous = current;
    }
  }
  return m.build();
}

/** Perimeter/height coordinates of a point inside the unit octagon. */
function octagonCoordinates(x: number, y: number) {
  const angle = (((Math.atan2(y, x) * 180) / Math.PI + 112.5) % 360 + 360) % 360;
  const side = Math.min(7, Math.floor(angle / 45));
  const middle = ((-90 + 45 * side) * Math.PI) / 180;
  const apothem = x * Math.cos(middle) + y * Math.sin(middle);
  const lateral = -x * Math.sin(middle) + y * Math.cos(middle);
  const t = lateral / Math.max(1e-5, apothem * Math.tan(Math.PI / 8));
  return { a: side + Math.min(0.9999, Math.max(0, (t + 1) / 2)), k: apothem / Math.cos(Math.PI / 8) };
}

function octagonPoint(a: number): Point {
  const wrapped = ((a % 8) + 8) % 8;
  const i = Math.floor(wrapped);
  const t = wrapped - i;
  const at = (n: number): Point => [Math.cos(((-112.5 + 45 * n) * Math.PI) / 180), Math.sin(((-112.5 + 45 * n) * Math.PI) / 180)];
  const p = at(i);
  const q = at(i + 1);
  return [mix(p[0], q[0], t), mix(p[1], q[1], t)];
}

/** Kar-bandi: ribs are chords across the plan, lifted onto the vault so they weave a star. */
export function buildRibs(bay: number) {
  const m = new Mason();
  const core = 0.3;
  const width = 0.13;
  const proud = 0.2;
  const steps = 34;
  for (const [count, skip, offset] of BAYS[bay].ribs) {
    for (let i = 0; i < count; i++) {
      const from = octagonPoint(((i + offset) * 8) / count);
      const to = octagonPoint(((i + skip + offset) * 8) / count);
      const spine: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const c = octagonCoordinates(mix(from[0], to[0], t), mix(from[1], to[1], t));
        const k = Math.min(1, Math.max(0, (c.k - core) / (1 - core)));
        spine.push({ p: vault(c.a, k), n: vaultNormal(c.a, k) });
      }
      // Averaging removes the kink where a rib crosses from one gore to the next.
      const normals = spine.map((_, s) => {
        const n = new THREE.Vector3();
        for (let d = -3; d <= 3; d++) n.add(spine[Math.min(steps, Math.max(0, s + d))].n);
        return n.normalize();
      });
      let run = 0;
      let previous: number[] = [];
      for (let s = 0; s <= steps; s++) {
        const { p } = spine[s];
        const n = normals[s];
        const tangent = spine[Math.min(steps, s + 1)].p.clone().sub(spine[Math.max(0, s - 1)].p).normalize();
        const across = tangent.clone().cross(n).normalize();
        if (s > 0) run += p.distanceTo(spine[s - 1].p);
        const corner = (x: number, lift: number) => p.clone().addScaledVector(across, x * width).addScaledVector(n, lift);
        const left = across.clone().negate();
        const current = [
          m.vertex(corner(-1, -0.05), left, 0, run, 0.5),
          m.vertex(corner(-1, proud), left, proud, run, 0.9),
          m.vertex(corner(-1, proud), n, 0, run, 1),
          m.vertex(corner(1, proud), n, width * 2, run, 1),
          m.vertex(corner(1, proud), across, 0, run, 0.9),
          m.vertex(corner(1, -0.05), across, proud, run, 0.5),
        ];
        if (s > 0) for (const c of [0, 2, 4]) m.quad(previous[c], previous[c + 1], current[c + 1], current[c]);
        previous = current;
      }
    }
  }
  return m.build();
}

/** The lantern drum above the oculus. */
export function buildDrum() {
  const m = new Mason();
  for (let i = 0; i < 8; i++) {
    const f = frameBetween(OCULUS[i], OCULUS[(i + 1) % 8]);
    const half = f.length / 2;
    panel(m, f, rectangle(-half, half, OCULUS_Y - 0.08, OCULUS_Y + 0.95), [], 0, () => 1);
    band(m, f, -half - 0.05, half + 0.05, OCULUS_Y - 0.12, OCULUS_Y + 0.02, 0.1, 1);
  }
  return m.build();
}

/** Geometric skylight screen: crossing bars that cut the sun into a star on the floor. */
export function buildSkylight(bay: number) {
  const m = new Mason();
  const bar = (a: Point, b: Point, half: number) => {
    const f = frameBetween(a, b);
    const l = f.length / 2;
    const y0 = OCULUS_Y + 0.42;
    const y1 = y0 + 0.1;
    for (const dir of [-1, 1] as const) {
      const n = f.normal.clone().multiplyScalar(dir);
      const ids = ([[-l, y0], [l, y0], [l, y1], [-l, y1]] as Point[]).map(([x, y]) => m.vertex(place(f, x, y, -dir * half), n, x, y, 1));
      m.quad(ids[0], ids[1], ids[2], ids[3]);
      const v = new THREE.Vector3(0, dir, 0);
      const y = dir > 0 ? y1 : y0;
      const flat = ([[-l, -half], [l, -half], [l, half], [-l, half]] as Point[]).map(([x, d]) => m.vertex(place(f, x, y, d), v, x, d, 1));
      m.quad(flat[0], flat[1], flat[2], flat[3]);
    }
  };
  const at = (a: number): Point => {
    const [x, y] = octagonPoint(a);
    return [x * OCULUS_RADIUS, y * OCULUS_RADIUS];
  };
  for (const [count, skip] of BAYS[bay].lattice) {
    for (let i = 0; i < count; i++) bar(at((i * 8) / count), at(((i + skip) * 8) / count), count > 8 ? 0.026 : 0.038);
  }
  return m.build();
}

/** Portal seen in the opening frame: a tall outer arch stepping down to the passage. */
export function buildPortal() {
  const walls = new Mason();
  const trim = new Mason();
  const tile = new Mason();
  const outer: Arch = { x: 0, half: 3.15, sill: 0, spring: 3.75, depth: 1.1, band: 0.42 };
  const inner: Arch = { ...THROAT_ARCH, depth: 0.5 };
  const front = frameBetween([-24, 7.6], [24, 7.6]);
  const back = frameBetween([-3.15, 6.5], [3.15, 6.5]);
  const flank: Arch[] = [-6.1, 6.1].flatMap((x) => [
    { x, half: 1.15, sill: 0.95, spring: 3.05, depth: 0.5, band: 0.2 },
    { x, half: 1.15, sill: 5.2, spring: 6.9, depth: 0.4, band: 0.16 },
  ]);
  panel(walls, front, rectangle(-24, 24, -0.02, 16), [outer, ...flank].map((a) => archLine(a)), 0, (y) => wallAo(Math.max(0, y), 99));
  archivolt(trim, front, outer, 0, 0.42, 0.14);
  archivolt(trim, front, outer, 0.5, 0.6, 0.22);
  archivolt(tile, front, outer, 0.42, 0.5, 0.1);
  reveal(trim, front, archLine(outer), 0, outer.depth, true, 0.9, 0.7);
  reveal(trim, back, archLine(inner), 0, 0.5, true, 0.85, 0.6);
  panel(walls, back, archLine({ ...outer, sill: -0.02 }), [archLine(inner)], 0, (y) => wallAo(Math.max(0, y), 99));
  archivolt(trim, back, inner, 0, 0.3, 0.1);
  for (const arch of flank) {
    archivolt(trim, front, arch, 0, arch.band ?? 0.16, 0.05);
    reveal(trim, front, archLine(arch), 0, arch.depth, true, 0.8, 0.4);
    panel(tile, front, archLine(arch), [], arch.depth, () => 0.5);
  }
  for (const [x0, x1] of stretches(48, [outer])) band(walls, front, x0, x1, 0, 0.6, 0.1, 0.9);
  return { walls: walls.build(), trim: trim.build(), tile: tile.build() };
}

/** Sunlit court: a deep iwan facing the visitor, with two storeys of arcade around it. */
export function buildCourt() {
  const walls = new Mason();
  const trim = new Mason();
  const tile = new Mason();
  const stone = new Mason();
  const lattice = new Mason();
  const w = COURT_HALF_WIDTH;
  const height = 8.6;
  const arcade = (x: number): Arch[] => [
    { x, half: 1.12, sill: 0.35, spring: 2.5, depth: 0.7, band: 0.16 },
    { x, half: 1.12, sill: 4.55, spring: 6.3, depth: 0.7, band: 0.16 },
  ];
  const elevation = (f: Frame, arches: Arch[], top: number, openings: Arch[] = []) => {
    panel(walls, f, rectangle(-f.length / 2, f.length / 2, -0.02, top), [...arches, ...openings].map((a) => archLine(a)), 0, (y) => wallAo(Math.max(0, y), 99));
    for (const arch of arches) {
      archivolt(trim, f, arch, 0, arch.band ?? 0.16, 0.06);
      reveal(trim, f, archLine(arch), 0, arch.depth, true, 0.85, 0.5);
      panel(arch.sill > 1 ? tile : lattice, f, archLine(arch), [], arch.depth, () => 0.6);
    }
    for (const [x0, x1] of stretches(f.length, openings)) {
      band(stone, f, x0, x1, 0, 0.35, 0.1, 0.9);
    }
    band(trim, f, -f.length / 2, f.length / 2, top - 0.25, top, 0.2, 1);
    band(tile, f, -f.length / 2, f.length / 2, top - 0.85, top - 0.3, 0.05, 1);
  };

  const iwan: Arch = { x: 0, half: 3, sill: 0, spring: 4.7, depth: 3.2, band: 0.4 };
  const far = frameBetween([-w, COURT_END], [w, COURT_END]);
  const left = frameBetween([-w, PASSAGE_END], [-w, COURT_END]);
  const right = frameBetween([w, COURT_END], [w, PASSAGE_END]);
  const wing = [-10.2, -7.2, 7.2, 10.2].flatMap(arcade);
  elevation(far, wing, height, [iwan]);
  const run = Array.from({ length: 10 }, (_, i) => -13.95 + i * 3.1).flatMap(arcade);
  elevation(left, run, height);
  elevation(right, run, height);

  // The iwan rises above the arcade behind a tall frame.
  const frame = frameBetween([-4.6, COURT_END + 0.35], [4.6, COURT_END + 0.35]);
  panel(walls, frame, rectangle(-4.6, 4.6, -0.02, 11), [archLine(iwan)], 0, (y) => wallAo(Math.max(0, y), 99));
  for (const x of [-4.6, 4.6]) {
    const cheek = frameBetween(x < 0 ? [x, COURT_END] : [x, COURT_END + 0.35], x < 0 ? [x, COURT_END + 0.35] : [x, COURT_END]);
    panel(walls, cheek, rectangle(-0.175, 0.175, 0, 11), [], 0, () => 0.9);
  }
  band(tile, frame, -4.35, -3.75, 0.6, 10.5, 0.05, 1);
  band(tile, frame, 3.75, 4.35, 0.6, 10.5, 0.05, 1);
  band(tile, frame, -3.75, 3.75, 9.2, 10.5, 0.05, 1);
  band(trim, frame, -4.6, 4.6, 10.75, 11, 0.16, 1);
  archivolt(trim, frame, iwan, 0, 0.4, 0.12);
  reveal(trim, frame, archLine(iwan), 0, 3.4, true, 0.95, 0.6);
  const niche = frameBetween([-3, COURT_END - 3], [3, COURT_END - 3]);
  const door: Arch = { x: 0, half: 1.15, sill: 0, spring: 2.4, depth: 0.5, band: 0.18 };
  panel(tile, niche, archLine({ ...iwan, sill: -0.02 }), [archLine(door)], 0, () => 0.8);
  archivolt(trim, niche, door, 0, 0.18, 0.06);
  reveal(trim, niche, archLine(door), 0, 0.5, true, 0.8, 0.5);
  panel(lattice, niche, archLine(door), [], 0.5, () => 0.7);

  // Raised pool rim.
  const { x, z, halfWidth: hw, halfLength: hl } = POOL;
  const rim: [Point, Point][] = [
    [[x + hw, z + hl], [x - hw, z + hl]],
    [[x - hw, z - hl], [x + hw, z - hl]],
    [[x - hw, z + hl], [x - hw, z - hl]],
    [[x + hw, z - hl], [x + hw, z + hl]],
  ];
  for (const [a, b] of rim) {
    const f = frameBetween(a, b);
    // Frames face the water; the outer kerb faces the court.
    const outerFrame = frameBetween(b, a);
    band(stone, outerFrame, -f.length / 2 - 0.4, f.length / 2 + 0.4, 0, 0.32, 0.4, 1);
    panel(tile, f, rectangle(-f.length / 2, f.length / 2, 0, 0.32), [], 0, () => 0.8);
  }
  return { walls: walls.build(), trim: trim.build(), tile: tile.build(), stone: stone.build(), lattice: lattice.build() };
}

export function buildFloor(x: number, z0: number, z1: number) {
  const m = new Mason();
  const rows = 24;
  let previous: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const z = mix(z0, z1, i / rows);
    const current = [m.vertex(new THREE.Vector3(-x, 0, z), UP, -x, z, 1), m.vertex(new THREE.Vector3(x, 0, z), UP, x, z, 1)];
    if (i > 0) m.quad(previous[0], previous[1], current[1], current[0]);
    previous = current;
  }
  return m.build();
}
