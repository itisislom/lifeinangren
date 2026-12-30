import * as THREE from "three";
import { onFloor, ROOMS } from "../rooms/roomKinds";
import { addBeam } from "../shapes";
import type { Facade } from "./Facade";
import { type FacadeContext, PLINTH_TOP, pickCell } from "./facadeLayouts";
import { addCell, addWindow } from "./facadeParts";
import { BLUE_SHOP_DOOR_CELL, SHOPFRONT_CELL, SLOT_CELL, WINDOW_CELLS } from "./windowAtlas";

const LIGHT_BLUE = new THREE.Color(0xa9d3e6);
const WHITE = new THREE.Color(0xe9ecea);
const SLATE = new THREE.Color(0xc3c7c6);
const TIMBER = new THREE.Color(0x7f9aa8);
const STEP = new THREE.Color(0xa49d92);
const FRONT = [0.7, 7.3] as const;
const PORCH = { top: 0.5, out: 2.3 } as const;
const CANOPY = { high: 3.75, low: 2.95, out: 3 } as const;
const STEP_HEIGHT = 0.16;
const STEP_DEPTH = 0.32;
const MAX_STEPS = 8;

function addSlateCanopy({ batches, solids, getElevationAt }: FacadeContext, facade: Facade): void {
  const { metal, paint } = batches;
  const { high, low, out } = CANOPY;
  const [u0, u1] = [FRONT[0] - 0.35, FRONT[1] + 0.35];
  const slope = Math.hypot(out, high - low);
  const upper = [facade.point(u0, low, out), facade.point(u1, low, out), facade.point(u1, high, 0.05), facade.point(u0, high, 0.05)];
  metal.polygon(upper, [[u0, 0], [u1, 0], [u1, slope], [u0, slope]], SLATE);
  const lower = [facade.point(u0, high - 0.05, 0.05), facade.point(u1, high - 0.05, 0.05), facade.point(u1, low - 0.05, out), facade.point(u0, low - 0.05, out)];
  metal.polygon(lower, [[u0, slope], [u1, slope], [u1, 0], [u0, 0]], SLATE);
  for (const u of [u0 + 0.3, u1 - 0.3]) {
    const foot = facade.ground(u, out - 0.3);
    const ground = getElevationAt(foot.x, foot.z) - facade.baseY;
    addBeam(paint, facade.point(u, ground - 0.4, out - 0.3), facade.point(u, low + 0.02, out - 0.3), 0.12, 0.12, TIMBER);
    addBeam(paint, facade.point(u, high - 0.14, 0.05), facade.point(u, low - 0.1, out - 0.05), 0.08, 0.1, TIMBER);
    solids.addPost(foot, 0.07);
  }
  addBeam(paint, facade.point(u0 + 0.1, low - 0.03, out - 0.3), facade.point(u1 - 0.1, low - 0.03, out - 0.3), 0.08, 0.12, TIMBER);
}

function addPorch({ batches, solids, getElevationAt, block }: FacadeContext, facade: Facade, middle: number): void {
  const { concrete } = batches;
  const [u0, u1] = [middle - 1.5, middle + 1.5];
  facade.box(concrete, u0, u1, block.bottomY - facade.baseY, PORCH.top, 0, PORCH.out - 1, STEP);
  solids.addPlatform(facade.footprint(u0, u1, 0, PORCH.out - 1), facade.baseY + PORCH.top);
  for (let step = 1; step <= MAX_STEPS; step++) {
    const back = PORCH.out - 1 + (step - 1) * STEP_DEPTH;
    const { x, z } = facade.ground(middle, back + STEP_DEPTH);
    const ground = getElevationAt(x, z) - facade.baseY;
    const top = PORCH.top - step * STEP_HEIGHT;
    if (top <= ground) break;
    facade.box(concrete, u0, u1, ground - 0.4, top, back, back + STEP_DEPTH, STEP);
    solids.addPlatform(facade.footprint(u0, u1, back, back + STEP_DEPTH), facade.baseY + top);
  }
}

export function layoutKioskEnd(context: FacadeContext, facade: Facade, salt: number): void {
  const { batches, spec, block } = context;
  const { style, height, seed } = spec;
  const floors = Math.round(height / 3);
  const storey = (height - PLINTH_TOP - 0.55) / floors;
  const middle = facade.length / 2;
  for (let floor = 1; floor < floors; floor++) {
    const sill = PLINTH_TOP + floor * storey + 0.75;
    addWindow(batches, facade, middle + 2, sill, 1.4, 1.45, pickCell(WINDOW_CELLS, seed, salt + floor), style.trim);
    addCell(batches, facade, middle - 2.3, middle - 1.7, sill + 0.5, sill + 0.95, SLOT_CELL, 0.03, ROOMS.bathroom);
  }
  const [u0, u1] = FRONT;
  const door = u0 + 2.1;
  const front = facade.shifted(0.12);
  facade.box(batches.paint, u0, u1, block.bottomY - facade.baseY - 0.1, CANOPY.high - 0.02, 0, 0.12, LIGHT_BLUE);
  addCell(batches, front, door - 0.7, door + 0.7, PORCH.top, PORCH.top + 2.2, BLUE_SHOP_DOOR_CELL, 0.03, onFloor(ROOMS.shop, 0), FRONT);
  addWindow(batches, front, door + 2.7, 1.15, 2.1, 1.45, SHOPFRONT_CELL, WHITE, onFloor(ROOMS.shop, 1.15 - PORCH.top), FRONT);
  addSlateCanopy(context, facade);
  addPorch(context, facade, door);
}
