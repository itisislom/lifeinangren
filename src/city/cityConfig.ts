import type { Bounds } from "../types";

export const CITY_BOX = { south: 40.95, west: 69.95, north: 41.1, east: 70.25 } as const;
export const CITY_BOUNDS: Bounds = { minX: -10400, maxX: 14600, minZ: -10800, maxZ: 5700 };
export const GROUND_CELL = 100;
export const GROUND_MARGIN = 1200;
export const REGION_SIZE = 1000;
export const REGION_MARGIN = 60;
export const ROAD_PIECE = 136;
export const SITE_MARGIN = 55;
export const CITY_DATA = "data/city/";

export function regionPath(key: string): string {
  return `${CITY_DATA}${key.replace(",", "_")}.json`;
}
