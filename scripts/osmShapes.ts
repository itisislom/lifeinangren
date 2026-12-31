import { lonLatToScene } from "../src/map/projection";
import type { LonLat, ScenePoint } from "../src/types";
import { isInside, signedArea } from "./districtArea";

const MIN_BUILDING_AREA = 1;

export interface OsmPoint {
  lat: number;
  lon: number;
}

export interface OsmMember {
  type: string;
  ref: number;
  role: string;
  geometry?: OsmPoint[];
}

export interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  tags?: Record<string, string>;
  geometry?: OsmPoint[];
  members?: OsmMember[];
}

export const round = (value: number): number => Math.round(value * 1e6) / 1e6;
export const toLonLat = (points: readonly OsmPoint[]): LonLat[] =>
  points.map((p) => [round(p.lon), round(p.lat)] as const);
const samePoint = (a: LonLat, b: LonLat): boolean => a[0] === b[0] && a[1] === b[1];

function joinRings(ways: LonLat[][]): LonLat[][] | null {
  const rest = ways.filter((way) => way.length > 1).map((way) => [...way]);
  const rings: LonLat[][] = [];
  while (rest.length > 0) {
    const ring = rest.shift()!;
    while (!samePoint(ring[0]!, ring.at(-1)!)) {
      const end = ring.at(-1)!;
      const index = rest.findIndex((way) => samePoint(way[0]!, end) || samePoint(way.at(-1)!, end));
      if (index < 0) return null;
      const next = rest.splice(index, 1)[0]!;
      if (!samePoint(next[0]!, end)) next.reverse();
      ring.push(...next.slice(1));
    }
    rings.push(ring);
  }
  return rings;
}

export function openRing(ring: readonly LonLat[]): ScenePoint[] {
  return ring.slice(0, -1).map(lonLatToScene);
}

function isValidRing(ring: readonly LonLat[]): boolean {
  return (
    ring.length >= 4 &&
    samePoint(ring[0]!, ring.at(-1)!) &&
    Math.abs(signedArea(openRing(ring))) >= MIN_BUILDING_AREA
  );
}

export function buildingPolygons(element: OsmElement): LonLat[][][] | null {
  if (element.type === "way") {
    const ring = toLonLat(element.geometry ?? []);
    return isValidRing(ring) ? [[ring]] : null;
  }
  const waysOf = (inner: boolean): LonLat[][] =>
    (element.members ?? [])
      .filter((m) => m.type === "way" && (m.role === "inner") === inner)
      .map((m) => toLonLat(m.geometry ?? []));
  const outers = joinRings(waysOf(false));
  const inners = joinRings(waysOf(true));
  if (!outers?.length || !inners || ![...outers, ...inners].every(isValidRing)) return null;
  const polygons = outers.map((outer) => [outer]);
  for (const inner of inners) {
    const owner = polygons.find((polygon) => isInside(lonLatToScene(inner[0]!), openRing(polygon[0]!)));
    if (!owner) return null;
    owner.push(inner);
  }
  return polygons;
}
