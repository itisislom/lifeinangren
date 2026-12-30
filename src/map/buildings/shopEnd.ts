import * as THREE from "three";
import { onFloor, ROOMS } from "../rooms/roomKinds";
import { addBeam } from "../shapes";
import type { Facade } from "./Facade";
import { type FacadeContext, PLINTH_TOP, pickCell } from "./facadeLayouts";
import { addCell, addWindow } from "./facadeParts";
import {
  BRICK_CELL,
  DOT_CELL,
  NUMBER_CELLS,
  ORNAMENT_CELL,
  SHOP_DOOR_CELL,
  SHOP_SIGN_UVS,
  WINDOW_CELLS,
  cellUvs,
} from "./windowAtlas";

const CLEAR = new THREE.Color(1, 1, 1);
const PLASTER = new THREE.Color(0xcdbd9f);
const STAINED = new THREE.Color(0xb9a98b);
const WHITEWASH = new THREE.Color(0xd9d4c7);
const PANEL = new THREE.Color(0xe4e2da);
const YELLOW = new THREE.Color(0xd9aa3a);
const STONE = new THREE.Color(0x7b6f75);
const STEP = new THREE.Color(0x8d5f51);
const IRON = new THREE.Color(0x26262a);
const SEAM = new THREE.Color(0x6e675c);

const CORNER = 1.5;
const ORNAMENT = 2.65;
const PILASTER = [5.3, 6.6] as const;
const BAY_END = 0.35;
const BAY_OUT = 1.1;
const PORCH_TOP = 0.75;
const PORCH_OUT = 2.95;
const PORCH_START = 2.95;
const STEP_HEIGHT = 0.15;
const STEP_LENGTH = 0.32;
const MAX_STEPS = 9;
const CANOPY = { bottom: 3.3, top: 4.08, out: 2.7 } as const;
const RAIL_HEIGHT = 0.95;

function addBrickBay(context: FacadeContext, facade: Facade, u0: number, u1: number, storey: number, salt: number): void {
  const { batches, spec, solids, block } = context;
  const { plaster, windows } = batches;
  const base = PLINTH_TOP + storey;
  const bottom = block.bottomY - facade.baseY;
  const floors = Math.round(spec.height / 3);
  const top = PLINTH_TOP + floors * storey;
  facade.box(plaster, u0, u1, bottom, base, 0, BAY_OUT, WHITEWASH);
  facade.box(plaster, u0, u1, base, top + 0.15, 0, BAY_OUT - 0.02, WHITEWASH);
  solids.addRing(facade.footprint(u0, u1, 0, BAY_OUT));
  const front = facade.shifted(BAY_OUT);
  const middle = (u0 + u1) / 2;
  for (let floor = 1; floor < floors; floor++) {
    const y0 = PLINTH_TOP + floor * storey;
    for (const [i, [a, b]] of ([[u0, middle], [middle, u1]] as const).entries()) {
      addCell(batches, facade, a, b, y0, y0 + storey, BRICK_CELL, BAY_OUT + 0.004);
      const cell = pickCell(WINDOW_CELLS, spec.seed, salt + floor * 4 + i);
      addWindow(batches, front, (a + b) / 2, y0 + 0.78, 1.3, 1.4, cell, PANEL);
    }
    facade.side(windows, u0 - 0.01, y0, y0 + storey, 0, BAY_OUT, -1, CLEAR, cellUvs(BRICK_CELL));
    facade.side(windows, u1 + 0.01, y0, y0 + storey, 0, BAY_OUT, 1, CLEAR, cellUvs(BRICK_CELL));
  }
}

function addCanopy({ batches }: FacadeContext, facade: Facade, u0: number, u1: number): void {
  const { plaster, windows } = batches;
  const { bottom, top, out } = CANOPY;
  facade.box(plaster, u0, u1, bottom, top, 0, out, PANEL);
  for (const y of [bottom - 0.04, top - 0.06]) facade.box(plaster, u0 - 0.05, u1 + 0.05, y, y + 0.1, 0, out + 0.05, YELLOW);
  for (let shift = 0.65; shift < out; shift += 0.65) {
    facade.side(plaster, u0 - 0.02, bottom + 0.1, top - 0.12, shift, shift + 0.03, -1, SEAM);
  }
  facade.panel(plaster, u0 + 0.85, u0 + 0.88, bottom + 0.1, top - 0.12, out + 0.02, SEAM);
  facade.panel(windows, u0 + 1.7, u1 - 0.35, bottom - 0.05, top + 0.02, out + 0.09, CLEAR, SHOP_SIGN_UVS);
}

