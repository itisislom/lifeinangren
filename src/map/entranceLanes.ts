import type { RoadData, ScenePoint } from "../types";
import { distanceToLine } from "./roadGeometry";

export interface Entrance {
  readonly door: ScenePoint;
  readonly out: ScenePoint;
}

const WIDTH = 1.5;
const START = 2.4;
const REACH = 17;
const STEP = 0.5;

export function entranceLane({ door, out }: Entrance, roads: readonly RoadData[]): RoadData | null {
  const at = (distance: number): ScenePoint => ({ x: door.x + out.x * distance, z: door.z + out.z * distance });
  for (let distance = START + STEP; distance <= REACH; distance += STEP) {
    const point = at(distance);
    if (roads.every((road) => distanceToLine(point, road.points) > road.width / 2)) continue;
    return { id: "drawn/entrance", highway: "path", width: WIDTH, points: [at(START), point] };
  }
  return null;
}
