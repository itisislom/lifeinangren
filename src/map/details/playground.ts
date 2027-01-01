import * as THREE from "three";
import type { ScenePoint } from "../../types";
import { randomFrom } from "../buildings/buildingStyles";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { PLAYGROUNDS, SwingSpot } from "./layout";

type ElevationFn = (x: number, z: number) => number;

const WALL_DISTANCE = 7;
const SETTLE_REACH = 16;
const HEAD_HEIGHT = 1.5;
const STEP_OVER = 0.4;
const RED = new THREE.Color(0xa8443a);
const BLUE = new THREE.Color(0x3f6fa0);
const YELLOW = new THREE.Color(0xc9a23c);
const GREEN = new THREE.Color(0x4f8a5b);
const WOOD = new THREE.Color(0x9a6f4c);
const STEEL = new THREE.Color(0x8b8f90);
const SAND = new THREE.Color(0xc9b48a);
const SHEETS = [0xa9b5a8, 0x8f5148, 0x6d8ea3].map((hex) => new THREE.Color(hex));
const FRAMES = [RED, BLUE, YELLOW, GREEN];

class Kit {
  constructor(
    readonly batches: SiteBatches,
    private readonly origin: ScenePoint,
    private readonly angle: number,
    private readonly solids: CollisionWorld,
    private readonly getElevationAt: ElevationFn,
  ) {}

  leveled(): Kit {
    const floor = this.getElevationAt(this.origin.x, this.origin.z);
    return new Kit(this.batches, this.origin, this.angle, this.solids, () => floor);
  }

  at(u: number, y: number, v: number): Vec3 {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const x = this.origin.x + c * u - s * v;
    const z = this.origin.z + s * u + c * v;
    return [x, this.getElevationAt(x, z) + y, z];
  }

  private block(a: Vec3, b: Vec3, radius: number): void {
    if (Math.min(a[1], b[1]) > HEAD_HEIGHT || Math.max(a[1], b[1]) < STEP_OVER) return;
    const [ax, , az] = this.at(...a);
    const [bx, , bz] = this.at(...b);
    this.solids.addWall({ x: ax, z: az }, { x: bx, z: bz }, radius);
  }

  pipe(a: Vec3, b: Vec3, color: THREE.Color, radius = 0.035): void {
    this.block(a, b, radius);
    addTube(this.batches.paint, this.at(...a), this.at(...b), radius, color, 5);
  }

  plank(a: Vec3, b: Vec3, width: number, height: number, color: THREE.Color): void {
    this.block(a, b, width / 2);
    addBeam(this.batches.paint, this.at(...a), this.at(...b), width, height, color);
  }
}

interface SwingColors {
  readonly legs: readonly [left: THREE.Color, right: THREE.Color];
  readonly beam: THREE.Color;
  readonly seats: readonly [first: THREE.Color, second: THREE.Color];
}

function addSwing(kit: Kit, { legs, beam, seats }: SwingColors): void {
  for (const [u, color] of [[-1.7, legs[0]], [1.7, legs[1]]] as const) {
    kit.pipe([u, -0.2, -0.9], [u, 2.2, 0], color, 0.045);
    kit.pipe([u, -0.2, 0.9], [u, 2.2, 0], color, 0.045);
  }
  kit.pipe([-1.8, 2.2, 0], [1.8, 2.2, 0], beam, 0.045);
  for (const [u, seat] of [[-0.8, seats[0]], [0.8, seats[1]]] as const) {
    kit.pipe([u - 0.24, 2.2, 0], [u - 0.24, 0.5, 0.1], STEEL, 0.014);
    kit.pipe([u + 0.24, 2.2, 0], [u + 0.24, 0.5, 0.1], STEEL, 0.014);
    kit.plank([u - 0.28, 0.5, 0.1], [u + 0.28, 0.5, 0.1], 0.24, 0.04, seat);
  }
}

function plainSwing(color: THREE.Color): SwingColors {
  return { legs: [color, color], beam: color, seats: [WOOD, WOOD] };
}

