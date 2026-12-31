import { ROOMS } from "../rooms/roomKinds";
import { randomFrom } from "./buildingStyles";
import type { Facade } from "./Facade";
import { CORNICE, type FacadeContext, PLINTH_TOP, pickCell } from "./facadeLayouts";
import { addCell, addClutter, addEntrance, addWindow } from "./facadeParts";
import { layoutBayEnd } from "./bayEnd";
import { layoutKioskEnd } from "./kioskEnd";
import { layoutShopEnd } from "./shopEnd";
import {
  BRICK_CELL,
  DIAMOND_CELL,
  DOOR_CELLS,
  DOT_CELL,
  RIBBON_CELLS,
  SLOT_CELL,
  WINDOW_CELLS,
  cellUvs,
  BLUE_MOSAIC_CELL, STAR_CELL,
} from "./windowAtlas";

const SECTION = 15.1;
const STAIR: readonly [number, number] = [5.85, 9.25];
const BAYS: ReadonlyArray<readonly [number, number]> = [
  [0.4, 5.6],
  [9.5, 14.7],
];
const BAY_OUT = 0.95;
const SPANDREL = 1.02;
const SLAB = 0.24;

function addSpandrel(context: FacadeContext, facade: Facade, u0: number, u1: number, base: number): void {
  const { batches, spec } = context;
  const { accent, accentColor } = spec.style;
  const y0 = base + 0.14;
  const y1 = base + SPANDREL - 0.1;
  if (accent === "none") return;
  const count = accent === "panels" ? 3 : Math.max(1, Math.round((u1 - u0) / 0.8));
  const step = (u1 - u0) / count;
  for (let i = 0; i < count; i++) {
    const a = u0 + i * step;
    if (accent === "panels") {
      facade.box(batches.plaster, a + 0.14, a + step - 0.14, y0, y1, BAY_OUT, BAY_OUT + 0.04, accentColor);
    } else {
      addCell(batches, facade, a, a + step, y0, y1, accent === "dots" ? DOT_CELL : DIAMOND_CELL, BAY_OUT + 0.02);
    }
  }
}

function addBayStorey(
  context: FacadeContext,
  facade: Facade,
  u0: number,
  u1: number,
  base: number,
  storey: number,
  index: number,
): void {
  const { batches, spec } = context;
  const { style, seed } = spec;
  const top = base + storey - SLAB;
  const middle = (u0 + u1) / 2;
  facade.box(batches.plaster, u0 - 0.03, u1 + 0.03, top, base + storey, BAY_OUT - 0.2, BAY_OUT + 0.05, style.trim);
  if (randomFrom(seed, index + 40000) < style.brick) {
    for (const [a, b] of [[u0, middle], [middle, u1]] as const) {
      addCell(batches, facade, a, b, base, top, BRICK_CELL, BAY_OUT + 0.02);
    }
    for (const [i, u] of [(u0 + middle) / 2, (middle + u1) / 2].entries()) {
      const cell = pickCell(WINDOW_CELLS, seed, index * 3 + i);
      addWindow(batches, facade.shifted(BAY_OUT), u, base + SPANDREL, 1.2, 1.25, cell, style.trim);
    }
    return;
  }
  addSpandrel(context, facade, u0, u1, base);
  const y0 = base + SPANDREL;
  const cell = pickCell(RIBBON_CELLS, seed, index);
  addCell(batches, facade, u0 + 0.06, middle, y0, top, cell, BAY_OUT + 0.02, ROOMS.loggia, [u0, u1]);
  addCell(batches, facade, middle, u1 - 0.06, y0, top, cell, BAY_OUT + 0.02, ROOMS.loggia, [u0, u1]);
  facade.sideGlass(batches.windows, u1 + 0.02, y0, top, 0.1, BAY_OUT, 1, ROOMS.loggiaSide, cellUvs(cell));
  facade.sideGlass(batches.windows, u0 - 0.02, y0, top, 0.1, BAY_OUT, -1, ROOMS.loggiaSide, cellUvs(cell));
  addClutter(batches, facade, u0 + (u1 - u0) * (0.2 + 0.6 * randomFrom(seed, index + 9)), y0, BAY_OUT + 0.04, seed, index);
}

