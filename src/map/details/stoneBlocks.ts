import * as THREE from "three";
import type { ScenePoint } from "../../types";
import { randomFrom } from "../buildings/buildingStyles";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import { addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { StoneBlock } from "./layout";

type ElevationFn = (x: number, z: number) => number;

const COLUMN_STEP = 0.22;
const ROWS = 9;
const ROUGHNESS = 0.035;
const SWELL = 0.16;
const PEBBLES_PER_METER = 170;
const CEMENT = [0x8f8b83, 0x98938a, 0x86827a].map((hex) => new THREE.Color(hex));
const PEBBLES = [0x6f6b66, 0xa79f92, 0x7f756a, 0xb9b3a8, 0x5c5a58].map((hex) => new THREE.Color(hex));

export function addStoneBlocks(
  chunks: ChunkedBatches,
  blocks: readonly StoneBlock[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  blocks.forEach(({ from, to, width, height }, index) => {
    const { concrete, plaster } = chunks.at(from.x, from.z);
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const columns = Math.ceil(length / COLUMN_STEP);
    const along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
    const place = (u: number, v: number): ScenePoint => ({
      x: from.x + along.x * u - along.z * v,
      z: from.z + along.z * u + along.x * v,
    });
    const roll = (key: number): number => randomFrom(7300 + index, key);
    const surface = (column: number, row: number): Vec3 => {
      const angle = (row / ROWS) * Math.PI;
      const wave = (k: number): number => (roll(column * 40 + row * 4 + k + 6000) - 0.5) * 2 * ROUGHNESS;
      const share = column / columns;
      const swell = 1 + SWELL * (Math.sin(share * 9 + index * 2) * 0.6 + Math.sin(share * 23 + index) * 0.4);
      const taper = Math.min(1, 0.55 + Math.min(share, 1 - share) * 4) * swell;
      const v = -Math.sign(Math.cos(angle)) * Math.sqrt(Math.abs(Math.cos(angle))) * (width / 2) * taper + wave(1);
      const u = (length * column) / columns + wave(2);
      const { x, z } = place(u, v);
      const isFoot = row === 0 || row === ROWS;
      const up = isFoot ? -0.15 : Math.sqrt(Math.sin(angle)) * height * taper + wave(3);
      return [x, getElevationAt(x, z) + up, z];
    };
    for (let column = 0; column < columns; column++) {
      for (let row = 0; row < ROWS; row++) {
        const color = CEMENT[Math.floor(roll(900 + column * 5 + row) * CEMENT.length)]!;
        const u = (length * column) / columns;
        const step = length / columns;
        concrete.polygon(
          [surface(column, row), surface(column, row + 1), surface(column + 1, row + 1), surface(column + 1, row)],
          [[u, row * 0.16], [u, (row + 1) * 0.16], [u + step, (row + 1) * 0.16], [u + step, row * 0.16]],
          color,
        );
      }
    }
    for (const [column, order] of [[0, 1], [columns, -1]] as const) {
      const cap = Array.from({ length: ROWS + 1 }, (_, row) => surface(column, order === 1 ? ROWS - row : row));
      concrete.polygon(cap, cap.map(([x, y, z]) => [x + z, y] as const), CEMENT[0]!);
    }
    const count = Math.round(length * PEBBLES_PER_METER);
    for (let i = 0; i < count; i++) {
      const key = 2000 + i * 5;
      const column = Math.min(columns - 1, Math.floor(roll(key) * columns));
      const row = Math.min(ROWS - 1, Math.floor(roll(key + 1) * ROWS));
      const [s, t] = [roll(key + 2), roll(key + 3)];
      const [a, b, c, d] = [surface(column, row), surface(column, row + 1), surface(column + 1, row + 1), surface(column + 1, row)];
      const mix = (k: 0 | 1 | 2): number => (a[k] * (1 - t) + b[k] * t) * (1 - s) + (d[k] * (1 - t) + c[k] * t) * s;
      const size = 0.015 + roll(key + 4) ** 2 * 0.04;
      const [x, y, z] = [mix(0), mix(1), mix(2)];
      const color = PEBBLES[Math.floor(roll(key + 4) * 97) % PEBBLES.length]!;
      addTube(plaster, [x, y, z], [x, y - size * 0.7, z], size, color, 5, size * 0.2);
      addTube(plaster, [x, y, z], [x, y + size * 0.7, z], size, color, 5, size * 0.2);
    }
    const ring = [place(0, -width / 2), place(length, -width / 2), place(length, width / 2), place(0, width / 2)];
    site.solids.addRing(ring);
    site.addShape(ring);
  });
}
