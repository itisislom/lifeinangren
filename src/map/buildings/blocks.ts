import type { BuildingData, ScenePoint } from "../../types";
import type { BuildingSpec } from "./buildingStyles";
import { yardDirection } from "./yardSides";

type ElevationFn = (x: number, z: number) => number;
export type EdgeKind = "main" | "end" | "joint";

export const SECTION_LENGTH = 15.1;
const SECTIONS_PER_BLOCK = 3;
const FOUNDATION_DEPTH = 0.5;
const FLOOR_ABOVE_GROUND = 0.03;
const PROBE_STEP = 5;
const DOOR_WALL_SHARE = 0.55;
const UPHILL_WALL_SHARE = 0.35;
const EASY_RISE = 1;
const DOORSTEP = 0.34;
const DEEPEST_FLOOR = 0.95;
const STEEP_BLOCK = 1.4;
const DOOR_OUT = 2;

export interface Block {
  readonly ring: readonly ScenePoint[];
  readonly holes: ReadonlyArray<readonly ScenePoint[]>;
  readonly edges: readonly EdgeKind[] | null;
  readonly sections: number;
  readonly entranceEdge: number;
  readonly floorY: number;
  readonly bottomY: number;
}

function signedArea(ring: readonly ScenePoint[]): number {
  return ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    return sum + a.x * b.z - b.x * a.z;
  }, 0);
}

function oriented(ring: readonly ScenePoint[], sign: 1 | -1): readonly ScenePoint[] {
  return Math.sign(signedArea(ring)) === sign ? ring : [...ring].reverse();
}

function mix(a: ScenePoint, b: ScenePoint, t: number): ScenePoint {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

function groundRange(ring: readonly ScenePoint[], getElevationAt: ElevationFn): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / PROBE_STEP);
    for (let step = 0; step < steps; step++) {
      const { x, z } = mix(a, b, step / steps);
      const height = getElevationAt(x, z);
      min = Math.min(min, height);
      max = Math.max(max, height);
    }
  });
  return [min, max];
}

function levels(ring: readonly ScenePoint[], getElevationAt: ElevationFn): Pick<Block, "floorY" | "bottomY"> {
  const [min, max] = groundRange(ring, getElevationAt);
  return { floorY: max + FLOOR_ABOVE_GROUND, bottomY: min - FOUNDATION_DEPTH };
}

function groundAtDoors(ring: readonly ScenePoint[], edge: number, shares: readonly number[], getElevationAt: ElevationFn): number {
  const [a, b] = [ring[edge]!, ring[(edge + 1) % ring.length]!];
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const [outX, outZ] = [((b.z - a.z) / length) * DOOR_OUT, ((a.x - b.x) / length) * DOOR_OUT];
  return Math.min(...shares.map((share) => {
    const { x, z } = mix(a, b, share);
    return getElevationAt(x + outX, z + outZ);
  }));
}

function settledLevels(ring: readonly ScenePoint[], edge: number, sections: number, getElevationAt: ElevationFn): Pick<Block, "floorY" | "bottomY"> {
  const { floorY, bottomY } = levels(ring, getElevationAt);
  if (edge < 0) return { floorY, bottomY };
  const shares = Array.from({ length: sections }, (_, i) => (i + 0.5) / sections);
  const wanted = groundAtDoors(ring, edge, shares, getElevationAt) + DOORSTEP;
  return { floorY: Math.max(Math.min(floorY, wanted), floorY - DEEPEST_FLOOR), bottomY };
}

function easiestEdge(ring: readonly ScenePoint[], wanted: number, getElevationAt: ElevationFn): number {
  const { floorY } = levels(ring, getElevationAt);
  const riseAt = (edge: number): number => floorY - groundAtDoors(ring, edge, [0.5], getElevationAt);
  if (wanted < 0 || riseAt(wanted) <= EASY_RISE) return wanted;
  const lengths = ring.map((a, i) => Math.hypot(ring[(i + 1) % ring.length]!.x - a.x, ring[(i + 1) % ring.length]!.z - a.z));
  const shortest = Math.max(...lengths) * UPHILL_WALL_SHARE;
  return lengths.reduce((best, length, edge) => (length >= shortest && riseAt(edge) < riseAt(best) ? edge : best), wanted);
}

