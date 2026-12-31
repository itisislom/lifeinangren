import { writeFile } from "node:fs/promises";
import { sceneToLonLat } from "../src/map/projection";
import { CITY_BOUNDS, GROUND_MARGIN } from "../src/city/cityConfig";
import { cachedText, fetchWithRetry, sleep } from "./cache";

const ELEVATION_URL = "https://api.open-meteo.com/v1/elevation";
const STEP = 360;
const BATCH_SIZE = 100;
const BATCH_PAUSE_MS = 12500;

function parse(text: string, expected: number): number[] {
  const { elevation } = JSON.parse(text) as { elevation?: unknown };
  if (!Array.isArray(elevation) || elevation.length !== expected || !elevation.every((v) => Number.isFinite(v))) {
    throw new Error(`Open-Meteo вернул неверный ответ: ${text.slice(0, 200)}`);
  }
  return elevation as number[];
}

const originX = Math.floor((CITY_BOUNDS.minX - GROUND_MARGIN) / STEP) * STEP - STEP;
const originZ = Math.floor((CITY_BOUNDS.minZ - GROUND_MARGIN) / STEP) * STEP - STEP;
const cols = Math.ceil((CITY_BOUNDS.maxX + GROUND_MARGIN - originX) / STEP) + 2;
const rows = Math.ceil((CITY_BOUNDS.maxZ + GROUND_MARGIN - originZ) / STEP) + 2;
const points = Array.from({ length: cols * rows }, (_, i) =>
  sceneToLonLat({ x: originX + (i % cols) * STEP, z: originZ + Math.floor(i / cols) * STEP }),
);
const heights: number[] = [];
for (let start = 0; start < points.length; start += BATCH_SIZE) {
  const batch = points.slice(start, start + BATCH_SIZE);
  const url = `${ELEVATION_URL}?latitude=${batch.map((p) => p[1].toFixed(5)).join(",")}&longitude=${batch.map((p) => p[0].toFixed(5)).join(",")}`;
  const text = await cachedText("city-elevation", url, async () => {
    const body = await fetchWithRetry(url, {}, 30_000);
    parse(body, batch.length);
    await sleep(BATCH_PAUSE_MS);
    return body;
  });
  heights.push(...parse(text, batch.length));
}
await writeFile(new URL("./.cache/city-elevation-grid.json", import.meta.url), JSON.stringify({ originX, originZ, cellSize: STEP, cols, rows, heights }));
console.log(`Высоты города: ${cols} × ${rows}, ${Math.min(...heights)}…${Math.max(...heights)} м`);
