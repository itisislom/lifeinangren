import type { RoadData, ScenePoint } from "../types";
import { distanceToLine, nearestOnLine } from "./roadGeometry";

export interface Entrance {
  readonly door: ScenePoint;
  readonly out: ScenePoint;
}

const WIDTH = 1.5;
const START = 2.4;
const SHORTEST = 1.2;
const REACH = 17;
const STEP = 0.5;

export function entranceLane({ door, out }: Entrance, roads: readonly RoadData[]): RoadData | null {
  const at = (distance: number): ScenePoint => ({ x: door.x + out.x * distance, z: door.z + out.z * distance });
  for (let distance = START + STEP; distance <= REACH; distance += STEP) {
    const point = at(distance);
    const road = roads.find(({ points, width }) => distanceToLine(point, points) <= width / 2);
    if (!road) continue;
    return { id: "drawn/entrance", highway: "path", width: WIDTH, points: [at(Math.min(START, distance - SHORTEST)), point, nearestOnLine(point, road.points)] };
  }
  return null;
}
