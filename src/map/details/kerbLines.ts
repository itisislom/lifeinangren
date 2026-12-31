import type { RoadData, ScenePoint } from "../../types";
import type { RoadCorner } from "../roadCorners";
import type { SiteIndex } from "../SiteIndex";
import { isInsideRing } from "../ringGeometry";
import { distanceToLine } from "../roadGeometry";
import { offsetLine } from "./offsetLine";

export type KerbLine = readonly ScenePoint[];

const STEP = 0.3;
const HALVINGS = 5;
const ROAD_GAP = 0.04;
const PATH_GAP = 0.02;
const WALL_GAP = 0.3;
const PAVING_DEPTH = 0.5;
const JOINT_REACH = 0.25;
const SHORTEST = 1.2;
const YARD_ROAD = "service";
const CIRCLE_STEPS = 48;
const END_REACH = 0.5;
const CORNER_REACH = 20;
const KERBED_REACH = 1;

export interface KerbRules {
  readonly isKerbed?: (road: RoadData) => boolean;
  readonly goesOn?: (end: ScenePoint) => boolean;
}

interface Strip {
  readonly owner: RoadData;
  readonly a: ScenePoint;
  readonly b: ScenePoint;
  readonly half: number;
  readonly hasStart: boolean;
  readonly hasEnd: boolean;
}

function keyOf({ x, z }: ScenePoint): string {
  return `${x},${z}`;
}

interface Curve {
  readonly line: readonly ScenePoint[];
  readonly owner: RoadData | null;
  readonly outward: 1 | -1;
}

function sharedNodes(roads: readonly RoadData[]): Map<string, { point: ScenePoint; half: number; roads: number }> {
  const nodes = new Map<string, { point: ScenePoint; half: number; roads: number }>();
  for (const { points, width } of roads) {
    for (const point of new Set(points)) {
      const node = nodes.get(keyOf(point));
      nodes.set(keyOf(point), { point, half: Math.max(node?.half ?? 0, width / 2), roads: (node?.roads ?? 0) + 1 });
    }
  }
  for (const [key, node] of nodes) if (node.roads < 2) nodes.delete(key);
  return nodes;
}

function toStrips(lines: readonly RoadData[], rounded: ReadonlyMap<string, unknown>): Strip[] {
  return lines.flatMap((owner) =>
    owner.points.slice(1).map((b, i) => ({
      owner,
      a: owner.points[i]!,
      b,
      half: owner.width / 2,
      hasStart: i > 0 || rounded.has(keyOf(owner.points[0]!)),
      hasEnd: i + 2 < owner.points.length || rounded.has(keyOf(b)),
    })),
  );
}

function isNear({ a, b, half }: Strip, from: ScenePoint, to: ScenePoint): boolean {
  const reach = half + 1;
  return (
    Math.min(a.x, b.x) - reach < Math.max(from.x, to.x) &&
    Math.max(a.x, b.x) + reach > Math.min(from.x, to.x) &&
    Math.min(a.z, b.z) - reach < Math.max(from.z, to.z) &&
    Math.max(a.z, b.z) + reach > Math.min(from.z, to.z)
  );
}

function covers({ a, b, half, hasStart, hasEnd }: Strip, { x, z }: ScenePoint, margin: number): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const along = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz);
  if ((along < 0 && !hasStart) || (along > 1 && !hasEnd)) return false;
  const t = Math.min(Math.max(along, 0), 1);
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < half + margin;
}