function addPorch(context: FacadeContext, facade: Facade, u0: number, u1: number): void {
  const { batches, solids, getElevationAt, block } = context;
  const { concrete, paint } = batches;
  const bottom = block.bottomY - facade.baseY;
  facade.box(concrete, u0, u1, bottom, PORCH_TOP, BAY_OUT, PORCH_OUT, STONE);
  solids.addPlatform(facade.footprint(u0, u1, BAY_OUT, PORCH_OUT), facade.baseY + PORCH_TOP);
  let foot = u0;
  let level = PORCH_TOP;
  for (let step = 1; step <= MAX_STEPS; step++) {
    const top = PORCH_TOP - step * STEP_HEIGHT;
    const { x, z } = facade.ground(foot - STEP_LENGTH, 2);
    const ground = getElevationAt(x, z) - facade.baseY;
    if (top <= ground) break;
    facade.box(concrete, foot - STEP_LENGTH, foot, ground - 0.4, top, BAY_OUT, PORCH_OUT - 0.25, STEP);
    solids.addPlatform(facade.footprint(foot - STEP_LENGTH, foot, BAY_OUT, PORCH_OUT - 0.25), facade.baseY + top);
    foot -= STEP_LENGTH;
    level = top;
  }
  const front = PORCH_OUT - 0.08;
  const side = u1 - 0.08;
  const rails = [
    [[foot + 0.1, level, front - 0.25], [u0 + 0.1, PORCH_TOP, front - 0.25]],
    [[u0 + 0.1, PORCH_TOP, front], [(u0 + side) / 2, PORCH_TOP, front]],
    [[(u0 + side) / 2, PORCH_TOP, front], [side, PORCH_TOP, front]],
    [[side, PORCH_TOP, front], [side, PORCH_TOP, BAY_OUT + 0.1]],
  ] as const;
  for (const [[ua, ya, oa], [ub, yb, ob]] of rails) {
    for (const lift of [RAIL_HEIGHT, RAIL_HEIGHT * 0.5]) {
      addBeam(paint, facade.point(ua, ya + lift, oa), facade.point(ub, yb + lift, ob), 0.04, 0.04, IRON);
    }
    addBeam(paint, facade.point(ua, ya - 0.05, oa), facade.point(ua, ya + RAIL_HEIGHT, oa), 0.04, 0.04, IRON);
    solids.addWall(facade.ground(ua, oa), facade.ground(ub, ob), 0.03);
  }
}

export function layoutShopEnd(context: FacadeContext, facade: Facade, salt: number): void {
  const { batches, spec } = context;
  const { plaster } = batches;
  const { height, seed } = spec;
  const floors = Math.round(height / 3);
  const storey = (height - PLINTH_TOP - 0.55) / floors;
  const top = PLINTH_TOP + floors * storey;
  facade.box(plaster, 0, CORNER, PLINTH_TOP, top, 0, 0.05, PLASTER);
  addCell(batches, facade, 0.4, 1.1, 1.45, 2, NUMBER_CELLS.shopHouse, 0.06);
  for (let floor = 0; floor < floors; floor++) {
    const base = PLINTH_TOP + floor * storey;
    const half = storey / 2;
    for (const y of [base, base + half]) {
      addCell(batches, facade, CORNER, ORNAMENT, y, y + half, ORNAMENT_CELL, 0.03);
      for (const u of [ORNAMENT, (ORNAMENT + PILASTER[0]) / 2]) {
        addCell(batches, facade, u, u + (PILASTER[0] - ORNAMENT) / 2, y, y + half, DOT_CELL, 0.03);
      }
    }
    facade.panel(plaster, ORNAMENT, PILASTER[0], base - 0.03, base + 0.03, 0.055, SEAM);
    const cell = pickCell(WINDOW_CELLS, seed, salt + 40 + floor);
    addWindow(batches, facade.shifted(0.05), (ORNAMENT + PILASTER[0]) / 2, base + 0.85, 1.05, 1.2, cell, SEAM);
  }
  facade.box(plaster, PILASTER[0], PILASTER[1], PLINTH_TOP, top, 0, 0.14, STAINED);
  const end = facade.length - BAY_END;
  addBrickBay(context, facade, PILASTER[1], end, storey, salt);
  addCanopy(context, facade, PILASTER[1] - 0.25, end + 0.25);
  const porchStart = end - PORCH_START;
  addPorch(context, facade, porchStart, end);
  addCell(batches, facade, porchStart + 0.45, porchStart + 2.35, PORCH_TOP, PORCH_TOP + 2.3, SHOP_DOOR_CELL, BAY_OUT + 0.02, onFloor(ROOMS.shop, 0), [porchStart - 1, end]);
}
