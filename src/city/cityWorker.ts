import { HeightField } from "../map/heightField";
import { buildRegion } from "./buildFar";
import { buildTile } from "./buildTile";
import { regionPath, REGION_SIZE } from "./cityConfig";
import { CityGround } from "./CityGround";
import type { JobMessage, JobResult, StartMessage } from "./cityMessages";
import type { CityRegion } from "./cityTypes";
import { buffersOf } from "./geometryData";
import { boundsOfCell, cellKey } from "./tileKeys";
import { CHUNK_SIZE } from "../map/mapConfig";

const KEPT_REGIONS = 12;
const regions = new Map<string, Promise<CityRegion>>();
let ground: CityGround | null = null;
let base = "/";

function loadRegion(key: string): Promise<CityRegion> {
  const known = regions.get(key);
  regions.delete(key);
  const loading = known ?? fetch(`${base}${regionPath(key)}`).then((response) => {
    if (!response.ok) throw new Error(`Кусок города ${key} не загрузился (HTTP ${response.status})`);
    return response.json() as Promise<CityRegion>;
  });
  regions.set(key, loading);
  loading.catch(() => regions.delete(key));
  if (regions.size > KEPT_REGIONS) regions.delete(regions.keys().next().value!);
  return loading;
}

function answer(result: JobResult, buffers: ArrayBuffer[] = []): void {
  self.postMessage(result, { transfer: buffers });
}

async function run({ kind, key }: JobMessage): Promise<void> {
  if (!ground) throw new Error("Строитель города ещё не получил высоты земли");
  if (kind === "region") {
    const data = buildRegion(key, await loadRegion(key), ground.getElevationAt);
    const buffers = data.trees.flatMap(({ matrices, colors }) => [matrices.buffer as ArrayBuffer, colors.buffer as ArrayBuffer]);
    answer({ kind, key, data }, [...data.layers.flatMap(({ geometry }) => buffersOf(geometry)), ...buffers]);
    return;
  }
  const { minX, minZ } = boundsOfCell(key, CHUNK_SIZE);
  const regionKey = cellKey(minX + 1, minZ + 1, REGION_SIZE);
  const data = buildTile(key, regionKey, await loadRegion(regionKey), ground.getElevationAt);
  answer({ kind, key, data }, [...data.layers.flatMap(({ geometry }) => buffersOf(geometry)), data.solids.walls.buffer as ArrayBuffer]);
}

self.onmessage = ({ data }: MessageEvent<StartMessage | JobMessage>): void => {
  if (data.kind === "start") {
    base = data.base;
    ground = new CityGround(new HeightField(data.home), data.city);
    return;
  }
  run(data).catch((error: unknown) => {
    answer({ kind: "failed", job: data.kind, key: data.key, reason: error instanceof Error ? error.message : String(error) });
  });
};