export function layoutYard(context: FacadeContext, facade: Facade, salt: number): void {
  const { batches, spec, block, solids } = context;
  const { style, height } = spec;
  const floors = Math.round(height / 3);
  const storey = (height - PLINTH_TOP - 0.4) / floors;
  const section = facade.length / block.sections;
  const bottom = block.bottomY - facade.baseY;
  const top = PLINTH_TOP + floors * storey;
  for (let s = 0; s < block.sections; s++) {
    const at = (u: number): number => (s + u / SECTION) * section;
    const middle = at((STAIR[0] + STAIR[1]) / 2);
    facade.box(batches.plaster, at(STAIR[0]), at(STAIR[1]), 2.7, height - 0.15, 0, 0.07, style.stair);
    for (let floor = 1; floor <= floors; floor++) {
      const y = PLINTH_TOP + (floor - 0.32) * storey;
      if (y < 2.8 || y + 0.5 > height - 0.2) continue;
      for (const u of [middle - 0.95, middle + 0.1]) addCell(batches, facade, u, u + 0.85, y, y + 0.42, SLOT_CELL, 0.09, ROOMS.stairs, [middle - 1.7, middle + 1.7]);
    }
    addEntrance(batches, facade, middle, bottom, DOOR_CELLS[style.door], context);
    context.onEntrance?.(facade.doorway(middle));
    BAYS.forEach(([a, b], bay) => {
      const u0 = at(a);
      const u1 = at(b);
      facade.box(batches.plaster, u0, u1, PLINTH_TOP, top - 0.04, 0, BAY_OUT, style.yard);
      facade.box(batches.plaster, u0 - 0.03, u1 + 0.03, bottom, PLINTH_TOP, 0, BAY_OUT + 0.05, style.plinth);
      solids.addRing(facade.footprint(u0, u1, 0, BAY_OUT));
      for (let floor = 0; floor < floors; floor++) {
        addBayStorey(context, facade, u0, u1, PLINTH_TOP + floor * storey, storey, salt + s * 100 + bay * 20 + floor);
      }
    });
  }
  facade.box(batches.plaster, 0, facade.length, height - 0.12, height + 0.02, 0, 0.22, CORNICE);
}

export function layoutEnd(context: FacadeContext, facade: Facade, salt: number): void {
  const { batches, spec } = context;
  const { style, height, seed } = spec;
  const roll = randomFrom(seed, salt);
  const middle = facade.length / 2;
  const floors = Math.round(height / 3);
  const storey = (height - PLINTH_TOP - 0.55) / floors;
  const isNorthEnd = facade.ground(0, 1).z < facade.ground(0, 0).z;
  if (style.northEnd === "shop" && isNorthEnd) {
    layoutShopEnd(context, facade, salt);
  } else if (style.northEnd === "kiosk" && isNorthEnd) {
    layoutKioskEnd(context, facade, salt);
  } else if (style.northEnd === "bay" && isNorthEnd) {
    layoutBayEnd(context, facade, salt);
  } else if ((style.northEnd === "stars" || style.northEnd === "mosaic") && isNorthEnd) {
    const cell = style.northEnd === "stars" ? STAR_CELL : BLUE_MOSAIC_CELL;
    const columns = Math.round(facade.length / 3);
    const step = facade.length / columns;
    const gap = style.northEnd === "stars" ? 0.12 : 0;
    for (let floor = 0; floor < floors; floor++) {
      for (let column = 0; column < columns; column++) {
        const y = PLINTH_TOP + floor * storey;
        addCell(batches, facade, column * step + gap, (column + 1) * step - gap, y + gap, y + storey - gap, cell, 0.03);
      }
    }
  } else if (style.accent !== "none" && style.accent !== "panels") {
    const cell = style.accent === "dots" ? DOT_CELL : DIAMOND_CELL;
    for (let floor = 0; floor < floors * 2; floor++) {
      const y = PLINTH_TOP + floor * storey * 0.5 + 0.1;
      addCell(batches, facade, middle - 0.75, middle + 0.75, y, y + storey * 0.5 - 0.1, cell, 0.03);
    }
  } else if (roll < 0.55) {
    for (let floor = 0; floor < floors; floor++) {
      const sill = PLINTH_TOP + floor * storey + 0.75;
      addWindow(batches, facade, middle + 2, sill, 1.4, 1.45, pickCell(WINDOW_CELLS, seed, salt + floor), style.trim);
      addCell(batches, facade, middle - 2.3, middle - 1.7, sill + 0.5, sill + 0.95, SLOT_CELL, 0.03, ROOMS.bathroom);
    }
  }
}
