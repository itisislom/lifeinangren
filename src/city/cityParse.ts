import type { BuildingData, RoadData, ScenePoint } from "../types";
import { type CityBuilding, type CityLine, FACADES, LOT_FIELDS, ROOFS } from "./cityTypes";

const BALLAST_WIDTH = 3.4;
const LOT_HEIGHT = 3.1;
const LOT_LOOKS = 10;
const LOT_FRONT = 2;
const SOLID = "city/house";

export function toPoints(flat: readonly number[]): ScenePoint[] {
  return Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2]!, z: flat[i * 2 + 1]! }));
}

export function toRoad({ i, h, w, p }: CityLine): RoadData {
  return { id: i, highway: h, width: w, points: toPoints(p) };
}

export function ballast(rails: ReadonlyArray<readonly number[]>): RoadData[] {
  return rails.map((line, i) => ({ id: `rail/${i}`, highway: "rail", width: BALLAST_WIDTH, points: toPoints(line) }));
}

export function toBuilding({ i, h, f, c, r, e, w, s, o, q = [] }: CityBuilding): BuildingData {
  return {
    id: i,
    kind: "yes",
    houseNumber: null,
    height: h,
    polygons: [{ outer: toPoints(o), holes: q.map(toPoints) }],
    look: { facade: FACADES[f]!, roof: ROOFS[r]!, palette: c, entranceEdge: e < 0 ? null : e, ...(w === undefined ? {} : { wallColor: w }), ...(s === undefined ? {} : { roofColor: s }) },
  };
}

export interface Lot extends ScenePoint {
  readonly angle: number;
  readonly seed: number;
  readonly front: number;
  readonly shift: number;
  readonly house: BuildingData;
}

export function toLots(flat: readonly number[]): Lot[] {
  return Array.from({ length: flat.length / LOT_FIELDS }, (_, i) => {
    const [x, z, turn, long, deep, seed, front, shift] = flat.slice(i * LOT_FIELDS, (i + 1) * LOT_FIELDS) as [
      number, number, number, number, number, number, number, number,
    ];
    const angle = turn / 1000;
    const [ux, uz, vx, vz] = [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle)];
    const at = (u: number, v: number): ScenePoint => ({
      x: x + (ux * u * long + vx * v * deep) / 20,
      z: z + (uz * u * long + vz * v * deep) / 20,
    });
    return {
      x, z, angle, seed, front: front / 10, shift: shift / 10,
      house: {
        id: `${SOLID}/${seed}`,
        kind: "house",
        houseNumber: null,
        height: LOT_HEIGHT,
        polygons: [{ outer: [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], holes: [] }],
        look: { facade: "plain", roof: seed % 3 === 0 ? "hip" : "gable", palette: seed % LOT_LOOKS, entranceEdge: LOT_FRONT },
      },
    };
  });
}
