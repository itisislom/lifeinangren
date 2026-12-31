import type * as THREE from "three";
import type { RoadData, ScenePoint } from "../types";
import { chunkKey } from "./chunkKey";
import { MARKING_LIFT } from "./mapConfig";
import { MeshBatch, type Vec3 } from "./MeshBatch";
import { distanceToLine, nearestOnLine } from "./roadGeometry";

type ElevationFn = (x: number, z: number) => number;

const MARKED = new Set(["trunk", "primary", "secondary"]);
const LINE_WIDTH = 0.14;
const DASH_LENGTH = 2.5;
const DASH_PERIOD = 8;
const SOLID_STEP = 4;
const CENTER_GAP = 0.16;
const MAX_CARRIAGEWAY_GAP = 5;
const SIDEWAYS = 0.9;

interface Station extends ScenePoint {
  readonly rightX: number;
  readonly rightZ: number;
}

function stationAt(road: RoadData, distance: number): Station | null {
  let rest = distance;
  for (let i = 0; i + 1 < road.points.length; i++) {
    const a = road.points[i]!;
    const b = road.points[i + 1]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (rest <= length) {
      const dx = (b.x - a.x) / length;
      const dz = (b.z - a.z) / length;
      return { x: a.x + dx * rest, z: a.z + dz * rest, rightX: -dz, rightZ: dx };
    }
    rest -= length;
  }
  return null;
}

function lengthOf({ points }: RoadData): number {
  return points.slice(1).reduce((sum, b, i) => sum + Math.hypot(b.x - points[i]!.x, b.z - points[i]!.z), 0);
}

function isBeside(at: Station, { points }: RoadData, distance: number): boolean {
  const { x, z } = nearestOnLine(at, points);
  return Math.abs((x - at.x) * at.rightX + (z - at.z) * at.rightZ) > distance * SIDEWAYS;
}

function innerOffset(road: RoadData, roads: readonly RoadData[], at: Station, isSplit: boolean): number {
  let spacing = Infinity;
  for (const other of roads) {
    if (other === road || other.highway !== road.highway) continue;
    const distance = distanceToLine(at, other.points);
    if (isSplit && !isBeside(at, other, distance)) continue;
    if (distance > MAX_CARRIAGEWAY_GAP) spacing = Math.min(spacing, distance);
  }
  const isJoined = spacing < road.width;
  return isJoined ? -(spacing / 2 - CENTER_GAP) : -(road.width / 2 - 0.4);
}

function isCovered(point: ScenePoint, road: RoadData, roads: readonly RoadData[]): boolean {
  return roads.some(
    (other) =>
      other.highway !== road.highway && distanceToLine(point, other.points) < other.width / 2 + 0.3,
  );
}

export function buildRoadMarkings(
  roads: readonly RoadData[],
  getElevationAt: ElevationFn,
  material: THREE.Material,
  white: THREE.Color,
): THREE.Mesh[] {
  return [...drawRoadMarkings(roads, getElevationAt, white)].flatMap(([key, batch]) => batch.build(material, `markings:${key}`) ?? []);
}

export function drawRoadMarkings(
  roads: readonly RoadData[],
  getElevationAt: ElevationFn,
  white: THREE.Color,
  isSplit = false,
): Map<string, MeshBatch> {
  const batches = new Map<string, MeshBatch>();
  const major = roads.filter((road) => MARKED.has(road.highway));

  const addStroke = (from: Station, to: Station, offsetFrom: number, offsetTo: number): void => {
    const at = (station: Station, offset: number): Vec3 => {
      const x = station.x + station.rightX * offset;
      const z = station.z + station.rightZ * offset;
      return [x, getElevationAt(x, z) + MARKING_LIFT, z];
    };
    const half = LINE_WIDTH / 2;
    const key = chunkKey(from);
    let batch = batches.get(key);
    if (!batch) batches.set(key, (batch = new MeshBatch()));
    batch.polygon(
      [at(from, offsetFrom - half), at(from, offsetFrom + half), at(to, offsetTo + half), at(to, offsetTo - half)],
      [[0, 0], [1, 0], [1, 1], [0, 1]],
      white,
    );
  };

  for (const road of major) {
    const length = lengthOf(road);
    const outer = road.width / 2 - 0.4;
    for (let s = 0; s < length; s += SOLID_STEP) {
      const from = stationAt(road, s);
      const to = stationAt(road, Math.min(s + SOLID_STEP, length - 1e-6));
      if (!from || !to) continue;
      const innerFrom = innerOffset(road, major, from, isSplit);
      const innerTo = innerOffset(road, major, to, isSplit);
      if (!isCovered(from, road, major) && !isCovered(to, road, major)) {
        addStroke(from, to, innerFrom, innerTo);
      }
      const edge = (at: Station): ScenePoint => ({ x: at.x + at.rightX * outer, z: at.z + at.rightZ * outer });
      if (!isCovered(edge(from), road, roads) && !isCovered(edge(to), road, roads)) {
        addStroke(from, to, outer, outer);
      }
    }
    for (let s = 0; s + DASH_LENGTH < length; s += DASH_PERIOD) {
      const from = stationAt(road, s);
      const to = stationAt(road, s + DASH_LENGTH);
      if (!from || !to || isCovered(from, road, major) || isCovered(to, road, major)) continue;
      const middle = (at: Station): number => (innerOffset(road, major, at, isSplit) + outer) / 2;
      addStroke(from, to, middle(from), middle(to));
    }
  }
  return batches;
}
