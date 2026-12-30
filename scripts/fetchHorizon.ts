import { writeFile } from "node:fs/promises";
import { sceneToLonLat } from "../src/map/projection";
import { cachedText, fetchWithRetry, sleep } from "./cache";

const ELEVATION_URL = "https://api.open-meteo.com/v1/elevation";
const BATCH_SIZE = 100;
const BATCH_PAUSE_MS = 13000;
const DIRECTIONS = 120;
const LAYERS: ReadonlyArray<readonly number[]> = [
  [2500, 3500, 4500],
  [6000, 7500, 9000],
  [12000, 16000, 20000, 25000],
];

async function elevations(points: ReadonlyArray<readonly [number, number]>): Promise<number[]> {
  const result: number[] = [];
  for (let start = 0; start < points.length; start += BATCH_SIZE) {
    const batch = points.slice(start, start + BATCH_SIZE).map(([x, z]) => sceneToLonLat({ x, z }));
    const latitude = batch.map((p) => p[1].toFixed(5)).join(",");
    const longitude = batch.map((p) => p[0].toFixed(5)).join(",");
    const url = `${ELEVATION_URL}?latitude=${latitude}&longitude=${longitude}`;
    const text = await cachedText("horizon", url, async () => {
      await sleep(BATCH_PAUSE_MS);
      return fetchWithRetry(url, {}, 30_000);
    });
    const { elevation } = JSON.parse(text) as { elevation?: number[] };
    if (elevation?.length !== batch.length) throw new Error(`Open-Meteo вернул неверный ответ: ${text.slice(0, 200)}`);
    result.push(...elevation);
  }
  return result;
}

const directions = Array.from({ length: DIRECTIONS }, (_, i) => (i / DIRECTIONS) * Math.PI * 2);
const distances = LAYERS.flat();
const points = [
  [0, 0] as const,
  ...distances.flatMap((d) => directions.map((a) => [Math.sin(a) * d, -Math.cos(a) * d] as const)),
];
const [center, ...heights] = await elevations(points);
let offset = 0;
const layers = LAYERS.map((ring) => {
  const slopes = directions.map((_, i) =>
    Math.max(...ring.map((d, r) => (heights[(offset + r) * DIRECTIONS + i]! - center!) / d)),
  );
  offset += ring.length;
  return slopes.map((slope) => Math.round(slope * 10000) / 10000);
});
await writeFile(new URL("../public/data/horizon.json", import.meta.url), JSON.stringify({ layers }));
layers.forEach((slopes, i) =>
  console.log(`Слой ${i}: уклон ${Math.min(...slopes).toFixed(3)}…${Math.max(...slopes).toFixed(3)}`),
);
