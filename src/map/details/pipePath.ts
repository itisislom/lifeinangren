import type { RoadData, ScenePoint } from "../../types";
import type { SiteIndex } from "../SiteIndex";
import type { Line } from "./layout";
import type { PipeKind, PipeRoute } from "./pipeRoutes";

export interface PipeStop extends ScenePoint {
  readonly height: number;
  readonly shiftX: number;
  readonly shiftZ: number;
}

export interface PipePath {
  readonly kind: PipeKind;
  readonly stops: readonly PipeStop[];
  readonly endHeights: readonly [first: number, last: number];
}

export const PIPE_HEIGHTS: Readonly<Record<PipeKind, number>> = { main: 2.5, yard: 2.85 };
export const PORTAL_HEIGHT = 5;

const STEP = 6;
const ROAD_MARGIN = 1.5;
const CROSSING_SINE = 0.5;
const JOIN_REACH = 3;
export const GROUND = -0.3;

function crossesRoad(point: ScenePoint, dirX: number, dirZ: number, roads: readonly RoadData[]): boolean {
  return roads.some(({ points, width }) =>
    points.some((a, i) => {
      const b = points[i + 1];
      if (!b) return false;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      const t = Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (length * length)));
      const distance = Math.hypot(a.x + dx * t - point.x, a.z + dz * t - point.z);
      const sine = Math.abs(dirX * dz - dirZ * dx) / length;
      return distance < width / 2 + ROAD_MARGIN && sine > CROSSING_SINE;
    }),
  );
}

function divide(line: Line): ScenePoint[] {
  const points: ScenePoint[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i]!;
    const [bx, bz] = line[i + 1]!;
    const count = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / STEP));
    for (let step = i === 0 ? 0 : 1; step <= count; step++) {
      points.push({ x: ax + ((bx - ax) * step) / count, z: az + ((bz - az) * step) / count });
    }
  }
  return points;
}

function unit(a: ScenePoint, b: ScenePoint): ScenePoint {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
}

function toStops({ kind, line }: PipeRoute, roads: readonly RoadData[]): PipeStop[] {
  const points = divide(line);
  const low = PIPE_HEIGHTS[kind];
  const directions = points.slice(1).map((point, i) => unit(points[i]!, point));
  const raised = points.map((point, i) =>
    [directions[i - 1], directions[i]].some((dir) => dir && crossesRoad(point, dir.x, dir.z, roads)),
  );
  return points.map((point, i) => {
    const before = directions[i - 1] ?? directions[i]!;
    const after = directions[i] ?? before;
    const middle = unit({ x: 0, z: 0 }, { x: before.x + after.x, z: before.z + after.z });
    const stretch = 1 / Math.max(0.6, middle.x * after.x + middle.z * after.z);
    const isHigh = raised[i] || raised[i - 1] || raised[i + 1];
    return {
      ...point,
      height: isHigh ? PORTAL_HEIGHT : low,
      shiftX: -middle.z * stretch,
      shiftZ: middle.x * stretch,
    };
  });
}

function endHeight(stop: PipeStop, own: readonly PipeStop[], all: ReadonlyArray<readonly PipeStop[]>): number {
  let best = GROUND;
  let reach = JOIN_REACH;
  for (const stops of all) {
    if (stops === own) continue;
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i]!;
      const b = stops[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((stop.x - a.x) * dx + (stop.z - a.z) * dz) / (dx * dx + dz * dz)));
      const distance = Math.hypot(a.x + dx * t - stop.x, a.z + dz * t - stop.z);
      if (distance >= reach) continue;
      reach = distance;
      best = Math.min(a.height, b.height);
    }
  }
  return best;
}

export function planPipes(routes: readonly PipeRoute[], site: SiteIndex): PipePath[] {
  const all = routes.map((route) => toStops(route, site.roads));
  return routes.map(({ kind }, i) => {
    const stops = all[i]!;
    return {
      kind,
      stops,
      endHeights: [endHeight(stops[0]!, stops, all), endHeight(stops.at(-1)!, stops, all)],
    };
  });
}
