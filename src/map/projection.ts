import type { LonLat, ScenePoint } from "../types";
import { LAT0, LON0, METERS_PER_DEG_LAT, METERS_PER_DEG_LON } from "./mapConfig";

export function lonLatToScene([lon, lat]: LonLat): ScenePoint {
  return { x: (lon - LON0) * METERS_PER_DEG_LON, z: -(lat - LAT0) * METERS_PER_DEG_LAT };
}

export function sceneToLonLat({ x, z }: ScenePoint): LonLat {
  return [LON0 + x / METERS_PER_DEG_LON, LAT0 - z / METERS_PER_DEG_LAT];
}
