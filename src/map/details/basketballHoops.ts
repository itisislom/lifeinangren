import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { Hoop } from "./layout";

type ElevationFn = (x: number, z: number) => number;
type Local = readonly [forward: number, up: number, side: number];

const TUBE = 0.045;
const THIN = 0.028;
const DECK = 2.75;
const HALF_BASE = 0.75;
const HALF_TOP = 0.42;
const UPPER = [[-0.42, DECK], [-0.3, 3.4], [0.05, 3.85], [0.6, 4.12], [1.3, 4.14], [2.1, 4.02], [3, 3.88]] as const;
const LOWER = [[0.42, DECK], [0.52, 3.12], [0.8, 3.36], [1.15, 3.42], [1.6, 3.36], [2.3, 3.24], [3, 3.1]] as const;
const BOARD = { forward: 3.08, bottom: 2.9, top: 3.95, half: 0.9, planks: 12 } as const;
const RING = { height: 3.05, radius: 0.23, sides: 12 } as const;
const CLEARANCE = 2.2;

const WHITE = new THREE.Color(0xe9e9e4);
const WOOD = new THREE.Color(0x8d7a63);
const FACE = new THREE.Color(0xdedcd3);
const ORANGE = new THREE.Color(0xc05a2c);

export function addBasketballHoops(
  chunks: ChunkedBatches,
  hoops: readonly Hoop[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  for (const { at: base, toward } of hoops) {
    const { paint } = chunks.at(base.x, base.z);
    const length = Math.hypot(toward.x - base.x, toward.z - base.z);
    const ahead = { x: (toward.x - base.x) / length, z: (toward.z - base.z) / length };
    const place = (forward: number, side: number): ScenePoint => ({
      x: base.x + ahead.x * forward - ahead.z * side,
      z: base.z + ahead.z * forward + ahead.x * side,
    });
    const ground = getElevationAt(base.x, base.z);
    const at = ([forward, up, side]: Local): Vec3 => {
      const { x, z } = place(forward, side);
      return [x, ground + up, z];
    };
    const tube = (a: Local, b: Local, radius = TUBE, color = WHITE): void => {
      addTube(paint, at(a), at(b), radius, color, 6);
    };
    const leg = (end: number, side: number, height: number): Local => {
      const share = height / DECK;
      const half = HALF_BASE + (HALF_TOP - HALF_BASE) * share;
      return [end * half, height, side * half];
    };
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) tube(leg(end, side, -0.2), leg(end, side, DECK));
      for (const height of [0.18, 1.45, DECK]) tube(leg(-1, side, height), leg(1, side, height), THIN);
      tube(leg(-1, side, 0.18), leg(1, side, 1.45), THIN);
      tube(leg(1, side, 1.45), leg(-1, side, DECK), THIN);
      for (const chord of [UPPER, LOWER]) {
        for (let i = 0; i + 1 < chord.length; i++) {
          tube([...chord[i]!, side * HALF_TOP], [...chord[i + 1]!, side * HALF_TOP]);
        }
      }
      for (let i = 1; i < UPPER.length; i++) {
        tube([...UPPER[i]!, side * HALF_TOP], [...LOWER[i]!, side * HALF_TOP], THIN);
        tube([...LOWER[i - 1]!, side * HALF_TOP], [...UPPER[i]!, side * HALF_TOP], THIN);
      }
    }
    for (const end of [-1, 1]) {
      for (const height of [0.18, 1.45, DECK]) tube(leg(end, -1, height), leg(end, 1, height), THIN);
      tube(leg(end, -1, 0.18), leg(end, 1, 1.45), THIN);
    }
    for (const chord of [UPPER, LOWER]) {
      for (const [forward, up] of chord.slice(1)) tube([forward, up, -HALF_TOP], [forward, up, HALF_TOP], THIN);
    }
    const { forward, bottom, top, half, planks } = BOARD;
    const step = (half * 2) / planks;
    for (let i = 0; i < planks; i++) {
      const side = -half + (i + 0.5) * step;
      addBeam(paint, at([forward, bottom, side]), at([forward, top, side]), step * 0.94, 0.04, WOOD);
    }
    addBeam(paint, at([forward + 0.04, (bottom + top) / 2, -half]), at([forward + 0.04, (bottom + top) / 2, half]), 0.02, top - bottom, FACE);
    const rim = (i: number): Local => {
      const angle = (i / RING.sides) * Math.PI * 2;
      return [forward + 0.16 + RING.radius * (1 + Math.cos(angle)), RING.height, RING.radius * Math.sin(angle)];
    };
    for (let i = 0; i < RING.sides; i++) tube(rim(i), rim(i + 1), 0.014, ORANGE);
    for (const side of [-0.1, 0.1]) tube([forward, RING.height, side], [forward + 0.2, RING.height, side], 0.014, ORANGE);
    const feet = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    site.solids.addRing(feet.map(([end, side]) => place(end * HALF_BASE, side * HALF_BASE)));
    site.addSpot(base, CLEARANCE);
  }
}