function addSlide(kit: Kit, frame: THREE.Color, chute: THREE.Color): void {
  const back = -1.3;
  const front = -0.3;
  kit.plank([back, 1.6, 0], [front, 1.6, 0], 1, 0.08, frame);
  for (const u of [back, front]) for (const v of [-0.45, 0.45]) kit.pipe([u, -0.3, v], [u, 2.5, v], frame, 0.045);
  for (const v of [-0.45, 0.45]) for (const y of [2, 2.45]) kit.pipe([back, y, v], [front, y, v], frame);
  const slope = [[front, 1.62], [1.8, 0.22], [2.25, 0.03]] as const;
  slope.slice(1).forEach(([u, y], i) => {
    const [from, height] = slope[i]!;
    kit.plank([from, height, 0], [u, y, 0], 0.62, 0.05, chute);
    for (const v of [-0.33, 0.33]) kit.plank([from, height + 0.1, v], [u, y + 0.1, v], 0.05, 0.24, chute);
  });
  for (const v of [-0.28, 0.28]) kit.pipe([0.95, -0.3, v], [0.95, 0.75, v], frame);
  for (let i = 0; i < 5; i++) kit.pipe([-2.1 + i * 0.17, 0.2 + i * 0.32, -0.35], [-2.1 + i * 0.17, 0.2 + i * 0.32, 0.35], STEEL);
  for (const v of [-0.35, 0.35]) kit.pipe([-2.32, -0.2, v], [back, 1.65, v], frame);
}

function addArches(kit: Kit): void {
  const steps = 7;
  const rib = (v: number, i: number): Vec3 => {
    const angle = (i / steps) * Math.PI;
    return [Math.cos(angle) * 1.6, Math.sin(angle) * 1.7, v];
  };
  for (const v of [-0.6, 0.6]) {
    for (let i = 0; i < steps; i++) kit.pipe(rib(v, i), rib(v, i + 1), v < 0 ? BLUE : YELLOW);
  }
  for (let i = 1; i < steps; i++) kit.pipe(rib(-0.6, i), rib(0.6, i), RED);
  for (const u of [-1.6, 1.6]) for (const v of [-0.6, 0.6]) kit.pipe([u, -0.3, v], [u, 0, v], v < 0 ? BLUE : YELLOW);
}

function addBench(kit: Kit, u: number, v: number, color: THREE.Color): void {
  for (const shift of [-0.17, 0, 0.17]) kit.plank([u - 0.9, 0.46, v + shift], [u + 0.9, 0.46, v + shift], 0.14, 0.05, color);
  for (const y of [0.68, 0.86]) kit.plank([u - 0.9, y, v + 0.28], [u + 0.9, y, v + 0.28], 0.04, 0.13, color);
  for (const end of [-0.7, 0.7]) {
    kit.plank([u + end, -0.1, v - 0.15], [u + end, 0.44, v - 0.15], 0.06, 0.06, STEEL);
    kit.plank([u + end, -0.1, v + 0.25], [u + end, 0.92, v + 0.28], 0.06, 0.06, STEEL);
  }
}

function addGazebo(site: Kit, sheet: THREE.Color, frame: THREE.Color): void {
  const kit = site.leveled();
  const half = 1.7;
  const seat = 1.4;
  const beam = 2.28;
  const top = 3.1;
  const eave = half + 0.4;
  for (const u of [-half, half]) {
    for (const v of [-half, half]) {
      kit.plank([u - 0.15, -0.2, v], [u + 0.15, -0.2, v], 0.3, 0.5, STEEL);
      kit.pipe([u, -0.2, v], [u, beam + 0.06, v], frame, 0.055);
      kit.plank([Math.sign(u) * (eave - 0.05), 2.18, Math.sign(v) * (eave - 0.05)], [0, top - 0.05, 0], 0.06, 0.08, WOOD);
    }
    kit.plank([u, beam, -half], [u, beam, half], 0.07, 0.1, WOOD);
    kit.plank([-half, beam, u], [half, beam, u], 0.07, 0.1, WOOD);
  }
  const rim = [kit.at(-eave, 2.2, eave), kit.at(eave, 2.2, eave), kit.at(eave, 2.2, -eave), kit.at(-eave, 2.2, -eave)];
  rim.forEach((corner, i) => {
    kit.batches.metal.polygon(
      [corner, rim[(i + 1) % 4]!, kit.at(0, top, 0)],
      [[0, 0], [eave * 2, 0], [eave, eave * 1.1]],
      sheet,
    );
  });
  for (const y of [0.72, 0.92]) {
    for (const v of [-half, half]) kit.plank([-half, y, v], [half, y, v], 0.04, 0.12, WOOD);
    kit.plank([-half, y, -half], [-half, y, half], 0.04, 0.12, WOOD);
  }
  for (const v of [-seat, seat]) {
    const wall = Math.sign(v) * half;
    kit.plank([-half, 0.45, v], [half, 0.45, v], 0.42, 0.05, WOOD);
    for (const u of [-half, 0, half]) {
      kit.pipe([u, 0.4, wall], [u, 0.4, v - Math.sign(v) * 0.17], frame);
      kit.pipe([u, -0.4, v - Math.sign(v) * 0.17], [u, 0.42, v - Math.sign(v) * 0.17], frame);
    }
    kit.pipe([0, -0.4, wall], [0, 0.98, wall], frame);
  }
  kit.plank([-seat, 0.45, -seat + 0.21], [-seat, 0.45, seat - 0.21], 0.42, 0.05, WOOD);
  kit.pipe([-half, 0.4, 0], [-seat + 0.17, 0.4, 0], frame);
  kit.pipe([-seat + 0.17, -0.4, 0], [-seat + 0.17, 0.42, 0], frame);
  kit.pipe([-half, -0.4, 0], [-half, 0.98, 0], frame);
  kit.plank([-0.55, 0.76, 0], [0.95, 0.76, 0], 0.7, 0.05, WOOD);
  for (const u of [-0.3, 0.7]) kit.pipe([u, -0.4, 0], [u, 0.74, 0], STEEL, 0.05);
}

