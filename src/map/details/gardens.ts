import * as THREE from "three";
import { randomFrom } from "../buildings/buildingStyles";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import { streetPoint } from "../streetGrid";
import type { Garden } from "./layout";

type ElevationFn = (x: number, z: number) => number;

const HEDGE = 1.6;
const RIDGE_STEP = 1.05;
const RIDGE_WIDTH = 0.62;
const PIECE = 1.4;
const PLANT_STEP = 0.42;
const SOIL = [0x5d4836, 0x67503c, 0x554131].map((hex) => new THREE.Color(hex));
const GREENS = [0x4f7a35, 0x5f8a3d, 0x3f6a30, 0x769a48].map((hex) => new THREE.Color(hex));
const STAKE = new THREE.Color(0x8a7355);
const TOMATO = new THREE.Color(0xb5402c);

export function addGardens(chunks: ChunkedBatches, gardens: readonly Garden[], getElevationAt: ElevationFn): void {
  gardens.forEach(({ along: [a0, a1], across: [c0, c1] }, index) => {
    const at = (along: number, across: number, up: number): Vec3 => {
      const { x, z } = streetPoint(along, across);
      return [x, getElevationAt(x, z) + up, z];
    };
    const center = streetPoint((a0 + a1) / 2, (c0 + c1) / 2);
    const { concrete, paint, plants } = chunks.at(center.x, center.z);
    const roll = (key: number): number => randomFrom(5100 + index, key);
    const ridges = Math.floor((a1 - a0 - HEDGE * 2) / RIDGE_STEP);
    for (let ridge = 0; ridge < ridges; ridge++) {
      const along = a0 + HEDGE + (ridge + 0.5) * RIDGE_STEP;
      const [from, to] = [c0 + HEDGE, c1 - HEDGE];
      const pieces = Math.ceil((to - from) / PIECE);
      for (let i = 0; i < pieces; i++) {
        const start = from + ((to - from) * i) / pieces;
        const end = from + ((to - from) * (i + 1)) / pieces;
        addBeam(concrete, at(along, start, 0.02), at(along, end, 0.02), RIDGE_WIDTH, 0.26, SOIL[(ridge + i) % SOIL.length]!);
      }
      const isTall = ridge % 3 === 1;
      for (let across = from + 0.3, i = 0; across < to - 0.2; across += PLANT_STEP, i++) {
        const key = ridge * 400 + i * 4;
        if (roll(key) < 0.12) continue;
        const green = GREENS[Math.floor(roll(key + 1) * GREENS.length)]!;
        const height = isTall ? 0.75 + roll(key + 2) * 0.35 : 0.2 + roll(key + 2) * 0.16;
        const spread = isTall ? 0.15 : 0.17;
        if (isTall && i % 2 === 1) continue;
        for (let leaf = 0; leaf < 4; leaf++) {
          const angle = roll(key + 3) * 6 + leaf * 1.57;
          const reach = spread * (0.8 + roll(key + 2) * 0.6);
          const [du, dv] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
          const low = isTall ? height * 0.35 : 0.12;
          addTube(plants, at(along, across, low), at(along + du, across + dv, height + 0.06 * leaf), 0.03, green, 4, 0.09);
        }
        if (!isTall) continue;
        addTube(paint, at(along, across, 0), at(along, across, height + 0.3), 0.014, STAKE, 4);
        if (roll(key + 1) > 0.5) addTube(paint, at(along + 0.09, across, height * 0.6), at(along + 0.09, across, height * 0.6 + 0.06), 0.035, TOMATO, 5);
      }
    }
  });
}
