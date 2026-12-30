import * as THREE from "three";
import type { ScenePoint } from "../../types";
import { randomFrom } from "../buildings/buildingStyles";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";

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

function addSwing(kit: Kit, color: THREE.Color): void {
  for (const u of [-1.7, 1.7]) {
    kit.pipe([u, -0.2, -0.9], [u, 2.2, 0], color, 0.045);
    kit.pipe([u, -0.2, 0.9], [u, 2.2, 0], color, 0.045);
  }
  kit.pipe([-1.8, 2.2, 0], [1.8, 2.2, 0], color, 0.045);
  for (const u of [-0.8, 0.8]) {
    kit.pipe([u - 0.24, 2.2, 0], [u - 0.24, 0.5, 0.1], STEEL, 0.014);
    kit.pipe([u + 0.24, 2.2, 0], [u + 0.24, 0.5, 0.1], STEEL, 0.014);
    kit.plank([u - 0.28, 0.5, 0.1], [u + 0.28, 0.5, 0.1], 0.24, 0.04, WOOD);
  }
}

function addSlide(kit: Kit, frame: THREE.Color, chute: THREE.Color): void {
  kit.plank([-0.5, 1.6, 0], [0.5, 1.6, 0], 1, 0.08, frame);
  for (const [u, v] of [[-0.5, -0.45], [-0.5, 0.45], [0.5, -0.45], [0.5, 0.45]] as const) {
    kit.pipe([u, -0.2, v], [u, 2.5, v], frame, 0.045);
  }
  kit.plank([0.5, 1.6, 0], [2.9, 0.35, 0], 0.62, 0.05, chute);
  kit.plank([0.5, 1.72, -0.33], [2.9, 0.47, -0.33], 0.05, 0.22, chute);
  kit.plank([0.5, 1.72, 0.33], [2.9, 0.47, 0.33], 0.05, 0.22, chute);
  for (let i = 0; i < 5; i++) kit.pipe([-1.3 + i * 0.17, 0.2 + i * 0.32, -0.35], [-1.3 + i * 0.17, 0.2 + i * 0.32, 0.35], STEEL);
  for (const v of [-0.35, 0.35]) kit.pipe([-1.45, -0.1, v], [-0.5, 1.65, v], frame);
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
}

function addBench(kit: Kit, u: number, v: number, color: THREE.Color): void {
  for (const shift of [-0.17, 0, 0.17]) kit.plank([u - 0.9, 0.46, v + shift], [u + 0.9, 0.46, v + shift], 0.14, 0.05, color);
  for (const y of [0.68, 0.86]) kit.plank([u - 0.9, y, v + 0.28], [u + 0.9, y, v + 0.28], 0.04, 0.13, color);
  for (const end of [-0.7, 0.7]) {
    kit.plank([u + end, -0.1, v - 0.15], [u + end, 0.44, v - 0.15], 0.06, 0.06, STEEL);
    kit.plank([u + end, -0.1, v + 0.25], [u + end, 0.92, v + 0.28], 0.06, 0.06, STEEL);
  }
}

function addGazebo(kit: Kit, sheet: THREE.Color, frame: THREE.Color): void {
  const half = 1.7;
  for (const u of [-half, half]) for (const v of [-half, half]) kit.pipe([u, -0.2, v], [u, 2.3, v], frame, 0.05);
  const apex = kit.at(0, 3.1, 0);
  const eave = half + 0.4;
  const rim = [kit.at(-eave, 2.2, eave), kit.at(eave, 2.2, eave), kit.at(eave, 2.2, -eave), kit.at(-eave, 2.2, -eave)];
  rim.forEach((corner, i) => {
    kit.batches.metal.polygon([corner, rim[(i + 1) % 4]!, apex], [[0, 0], [eave * 2, 0], [eave, eave * 1.1]], sheet);
  });
  for (const v of [-half, half]) kit.plank([-half, 0.95, v], [half, 0.95, v], 0.04, 0.08, frame);
  for (const v of [-half + 0.25, half - 0.25]) kit.plank([-half, 0.45, v], [half, 0.45, v], 0.36, 0.05, WOOD);
  kit.plank([-0.8, 0.76, 0], [0.8, 0.76, 0], 0.7, 0.05, WOOD);
  kit.pipe([0, -0.1, 0], [0, 0.75, 0], STEEL, 0.05);
}

function addSandbox(kit: Kit): void {
  for (const [a, b] of [[[-1.2, -1.2], [1.2, -1.2]], [[1.2, -1.2], [1.2, 1.2]], [[1.2, 1.2], [-1.2, 1.2]], [[-1.2, 1.2], [-1.2, -1.2]]] as const) {
    kit.plank([a[0], 0.14, a[1]], [b[0], 0.14, b[1]], 0.14, 0.34, YELLOW);
  }
  kit.plank([-1.15, 0.08, 0], [1.15, 0.08, 0], 2.3, 0.12, SAND);
  kit.pipe([0, 0, 0], [0, 2.1, 0], RED, 0.05);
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

const ITEMS: readonly Item[] = [
  [2.1, (kit, seed) => addSwing(kit, pick(FRAMES, seed, 1)), SIDEWAYS],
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
  centers: readonly ScenePoint[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): number {
  let placed = 0;
  centers.forEach((center, index) => {
    ITEMS.forEach(([radius, add, turn], i) => {
      const angle = (i / ITEMS.length) * Math.PI * 2 + index;
      const wanted = { x: center.x + Math.cos(angle) * 6.5, z: center.z + Math.sin(angle) * 6.5 };
      const spot = site.settle(wanted, radius, SETTLE_REACH, radius + WALL_DISTANCE);
      if (!spot) return;
      site.addSpot(spot, radius);
      add(new Kit(chunks.at(spot.x, spot.z), spot, STREET_ANGLE + turn, site.solids, getElevationAt), index * 31 + i);
      placed++;
    });
  });
  return placed;
}
