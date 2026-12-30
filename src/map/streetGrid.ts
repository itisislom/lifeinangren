import type { ScenePoint } from "../types";

const COS = 0.866;
const SIN = 0.5;

export type StreetPoint = readonly [along: number, across: number];

export function street(along: number, across: number): readonly [x: number, z: number] {
  return [along * COS + across * SIN, across * COS - along * SIN];
}

export function streetLine(...corners: readonly StreetPoint[]): ReadonlyArray<readonly [x: number, z: number]> {
  return corners.map(([along, across]) => street(along, across));
}

export function streetPoint(along: number, across: number): ScenePoint {
  const [x, z] = street(along, across);
  return { x, z };
}
