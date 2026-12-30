import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { SiteBatches } from "../ChunkedBatches";
import type { MeshBatch, Vec3 } from "../MeshBatch";
import type { Block } from "./blocks";
import type { BuildingStyle } from "./buildingStyles";
import { Facade } from "./Facade";
import { addCell } from "./facadeParts";
import { coverWithRectangles } from "./rectangles";
import { DOOR_CELLS } from "./windowAtlas";

type RoofBlock = Pick<Block, "ring" | "holes" | "floorY" | "sections">;

export interface RoofSpec {
  readonly height: number;
  readonly style: Pick<BuildingStyle, "facade" | "roof" | "roofColor" | "wall">;
}

const PARAPET_HEIGHT = 0.4;
const PARAPET_WIDTH = 0.28;
const EAVES = 0.6;
const PITCH = 0.42;
const FASCIA = new THREE.Color(0x4c3d37);
const PARAPET = new THREE.Color(0xa7a49b);
const HATCH = new THREE.Color(0xb4b1a7);

function addFlatCap(batch: MeshBatch, { ring, holes }: RoofBlock, y: number, color: THREE.Color): void {
  const toPlane = (points: readonly ScenePoint[]): THREE.Vector2[] =>
    points.map(({ x, z }) => new THREE.Vector2(x, -z));
  const contour = toPlane(ring);
  const openings = holes.map(toPlane);
  const vertices = [contour, ...openings].flat();
  for (const triangle of THREE.ShapeUtils.triangulateShape(contour, openings)) {
    const corners = triangle.map((i) => vertices[i!]!) as [THREE.Vector2, THREE.Vector2, THREE.Vector2];
    const [a, b, c] = corners;
    if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) corners.reverse();
    batch.polygon(
      corners.map((p): Vec3 => [p.x, y, -p.y]),
      corners.map((p) => [p.x, p.y] as const),
      color,
    );
  }
}

function addFlatRoof(batches: SiteBatches, block: RoofBlock, spec: RoofSpec): void {
  const { height, style } = spec;
  addFlatCap(batches.concrete, block, block.floorY + height, style.roofColor);
  const isTower = style.facade === "tower";
  const top = height + (isTower ? 0.8 : PARAPET_HEIGHT);
  for (const ring of [block.ring, ...block.holes]) {
    ring.forEach((from, i) => {
      const facade = new Facade(from, ring[(i + 1) % ring.length]!, block.floorY);
      facade.box(batches.concrete, 0, facade.length, height - 0.05, top, -PARAPET_WIDTH, 0.05, PARAPET);
      backPanel(batches.concrete, facade, 0, facade.length, height, top, -PARAPET_WIDTH, PARAPET);
    });
  }
  if (style.facade !== "sections" && !isTower) return;
  const roof = new Facade(block.ring[0]!, block.ring[1]!, block.floorY);
  const step = roof.length / block.sections;
  for (let s = 0; s < block.sections; s++) {
    const u = (s + 0.46) * step;
    roof.box(batches.concrete, u - 1.9, u + 1.9, height, height + (isTower ? 3 : 1.9), -8.6, -5.2, HATCH);
    backPanel(batches.concrete, roof, u - 1.9, u + 1.9, height, height + (isTower ? 3 : 1.9), -8.6, HATCH);
    if (!isTower) continue;
    for (const [near, far] of [[-5.2, -8.6], [-8.6, -5.2]] as const) addRoofExit(batches, roof, near < far ? u - 1.9 : u + 1.9, near, far, height);
  }
}