function between(a: ScenePoint, b: ScenePoint, t: number): ScenePoint {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

function gap(a: ScenePoint, b: ScenePoint): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function lengthOf(line: KerbLine): number {
  return line.slice(1).reduce((sum, point, i) => sum + gap(line[i]!, point), 0);
}

function roadSides(roads: readonly RoadData[], out: number): Curve[] {
  return roads.flatMap((owner) =>
    ([1, -1] as const).map((outward) => ({ owner, outward, line: offsetLine(owner.points, outward * (owner.width / 2 + out)) })),
  );
}

function junctionRims(nodes: Iterable<{ readonly point: ScenePoint; readonly half: number }>, out: number): Curve[] {
  return Array.from(nodes, ({ point, half }) => ({
    owner: null,
    outward: -1,
    line: Array.from({ length: CIRCLE_STEPS + 1 }, (_, i) => {
      const angle = (i / CIRCLE_STEPS) * Math.PI * 2;
      return { x: point.x + Math.cos(angle) * (half + out), z: point.z + Math.sin(angle) * (half + out) };
    }),
  }));
}

function endRims(roads: readonly RoadData[], strips: readonly Strip[], out: number, goesOn: (end: ScenePoint) => boolean): Curve[] {
  return roads.flatMap((owner) =>
    [owner.points, [...owner.points].reverse()].flatMap(([end, next]) => {
      const isJoined = strips.some((strip) => strip.owner !== owner && covers(strip, end!, END_REACH));
      if (goesOn(end!) || (!isJoined && owner.highway !== YARD_ROAD)) return [];
      const length = gap(end!, next!);
      const x = (end!.x - next!.x) / length;
      const z = (end!.z - next!.z) / length;
      const half = owner.width / 2 + out;
      const at = (side: number): ScenePoint => ({ x: end!.x + x * out - z * side, z: end!.z + z * out + x * side });
      return [{ owner: null, outward: -1, line: [at(-half), at(half)] }];
    }),
  );
}

function cornerRims(corners: readonly RoadCorner[], out: number): Curve[] {
  return corners.map(({ arc, outline }) => {
    const left = offsetLine(arc, out);
    const middle = Math.floor((left.length - 1) / 2);
    const isInner = isInsideRing(between(left[middle]!, left[middle + 1]!, 0.5), outline);
    return isInner ? { owner: null, outward: -1, line: offsetLine(arc, -out) } : { owner: null, outward: 1, line: left };
  });
}

function cut(line: readonly ScenePoint[], openBetween: (from: ScenePoint, to: ScenePoint) => (point: ScenePoint) => boolean): KerbLine[] {
  const lines: ScenePoint[][] = [];
  let current: ScenePoint[] | null = null;
  for (let i = 0; i + 1 < line.length; i++) {
    const from = line[i]!;
    const to = line[i + 1]!;
    const isOpen = openBetween(from, to);
    const steps = Math.max(1, Math.ceil(gap(from, to) / STEP));
    const edgeOf = (open: number, closed: number): ScenePoint => {
      let [inside, outside] = [open, closed];
      for (let n = 0; n < HALVINGS; n++) {
        const middle = (inside + outside) / 2;
        if (isOpen(between(from, to, middle))) inside = middle;
        else outside = middle;
      }
      return between(from, to, inside);
    };
    let wasOpen = isOpen(from);
    if (!wasOpen) current = null;
    else if (!current) lines.push((current = [from]));
    for (let step = 1; step <= steps; step++) {
      const open = isOpen(between(from, to, step / steps));
      if (open && !wasOpen) lines.push((current = [edgeOf(step / steps, (step - 1) / steps)]));
      else if (!open && wasOpen && current) {
        current.push(edgeOf((step - 1) / steps, step / steps));
        current = null;
      }
      wasOpen = open;
    }
    current?.push(to);
  }
  return lines;
}

function withoutScraps(lines: readonly KerbLine[]): KerbLine[] {
  const pieces = lines.map((line) => ({ line, length: lengthOf(line) })).filter(({ length }) => length > 0.01);
  const touches = (a: KerbLine, b: KerbLine): boolean =>
    [a[0]!, a.at(-1)!].some((end) => distanceToLine(end, b) < JOINT_REACH) ||
    [b[0]!, b.at(-1)!].some((end) => distanceToLine(end, a) < JOINT_REACH);
  return pieces
    .filter(({ line, length }) => {
      if (length >= SHORTEST) return true;
      const chain = new Set([line]);
      let total = length;
      for (const link of chain) {
        for (const other of pieces) {
          if (chain.has(other.line) || !touches(link, other.line)) continue;
          chain.add(other.line);
          total += other.length;
          if (total >= SHORTEST) return true;
        }
      }
      return false;
    })
    .map(({ line }) => line);
}

export function kerbLines(
  site: SiteIndex,
  corners: readonly RoadCorner[],
  out: number,
  { isKerbed = () => true, goesOn = () => false }: KerbRules = {},
): KerbLine[] {
  const nodes = sharedNodes(site.roads);
  const roads = toStrips(site.roads, nodes);
  const paths = toStrips(site.paths, new Map());
  const kerbed = site.roads.filter(isKerbed);
  const isAll = kerbed.length === site.roads.length;
  const besideKerbed = (point: ScenePoint): boolean =>
    isAll || kerbed.some(({ points, width }) => distanceToLine(point, points) < width / 2 + KERBED_REACH);
  const curves = [
    ...roadSides(kerbed, out),
    ...junctionRims([...nodes.values()].filter(({ point }) => besideKerbed(point)), out),
    ...endRims(kerbed, roads, out, goesOn),
    ...cornerRims(corners.filter(({ arc }) => besideKerbed(arc[0]!)), out),
  ];
  const lines = curves.flatMap(({ line, owner, outward }) =>
    cut(line, (from, to) => {
      const nearRoads = roads.filter((strip) => isNear(strip, from, to));
      const nearPaths = paths.filter((strip) => isNear(strip, from, to));
      const nearCorners = corners.filter(({ outline }) => gap(outline[0]!, from) < CORNER_REACH + gap(from, to));
      const depth = (outward * PAVING_DEPTH) / gap(from, to);
      const isPaved = (point: ScenePoint): boolean =>
        site.isPaved(point) && site.isPaved({ x: point.x - (to.z - from.z) * depth, z: point.z + (to.x - from.x) * depth });
      return (point) =>
        !nearRoads.some((strip) => covers(strip, point, strip.owner === owner ? ROAD_GAP / 2 : ROAD_GAP)) &&
        !nearPaths.some((strip) => covers(strip, point, PATH_GAP)) &&
        !nearCorners.some(({ outline }) => isInsideRing(point, outline)) &&
        !isPaved(point) &&
        site.isClearOfShapes(point, WALL_GAP);
    }),
  );
  return withoutScraps(lines);
}
