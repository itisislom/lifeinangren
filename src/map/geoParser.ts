import type { BuildingData, BuildingPolygon, LonLat, RoadData, ScenePoint } from "../types";
import {
  BUILDING_DEFAULT_HEIGHT,
  BUILDING_HEIGHTS,
  BUILDING_LEVEL_HEIGHT,
  LANE_WIDTH,
  PATH_WIDTHS,
  ROAD_WIDTHS,
} from "./mapConfig";
import { lonLatToScene } from "./projection";

type JsonObject = Record<string, unknown>;

const MIN_RING_AREA = 0.01;

export interface ParsedMap {
  readonly roads: readonly RoadData[];
  readonly paths: readonly RoadData[];
  readonly buildings: readonly BuildingData[];
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLonLat(value: unknown): value is LonLat {
  return Array.isArray(value) && Number.isFinite(value[0]) && Number.isFinite(value[1]);
}

function parsePositive(value: unknown): number | null {
  const match = /^\s*(\d+(?:[.,]\d+)?)/.exec(String(value ?? ""));
  const number = match ? Number(match[1]!.replace(",", ".")) : 0;
  return number > 0 ? number : null;
}

function parseLine(value: unknown): ScenePoint[] | null {
  if (!Array.isArray(value) || !value.every(isLonLat)) return null;
  const points = value
    .map(lonLatToScene)
    .filter((p, i, all) => i === 0 || p.x !== all[i - 1]!.x || p.z !== all[i - 1]!.z);
  return points.length >= 2 ? points : null;
}

function parseRoad(
  id: string,
  tags: JsonObject,
  geometry: JsonObject,
  widths: Readonly<Record<string, number>>,
): RoadData | null {
  const highway = String(tags.highway);
  const points = geometry.type === "LineString" ? parseLine(geometry.coordinates) : null;
  if (!points) return null;
  const lanes = parsePositive(tags.lanes);
  const width =
    parsePositive(tags.width) ?? (lanes ? lanes * LANE_WIDTH : null) ?? widths[highway]!;
  return { id, highway, width, points };
}

function ringArea(ring: readonly ScenePoint[]): number {
  let sum = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    sum += a.x * b.z - b.x * a.z;
  });
  return Math.abs(sum) / 2;
}

function parseRing(value: unknown): ScenePoint[] | null {
  const ring = parseLine(value);
  if (!ring) return null;
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first.x === last.x && first.z === last.z) ring.pop();
  return ring.length >= 3 && ringArea(ring) > MIN_RING_AREA ? ring : null;
}

function parsePolygon(value: unknown): BuildingPolygon | null {
  if (!Array.isArray(value)) return null;
  const rings = value.map(parseRing);
  const [outer, ...holes] = rings;
  if (!outer) return null;
  return { outer, holes: holes.filter((hole) => hole !== null) };
}

function parseBuilding(id: string, tags: JsonObject, geometry: JsonObject): BuildingData | null {
  const { type, coordinates } = geometry;
  const source = type === "Polygon" ? [coordinates] : type === "MultiPolygon" ? coordinates : null;
  if (!Array.isArray(source)) return null;
  const polygons = source.map(parsePolygon).filter((polygon) => polygon !== null);
  if (polygons.length === 0) return null;
  const kind = String(tags.building);
  const levels = parsePositive(tags["building:levels"]);
  const height =
    parsePositive(tags.height) ??
    (levels ? levels * BUILDING_LEVEL_HEIGHT : null) ??
    (Object.hasOwn(BUILDING_HEIGHTS, kind) ? BUILDING_HEIGHTS[kind]! : BUILDING_DEFAULT_HEIGHT);
  const houseNumber = tags["addr:housenumber"];
  return { id, kind, houseNumber: houseNumber ? String(houseNumber) : null, height, polygons };
}

export function parseGeoJson(data: unknown): ParsedMap {
  if (!isObject(data) || !Array.isArray(data.features)) {
    throw new Error("Файл карты имеет неверный формат");
  }
  const roads: RoadData[] = [];
  const paths: RoadData[] = [];
  const buildings: BuildingData[] = [];
  let skipped = 0;
  for (const feature of data.features as unknown[]) {
    if (!isObject(feature) || !isObject(feature.properties) || !isObject(feature.geometry)) {
      skipped++;
      continue;
    }
    const tags = feature.properties;
    const isRoad = Object.hasOwn(ROAD_WIDTHS, String(tags.highway));
    if (isRoad || Object.hasOwn(PATH_WIDTHS, String(tags.highway))) {
      const widths = isRoad ? ROAD_WIDTHS : PATH_WIDTHS;
      const road = parseRoad(String(feature.id), tags, feature.geometry, widths);
      if (road) (isRoad ? roads : paths).push(road);
      else skipped++;
    } else if (tags.building) {
      const building = parseBuilding(String(feature.id), tags, feature.geometry);
      if (building) buildings.push(building);
      else skipped++;
    }
  }
  if (skipped > 0) console.warn(`Пропущено битых объектов карты: ${skipped}`);
  return { roads, paths, buildings };
}
