import { mkdir, writeFile } from "node:fs/promises";
import { ELEVATION_CELL_SIZE, ELEVATION_SOURCE_STEP, TERRAIN_MARGIN } from "../src/map/mapConfig";
import { sceneToLonLat } from "../src/map/projection";
import type { HeightGrid } from "../src/types";
import { cachedText, fetchWithRetry, sleep } from "./cache";
import { boundsOf, districtPolygon } from "./districtArea";

const ELEVATION_URL = "https://api.open-meteo.com/v1/elevation";
const BATCH_SIZE = 100;
const BATCH_PAUSE_MS = 1500;
const SOURCE_PADDING = 2;

type Grid = Omit<HeightGrid, "heights"> & { heights: number[] };

function gridOver(cellSize: number, padding: number): Omit<Grid, "heights"> {
  const bounds = boundsOf(districtPolygon, TERRAIN_MARGIN);
  const first = (min: number): number => Math.floor(min / cellSize) - padding;
  const last = (max: number): number => Math.ceil(max / cellSize) + padding;
  return {
    originX: first(bounds.minX) * cellSize,
    originZ: first(bounds.minZ) * cellSize,
    cellSize,
    cols: last(bounds.maxX) - first(bounds.minX) + 1,
    rows: last(bounds.maxZ) - first(bounds.minZ) + 1,
  };
}

function parseElevations(text: string, expected: number): number[] {
  const { elevation } = JSON.parse(text) as { elevation?: unknown };
  if (
    !Array.isArray(elevation) ||
    elevation.length !== expected ||
    !elevation.every((v): v is number => typeof v === "number" && Number.isFinite(v))
  ) {
    throw new Error(`Open-Meteo вернул неверный ответ: ${text.slice(0, 200)}`);
  }
  return elevation;
}

async function downloadSource(): Promise<Grid> {
  const layout = gridOver(ELEVATION_SOURCE_STEP, SOURCE_PADDING);
  const points = Array.from({ length: layout.cols * layout.rows }, (_, i) =>
    sceneToLonLat({
      x: layout.originX + (i % layout.cols) * layout.cellSize,
      z: layout.originZ + Math.floor(i / layout.cols) * layout.cellSize,
    }),
  );
  const heights: number[] = [];
  for (let start = 0; start < points.length; start += BATCH_SIZE) {
    const batch = points.slice(start, start + BATCH_SIZE);
    const latitude = batch.map((p) => p[1].toFixed(6)).join(",");
    const longitude = batch.map((p) => p[0].toFixed(6)).join(",");
    const url = `${ELEVATION_URL}?latitude=${latitude}&longitude=${longitude}`;
    const text = await cachedText("elevation", url, async () => {
      if (start > 0) await sleep(BATCH_PAUSE_MS);
      const body = await fetchWithRetry(url, {}, 30_000);
      parseElevations(body, batch.length);
      return body;
    });
    heights.push(...parseElevations(text, batch.length));
  }
  return { ...layout, heights };
}

function at(grid: Grid, col: number, row: number): number {
  const c = Math.min(Math.max(col, 0), grid.cols - 1);
  const r = Math.min(Math.max(row, 0), grid.rows - 1);
  return grid.heights[r * grid.cols + c]!;
}

function cubic(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

function sampleBicubic(grid: Grid, x: number, z: number): number {
  const u = (x - grid.originX) / grid.cellSize;
  const v = (z - grid.originZ) / grid.cellSize;
  const col = Math.floor(u);
  const row = Math.floor(v);
  const alongRow = (r: number): number =>
    cubic(at(grid, col - 1, r), at(grid, col, r), at(grid, col + 1, r), at(grid, col + 2, r), u - col);
  return cubic(alongRow(row - 1), alongRow(row), alongRow(row + 1), alongRow(row + 2), v - row);
}

function mapCells(layout: Omit<Grid, "heights">, value: (col: number, row: number) => number): Grid {
  const heights = Array.from({ length: layout.cols * layout.rows }, (_, i) =>
    value(i % layout.cols, Math.floor(i / layout.cols)),
  );
  return { ...layout, heights };
}

function smooth(grid: Grid): Grid {
  const { heights: _, ...layout } = grid;
  const weights = [1, 2, 1];
  return mapCells(layout, (col, row) => {
    let sum = 0;
    weights.forEach((wr, r) =>
      weights.forEach((wc, c) => {
        sum += wr * wc * at(grid, col + c - 1, row + r - 1);
      }),
    );
    return sum / 16;
  });
}

function rangeOf(values: readonly number[]): string {
  return `${Math.min(...values).toFixed(1)}…${Math.max(...values).toFixed(1)} м`;
}

async function main(): Promise<void> {
  const source = await downloadSource();
  const layout = gridOver(ELEVATION_CELL_SIZE, 0);
  const absolute = smooth(
    mapCells(layout, (col, row) =>
      sampleBicubic(source, layout.originX + col * layout.cellSize, layout.originZ + row * layout.cellSize),
    ),
  );
  const center = at(absolute, -layout.originX / layout.cellSize, -layout.originZ / layout.cellSize);
  const grid: HeightGrid = {
    ...layout,
    heights: absolute.heights.map((h) => Math.round((h - center) * 100) / 100),
  };

  const json = JSON.stringify(grid);
  const outDir = new URL("../public/data/", import.meta.url);
  await mkdir(outDir, { recursive: true });
  await writeFile(new URL("elevation.json", outDir), json);

  console.log(`Исходные точки: ${source.heights.length}, над уровнем моря ${rangeOf(source.heights)}`);
  console.log(`Высота центра: ${center.toFixed(1)} м`);
  console.log(`Сетка: ${grid.cols} × ${grid.rows}, шаг ${grid.cellSize} м, относительно центра ${rangeOf(grid.heights)}`);
  console.log(`elevation.json: ${(Buffer.byteLength(json) / 1024).toFixed(1)} КБ`);
}

await main();
