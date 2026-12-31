import * as THREE from "three";
import { addPole, addWires, type Pole, POLE_HEIGHT } from "../map/details/poles";
import type { Vec3 } from "../map/MeshBatch";
import { addBeam } from "../map/shapes";
import type { SiteIndex } from "../map/SiteIndex";
import type { ScenePoint } from "../types";
import { POLE_FIELDS } from "./cityTypes";
import type { TileBatches } from "./TileBatches";

type ElevationFn = (x: number, z: number) => number;

const RAIL_STEP = 5;
const RAIL_GAUGE = 0.76;
const SLEEPER_STEP = 0.62;
const SLEEPER_HALF = 1.3;
const SLEEPER_LIFT = 0.13;
const RAIL_LIFT = 0.17;
const BANK_STEP = 2.5;
const STEEL = new THREE.Color(0x6f6a66);
const SLEEPER = new THREE.Color(0x8b857a);
const BANK = new THREE.Color(0xa7a298);
const SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

export function addCityPoles(chunks: TileBatches, flat: readonly number[], site: SiteIndex, getElevationAt: ElevationFn): void {
  const read = (from: number): Pole => {
    const [x, z, angle] = [flat[from]!, flat[from + 1]!, flat[from + 2]! / 1000];
    return { x, z, top: getElevationAt(x, z) + POLE_HEIGHT, side: { x: Math.cos(angle), z: Math.sin(angle) } };
  };
  for (let i = 0; i < flat.length; i += POLE_FIELDS) {
    const pole = read(i);
    addPole(chunks, pole);
    site.solids.addPost(pole, 0.16);
    if (flat[i + 3] !== 0 || flat[i + 4] !== 0) addWires(chunks, pole, read(i + 3));
  }
}

function walk(line: readonly ScenePoint[], step: number, visit: (from: ScenePoint, to: ScenePoint, sideX: number, sideZ: number) => void): void {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(length / step));
    const at = (k: number): ScenePoint => ({ x: a.x + ((b.x - a.x) * k) / count, z: a.z + ((b.z - a.z) * k) / count });
    for (let k = 0; k < count; k++) visit(at(k), at(k + 1), -(b.z - a.z) / length, (b.x - a.x) / length);
  }
}

export function addRails(chunks: TileBatches, lines: ReadonlyArray<readonly ScenePoint[]>, getElevationAt: ElevationFn): void {
  const at = (x: number, z: number, lift: number): Vec3 => [x, getElevationAt(x, z) + lift, z];
  for (const line of lines) {
    walk(line, RAIL_STEP, (from, to, sideX, sideZ) => {
      const { paint } = chunks.at(from.x, from.z);
      for (const side of [-RAIL_GAUGE, RAIL_GAUGE]) {
        addBeam(paint, at(from.x + sideX * side, from.z + sideZ * side, RAIL_LIFT), at(to.x + sideX * side, to.z + sideZ * side, RAIL_LIFT), 0.07, 0.14, STEEL, false);
      }
    });
    walk(line, SLEEPER_STEP, (from, to, sideX, sideZ) => {
      const share = 0.24 / Math.hypot(to.x - from.x, to.z - from.z);
      const end = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
      const corner = (point: ScenePoint, side: number): Vec3 => at(point.x + sideX * side, point.z + sideZ * side, SLEEPER_LIFT);
      chunks.at(from.x, from.z).concrete.polygon(
        [corner(from, -SLEEPER_HALF), corner(from, SLEEPER_HALF), corner(end, SLEEPER_HALF), corner(end, -SLEEPER_HALF)],
        SQUARE,
        SLEEPER,
      );
    });
  }
}

export function addBanks(
  chunks: TileBatches,
  streams: ReadonlyArray<{ readonly points: readonly ScenePoint[]; readonly width: number }>,
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  for (const { points, width } of streams) {
    walk(points, BANK_STEP, (from, to, sideX, sideZ) => {
      if (!site.isClearOfRoads(from, 0.4) || !site.isClearOfRoads(to, 0.4)) return;
      const { concrete } = chunks.at(from.x, from.z);
      for (const side of [-width / 2, width / 2]) {
        const at = ({ x, z }: ScenePoint): Vec3 => [x + sideX * side, getElevationAt(x + sideX * side, z + sideZ * side), z + sideZ * side];
        addBeam(concrete, at(from), at(to), 0.22, 0.5, BANK, false);
      }
    });
  }
}
