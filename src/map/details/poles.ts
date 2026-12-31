import * as THREE from "three";
import type { RoadData, ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import { addSwayingWire } from "../wires";
import type { SiteIndex } from "../SiteIndex";

type ElevationFn = (x: number, z: number) => number;

export const POLE_STEP = 34;
export const POLE_HEIGHT = 8.4;
export const ROADSIDE = 1.9;
const WIRE_SEGMENTS = 5;
const WIRE_SAG = 0.7;
const LIT_ROADS = new Set(["trunk", "secondary", "residential"]);
const MIN_ROAD_LENGTH = 60;

const CONCRETE = new THREE.Color(0xa7a298);
const STEEL = new THREE.Color(0x7d8183);
const LAMP = new THREE.Color(0xd9d9d2);
const WIRE = new THREE.Color(0x1d1d1e);

export interface Pole extends ScenePoint {
  readonly top: number;
  readonly side: ScenePoint;
}

export function addPole(chunks: ChunkedBatches, { x, z, top, side }: Pole): void {
  const { concrete, paint } = chunks.at(x, z);
  const base = top - POLE_HEIGHT;
  addTube(concrete, [x, base - 0.5, z], [x, top, z], 0.16, CONCRETE, 7, 0.1);
  const reach = 1.7;
  const tip: Vec3 = [x + side.x * reach, top + 0.45, z + side.z * reach];
  addTube(paint, [x, top - 0.25, z], tip, 0.035, STEEL, 5);
  addBeam(paint, tip, [tip[0] + side.x * 0.62, tip[1] - 0.04, tip[2] + side.z * 0.62], 0.24, 0.12, LAMP);
  addBeam(
    paint,
    [x - side.x * 0.55, top - 0.6, z - side.z * 0.55],
    [x + side.x * 0.55, top - 0.6, z + side.z * 0.55],
    0.07,
    0.07,
    STEEL,
  );
}

export function addWires(chunks: ChunkedBatches, from: Pole, to: Pole): void {
  const { plants } = chunks.at(from.x, from.z);
  for (const [shift, drop] of [[-0.5, 0.56], [0.5, 0.56], [0, 0.95]] as const) {
    const at = (step: number): Vec3 => {
      const t = step / WIRE_SEGMENTS;
      const sag = WIRE_SAG * 4 * t * (1 - t);
      return [
        from.x + (to.x - from.x) * t + from.side.x * shift,
        from.top + (to.top - from.top) * t - drop - sag,
        from.z + (to.z - from.z) * t + from.side.z * shift,
      ];
    };
    addSwayingWire(plants, Array.from({ length: WIRE_SEGMENTS + 1 }, (_, step) => at(step)), 0.014, WIRE);
  }
}

function polesAlong(road: RoadData, site: SiteIndex, getElevationAt: ElevationFn): Pole[] {
  const poles: Pole[] = [];
  let distance = POLE_STEP / 2;
  for (let i = 0; i + 1 < road.points.length; i++) {
    const a = road.points[i]!;
    const b = road.points[i + 1]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const along = { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
    const out = road.width / 2 + ROADSIDE;
    while (distance < length) {
      const point = { x: a.x + along.x * distance - along.z * out, z: a.z + along.z * distance + along.x * out };
      if (site.isFree(point, 0.4)) {
        poles.push({ ...point, top: getElevationAt(point.x, point.z) + POLE_HEIGHT, side: { x: along.z, z: -along.x } });
      }
      distance += POLE_STEP;
    }
    distance -= length;
  }
  return poles;
}

export function addPoles(chunks: ChunkedBatches, site: SiteIndex, getElevationAt: ElevationFn): number {
  let count = 0;
  for (const road of site.roads) {
    if (!LIT_ROADS.has(road.highway)) continue;
    const length = road.points.reduce((sum, p, i) => {
      const next = road.points[i + 1];
      return next ? sum + Math.hypot(next.x - p.x, next.z - p.z) : sum;
    }, 0);
    if (length < MIN_ROAD_LENGTH) continue;
    const poles = polesAlong(road, site, getElevationAt);
    poles.forEach((pole, i) => {
      addPole(chunks, pole);
      site.addSpot(pole, 0.6);
      site.solids.addPost(pole, 0.16);
      const next = poles[i + 1];
      if (next && Math.hypot(next.x - pole.x, next.z - pole.z) < POLE_STEP * 2.2) addWires(chunks, pole, next);
    });
    count += poles.length;
  }
  return count;
}