function addSandbox(kit: Kit): void {
  for (const [a, b] of [[[-1.2, -1.2], [1.2, -1.2]], [[1.2, -1.2], [1.2, 1.2]], [[1.2, 1.2], [-1.2, 1.2]], [[-1.2, 1.2], [-1.2, -1.2]]] as const) {
    kit.plank([a[0], 0.06, a[1]], [b[0], 0.06, b[1]], 0.14, 0.5, YELLOW);
  }
  kit.plank([-1.15, 0.08, 0], [1.15, 0.08, 0], 2.3, 0.12, SAND);
  kit.pipe([0, -0.2, 0], [0, 2.47, 0], RED, 0.05);
  const apex = kit.at(0, 2.5, 0);
  for (let i = 0; i < 8; i++) {
    const rim = (k: number): Vec3 => {
      const angle = (-k / 8) * Math.PI * 2;
      return kit.at(Math.cos(angle) * 1.3, 2, Math.sin(angle) * 1.3);
    };
    kit.batches.metal.polygon([rim(i), rim(i + 1), apex], [[0, 0], [1, 0], [0.5, 1.3]], i % 2 ? RED : YELLOW);
  }
}

function addCarpetFrame(kit: Kit): void {
  for (const u of [-1.4, 1.4]) kit.pipe([u, -0.2, 0], [u, 1.9, 0], u < 0 ? BLUE : YELLOW, 0.05);
  for (const y of [1.9, 1.2]) kit.pipe([-1.4, y, 0], [1.4, y, 0], YELLOW, 0.045);
}

type Item = readonly [radius: number, add: (kit: Kit, seed: number) => void, turn: number];
const pick = <T>(items: readonly T[], seed: number, index: number): T =>
  items[Math.floor(randomFrom(seed, index) * items.length)]!;

const SIDEWAYS = Math.PI / 2;
const STREET_ANGLE = -0.52;

const SWING_ITEM = 0;
const SWING_RADIUS = 1.6;
const ITEMS: readonly Item[] = [
  [2.1, (kit, seed) => addSwing(kit, plainSwing(pick(FRAMES, seed, 1))), SIDEWAYS],
  [2.4, (kit, seed) => addSlide(kit, pick(FRAMES, seed, 2), pick(FRAMES, seed, 3)), SIDEWAYS],
  [2.4, (kit, seed) => addGazebo(kit, pick(SHEETS, seed, 4), pick(FRAMES, seed, 5)), 0],
  [1.9, (kit) => addArches(kit), SIDEWAYS],
  [1.8, (kit) => addSandbox(kit), 0],
  [1.1, (kit) => addBench(kit, 0, 0, RED), SIDEWAYS],
  [1.6, (kit) => addCarpetFrame(kit), 0],
  [1.1, (kit, seed) => addBench(kit, 0, 0, pick(FRAMES, seed, 6)), SIDEWAYS],
];

export function addPlaygrounds(
  chunks: ChunkedBatches,
  centers: typeof PLAYGROUNDS,
  site: SiteIndex,
  getElevationAt: ElevationFn,
): number {
  let placed = 0;
  centers.forEach((center, order) => {
    const index = center.seed ?? order;
    ITEMS.forEach(([radius, add, turn], i) => {
      const angle = (i / ITEMS.length) * Math.PI * 2 + index;
      const wanted = { x: center.x + Math.cos(angle) * 6.5, z: center.z + Math.sin(angle) * 6.5 };
      const spot = site.settle(wanted, radius, SETTLE_REACH, radius + WALL_DISTANCE);
      if (!spot) return;
      site.addSpot(spot, radius);
      if (i === SWING_ITEM && center.hasOwnSwing === false) return;
      add(new Kit(chunks.at(spot.x, spot.z), spot, STREET_ANGLE + turn, site.solids, getElevationAt), index * 31 + i);
      placed++;
    });
  });
  return placed;
}

