import * as THREE from "three";
import type { ScenePoint } from "../../types";
import { randomFrom } from "../buildings/buildingStyles";
import { Facade } from "../buildings/Facade";
import { addCell } from "../buildings/facadeParts";
import { GARAGE_GATES } from "../buildings/windowAtlas";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import type { SiteIndex } from "../SiteIndex";
import type { GarageRow } from "./layout";

type ElevationFn = (x: number, z: number) => number;

const RIM_OUT = 0.02;

const UNIT_WIDTH = 3.7;
const ROOF_THICKNESS = 0.14;
const OVERHANG = 0.32;
const ROAD_MARGIN = 0.6;

const WALLS = [0xa8a294, 0xb5ac9b, 0x9a958b, 0xc0b8a6].map((hex) => new THREE.Color(hex));
const SHEETS = [0xe6e6e2, 0xd8dad9, 0xefeeea, 0xcfd2d2, 0xdcd6cb].map((hex) => new THREE.Color(hex));
const SLABS = [0x9c968b, 0x857f76, 0xa79c8c].map((hex) => new THREE.Color(hex));
const EDGE = new THREE.Color(0x5a5650);

function pick<T>(items: readonly T[], roll: number): T {
  return items[Math.floor(roll * items.length)]!;
}

function addUnit(batches: SiteBatches, front: Facade, back: Facade, depth: number, bottom: number, seed: number): void {
  const { concrete, metal, plaster } = batches;
  const width = front.length;
  const wall = pick(WALLS, randomFrom(seed, 1));
  const height = 2.55 + randomFrom(seed, 2) * 0.35;
  const drop = 0.12 + randomFrom(seed, 3) * 0.22;
  const pillar = 0.32;
  const gateTop = 2.15;

  front.panel(plaster, 0, width, bottom, height, 0, wall);
  addCell(batches, front, pillar, width - pillar, 0.02, gateTop, pick(GARAGE_GATES, randomFrom(seed, 4)), 0.03);
  front.box(plaster, 0, pillar, bottom, height, 0, 0.14, wall);
  front.box(plaster, width - pillar, width, bottom, height, 0, 0.14, wall);
  front.box(concrete, pillar, width - pillar, gateTop, gateTop + 0.2, 0, 0.12, wall);
  front.side(plaster, width, bottom, height, -depth, 0, 1, wall);
  front.side(plaster, 0, bottom, height, -depth, 0, -1, wall);
  back.panel(plaster, 0, width, bottom, height, 0, wall);

  const isSheet = randomFrom(seed, 5) < 0.78;
  const batch = isSheet ? metal : concrete;
  const color = isSheet ? pick(SHEETS, randomFrom(seed, 6)) : pick(SLABS, randomFrom(seed, 6));
  const top = (u: number, out: number): Vec3 =>
    front.point(u, height + ROOF_THICKNESS - drop * (-out / depth), out);
  const lip = (u: number, out: number): Vec3 => front.point(u, height - drop * (-out / depth) - 0.02, out);
  const u0 = -0.05;
  const u1 = width + 0.05;
  const near = OVERHANG;
  const far = -depth - RIM_OUT;
  batch.polygon(
    [top(u0, near), top(u1, near), top(u1, far), top(u0, far)],
    [[u0, 0], [u1, 0], [u1, depth], [u0, depth]],
    color,
  );
  const rim: ReadonlyArray<readonly [number, number, number, number]> = [
    [u0, near, u1, near],
    [u1 + RIM_OUT, near, u1 + RIM_OUT, far],
    [u1, far, u0, far],
    [u0 - RIM_OUT, far, u0 - RIM_OUT, near],
  ];
  for (const [ua, oa, ub, ob] of rim) {
    concrete.polygon(
      [lip(ua, oa), lip(ub, ob), top(ub, ob), top(ua, oa)],
      [[0, 0], [1, 0], [1, 0.1], [0, 0.1]],
      EDGE,
    );
  }
}

export function addGarages(
  chunks: ChunkedBatches,
  rows: readonly GarageRow[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): number {
  let count = 0;
  const movedRings: ScenePoint[][] = [];
  rows.forEach(({ from, to, depth, doubled, moved }, rowIndex) => {
    const dx = to[0] - from[0];
    const dz = to[1] - from[1];
    const length = Math.hypot(dx, dz);
    const units = Math.floor(length / UNIT_WIDTH);
    const along = { x: dx / length, z: dz / length };
    const outward = { x: -along.z, z: along.x };
    const at = (distance: number, out: number): ScenePoint => ({
      x: from[0] + along.x * distance + outward.x * out,
      z: from[1] + along.z * distance + outward.z * out,
    });
    const sides = doubled ? [1, -1] : [1];
    const unitDepth = doubled ? depth / 2 : depth;
    const step = length / units;
    for (const sideSign of sides) {
      const face = doubled ? unitDepth : unitDepth / 2;
      for (let i = 0; i < units; i++) {
        const middle = (i + 0.5) * step;
        const shift = moved?.unit === i ? moved.out : 0;
        const center = at(middle, (doubled ? (sideSign * unitDepth) / 2 : 0) + shift);
        if (!site.isClearOfRoads(center, unitDepth / 2 + ROAD_MARGIN) || !site.isClearOfShapes(center, 2)) continue;
        const left = at(i * step, face * sideSign + shift);
        const right = at((i + 1) * step, face * sideSign + shift);
        const innerOut = doubled ? 0 : -unitDepth / 2;
        const backLeft = at(i * step, innerOut * sideSign + shift);
        const backRight = at((i + 1) * step, innerOut * sideSign + shift);
        const grounds = [left, right, backLeft, backRight].map((p) => getElevationAt(p.x, p.z));
        const floor = Math.max(grounds[0]!, grounds[1]!) + 0.06;
        const bottom = Math.min(...grounds) - 0.4 - floor;
        const ring = [left, right, backRight, backLeft];
        site.solids.addRing(ring);
        if (shift !== 0) movedRings.push(ring);
        const seed = rowIndex * 1000 + i + (sideSign === 1 ? 0 : 500);
        const [start, end, backStart, backEnd] =
          sideSign === 1 ? [right, left, backLeft, backRight] : [left, right, backRight, backLeft];
        addUnit(
          chunks.at(center.x, center.z),
          new Facade(start, end, floor),
          new Facade(backStart, backEnd, floor),
          unitDepth,
          bottom,
          seed,
        );
        count++;
      }
    }
  });
  for (const ring of movedRings) site.addShape(ring);
  return count;
}

export function garageRing({ from, to, depth }: GarageRow): ScenePoint[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const nx = (-(to[1] - from[1]) / length) * (depth / 2);
  const nz = ((to[0] - from[0]) / length) * (depth / 2);
  return [
    { x: from[0] + nx, z: from[1] + nz },
    { x: to[0] + nx, z: to[1] + nz },
    { x: to[0] - nx, z: to[1] - nz },
    { x: from[0] - nx, z: from[1] - nz },
  ];
}