function addRoofExit(batches: SiteBatches, roof: Facade, u: number, from: number, to: number, height: number): void {
  const wall = new Facade(roof.ground(u, to), roof.ground(u, from), roof.baseY + height);
  const middle = wall.length / 2;
  wall.box(batches.concrete, middle - 0.75, middle + 0.75, 0, 0.14, 0, 0.7, PARAPET);
  addCell(batches, wall, middle - 0.55, middle + 0.55, 0.14, 2.24, DOOR_CELLS.teal, 0.04);
  wall.box(batches.plaster, middle - 0.65, middle - 0.55, 0.14, 2.34, 0, 0.09, FASCIA);
  wall.box(batches.plaster, middle + 0.55, middle + 0.65, 0.14, 2.34, 0, 0.09, FASCIA);
  wall.box(batches.plaster, middle - 0.55, middle + 0.55, 2.24, 2.34, 0, 0.09, FASCIA);
  wall.box(batches.concrete, middle - 0.85, middle + 0.85, 2.5, 2.58, 0, 0.75, PARAPET);
}

function backPanel(
  batch: MeshBatch,
  facade: Facade,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out: number,
  color: THREE.Color,
): void {
  batch.polygon(
    [facade.point(u1, y0, out), facade.point(u0, y0, out), facade.point(u0, y1, out), facade.point(u1, y1, out)],
    [[0, y0], [u1 - u0, y0], [u1 - u0, y1], [0, y1]],
    color,
  );
}

function addPitchedRoof(
  { metal, plaster }: SiteBatches,
  ring: readonly ScenePoint[],
  baseY: number,
  hipped: boolean,
  color: THREE.Color,
  wall: THREE.Color,
): void {
  const side = new Facade(ring[0]!, ring[1]!, baseY);
  const depth = Math.hypot(ring[2]!.x - ring[1]!.x, ring[2]!.z - ring[1]!.z);
  const half = depth / 2 + EAVES;
  const rise = half * PITCH;
  const drop = -EAVES * PITCH;
  const u0 = -EAVES;
  const u1 = side.length + EAVES;
  const inset = hipped ? Math.min(half, (u1 - u0) / 2) : 0;
  const slope = Math.hypot(half, rise);
  const eave = (u: number, out: number): Vec3 => side.point(u, drop, out);
  const ridge = (u: number): Vec3 => side.point(u, drop + rise, -depth / 2);
  const front = EAVES;
  const back = -depth - EAVES;
  metal.polygon(
    [eave(u0, front), eave(u1, front), ridge(u1 - inset), ridge(u0 + inset)],
    [[u0, 0], [u1, 0], [u1 - inset, slope], [u0 + inset, slope]],
    color,
  );
  metal.polygon(
    [eave(u1, back), eave(u0, back), ridge(u0 + inset), ridge(u1 - inset)],
    [[u1, 0], [u0, 0], [u0 + inset, slope], [u1 - inset, slope]],
    color,
  );
  if (hipped) {
    metal.polygon([eave(u1, front), eave(u1, back), ridge(u1 - inset)], [[0, 0], [half * 2, 0], [half, slope]], color);
    metal.polygon([eave(u0, back), eave(u0, front), ridge(u0 + inset)], [[0, 0], [half * 2, 0], [half, slope]], color);
  } else {
    const gable = (u: number, a: number, b: number): void =>
      plaster.polygon(
        [side.point(u, 0, a), side.point(u, 0, b), side.point(u, drop + rise, -depth / 2)],
        [[0, 0], [depth, 0], [depth / 2, rise]],
        wall,
      );
    gable(side.length, 0, -depth);
    gable(0, -depth, 0);
  }
  side.panel(metal, u0, u1, drop - 0.16, drop, front, FASCIA);
  backPanel(metal, side, u0, u1, drop - 0.16, drop, back, FASCIA);
}

export function addRoof(batches: SiteBatches, block: RoofBlock, spec: RoofSpec): void {
  const { style, height } = spec;
  const top = block.floorY + height;
  if (style.roof === "gable") {
    addPitchedRoof(batches, block.ring, top, false, style.roofColor, style.wall);
  } else if (style.roof === "hip") {
    for (const rectangle of coverWithRectangles(block.ring)) {
      addPitchedRoof(batches, rectangle, top, true, style.roofColor, style.wall);
    }
  } else {
    addFlatRoof(batches, block, spec);
  }
}
