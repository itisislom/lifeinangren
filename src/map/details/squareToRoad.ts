import type { RoadData, ScenePoint } from "../../types";
import { distanceToLine } from "../roadGeometry";

const REACH = 12;
const LARGEST_TURN = 0.1;
const QUARTER = Math.PI / 2;

export function squareToRoad(at: ScenePoint, angle: number, roads: readonly RoadData[]): number {
  let nearest = REACH;
  let turn = 0;
  for (const { points, width } of roads) {
    for (let i = 0; i + 1 < points.length; i++) {
      const from = points[i]!;
      const to = points[i + 1]!;
      const gap = distanceToLine(at, [from, to]) - width / 2;
      if (gap >= nearest) continue;
      nearest = gap;
      const skew = Math.atan2(to.z - from.z, to.x - from.x) - angle;
      turn = skew - Math.round(skew / QUARTER) * QUARTER;
    }
  }
  return Math.abs(turn) <= LARGEST_TURN ? angle + turn : angle;
}
