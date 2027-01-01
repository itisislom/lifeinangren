import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { SiteBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import type { Facade } from "./Facade";
import { randomFrom } from "./buildingStyles";
import type { RoomKind } from "../rooms/roomKinds";
import { AIRCON_CELL, SLOT_CELL, cellUvs, roomBehind } from "./windowAtlas";

const CLEAR = new THREE.Color(1, 1, 1);
const STEP_COLOR = new THREE.Color(0x9d978c);
const CANOPY_COLOR = new THREE.Color(0xa39d92);
const GLASS_OUT = 0.03;
const TRIM_WIDTH = 0.13;
const TRIM_OUT = 0.08;
const STEP_HEIGHT = 0.17;
const STEP_DEPTH = 0.32;
const MAX_STEPS = 40;
const PLATFORM_DEPTH = 1.6;
const NARROW_PLATFORM = 1;
const KERB_ROOM = 0.3;

export function addCell(
  { windows }: SiteBatches,
  facade: Facade,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  cell: number,
  out = GLASS_OUT,
  room = roomBehind(cell),
  [roomFrom, roomTo]: readonly [number, number] = [u0, u1],
): void {
  if (room) facade.glass(windows, { from: u0, to: u1, bottom: y0, top: y1, roomFrom, roomTo }, out, room, cellUvs(cell));
  else facade.panel(windows, u0, u1, y0, y1, out, CLEAR, cellUvs(cell));
}

export function addWindow(
  batches: SiteBatches,
  facade: Facade,
  center: number,
  sill: number,
  width: number,
  height: number,
  cell: number,
  trim: THREE.Color,
  room?: RoomKind,
  span?: readonly [number, number],
): void {
  const { plaster } = batches;
  const u0 = center - width / 2;
  const u1 = center + width / 2;
  const top = sill + height;
  addCell(batches, facade, u0, u1, sill, top, cell, GLASS_OUT, room, span);
  facade.panel(plaster, u0 - TRIM_WIDTH, u0, sill, top + TRIM_WIDTH, TRIM_OUT, trim);
  facade.panel(plaster, u1, u1 + TRIM_WIDTH, sill, top + TRIM_WIDTH, TRIM_OUT, trim);
  facade.panel(plaster, u0, u1, top, top + TRIM_WIDTH, TRIM_OUT, trim);
  facade.side(plaster, u0, sill, top, 0, TRIM_OUT, 1, trim);
  facade.side(plaster, u1, sill, top, 0, TRIM_OUT, -1, trim);
  facade.side(plaster, u0 - TRIM_WIDTH, sill, top + TRIM_WIDTH, 0, TRIM_OUT, -1, trim);
  facade.side(plaster, u1 + TRIM_WIDTH, sill, top + TRIM_WIDTH, 0, TRIM_OUT, 1, trim);
  facade.shelf(plaster, u0, u1, top, 0, TRIM_OUT, -1, trim);
  facade.panel(plaster, u0 - 0.18, u1 + 0.18, sill - 0.09, sill, 0.17, trim);
  facade.shelf(plaster, u0 - 0.18, u1 + 0.18, sill, 0, 0.17, 1, trim);
  facade.shelf(plaster, u0 - 0.18, u1 + 0.18, sill - 0.09, 0, 0.17, -1, trim);
}

export function addStrip(
  batches: SiteBatches,
  facade: Facade,
  center: number,
  y0: number,
  y1: number,
  storey: number,
  color: THREE.Color,
): void {
  facade.box(batches.plaster, center - 0.45, center + 0.45, y0, y1, 0, 0.06, color);
  for (let y = y0 + storey * 0.62; y + 0.45 < y1; y += storey) {
    addCell(batches, facade, center - 0.3, center + 0.3, y, y + 0.4, SLOT_CELL, 0.075);
  }
}

export interface EntranceSite {
  readonly solids: CollisionWorld;
  readonly getElevationAt: (x: number, z: number) => number;
  readonly roadGap: (point: ScenePoint) => number;
}

export function addEntrance(
  batches: SiteBatches,
  facade: Facade,
  center: number,
  bottom: number,
  doorCell: number,
  { solids, getElevationAt, roadGap }: EntranceSite,
): void {
  const { concrete } = batches;
  const nearestRoad = Math.min(...[-1.4, 0, 1.4].map((side) => roadGap(facade.ground(center + side, 0))));
  const depth = Math.min(Math.max(nearestRoad - KERB_ROOM, NARROW_PLATFORM), PLATFORM_DEPTH);
  addCell(batches, facade, center - 0.8, center + 0.8, 0, 2.2, doorCell, 0.09);
  facade.box(concrete, center - 1.4, center + 1.4, 2.45, 2.6, 0, depth - 0.1, CANOPY_COLOR);
  facade.box(concrete, center - 1.4, center + 1.4, bottom, 0, 0, depth, STEP_COLOR);
  for (const u of [center - 1.32, center + 1.2]) {
    facade.box(concrete, u, u + 0.12, 0, 2.45, depth - 0.26, depth - 0.14, CANOPY_COLOR);
    solids.addPost(facade.ground(u + 0.06, depth - 0.2), 0.06);
  }
  solids.addPlatform(facade.footprint(center - 1.4, center + 1.4, 0, depth), facade.baseY);
  for (let step = 1; step <= MAX_STEPS; step++) {
    const back = depth + (step - 1) * STEP_DEPTH;
    const { x, z } = facade.ground(center, back + STEP_DEPTH);
    const ground = getElevationAt(x, z) - facade.baseY;
    const top = -step * STEP_HEIGHT;
    if (top <= ground) break;
    facade.box(concrete, center - 1.1, center + 1.1, ground - 0.4, top, back, back + STEP_DEPTH, STEP_COLOR);
    solids.addPlatform(facade.footprint(center - 1.1, center + 1.1, back, back + STEP_DEPTH), facade.baseY + top);
  }
}

const AIRCON_BODY = new THREE.Color(0xc9c7be);
const DISH_COLOR = new THREE.Color(0xc4c4be);
const DISH_SIDES = 9;

export function addAircon(batches: SiteBatches, facade: Facade, u: number, y: number, back: number): void {
  const front = back + 0.42;
  facade.box(batches.paint, u - 0.4, u + 0.4, y, y + 0.56, back + 0.1, front, AIRCON_BODY);
  addCell(batches, facade, u - 0.4, u + 0.4, y, y + 0.56, AIRCON_CELL, front + 0.01);
}

export function addDish(batches: SiteBatches, facade: Facade, u: number, y: number, back: number): void {
  const rim = Array.from({ length: DISH_SIDES }, (_, i) => {
    const angle = (i / DISH_SIDES) * Math.PI * 2;
    return facade.point(u + Math.cos(angle) * 0.42, y + Math.sin(angle) * 0.42, back + 0.42 + Math.sin(angle) * -0.12);
  });
  const hub = facade.point(u, y, back + 0.27);
  rim.forEach((point, i) => {
    const next = rim[(i + 1) % DISH_SIDES]!;
    batches.paint.polygon([hub, point, next], [[0, 0], [1, 0], [1, 1]], DISH_COLOR);
    batches.paint.polygon([hub, next, point], [[0, 0], [1, 1], [1, 0]], DISH_COLOR);
  });
  facade.box(batches.paint, u - 0.03, u + 0.03, y - 0.05, y + 0.02, back, back + 0.28, DISH_COLOR);
}

export function addClutter(
  batches: SiteBatches,
  facade: Facade,
  u: number,
  sill: number,
  back: number,
  seed: number,
  index: number,
): void {
  const roll = randomFrom(seed, index + 70000);
  if (roll < 0.13) addAircon(batches, facade, u, sill - 0.72, back);
  else if (roll < 0.19) addDish(batches, facade, u, sill - 0.35, back);
}
