import * as THREE from "three";
import { addGarages, garageRing } from "../map/details/garages";
import { addSheds } from "../map/details/sheds";
import { addTrashCorner, addTrashStation } from "../map/details/trashStation";
import type { Vec3 } from "../map/MeshBatch";
import { addBeam } from "../map/shapes";
import type { SiteIndex } from "../map/SiteIndex";
import type { Bounds, ScenePoint } from "../types";
import type { CityRegion } from "./cityTypes";
import type { TileBatches } from "./TileBatches";
import { touches } from "./tileKeys";

const FOOTING = new THREE.Color(0x9c968b);
const FOOTING_DEPTH = 0.4;

type ElevationFn = (x: number, z: number) => number;

export function flatten(line: readonly ScenePoint[]): number[] {
  return line.flatMap(({ x, z }) => [x, z]);
}

export function addYardObjects(
  chunks: TileBatches,
  { garages = [], sheds = [], footings = [], trashStations = [], trashCorners = [] }: CityRegion,
  site: SiteIndex,
  around: Bounds,
  getElevationAt: ElevationFn,
): void {
  const rows = garages.filter(({ from, to, depth }) => touches(around, [...from, ...to], depth));
  addGarages(chunks, rows, site, getElevationAt);
  for (const row of rows) site.addShape(garageRing(row));
  addSheds(chunks, sheds.filter(({ at }) => touches(around, [at.x, at.z], 1)), site, getElevationAt);
  for (const station of trashStations) {
    if (touches(around, flatten([station.left, station.right]))) addTrashStation(chunks, station, site, getElevationAt);
  }
  for (const corner of trashCorners) {
    if (touches(around, flatten([corner.from, corner.to]))) addTrashCorner(chunks, corner, site, getElevationAt);
  }
  for (const { from, to, width, height } of footings) {
    const at = ({ x, z }: ScenePoint): Vec3 => [x, getElevationAt(x, z) + height / 2 - FOOTING_DEPTH / 2, z];
    addBeam(chunks.at(from.x, from.z).concrete, at(from), at(to), width, height + FOOTING_DEPTH, FOOTING);
    site.solids.addWall(from, to, width / 2);
  }
}
