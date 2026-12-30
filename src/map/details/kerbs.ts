import * as THREE from "three";
import type { RoadData, ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import { distanceToLine } from "../roadGeometry";
import { addBeam } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import { type RoadEdge, roadEdges } from "./roadEdges";

type ElevationFn = (x: number, z: number) => number;

const KERB_WIDTH = 0.1;
const KERB_HEIGHT = 0.3;
const KERB_LIFT = 0.04;
const KERB_GAP = 0.15;

const WHITE = new THREE.Color(0xcfccc2);

export function addKerbs(chunks: ChunkedBatches, site: SiteIndex, getElevationAt: ElevationFn): void {
  const isOpen = (point: ScenePoint, road: RoadData, out: number): boolean =>
    distanceToLine(point, road.points) > out - 0.05 &&
    site.isClearOfRoads(point, KERB_GAP, road) &&
    site.isClearOfShapes(point, 0.3) &&
    !site.isPaved(point) &&
    !site.paths.some((path) => distanceToLine(point, path.points) < path.width / 2 + KERB_GAP);

  const lay = (
    batch: "plaster" | "concrete",
    { from, to }: RoadEdge,
    lift: number,
    width: number,
    height: number,
    color: THREE.Color,
  ): void => {
    addBeam(
      chunks.at(from.x, from.z)[batch],
      [from.x, getElevationAt(from.x, from.z) + lift, from.z],
      [to.x, getElevationAt(to.x, to.z) + lift, to.z],
      width,
      height,
      color,
    );
  };

  for (const road of site.roads) {
    const offset = road.width / 2 + KERB_WIDTH / 2;
    for (const side of [1, -1] as const) {
      const kerbs = roadEdges(road.points, side * offset, 0, (point) => isOpen(point, road, offset));
      for (const edge of kerbs) lay("plaster", edge, KERB_LIFT, KERB_WIDTH, KERB_HEIGHT, WHITE);
    }
  }
}