export function addSwings(
  chunks: ChunkedBatches,
  swings: readonly SwingSpot[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  const paint = (hex: number): THREE.Color => new THREE.Color(hex);
  for (const { at, angle, colors: [left, right, beam, first, second] } of swings) {
    site.addSpot(at, SWING_RADIUS);
    addSwing(new Kit(chunks.at(at.x, at.z), at, angle, site.solids, getElevationAt), {
      legs: [paint(left), paint(right)],
      beam: paint(beam),
      seats: [paint(first), paint(second)],
    });
  }
}

export interface YardItem {
  readonly kind: "gazebo" | "elephant" | "swing" | "slide" | "bench" | "ladder";
  readonly at: ScenePoint;
  readonly angle: number;
  readonly color: number;
  readonly second?: number;
}

function addElephant(kit: Kit, body: THREE.Color, trim: THREE.Color): void {
  for (const u of [-0.9, 0.45]) for (const v of [-0.42, 0.42]) kit.plank([u, -0.25, v], [u, 1, v], 0.3, 0.2, body);
  for (const v of [-0.42, 0.42]) {
    kit.plank([-1.3, 1.25, v], [0.8, 1.45, v], 0.08, 0.95, body);
    kit.plank([-1.1, 1.78, v], [0.7, 1.98, v], 0.1, 0.16, trim);
    kit.plank([0.75, 1.5, v], [1.35, 1.25, v], 0.08, 0.6, body);
    kit.plank([1.3, 1.25, v], [2.75, 0.3, v], 0.08, 0.34, trim);
  }
  kit.plank([-1.3, 1.1, 0], [0.8, 1.25, 0], 0.84, 0.08, body);
  kit.plank([0.75, 1.25, 0], [2.7, 0.14, 0], 0.76, 0.06, STEEL);
  for (let i = 0; i < 4; i++) kit.pipe([-1.9 + i * 0.16, 0.18 + i * 0.3, -0.34], [-1.9 + i * 0.16, 0.18 + i * 0.3, 0.34], STEEL);
  for (const v of [-0.34, 0.34]) kit.pipe([-2.05, -0.2, v], [-1.3, 1.25, v], trim);
}

function addLadder(kit: Kit, frame: THREE.Color, rungs: THREE.Color): void {
  for (const u of [-1.5, 1.5]) for (const v of [-0.4, 0.4]) kit.pipe([u, -0.3, v], [u, 2.1, v], frame, 0.045);
  for (const v of [-0.4, 0.4]) kit.pipe([-1.5, 2.1, v], [1.5, 2.1, v], frame, 0.045);
  for (let i = 0; i <= 7; i++) kit.pipe([-1.5 + (i * 3) / 7, 2.1, -0.4], [-1.5 + (i * 3) / 7, 2.1, 0.4], rungs, 0.03);
  for (const y of [0.5, 1, 1.5]) kit.pipe([-1.5, y, -0.4], [-1.5, y, 0.4], rungs, 0.03);
}

const ITEM_REACH: Readonly<Record<YardItem["kind"], number>> = { gazebo: 2.4, elephant: 2, swing: 1.8, slide: 2.2, bench: 1, ladder: 1.6 };

export function addYardItems(chunks: ChunkedBatches, items: readonly YardItem[], site: SiteIndex, getElevationAt: ElevationFn): void {
  for (const { kind, at, angle, color, second } of items) {
    const [main, other] = [new THREE.Color(color), new THREE.Color(second ?? color)];
    const kit = new Kit(chunks.at(at.x, at.z), at, angle, site.solids, getElevationAt);
    site.addSpot(at, ITEM_REACH[kind]);
    if (kind === "gazebo") addGazebo(kit, main, other);
    else if (kind === "elephant") addElephant(kit, main, other);
    else if (kind === "swing") addSwing(kit, { legs: [main, main], beam: other, seats: [WOOD, WOOD] });
    else if (kind === "slide") addSlide(kit, main, other);
    else if (kind === "ladder") addLadder(kit, main, other);
    else addBench(kit, 0, 0, main);
  }
}