function doorEdge(ring: readonly ScenePoint[], cost: (point: ScenePoint) => number): number {
  const lengths = ring.map((a, i) => Math.hypot(ring[(i + 1) % ring.length]!.x - a.x, ring[(i + 1) % ring.length]!.z - a.z));
  const longest = Math.max(...lengths);
  let best = -1;
  let bestCost = Infinity;
  ring.forEach((a, i) => {
    if (lengths[i]! < longest * DOOR_WALL_SHARE) return;
    const value = cost(mix(a, ring[(i + 1) % ring.length]!, 0.5));
    if (best >= 0 && value >= bestCost) return;
    best = i;
    bestCost = value;
  });
  return best;
}

function steepest(a: ScenePoint, b: ScenePoint, c: ScenePoint, d: ScenePoint, count: number, getElevationAt: ElevationFn): number {
  return Math.max(...Array.from({ length: count }, (_, i) => {
    const [from, to] = [i / count, (i + 1) / count];
    const [min, max] = groundRange([mix(a, b, from), mix(a, b, to), mix(d, c, to), mix(d, c, from)], getElevationAt);
    return max - min;
  }));
}

export function toBlocks(
  { polygons, houseNumber, look }: BuildingData,
  { style }: BuildingSpec,
  getElevationAt: ElevationFn,
  streetSideCost: (point: ScenePoint) => number,
): Block[] {
  const yard = yardDirection(houseNumber);
  return polygons.flatMap((polygon) => {
    const ring = oriented(polygon.outer, 1);
    const holes = polygon.holes.map((hole) => oriented(hole, -1));
    if (ring.length !== 4 || (style.facade !== "sections" && style.facade !== "tower")) {
      const edge = look ? (look.entranceEdge ?? easiestEdge(ring, doorEdge(ring, streetSideCost), getElevationAt)) : -1;
      return [{ ring, holes, edges: null, sections: 1, entranceEdge: edge, ...settledLevels(ring, edge, 1, getElevationAt) }];
    }
    const sideOf = (i: number): number =>
      Math.hypot(ring[(i + 1) % 4]!.x - ring[i]!.x, ring[(i + 1) % 4]!.z - ring[i]!.z);
    const start = sideOf(0) >= sideOf(1) ? 0 : 1;
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => ring[(start + i) % 4]!) as [
      ScenePoint, ScenePoint, ScenePoint, ScenePoint,
    ];
    const total = Math.max(1, Math.round(sideOf(start) / SECTION_LENGTH));
    const plain = style.facade === "sections" ? Math.ceil(total / SECTIONS_PER_BLOCK) : 1;
    const isSteep = look !== undefined && style.facade === "sections" && steepest(a, b, c, d, plain, getElevationAt) > STEEP_BLOCK;
    const count = isSteep ? total : plain;
    const [front, back] = [mix(a, b, 0.5), mix(c, d, 0.5)];
    const isFrontEntrance = yard
      ? (front.x - back.x) * yard.x + (front.z - back.z) * yard.z > 0
      : streetSideCost(front) <= streetSideCost(back);
    const entranceEdge = look?.entranceEdge ?? (isFrontEntrance ? 0 : 2);
    return Array.from({ length: count }, (_, i): Block => {
      const from = Math.round((total * i) / count);
      const to = Math.round((total * (i + 1)) / count);
      const t0 = from / total;
      const t1 = to / total;
      const part = [mix(a, b, t0), mix(a, b, t1), mix(d, c, t1), mix(d, c, t0)];
      return {
        ring: part,
        holes: [],
        edges: ["main", i === count - 1 ? "end" : "joint", "main", i === 0 ? "end" : "joint"],
        sections: to - from,
        entranceEdge,
        ...(look ? settledLevels(part, entranceEdge, to - from, getElevationAt) : levels(part, getElevationAt)),
      };
    });
  });
}
