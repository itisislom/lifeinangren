import * as THREE from "three";
import { randomFrom } from "../buildings/buildingStyles";
import { Facade } from "../buildings/Facade";
import { addCell } from "../buildings/facadeParts";
import { addGroundDoor } from "../buildings/groundDoor";
import { BIN_CELL, CARPET_CELL, DOOR_CELLS, NUMBER_CELLS } from "../buildings/windowAtlas";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import type { Uv, Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { TrashStation } from "./layout";

type ElevationFn = (x: number, z: number) => number;
type Span = readonly [from: number, to: number];

interface Look {
  readonly depth: number;
  readonly roof: THREE.Color;
  readonly trim: THREE.Color;
}

const LEFT_BLOCK: Span = [0, 1.8];
const RIGHT_BLOCK: Span = [6.2, 7.55];
const BINS: readonly Span[] = [[2.4, 3.65], [4.25, 5.5]];
const CARPETS: Span = [2.3, 5.75];
const BLOCK_HEIGHT = 1.7;
const HOUSE_HEIGHT = 3.2;
const ROOF_HEIGHT = 1.3;
const ROOF_EAVES = 0.55;
const PLINTH = 0.28;
const BAY_WALL = { thickness: 0.22, height: 1.7 } as const;
const RAIL = { out: -1.7, height: 1.95 } as const;
const BIN = { back: -1.35, front: -0.15, height: 1.02 } as const;
const BAGS_PER_BIN = 11;

const BEIGE = new THREE.Color(0xd0bf9d);
const PALE = new THREE.Color(0xddd6c4);
const WHITE = new THREE.Color(0xfbf9f3);
const BIN_GREEN = new THREE.Color(0x5d8a70);
const ROUGH = new THREE.Color(0xc4bfb4);
const SLAB = new THREE.Color(0xa7a196);
const FASCIA = new THREE.Color(0xd5d9cc);
const STEEL = new THREE.Color(0x6a5c50);
const BAGS = [0xffffff, 0xeef0f0, 0xd3dade, 0xffffff, 0xaab0b4].map((hex) => new THREE.Color(hex));

function addBlock(batches: SiteBatches, front: Facade, [u0, u1]: Span, bottom: number, wall: THREE.Color, { depth, roof, trim }: Look): void {
  front.box(batches.plaster, u0, u1, bottom, BLOCK_HEIGHT, -depth, 0, wall);
  const back = new Facade(front.ground(u0, -depth), front.ground(u1, -depth), front.baseY);
  back.panel(batches.plaster, 0, back.length, bottom, BLOCK_HEIGHT, 0, wall);
  const [a, b, near, far] = [u0 - 0.14, u1 + 0.14, 0.16, -depth - 0.14];
  const top = (u: number, out: number) => front.point(u, BLOCK_HEIGHT + 0.12 + (0.3 * (near - out)) / (near - far), out);
  batches.metal.polygon([top(a, near), top(b, near), top(b, far), top(a, far)], [[a, 0], [b, 0], [b, depth], [a, depth]], roof);
  front.box(batches.paint, a, b, BLOCK_HEIGHT - 0.04, BLOCK_HEIGHT + 0.12, far, near, trim);
  const rear = new Facade(front.ground(a, far), front.ground(b, far), front.baseY);
  rear.panel(batches.paint, 0, rear.length, BLOCK_HEIGHT - 0.04, BLOCK_HEIGHT + 0.42, 0, trim);
  const gable = (u: number): Vec3[] => [front.point(u, BLOCK_HEIGHT + 0.12, near), front.point(u, BLOCK_HEIGHT + 0.12, far), top(u, far)];
  const slope: Uv[] = [[0, 0], [near - far, 0], [near - far, 0.3]];
  batches.paint.polygon(gable(b), slope, trim);
  batches.paint.polygon(gable(a).reverse(), [...slope].reverse(), trim);
}

function addHouse(batches: SiteBatches, front: Facade, [u0, u1]: Span, bottom: number, { depth, roof }: Look, getElevationAt: ElevationFn): void {
  const corners = [front.ground(u0, 0), front.ground(u1, 0), front.ground(u1, -depth), front.ground(u0, -depth)];
  corners.forEach((corner, i) => {
    const wall = new Facade(corners[(i + 1) % 4]!, corner, front.baseY);
    wall.panel(batches.paint, 0, wall.length, PLINTH, HOUSE_HEIGHT, 0, WHITE);
    wall.box(batches.concrete, 0, wall.length, bottom, PLINTH, 0, 0.06, ROUGH);
    if (i === 1) addGroundDoor(batches, wall, 1.6, 2.6, DOOR_CELLS.green, getElevationAt);
  });
  const [a, b, near, far] = [u0 - ROOF_EAVES, u1 + ROOF_EAVES, ROOF_EAVES, -depth - ROOF_EAVES];
  const eaves = HOUSE_HEIGHT + 0.06;
  const peak = front.point((a + b) / 2, eaves + ROOF_HEIGHT, (near + far) / 2);
  const rim = [[a, near], [b, near], [b, far], [a, far]] as const;
  rim.forEach(([u, out], i) => {
    const [nextU, nextOut] = rim[(i + 1) % 4]!;
    const width = Math.hypot(nextU - u, nextOut - out);
    const slope: Uv[] = [[0, 0], [width, 0], [width / 2, width / 2]];
    batches.metal.polygon([front.point(u, eaves, out), front.point(nextU, eaves, nextOut), peak], slope, roof);
  });
  front.box(batches.paint, a, b, eaves - 0.14, eaves, far, near, FASCIA);
  const back = new Facade(front.ground(a, far), front.ground(b, far), front.baseY);
  back.panel(batches.paint, 0, back.length, eaves - 0.14, eaves, 0, FASCIA);
}

function addBin(batches: SiteBatches, front: Facade, [u0, u1]: Span, seed: number): void {
  const { back, front: near, height } = BIN;
  front.box(batches.paint, u0, u1, 0.06, height, back, near, BIN_GREEN);
  addCell(batches, front, u0, u1, 0.06, height, BIN_CELL, near + 0.01);
  for (let i = 0; i < BAGS_PER_BIN; i++) {
    const roll = (k: number): number => randomFrom(seed, i * 5 + k);
    const u = u0 + 0.16 + roll(0) * (u1 - u0 - 0.32);
    const out = back + 0.16 + roll(1) * (near - back - 0.32);
    const size = 0.15 + roll(2) * 0.1;
    const middle = height + roll(4) * 0.12;
    const lean = roll(3) * 0.16 - 0.08;
    const color = BAGS[Math.floor(roll(3) * BAGS.length)]!;
    addTube(batches.paint, front.point(u, middle - size, out), front.point(u, middle, out), size * 0.5, color, 7, size);
    addTube(batches.paint, front.point(u, middle, out), front.point(u + lean, middle + size, out + lean), size, color, 7, size * 0.35);
  }
}

function addBay(batches: SiteBatches, front: Facade, bottom: number, depth: number, hasCarpets: boolean): void {
  const [u0, u1]: Span = [LEFT_BLOCK[1], RIGHT_BLOCK[0]];
  front.box(batches.concrete, u0, u1, bottom, 0.05, -depth, 0.35, SLAB);
  const inner = BAY_WALL.thickness - depth;
  front.box(batches.plaster, u0, u1, 0.05, BAY_WALL.height, -depth, inner, BEIGE);
  const rear = new Facade(front.ground(u0, -depth), front.ground(u1, -depth), front.baseY);
  rear.panel(batches.plaster, 0, rear.length, bottom, BAY_WALL.height, 0, BEIGE);
  front.box(batches.concrete, u0, u1, BAY_WALL.height, BAY_WALL.height + 0.08, -depth - 0.06, inner + 0.06, SLAB);
  rear.panel(batches.concrete, 0, rear.length, BAY_WALL.height, BAY_WALL.height + 0.08, 0.06, SLAB);
  addBeam(batches.paint, front.point(u0, RAIL.height, RAIL.out), front.point(u1, RAIL.height, RAIL.out), 0.05, 0.05, STEEL);
  for (const u of [u0 + 0.1, u1 - 0.1]) {
    addBeam(batches.paint, front.point(u, 0, RAIL.out), front.point(u, RAIL.height, RAIL.out), 0.06, 0.06, STEEL);
  }
  BINS.forEach((bin, i) => addBin(batches, front, bin, 4100 + i));
  if (!hasCarpets) return;
  const [left, right] = CARPETS;
  addCell(batches, front, left, right, RAIL.height - 1.05, RAIL.height + 0.03, CARPET_CELL, RAIL.out + 0.04);
  const back = new Facade(front.ground(left, RAIL.out - 0.04), front.ground(right, RAIL.out - 0.04), front.baseY);
  addCell(batches, back, 0, back.length, RAIL.height - 0.95, RAIL.height + 0.03, CARPET_CELL, 0);
}

export function addTrashStation(
  chunks: ChunkedBatches,
  { left, right, depth, roof, trim, hasNumber, hasCarpets }: TrashStation,
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  const look: Look = { depth, roof: new THREE.Color(roof), trim: new THREE.Color(trim) };
  const probe = new Facade(right, left, 0);
  const corners = probe.footprint(0, probe.length, -depth, 0);
  const heights = corners.map(({ x, z }) => getElevationAt(x, z));
  const floor = Math.max(...heights) + 0.06;
  const front = new Facade(right, left, floor);
  const bottom = Math.min(...heights) - 0.9 - floor;
  const batches = chunks.at(left.x, left.z);
  const house: Span = [RIGHT_BLOCK[1], front.length];
  addBlock(batches, front, LEFT_BLOCK, bottom, BEIGE, look);
  addBlock(batches, front, RIGHT_BLOCK, bottom, PALE, look);
  if (hasNumber) addCell(batches, front, RIGHT_BLOCK[0] + 0.35, RIGHT_BLOCK[0] + 1.1, 1.05, 1.5, NUMBER_CELLS.trashStation, 0.02);
  addHouse(batches, front, house, bottom, look, getElevationAt);
  addBay(batches, front, bottom, depth, hasCarpets);
  const { solids } = site;
  site.addShape(front.footprint(0, front.length, -depth, 0));
  solids.addRing(front.footprint(...LEFT_BLOCK, -depth, 0));
  solids.addRing(front.footprint(RIGHT_BLOCK[0], front.length, -depth, 0));
  solids.addRing(front.footprint(LEFT_BLOCK[1], RIGHT_BLOCK[0], -depth, BAY_WALL.thickness - depth));
  if (hasCarpets) solids.addWall(front.ground(CARPETS[0], RAIL.out), front.ground(CARPETS[1], RAIL.out), 0.05);
  for (const [u0, u1] of BINS) solids.addRing(front.footprint(u0, u1, BIN.back, BIN.front));
  solids.addPlatform(front.footprint(LEFT_BLOCK[1], RIGHT_BLOCK[0], -depth, 0.35), floor + 0.05);
}
