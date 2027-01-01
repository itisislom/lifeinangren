import type { RoadData, ScenePoint } from "../../types";
import { distanceToLine } from "../roadGeometry";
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
  readonly joints: readonly [first: PipeJoint | null, last: PipeJoint | null];
}

export interface PipeJoint extends ScenePoint {
  readonly kind: PipeKind;
  readonly height: number;
  readonly dirX: number;
  readonly dirZ: number;
}

export const PIPE_HEIGHTS: Readonly<Record<PipeKind, number>> = { main: 2.5, yard: 2.85, heat: 1.75, gas: 2.35 };
export const PORTAL_HEIGHT = 5;

const STEP = 6;
const ROAD_MARGIN = 1.5;
const CROSSING_SINE = 0.5;
const JOIN_REACH = 3;
const PATH_MARGIN = 0.5;
const SLIDE_STEP = 0.25;
const LONGEST_SLIDE = 2.5;
const JOIN_SINE = 0.5;
const STRAIGHT = 0.999;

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

function besidePaths(points: readonly ScenePoint[], paths: readonly RoadData[]): ScenePoint[] {
  const isClear = (point: ScenePoint): boolean =>
    !paths.some((path) => distanceToLine(point, path.points) < path.width / 2 + PATH_MARGIN);
  return points.map((point, i) => {
    const before = points[i - 1];
    const after = points[i + 1];
    if (!before || !after || isClear(point)) return point;
    const run = unit(before, point);
    const next = unit(point, after);
    if (run.x * next.x + run.z * next.z < STRAIGHT) return point;
    for (let slide = SLIDE_STEP; slide <= LONGEST_SLIDE; slide += SLIDE_STEP) {
      for (const shift of [slide, -slide]) {
        const moved = { x: point.x + run.x * shift, z: point.z + run.z * shift };
        if (isClear(moved)) return moved;
      }
    }
    return point;
  });
}

function toStops({ kind, line }: PipeRoute, { roads, paths }: SiteIndex): PipeStop[] {
  const points = besidePaths(divide(line), paths);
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

interface PlannedPipe {
  readonly kind: PipeKind;
  readonly stops: readonly PipeStop[];
}

function findJoint(stop: PipeStop, next: PipeStop, own: PlannedPipe, all: readonly PlannedPipe[]): PipeJoint | null {
  const run = unit(next, stop);
  let best: PipeJoint | null = null;
  let reach = JOIN_REACH;
  for (const pipe of all) {
    if (pipe === own || (own.kind === "main" && pipe.kind === "yard") || (own.kind === "gas") !== (pipe.kind === "gas")) continue;
    for (let i = 0; i + 1 < pipe.stops.length; i++) {
      const a = pipe.stops[i]!;
      const b = pipe.stops[i + 1]!;
      const dir = unit(a, b);
      const sine = run.x * dir.z - run.z * dir.x;
      if (Math.abs(sine) < JOIN_SINE) continue;
      const travel = ((a.x - stop.x) * dir.z - (a.z - stop.z) * dir.x) / sine;
      const x = stop.x + run.x * travel;
      const z = stop.z + run.z * travel;
      const along = (x - a.x) * dir.x + (z - a.z) * dir.z;
      if (Math.abs(travel) >= reach || along < 0 || along > Math.hypot(b.x - a.x, b.z - a.z)) continue;
      reach = Math.abs(travel);
      best = { x, z, kind: pipe.kind, height: Math.min(a.height, b.height), dirX: dir.x, dirZ: dir.z };
    }
  }
  return best;
}

export function planPipes(routes: readonly PipeRoute[], site: SiteIndex): PipePath[] {
  const all = routes.map((route): PlannedPipe => ({ kind: route.kind, stops: toStops(route, site) }));
  return all.map((pipe) => {
    const { kind, stops } = pipe;
    const first = findJoint(stops[0]!, stops[1]!, pipe, all);
    const last = findJoint(stops.at(-1)!, stops.at(-2)!, pipe, all);
    const joined = stops.map((stop, i) => {
      const joint = i === 0 ? first : i === stops.length - 1 ? last : null;
      return joint ? { ...stop, x: joint.x, z: joint.z } : stop;
    });
    return { kind, stops: joined, joints: [first, last] };
  });
}
