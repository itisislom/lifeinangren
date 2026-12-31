import * as THREE from "three";
import type { SiteBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import { type RoomKind, onFloor, ROOMS } from "../rooms/roomKinds";
import { addBeam, addTube } from "../shapes";
import type { Facade } from "./Facade";
import { addCell, addWindow } from "./facadeParts";
import { randomFrom } from "./buildingStyles";
import type { WallKind } from "./landmarkPlans";
import {
  BANNER_UVS, CURTAINED_CELL, DOOR_CELLS, GLASS_CELL, MEDALLION_CELL, MURAL_UVS, RIBBON_CELLS, SCHOOL_DOOR_CELL, WHITE_DOOR_CELL,
} from "./windowAtlas";

export interface WallContext {
  readonly batches: SiteBatches;
  readonly facade: Facade;
  readonly height: number;
  readonly floors: number;
  readonly seed: number;
  readonly trim: THREE.Color;
  readonly solids: CollisionWorld;
  readonly getElevationAt: (x: number, z: number) => number;
  readonly isOpen: (u: number, out: number) => boolean;
}

const CLEAR = new THREE.Color(1, 1, 1);
const STEP = new THREE.Color(0xa6a196);
const AWNING = new THREE.Color(0x9fb2b8);
const CURB = new THREE.Color(0xdad7cd);
const POT = new THREE.Color(0xa65a3c);
const LEAF = new THREE.Color(0x44602f);
const PANEL = new THREE.Color(0xa9a69e);
const SEAM = new THREE.Color(0x716e67);
const IRON = new THREE.Color(0x5e7480);
const CLASS_CELLS = [0, 1, 3, 1] as const;
const COURT_STEPS = 3;
const STEP_RISE = 0.16;
const CLASS_STEP = 2.95;
const STAIR_TREADS = 18;
const ENTRANCE_ROOM = 9.5;
const TOILET_COLUMNS: ReadonlySet<number> = new Set([0, 1, 2]);

const PASSAGE_WINDOW = { sill: 2.2, height: 0.7 } as const;

interface GroundFloor {
  readonly blank?: ReadonlySet<number>;
  readonly room?: RoomKind;
  readonly isOneRoom?: boolean;
}

function addClasses(context: WallContext, { blank, room = ROOMS.classroom, isOneRoom = false }: GroundFloor = {}): void {
  const { batches, facade, height, floors, seed, trim, isOpen } = context;
  const storey = (height - 0.4) / floors;
  const columns = Math.floor((facade.length - 0.8) / CLASS_STEP);
  if (columns < 1) return;
  const step = facade.length / columns;
  for (let floor = 0; floor < floors; floor++) {
    for (let column = 0; column < columns; column++) {
      const u = (column + 0.5) * step;
      if ([-1.3, 1.3].some((side) => !isOpen(u + side, 0.4) || !isOpen(u + side, 0.05))) continue;
      if (floor === 0 && blank?.has(column)) continue;
      const cell = CLASS_CELLS[Math.floor(randomFrom(seed, floor * 50 + column) * CLASS_CELLS.length)]!;
      addWindow(batches, facade, u, floor * storey + 0.85, 2.3, 2.05, cell, trim, floor === 0 ? room : ROOMS.classroom, floor === 0 && isOneRoom ? [0, facade.length] : undefined);
    }
  }
}

function addPassage({ batches, facade, trim, isOpen }: WallContext): void {
  const columns = Math.floor((facade.length - 0.8) / CLASS_STEP);
  const step = facade.length / columns;
  for (let column = 0; column < columns; column++) {
    const u = (column + 0.5) * step;
    if ([-1.3, 1.3].some((side) => !isOpen(u + side, 0.4) || !isOpen(u + side, 0.05))) continue;
    addWindow(batches, facade, u, PASSAGE_WINDOW.sill, 2.3, PASSAGE_WINDOW.height, CURTAINED_CELL, trim);
  }
}

function addSteps({ batches, facade, solids, getElevationAt }: WallContext, center: number, width: number, deep: number): void {
  const { x, z } = facade.ground(center, deep + 0.6);
  const drop = facade.baseY - getElevationAt(x, z);
  const count = Math.max(1, Math.ceil(drop / 0.16));
  for (let i = 0; i < count; i++) {
    const front = deep + i * 0.32;
    facade.box(batches.concrete, center - width / 2, center + width / 2, -drop - 0.4, -i * 0.16, i === 0 ? 0 : front - 0.32, front, STEP);
    solids.addPlatform(facade.footprint(center - width / 2, center + width / 2, i === 0 ? 0 : front - 0.32, front), facade.baseY - i * 0.16);
  }
}

function addWideningSteps({ batches, facade, solids }: WallContext, center: number): void {
  for (let i = 0; i < COURT_STEPS; i++) {
    const half = 0.9 + i * 0.36;
    const out = 0.95 + i * 0.36;
    const top = (COURT_STEPS - i) * STEP_RISE;
    facade.box(batches.concrete, center - half, center + half, -1, top, 0, out, STEP);
    solids.addPlatform(facade.footprint(center - half, center + half, 0, out), facade.baseY + top);
  }
}

function addCourtFront(context: WallContext): void {
  const { batches, facade, isOpen, trim } = context;
  const columns = Math.floor((facade.length - 0.8) / CLASS_STEP);
  const step = facade.length / columns;
  const doors = new Set<number>();
  let run: number[] = [];
  for (let column = 0; column <= columns; column++) {
    const u = (column + 0.5) * step;
    if (column < columns && isOpen(u - 1.3, 1.5) && isOpen(u + 1.3, 1.5)) {
      run.push(column);
      continue;
    }
    if (run.length > 1) doors.add(run[Math.floor(run.length / 2)]!);
    run = [];
  }
  addClasses(context, { blank: doors });
  for (const column of doors) {
    const u = (column + 0.5) * step;
    const sill = COURT_STEPS * STEP_RISE;
    const lintel = sill + 2.25;
    addCell(batches, facade, u - 0.62, u + 0.62, sill, lintel, SCHOOL_DOOR_CELL, 0.09);
    for (const [a, b, y0, y1] of [[-0.76, -0.62, sill, lintel + 0.14], [0.62, 0.76, sill, lintel + 0.14], [-0.62, 0.62, lintel, lintel + 0.14]] as const) {
      facade.box(batches.plaster, u + a, u + b, y0, y1, 0, 0.14, trim);
    }
    facade.box(batches.concrete, u - 1, u + 1, lintel + 0.28, lintel + 0.38, 0, 0.9, CURB);
    addWideningSteps(context, u);
  }
}

function addShrub({ plants }: SiteBatches, facade: Facade, u: number, out: number, bottom: number, size: number): void {
  addTube(plants, facade.point(u, bottom, out), facade.point(u, bottom + size * 1.2, out), size * 0.7, LEAF, 7, size);
  addTube(plants, facade.point(u, bottom + size * 1.2, out), facade.point(u, bottom + size * 2.4, out), size, LEAF, 7, size * 0.1);
}

function addYardFront(context: WallContext): void {
  const { batches, facade, isOpen, getElevationAt } = context;
  addClasses(context, { blank: TOILET_COLUMNS });
  const last = facade.length;
  for (let u = 0.6; u < last; u += 3) {
    if (!isOpen(u + 1.5, 1)) continue;
    const at = (shift: number, y: number, out: number) => facade.point(Math.min(u + shift, last), y, out);
    batches.metal.polygon([at(0, 3.05, 1.1), at(3, 3.05, 1.1), at(3, 3.4, 0), at(0, 3.4, 0)], [[0, 0], [3, 0], [3, 1.2], [0, 1.2]], AWNING);
    batches.metal.polygon([at(0, 3.38, 0), at(3, 3.38, 0), at(3, 3.03, 1.1), at(0, 3.03, 1.1)], [[0, 0], [3, 0], [3, 1.2], [0, 1.2]], AWNING);
  }
  addCell(batches, facade, 4.6, 6.6, 0, 2.5, WHITE_DOOR_CELL, 0.12, onFloor(ROOMS.washroom, 0), [3.4, 5.4]);
  addSteps(context, 5.6, 3, 1.3);
  for (let u = 8.5; u + 3 < last - ENTRANCE_ROOM; u += 3) {
    if (!isOpen(u + 1.5, 3.4)) continue;
    const { x, z } = facade.ground(u + 1.5, 3);
    const ground = getElevationAt(x, z) - facade.baseY;
    facade.box(batches.plaster, u, u + 3, ground - 0.2, ground + 0.22, 3.1, 3.3, CURB);
    for (let bush = 0; bush < 3; bush++) {
      const size = 0.28 + randomFrom(context.seed, u * 7 + bush) * 0.3;
      addShrub(batches, facade, u + bush + 0.5, 1.9, ground - 0.1, size);
    }
  }
}

function addEntranceFront(context: WallContext): void {
  const { batches, facade, height } = context;
  const { windows, plaster, concrete, paint } = batches;
  const middle = facade.length / 2;
  const glass = (u0: number, u1: number, y0: number, y1: number, room: RoomKind): void =>
    addCell(batches, facade, u0, u1, y0, y1, GLASS_CELL, 0.06, onFloor(room, 0.25), [0, facade.length]);
  const bay = (facade.length - 1) / 4;
  for (let i = 0; i < 4; i++) {
    const u = 0.5 + i * bay;
    glass(u + 0.06, u + bay - 0.06, 4.3, height - 0.35, ROOMS.assembly);
    if (i === 1 || i === 2) addCell(batches, facade, u + 0.06, u + bay - 0.06, 0, 2.75, WHITE_DOOR_CELL, 0.06, onFloor(ROOMS.hall, 0), [0, facade.length]);
    else glass(u + 0.06, u + bay - 0.06, 0.25, 2.75, ROOMS.hall);
    facade.box(plaster, u - 0.08, u + 0.08, 0, height - 0.3, 0, 0.12, context.trim);
  }
  facade.box(plaster, facade.length - 0.58, facade.length - 0.42, 0, height - 0.3, 0, 0.12, context.trim);
  facade.box(concrete, 0.2, facade.length - 0.2, 2.85, 3.05, 0, 1.9, CURB);
  facade.panel(windows, middle - 4.6, middle + 4.6, 3.1, 4.25, 0.14, CLEAR, BANNER_UVS);
  for (const u of [0.5, facade.length - 0.5]) facade.box(paint, u - 0.07, u + 0.07, -0.6, 2.85, 1.7, 1.84, context.trim);
  for (const u of [0.5, facade.length - 0.5]) context.solids.addPost(facade.ground(u, 1.77), 0.07);
  addSteps(context, middle, facade.length - 0.6, 2.2);
  for (const u of [1, 2.2, facade.length - 2.2, facade.length - 1]) {
    facade.box(paint, u - 0.2, u + 0.2, 0, 0.36, 1.3, 1.7, POT);
    context.solids.addPost(facade.ground(u, 1.5), 0.25);
    addShrub(batches, facade, u, 1.5, 0.3, 0.3);
  }
}

function addMural({ batches, facade, height }: WallContext): void {
  const middle = facade.length / 2;
  facade.panel(batches.windows, middle - 4.4, middle + 4.4, 3.7, height - 0.3, 0.05, CLEAR, MURAL_UVS);
  const disc = (u: number, y: number, size: number): void =>
    addCell(batches, facade, u - size, u + size, y - size, y + size, MEDALLION_CELL, 0.05);
  disc(middle, 1.95, 0.72);
  for (const shift of [-4.2, -2.9, -1.6, 1.6, 2.9, 4.2]) disc(middle + shift, 1.95, 0.52);
}

function addPanels(context: WallContext): void {
  const { batches, facade, height } = context;
  const { concrete } = batches;
  facade.panel(concrete, 0, facade.length, 0, height, 0.06, PANEL);
  for (let y = 1.2; y < height; y += 1.2) facade.panel(concrete, 0, facade.length, y, y + 0.03, 0.07, SEAM);
  for (let u = 6; u < facade.length; u += 6) facade.panel(concrete, u, u + 0.03, 0, height, 0.07, SEAM);
  addSteelStair(context, facade.length - 3);
  addCell(batches, facade, 1.1, 2.34, 0, 2.25, SCHOOL_DOOR_CELL, 0.1);
}

function addSteelStair({ batches, facade, solids, getElevationAt }: WallContext, center: number): void {
  const { paint } = batches;
  const deck = 3.4;
  addCell(batches, facade, center - 0.6, center + 0.6, deck, deck + 2.1, DOOR_CELLS.blue, 0.1);
  facade.box(paint, center - 1, center + 1, deck - 0.1, deck, 0, 1.3, IRON);
  const start = center - 1;
  const end = center - 5;
  const foot = facade.ground(end, 0.7);
  const ground = getElevationAt(foot.x, foot.z) - facade.baseY;
  const at = (t: number, lift: number, out: number) =>
    facade.point(start + (end - start) * t, deck + (ground - deck) * t + lift, out);
  for (const out of [0.2, 1.2]) {
    addBeam(paint, at(0, -0.1, out), at(1, -0.1, out), 0.06, 0.2, IRON);
    addBeam(paint, at(0, 1, out), at(1, 1, out), 0.05, 0.05, IRON);
    for (let i = 0; i <= 4; i++) addBeam(paint, at(i / 4, 0, out), at(i / 4, 1, out), 0.04, 0.04, IRON, false);
  }
  const tread = (start - end) / STAIR_TREADS;
  for (let i = 1; i < STAIR_TREADS; i++) {
    const t = i / STAIR_TREADS;
    const u = start - tread * i;
    addBeam(paint, at(t, 0, 0.2), at(t, 0, 1.2), 0.26, 0.04, IRON);
    solids.addPlatform(facade.footprint(u - tread / 2, u + tread / 2, 0, 1.25), facade.baseY + deck + (ground - deck) * t + 0.02);
  }
  solids.addPlatform(facade.footprint(start - tread / 2, center + 1, 0, 1.3), facade.baseY + deck);
  addBeam(paint, facade.point(center - 1, deck + 1, 1.25), facade.point(center + 1, deck + 1, 1.25), 0.05, 0.05, IRON);
  addBeam(paint, facade.point(center + 0.95, deck + 1, 1.25), facade.point(center + 0.95, deck + 1, 0.06), 0.05, 0.05, IRON);
  addBeam(paint, facade.point(center + 0.95, deck, 0.1), facade.point(center + 0.95, deck + 1, 0.1), 0.05, 0.05, IRON);
  for (const u of [center - 0.95, center + 0.95]) {
    addBeam(paint, facade.point(u, ground - 0.3, 1.22), facade.point(u, deck + 1, 1.22), 0.08, 0.08, IRON);
    solids.addPost(facade.ground(u, 1.22), 0.05);
  }
  solids.addWall(facade.ground(end, 1.22), facade.ground(center + 1, 1.22), 0.02);
  solids.addWall(facade.ground(center + 1, 1.22), facade.ground(center + 1, 0), 0.02);
}

function addRibbons({ batches, facade, height, floors, seed, trim, isOpen }: WallContext): void {
  const storey = (height - 0.4) / floors;
  const bays = Math.floor((facade.length - 1) / 3.2);
  const step = (facade.length - 1) / bays;
  for (let floor = 0; floor < floors; floor++) {
    const base = floor * storey + 0.95;
    facade.box(batches.plaster, 0.4, facade.length - 0.4, base - 0.12, base, 0, 0.12, trim);
    for (let bay = 0; bay < bays; bay++) {
      const u = 0.5 + bay * step;
      if (!isOpen(u + step / 2, 0.4)) continue;
      const cell = RIBBON_CELLS[Math.floor(randomFrom(seed, floor * 40 + bay) * 4)]!;
      const [u0, u1] = [u + 0.05, u + step - 0.05];
      if (floor === 0) addCell(batches, facade, u0, u1, base, base + 1.8, cell, 0.05, ROOMS.gym, [0, facade.length]);
      else addCell(batches, facade, u0, u1, base, base + 1.8, cell, 0.05, ROOMS.classroom);
    }
  }
}

export function layoutLandmarkWall(kind: WallKind, context: WallContext): void {
  const { batches, facade } = context;
  if (kind === "classes") addClasses(context);
  else if (kind === "passage") addPassage(context);
  else if (kind === "gym") addClasses(context, { room: ROOMS.gymFromYard, isOneRoom: true });
  else if (kind === "canteen") addClasses(context, { room: ROOMS.canteen });
  else if (kind === "toilet") addClasses(context, { room: ROOMS.toilet });
  else if (kind === "court") addCourtFront(context);
  else if (kind === "yard") addYardFront(context);
  else if (kind === "entrance") addEntranceFront(context);
  else if (kind === "mural") addMural(context);
  else if (kind === "panels") addPanels(context);
  else if (kind === "ribbon") addRibbons(context);
  else if (kind === "booth") addCell(batches, facade, 0.25, facade.length - 0.25, 0.9, 2.3, GLASS_CELL, 0.04, ROOMS.store);
}
