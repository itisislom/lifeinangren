import { CITY_BOX } from "../src/city/cityConfig";
import { cachedText, fetchWithRetry } from "./cache";
import type { OsmElement } from "./osmShapes";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const BOX = `(${CITY_BOX.south},${CITY_BOX.west},${CITY_BOX.north},${CITY_BOX.east})`;

const QUERIES = {
  main: `way["building"]${BOX};relation["building"]${BOX};way["highway"]${BOX};`,
  extra: [
    'way["railway"~"rail|light_rail"]', 'way["waterway"]', 'way["natural"="water"]', 'relation["natural"="water"]',
    'way["landuse"]', 'way["leisure"]', 'way["amenity"]', 'way["barrier"]', 'way["natural"~"wood|scrub"]',
  ].map((part) => `${part}${BOX};`).join(""),
} as const;

export async function loadCityLayer(name: keyof typeof QUERIES): Promise<OsmElement[]> {
  const query = `[out:json][timeout:150];(${QUERIES[name]});out body geom;`;
  const text = await cachedText(`city-${name}`, query, async () => {
    const body = await fetchWithRetry(
      OVERPASS_URL,
      { method: "POST", body: new URLSearchParams({ data: query }), headers: { "User-Agent": "map-data-script/1.0" } },
      170_000,
    );
    const parsed = JSON.parse(body) as { elements?: unknown[]; remark?: string };
    if (parsed.remark || !parsed.elements?.length) throw new Error(`Overpass вернул неполный ответ: ${parsed.remark ?? "пусто"}`);
    return body;
  });
  return (JSON.parse(text) as { elements: OsmElement[] }).elements;
}
