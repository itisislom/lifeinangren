import type { Bounds, HeightGrid } from "../types";
import { HeightField } from "../map/heightField";

const NEAR_HOME: Bounds = { minX: -900, maxX: 1000, minZ: -900, maxZ: 900 };
const BLEND = 200;
const NORMAL_STEP = 25;

export function isWithin({ minX, maxX, minZ, maxZ }: Bounds, x: number, z: number): boolean {
  return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
}

function smooth(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return clamped * clamped * (3 - 2 * clamped);
}

function joinHome(home: HeightField, city: HeightField): HeightGrid {
  const { cellSize } = home.grid;
  const { minX, maxX, minZ, maxZ } = NEAR_HOME;
  const cols = (maxX - minX) / cellSize + 1;
  const rows = (maxZ - minZ) / cellSize + 1;
  const { bounds } = home;
  const heights = Array.from({ length: cols * rows }, (_, i) => {
    const x = minX + (i % cols) * cellSize;
    const z = minZ + Math.floor(i / cols) * cellSize;
    const away = Math.hypot(Math.max(bounds.minX - x, 0, x - bounds.maxX), Math.max(bounds.minZ - z, 0, z - bounds.maxZ));
    const isBorder = x === minX || x === maxX || z === minZ || z === maxZ;
    if (away === 0) return home.getTerrainAt(x, z);
    const share = isBorder ? 1 : smooth(away / BLEND);
    return home.getTerrainAt(x, z) * (1 - share) + city.getTerrainAt(x, z) * share;
  });
  return { originX: minX, originZ: minZ, cellSize, cols, rows, heights };
}

export class CityGround {
  readonly city: HeightField;
  readonly near: HeightField;

  constructor(readonly home: HeightField, grid: HeightGrid) {
    this.city = new HeightField(grid);
    this.near = new HeightField(joinHome(home, this.city));
  }

  readonly getTerrainAt = (x: number, z: number): number =>
    isWithin(NEAR_HOME, x, z) ? this.near.getTerrainAt(x, z) : this.city.getTerrainAt(x, z);

  readonly getElevationAt = (x: number, z: number): number =>
    isWithin(this.home.bounds, x, z) ? this.home.getElevationAt(x, z) : this.getTerrainAt(x, z);

  isNearHome(x: number, z: number): boolean {
    return isWithin(NEAR_HOME, x, z);
  }

  normalAt(x: number, z: number): readonly [number, number, number] {
    const at = this.getTerrainAt;
    const dx = at(x - NORMAL_STEP, z) - at(x + NORMAL_STEP, z);
    const dz = at(x, z - NORMAL_STEP) - at(x, z + NORMAL_STEP);
    const length = Math.hypot(dx, NORMAL_STEP * 2, dz);
    return [dx / length, (NORMAL_STEP * 2) / length, dz / length];
  }
}
