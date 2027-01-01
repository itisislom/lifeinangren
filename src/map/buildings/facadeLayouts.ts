import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { Entrance } from "../entranceLanes";
import type { SiteBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import type { Block } from "./blocks";
import { type BuildingSpec, randomFrom } from "./buildingStyles";
import type { Facade } from "./Facade";
import { addCell, addClutter, addEntrance, addStrip, addWindow } from "./facadeParts";
import { DOOR_CELLS, LOGGIA_CELLS, SHOP_CELL, WINDOW_CELLS, ZIGZAG_CELL } from "./windowAtlas";

type ElevationFn = (x: number, z: number) => number;

export interface FacadeContext {
  readonly batches: SiteBatches;
  readonly spec: BuildingSpec;
  readonly block: Block;
  readonly getElevationAt: ElevationFn;
  readonly onEntrance?: (entrance: Entrance) => void;
  readonly solids: CollisionWorld;
  readonly roadGap: (point: ScenePoint) => number;
}

export const PLINTH_TOP = 0.65;
const SHADOW_GAP = new THREE.Color(0x24211f);
const SEAM = new THREE.Color(0x77736c);
const LIGHT_SEAM = new THREE.Color(0xd9c3b4);
const LOGGIA_WALL = new THREE.Color(0xc3cbc7);
export const CORNICE = new THREE.Color(0x5d4f47);

export const SECTION_WIDTH = 15.1;

interface StreetSection {
  readonly strips: readonly number[];
  readonly windows: ReadonlyArray<readonly [center: number, width: number]>;
  readonly door?: number;
}

const PLAIN_SECTION: StreetSection = { strips: [0.7, 6.9], windows: [[3.8, 1.4], [9.4, 1.9], [13, 1.9]] };
const REPAIR_SHOP = { house: "way/211480623", at: { x: -128, z: -90.3 }, door: 7 } as const;
const SAME_PLACE = 3;
const REPAIR_SECTION: StreetSection = {
  strips: [4.1, 9.9],
  windows: [[1.9, 1.4], [REPAIR_SHOP.door, 1.5], [12.6, 1.9]],
  door: REPAIR_SHOP.door,
};

export function pickCell(cells: readonly number[], seed: number, index: number): number {
  return cells[Math.floor(randomFrom(seed, index) * cells.length)]!;
}

export function repairShopPlace({ spec, block }: FacadeContext, facade: Facade): { readonly section: number; readonly u: number } | null {
  if (spec.id !== REPAIR_SHOP.house) return null;
  for (let section = 0; section < block.sections; section++) {
    const u = ((section + REPAIR_SHOP.door / SECTION_WIDTH) * facade.length) / block.sections;
    const { x, z } = facade.ground(u, 0);
    if (Math.hypot(x - REPAIR_SHOP.at.x, z - REPAIR_SHOP.at.z) < SAME_PLACE) return { section, u };
  }
  return null;
}

export function layoutStreet(context: FacadeContext, facade: Facade, salt: number): void {
  const { batches, spec, block } = context;
  const { style, height, seed } = spec;
  const floors = Math.round(height / 3);
  const storey = (height - PLINTH_TOP - 0.55) / floors;
  const section = facade.length / block.sections;
  const scale = section / SECTION_WIDTH;
  const repairSection = repairShopPlace(context, facade)?.section;
  for (let s = 0; s < block.sections; s++) {
    const { strips, windows, door } = s === repairSection ? REPAIR_SECTION : PLAIN_SECTION;
    const at = (u: number): number => (s + u / SECTION_WIDTH) * section;
    for (const u of strips) {
      addStrip(batches, facade, at(u), PLINTH_TOP, height - 0.6, storey, style.strip);
    }
    windows.forEach(([u, width], column) => {
      for (let floor = u === door ? 1 : 0; floor < floors; floor++) {
        const index = salt + s * 100 + column * 10 + floor;
        const sill = PLINTH_TOP + floor * storey + 0.75;
        const cell = pickCell(WINDOW_CELLS, seed, index);
        addWindow(batches, facade, at(u), sill, width * Math.min(scale, 1), 1.45, cell, style.trim);
        addClutter(batches, facade, at(u), sill, 0.05, seed, index);
      }
    });
    for (let u = 0.5; u < 15; u += 2.5) {
      facade.panel(batches.plaster, at(u), at(u + 1.9), height - 0.42, height - 0.28, 0.03, SHADOW_GAP);
    }
  }
  facade.box(batches.plaster, 0, facade.length, height - 0.12, height + 0.02, 0, 0.22, CORNICE);
}

function addCross(batches: SiteBatches, facade: Facade, u: number, y: number, color: THREE.Color): void {
  facade.box(batches.plaster, u - 0.11, u + 0.11, y - 0.95, y + 0.95, 0, 0.05, color);
  facade.box(batches.plaster, u - 1.35, u + 1.35, y - 0.1, y + 0.1, 0, 0.04, color);
}

function addWindowGrid(context: FacadeContext, facade: Facade, from: number, to: number, salt: number, hasDoor = false): void {
  const { batches, spec, block } = context;
  const floors = Math.round(spec.height / 3);
  const storey = (spec.height - PLINTH_TOP) / floors;
  const columns = Math.max(1, Math.round((to - from) / 3.6));
  const step = (to - from) / columns;
  const doorColumn = hasDoor ? Math.floor(columns / 2) : -1;
  const isWarm = spec.style.accent !== "none";
  const seam = isWarm ? LIGHT_SEAM : SEAM;
  for (let floor = 0; floor < floors; floor++) {
    const base = PLINTH_TOP + floor * storey;
    facade.panel(batches.concrete, from, to, base - 0.03, base + 0.03, 0.025, seam);
    for (let column = 0; column < columns; column++) {
      const u = from + (column + 0.5) * step;
      if (floor === 0 && column === doorColumn) {
        addEntrance(batches, facade, u, block.bottomY - facade.baseY, DOOR_CELLS.brown, context);
        context.onEntrance?.(facade.doorway(u));
      } else {
        const cell = pickCell(WINDOW_CELLS, spec.seed, salt + floor * 20 + column);
        addWindow(batches, facade, u, base + 0.8, column === 1 ? 1.9 : 1.5, 1.45, cell, LOGGIA_WALL);
      }
      if (isWarm && column > 0) facade.panel(batches.concrete, from + column * step - 0.03, from + column * step + 0.03, base, base + storey, 0.03, seam);
      if (!isWarm && column > 0 && floor > 0) addCross(batches, facade, from + column * step, base, spec.style.trim);
    }
  }
}

function addLoggias(context: FacadeContext, facade: Facade, from: number, to: number, salt: number): void {
  const { batches, spec } = context;
  const floors = Math.round(spec.height / 3);
  const storey = (spec.height - PLINTH_TOP) / floors;
  const out = 0.95;
  facade.box(batches.concrete, from, to, PLINTH_TOP, spec.height, 0, out, LOGGIA_WALL);
  context.solids.addRing(facade.footprint(from, to, 0, out));
  const columns = Math.max(1, Math.round((to - from) / 3));
  const step = (to - from) / columns;
  for (let floor = 0; floor < floors; floor++) {
    const base = PLINTH_TOP + floor * storey;
    facade.box(batches.concrete, from, to, base - 0.06, base + 0.06, out, out + 0.06, SEAM);
    for (let column = 0; column < columns; column++) {
      const u = from + column * step;
      const cell = pickCell(LOGGIA_CELLS, spec.seed, salt + floor * 20 + column);
      addCell(batches, facade, u + 0.06, u + step - 0.06, base + 1.1, base + storey - 0.2, cell, out + 0.02);
      if (spec.style.accent !== "none") addCell(batches, facade, u + 0.06, u + step - 0.06, base + 0.12, base + 1.02, ZIGZAG_CELL, out + 0.02);
    }
  }
}

export function layoutTower(context: FacadeContext, facade: Facade, hasEntrance: boolean, salt: number): void {
  const { batches, spec } = context;
  const { length } = facade;
  if (length < 20) {
    addWindowGrid(context, facade, 0.6, length - 0.6, salt);
  } else {
    addWindowGrid(context, facade, 0.5, length * 0.32, salt, hasEntrance);
    addLoggias(context, facade, length * 0.34, length * 0.66, salt + 300);
    addWindowGrid(context, facade, length * 0.68, length - 0.5, salt + 600, hasEntrance);
  }
  facade.box(batches.plaster, 0, length, spec.height + 0.1, spec.height + 0.75, 0, 0.12, spec.style.trim);
  for (let u = 0.8; u + 0.4 < length; u += 0.85) {
    facade.panel(batches.plaster, u, u + 0.42, spec.height - 0.28, spec.height - 0.08, 0.03, SHADOW_GAP);
  }
}

const BASEMENT_SILL = 0.7;
export const PLINTH_OUT = 0.05;

function addBasementWindows({ batches, spec, getElevationAt }: FacadeContext, facade: Facade, columns: number, storey: number, salt: number): void {
  const step = facade.length / columns;
  const plinth = facade.shifted(PLINTH_OUT);
  for (let column = 0; column < columns; column++) {
    const u = (column + 0.5) * step;
    const ground = Math.max(...[-1, 0, 1].map((side) => {
      const { x, z } = facade.ground(u + side, 0.4);
      return getElevationAt(x, z) - facade.baseY;
    }));
    for (let floor = 1; 1.15 - floor * storey > ground + BASEMENT_SILL; floor++) {
      const cell = pickCell([0, 1, 2], spec.seed, salt + 900 + floor * 40 + column);
      addWindow(batches, plinth, u, 1.15 - floor * storey, 1.9, 1.6, cell, spec.style.trim);
    }
  }
}

export function layoutPlain(context: FacadeContext, facade: Facade, salt: number, hasDoor = false): void {
  const { batches, spec, block } = context;
  if (facade.length < 4) return;
  const floors = Math.max(1, Math.round(spec.height / 3));
  const storey = (spec.height - 0.4) / floors;
  const columns = Math.floor(facade.length / 3);
  const step = facade.length / columns;
  if (floors > 1) addBasementWindows(context, facade, columns, storey, salt);
  for (let floor = 0; floor < floors; floor++) {
    for (let column = 0; column < columns; column++) {
      if (hasDoor && floor === 0 && column === Math.floor(columns / 2)) {
        const u = (column + 0.5) * step;
        addEntrance(batches, facade, u, block.bottomY - facade.baseY, DOOR_CELLS[spec.style.door], context);
        context.onEntrance?.(facade.doorway(u));
        continue;
      }
      const cell = floor === 0 && spec.height < 7 && randomFrom(spec.seed, salt + column) < 0.2
        ? SHOP_CELL
        : pickCell([0, 1, 2], spec.seed, salt + floor * 40 + column);
      const u = (column + 0.5) * step;
      addWindow(batches, facade, u, 0.4 + floor * storey + 0.75, 1.9, 1.6, cell, spec.style.trim);
    }
  }
}
