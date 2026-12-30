import * as THREE from "three";
import { ROOMS } from "../rooms/roomKinds";
import type { Facade } from "./Facade";
import { type FacadeContext, pickCell } from "./facadeLayouts";
import { addEntrance, addWindow } from "./facadeParts";
import { DOOR_CELLS } from "./windowAtlas";

const WINDOWS = [0, 1, 2] as const;
const STEP = 3.1;
const DOOR_EVERY = 5;
const DOOR_WALL = 24;
const LEFT_ENTRANCE: ReadonlySet<string> = new Set(["way/211480654"]);
const SILL = 0.95;
const PANELS = [0x7fa9b8, 0xd8b36a, 0x86ad8c, 0xc98d7a].map((hex) => new THREE.Color(hex));
const BAND = new THREE.Color(0xe2ddcf);

export function layoutKindergarten(context: FacadeContext, facade: Facade, salt: number): void {
  const { batches, spec, block } = context;
  const { height, seed, style } = spec;
  if (facade.length < 4) return;
  const floors = Math.max(1, Math.round(height / 3));
  const storey = (height - 0.2) / floors;
  const columns = Math.max(1, Math.floor(facade.length / STEP));
  const step = facade.length / columns;
  const hasDoors = facade.length > DOOR_WALL;
  for (let floor = 0; floor < floors; floor++) {
    const base = floor * storey;
    if (floor > 0) facade.box(batches.plaster, 0, facade.length, base - 0.1, base + 0.1, 0, 0.06, BAND);
    for (let column = 0; column < columns; column++) {
      const u = (column + 0.5) * step;
      if (hasDoors && floor === 0 && column % DOOR_EVERY === (LEFT_ENTRANCE.has(spec.id) ? 0 : 2)) {
        addEntrance(batches, facade, u, block.bottomY - facade.baseY, DOOR_CELLS.blue, context);
        context.onEntrance?.(facade.doorway(u));
        continue;
      }
      const cell = pickCell(WINDOWS, seed, salt + floor * 40 + column);
      addWindow(batches, facade, u, base + SILL, 2.1, 1.5, cell, style.trim, ROOMS.classroom);
      const panel = PANELS[(column + floor) % PANELS.length]!;
      facade.box(batches.plaster, u - 1.05, u + 1.05, base + 0.22, base + SILL - 0.14, 0, 0.04, panel);
    }
  }
  facade.box(batches.plaster, 0, facade.length, height - 0.16, height, 0, 0.12, BAND);
}
