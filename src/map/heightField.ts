import type { Bounds, HeightGrid } from "../types";
import { loadJson } from "./loadJson";
import type { Terrace } from "./terraces";

const ELEVATION_PATH = "data/elevation.json";

export function isHeightGrid(value: unknown): value is HeightGrid {
  if (typeof value !== "object" || value === null) return false;
  const grid = value as Partial<Record<keyof HeightGrid, unknown>>;
  const { originX, originZ, cellSize, cols, rows, heights } = grid;
  return (
    Number.isFinite(originX) &&
    Number.isFinite(originZ) &&
    typeof cellSize === "number" &&
    cellSize > 0 &&
    Number.isInteger(cols) &&
    Number.isInteger(rows) &&
    (cols as number) >= 2 &&
    (rows as number) >= 2 &&
    Array.isArray(heights) &&
    heights.length === (cols as number) * (rows as number) &&
    heights.every(Number.isFinite)
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export class HeightField {
  readonly bounds: Bounds;
  readonly terraces: Terrace[] = [];

  constructor(readonly grid: HeightGrid) {
    const { originX, originZ, cellSize, cols, rows } = grid;
    this.bounds = {
      minX: originX,
      maxX: originX + (cols - 1) * cellSize,
      minZ: originZ,
      maxZ: originZ + (rows - 1) * cellSize,
    };
  }

  readonly getElevationAt = (x: number, z: number): number => {
    let height = this.getTerrainAt(x, z);
    for (const terrace of this.terraces) height = Math.max(height, terrace.heightAt(x, z));
    return height;
  };

  readonly getTerrainAt = (x: number, z: number): number => {
    const { originX, originZ, cellSize, cols, rows, heights } = this.grid;
    const u = clamp((x - originX) / cellSize, 0, cols - 1);
    const v = clamp((z - originZ) / cellSize, 0, rows - 1);
    const col = Math.min(Math.floor(u), cols - 2);
    const row = Math.min(Math.floor(v), rows - 2);
    const fx = u - col;
    const fz = v - row;
    const index = row * cols + col;
    const northEast = heights[index + 1]!;
    const southWest = heights[index + cols]!;
    if (fx + fz <= 1) {
      const northWest = heights[index]!;
      return northWest + (northEast - northWest) * fx + (southWest - northWest) * fz;
    }
    const southEast = heights[index + cols + 1]!;
    return southEast + (southWest - southEast) * (1 - fx) + (northEast - southEast) * (1 - fz);
  };
}

export async function loadHeightField(): Promise<HeightField> {
  const data = await loadJson(ELEVATION_PATH);
  if (!isHeightGrid(data)) throw new Error(`Файл ${ELEVATION_PATH} имеет неверный формат`);
  return new HeightField(data);
}
