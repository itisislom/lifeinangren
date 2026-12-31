import { mkdir, writeFile } from "node:fs/promises";
import { DISTRICT_NAME, ROAD_MARGIN } from "../src/map/mapConfig";
import { lonLatToScene, sceneToLonLat } from "../src/map/projection";
import type { LonLat, ScenePoint } from "../src/types";
import { cachedText, fetchWithRetry } from "./cache";
import { buildingPolygons, openRing, type OsmElement, round, toLonLat } from "./osmShapes";
import { boundsOf, centroid, clipLine, districtPolygon, expandConvex, isInside } from "./districtArea";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const KEPT_TAGS = [
  "highway", "width", "lanes", "bridge", "tunnel", "layer",
  "building", "height", "building:levels", "name", "addr:housenumber",
];

interface Feature {
  type: "Feature";
  id: string;
  properties: Record<string, string>;
  geometry:
    | { type: "LineString"; coordinates: LonLat[] }
    | { type: "Polygon"; coordinates: LonLat[][] }
    | { type: "MultiPolygon"; coordinates: LonLat[][][] };
}

function keepTags(tags: Record<string, string>): Record<string, string> {
  return Object.fromEntries(KEPT_TAGS.flatMap((key) => (tags[key] ? [[key, tags[key]]] : [])));
}

function buildingFeature(element: OsmElement): Feature | "outside" | "broken" {
  const polygons = buildingPolygons(element);
  if (!polygons) return "broken";
  if (!polygons.some((p) => isInside(centroid(openRing(p[0]!)), districtPolygon))) return "outside";
  return {
    type: "Feature",
    id: `${element.type}/${element.id}`,
    properties: keepTags(element.tags ?? {}),
    geometry:
      polygons.length === 1
        ? { type: "Polygon", coordinates: polygons[0]! }
        : { type: "MultiPolygon", coordinates: polygons },
  };
}

function roadFeatures(element: OsmElement, area: readonly ScenePoint[]): Feature[] | "broken" {
  const line = toLonLat(element.geometry ?? []);
  if (line.length < 2) return "broken";
  return clipLine(line.map(lonLatToScene), area).map((piece, index) => ({
    type: "Feature",
    id: `way/${element.id}${index > 0 ? `/${index + 1}` : ""}`,
    properties: keepTags(element.tags ?? {}),
    geometry: {
      type: "LineString",
      coordinates: piece.map((point) => {
        const [lon, lat] = sceneToLonLat(point);
        return [round(lon), round(lat)] as const;
      }),
    },
  }));
}

function buildQuery(area: readonly ScenePoint[]): string {
  const bounds = boundsOf(area, 0);
  const [west, south] = sceneToLonLat({ x: bounds.minX, z: bounds.maxZ });
  const [east, north] = sceneToLonLat({ x: bounds.maxX, z: bounds.minZ });
  const bbox = [south, west, north, east].map((v) => v.toFixed(6)).join(",");
  return `[out:json][timeout:60];(way["highway"](${bbox});way["building"](${bbox});relation["building"](${bbox}););out body geom;`;
}

async function main(): Promise<void> {
  const roadArea = expandConvex(districtPolygon, ROAD_MARGIN);
  const query = buildQuery(roadArea);
  const raw = await cachedText("overpass", query, async () => {
    const text = await fetchWithRetry(
      OVERPASS_URL,
      {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        headers: { "User-Agent": "map-data-script/1.0" },
      },
      90_000,
    );
    const parsed = JSON.parse(text) as { elements?: unknown[]; remark?: string };
    if (parsed.remark || !parsed.elements?.length) {
      throw new Error(`Overpass вернул неполный ответ: ${parsed.remark ?? "пусто"}`);
    }
    return text;
  });
  const { elements } = JSON.parse(raw) as { elements: OsmElement[] };

  const relationParts = new Set(
    elements
      .filter((e) => e.type === "relation")
      .flatMap((e) => (e.members ?? []).filter((m) => m.type === "way").map((m) => m.ref)),
  );
  const roads: Feature[] = [];
  const buildings: Feature[] = [];
  const broken: string[] = [];
  for (const element of elements) {
    if (element.tags?.highway && element.type === "way") {
      const result = roadFeatures(element, roadArea);
      if (result === "broken") broken.push(`way/${element.id}`);
      else roads.push(...result);
    } else if (element.tags?.building) {
      if (element.type === "way" && relationParts.has(element.id)) continue;
      const result = buildingFeature(element);
      if (result === "broken") broken.push(`${element.type}/${element.id}`);
      else if (result !== "outside") buildings.push(result);
    }
  }
  if (broken.length > 0) console.warn(`Пропущено битых объектов: ${broken.length} (${broken.join(", ")})`);
  if (roads.length === 0 || buildings.length === 0) throw new Error("Нет дорог или зданий, файл не записан");

  const json = JSON.stringify({ type: "FeatureCollection", features: [...roads, ...buildings] });
  const outDir = new URL("../public/data/", import.meta.url);
  await mkdir(outDir, { recursive: true });
  await writeFile(new URL("angren.geojson", outDir), json);

  const byType = Object.entries(Object.groupBy(roads, (r) => r.properties.highway!))
    .map(([type, list]) => `${type} ${list!.length}`)
    .join(", ");
  console.log(`Район: ${DISTRICT_NAME}`);
  console.log(`Дороги: ${roads.length} (${byType})`);
  console.log(`Здания: ${buildings.length}`);
  console.log(`angren.geojson: ${(Buffer.byteLength(json) / 1024).toFixed(1)} КБ`);
}

await main();
