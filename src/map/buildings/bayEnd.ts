import * as THREE from "three";
import type { Facade } from "./Facade";
import { type FacadeContext, PLINTH_TOP, pickCell } from "./facadeLayouts";
import { addAircon, addWindow } from "./facadeParts";
import { WINDOW_CELLS } from "./windowAtlas";

const SLAB = new THREE.Color(0xa7a49b);
const BAY = { width: 3.6, out: 0.95 } as const;
const BAY_WINDOW = { width: 1.3, height: 1.1 } as const;
const WALL_WINDOW = { center: 0.71, width: 1.7, height: 1.45 } as const;
const AIRCON = { beside: 1.15, below: 0.72 } as const;
const SEAM = 0.07;

export function layoutBayEnd(context: FacadeContext, facade: Facade, salt: number): void {
  const { batches, spec, block, solids } = context;
  const { style, height, seed } = spec;
  const { plaster, concrete } = batches;
  const floors = Math.round(height / 3);
  const storey = (height - PLINTH_TOP - 0.55) / floors;
  const { width, out } = BAY;
  facade.box(plaster, 0, width, PLINTH_TOP, height, 0, out, style.wall);
  facade.box(plaster, -0.03, width + 0.03, block.bottomY - facade.baseY, PLINTH_TOP, 0, out + 0.05, style.plinth);
  facade.box(concrete, -0.05, width + 0.05, height, height + 0.12, 0, out + 0.07, SLAB);
  solids.addRing(facade.footprint(0, width, 0, out));
  const front = facade.shifted(out);
  const center = facade.length * WALL_WINDOW.center;
  for (let floor = 0; floor < floors; floor++) {
    const base = PLINTH_TOP + floor * storey;
    const sill = base + 0.75;
    if (floor > 0) facade.box(concrete, -0.02, width + 0.02, base - SEAM, base + SEAM, 0, out + 0.03, SLAB);
    addWindow(batches, front, width / 2, sill + 0.2, BAY_WINDOW.width, BAY_WINDOW.height, pickCell(WINDOW_CELLS, seed, salt + floor), style.trim);
    addWindow(batches, facade, center, sill, WALL_WINDOW.width, WALL_WINDOW.height, pickCell(WINDOW_CELLS, seed, salt + 10 + floor), style.trim);
    if (floor === floors - 1) addAircon(batches, facade, center - AIRCON.beside, sill - AIRCON.below, 0);
  }
}
