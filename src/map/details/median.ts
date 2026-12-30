import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";

type ElevationFn = (x: number, z: number) => number;

export interface Median {
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  readonly width: number;
}

export const MEDIANS: readonly Median[] = [{ from: [268.7, -403], to: [465, -71.6], width: 5.6 }];

const PIECE = 3;
const LIFT = 0.2;
const KERB = 0.22;
const LAMP_EVERY = 9;
const PLINTH = { size: 1.1, height: 0.42 } as const;
const POLE_HEIGHT = 8.2;
const ARM = 1.9;

const KERB_COLOR = new THREE.Color(0xc9c6bd);
const LIGHT_TILE = new THREE.Color(0xc4bfb3);
const DARK_TILE = new THREE.Color(0x9c8f86);
const WARM_TILE = new THREE.Color(0xb08a78);
const PLINTH_COLOR = new THREE.Color(0xd2cfc6);
const POLE = new THREE.Color(0x3d4a49);
const LAMP = new THREE.Color(0xf1efe2);

export function medianRing({ from, to, width }: Median): ScenePoint[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [nx, nz] = [((from[1] - to[1]) / length) * (width / 2), ((to[0] - from[0]) / length) * (width / 2)];
  return [
    { x: from[0] + nx, z: from[1] + nz },
    { x: to[0] + nx, z: to[1] + nz },
    { x: to[0] - nx, z: to[1] - nz },
    { x: from[0] - nx, z: from[1] - nz },
  ];
}

type Place = (along: number, across: number, up: number) => Vec3;

function addPaving(chunks: ChunkedBatches, at: Place, start: number, end: number, width: number, index: number): void {
  const [x, , z] = at(start, 0, 0);
  const { concrete, plaster } = chunks.at(x, z);
  const half = width / 2;
  for (const side of [-1, 1]) {
    const across = side * (half - KERB / 2);
    addBeam(plaster, at(start, across, LIFT / 2 - 0.12), at(end, across, LIFT / 2 - 0.12), KERB, LIFT + 0.3, KERB_COLOR);
  }
  const tile = (a: number, b: number, c: number, d: number, color: THREE.Color): void =>
    concrete.polygon(
      [at(a, c, LIFT), at(a, d, LIFT), at(b, d, LIFT), at(b, c, LIFT)],
      [[a, c], [a, d], [b, d], [b, c]],
      color,
    );
  const inner = half - KERB;
  const band = 0.75;
  const middle = (start + end) / 2;
  for (const [a, b, isEven] of [[start, middle, true], [middle, end, false]] as const) {
    tile(a, b, -inner, -band, isEven ? LIGHT_TILE : DARK_TILE);
    tile(a, b, -band, band, (index % 2 === 0) === isEven ? WARM_TILE : LIGHT_TILE);
    tile(a, b, band, inner, isEven ? DARK_TILE : LIGHT_TILE);
  }
}

function addLamp(chunks: ChunkedBatches, at: Place, along: number): void {
  const [x, , z] = at(along, 0, 0);
  const { paint, plaster, concrete } = chunks.at(x, z);
  const { size, height } = PLINTH;
  const half = size / 2;
  addBeam(plaster, at(along - half - 0.2, 0, LIFT + 0.05), at(along + half + 0.2, 0, LIFT + 0.05), size + 0.4, 0.18, KERB_COLOR);
  addBeam(concrete, at(along - half, 0, LIFT + height / 2), at(along + half, 0, LIFT + height / 2), size, height, PLINTH_COLOR);
  const base = LIFT + height;
  addTube(paint, at(along, 0, base), at(along, 0, base + 0.9), 0.17, POLE, 10, 0.12);
  addTube(paint, at(along, 0, base + 0.9), at(along, 0, base + POLE_HEIGHT), 0.105, POLE, 8, 0.07);
  for (const side of [-1, 1]) {
    const top = base + POLE_HEIGHT;
    addTube(paint, at(along, 0, top - 0.5), at(along, side * ARM * 0.55, top + 0.12), 0.045, POLE, 6);
    addTube(paint, at(along, side * ARM * 0.55, top + 0.12), at(along, side * ARM, top + 0.2), 0.045, POLE, 6);
    addBeam(paint, at(along, side * (ARM - 0.1), top + 0.24), at(along, side * (ARM + 0.75), top + 0.27), 0.32, 0.11, POLE);
    addBeam(paint, at(along, side * ARM, top + 0.17), at(along, side * (ARM + 0.65), top + 0.2), 0.24, 0.05, LAMP);
  }
}

export function addMedians(
  chunks: ChunkedBatches,
  medians: readonly Median[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  for (const median of medians) {
    const { from, to, width } = median;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const point = (along: number, across: number): ScenePoint => ({
      x: from[0] + dx * along - dz * across,
      z: from[1] + dz * along + dx * across,
    });
    const at: Place = (along, across, up) => {
      const { x, z } = point(along, across);
      const middle = point(along, 0);
      return [x, getElevationAt(middle.x, middle.z) + up, z];
    };
    const count = Math.round(length / PIECE);
    const piece = length / count;
    for (let i = 0; i < count; i++) {
      addPaving(chunks, at, i * piece, (i + 1) * piece, width, i);
      if (i % LAMP_EVERY !== Math.floor(LAMP_EVERY / 2)) continue;
      const along = (i + 0.5) * piece;
      addLamp(chunks, at, along);
      const half = PLINTH.size / 2;
      site.solids.addRing([point(along - half, -half), point(along + half, -half), point(along + half, half), point(along - half, half)]);
    }
    const levels = 6;
    for (let i = 0; i < count; i += levels) {
      const [a, b] = [i * piece, Math.min(count, i + levels) * piece];
      const ring = [point(a, -width / 2), point(b, -width / 2), point(b, width / 2), point(a, width / 2)];
      const middle = point((a + b) / 2, 0);
      site.solids.addPlatform(ring, getElevationAt(middle.x, middle.z) + LIFT);
    }
  }
}
