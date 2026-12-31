import * as THREE from "three";
import { randomFrom } from "../map/buildings/buildingStyles";
import type { FenceLine } from "../map/details/fenceLines";
import { addFences } from "../map/details/fences";
import type { Vec3 } from "../map/MeshBatch";
import { addBeam } from "../map/shapes";
import type { SiteIndex } from "../map/SiteIndex";
import type { ScenePoint } from "../types";
import type { Lot } from "./cityParse";
import type { TileBatches } from "./TileBatches";

type ElevationFn = (x: number, z: number) => number;

const HALF = 11.5;
const DEPTH = 17;
const GATE_HALF = 1.6;
const GATE_SHIFT = 5;
const GATE_TOP = 2;
const WALLS = [0xb79c7c, 0xa9a59c, 0xd9d3c4, 0xa87a62, 0xc9bfa8] as const;
const GATES = [0x3f8fae, 0x3f8a5c, 0x6d4338, 0x55636b, 0x2f8074].map((hex) => new THREE.Color(hex));

export function addPrivateYards(chunks: TileBatches, lots: readonly Lot[], site: SiteIndex, getElevationAt: ElevationFn): void {
  for (const { x, z, angle, seed, front, shift } of lots) {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const at = (u: number, v: number): ScenePoint => ({ x: x + cos * (u + shift) - sin * v, z: z + sin * (u + shift) + cos * v });
    const pair = (u: number, v: number): readonly [number, number] => {
      const point = at(u, v);
      return [point.x, point.z];
    };
    const gate = randomFrom(seed, 11) < 0.5 ? GATE_SHIFT : -GATE_SHIFT;
    const color = WALLS[Math.floor(randomFrom(seed, 12) * WALLS.length)]!;
    const wall = (line: FenceLine["line"]): FenceLine => ({ kind: "blocks", color, line });
    addFences(chunks, [
      wall([pair(-HALF, front), pair(gate - GATE_HALF, front)]),
      wall([pair(gate + GATE_HALF, front), pair(HALF, front)]),
      wall([pair(-HALF, front), pair(-HALF, front - DEPTH)]),
    ], site, getElevationAt);
    const [from, to] = [at(gate - GATE_HALF, front), at(gate + GATE_HALF, front)];
    if (![from, to].every((point) => site.isClearOfRoads(point, 0.9) && site.isClearOfShapes(point, 0.1))) continue;
    const { paint } = chunks.at(from.x, from.z);
    const leaf = GATES[Math.floor(randomFrom(seed, 13) * GATES.length)]!;
    const [a, b] = [getElevationAt(from.x, from.z), getElevationAt(to.x, to.z)];
    const point = (t: number, y: number): Vec3 => [from.x + (to.x - from.x) * t, a + (b - a) * t + y, from.z + (to.z - from.z) * t];
    addBeam(paint, point(0, GATE_TOP / 2 + 0.05), point(1, GATE_TOP / 2 + 0.05), 0.06, GATE_TOP - 0.1, leaf);
    for (const t of [0, 0.5, 1]) addBeam(paint, point(t, -0.3), point(t, GATE_TOP + 0.12), 0.12, 0.12, leaf);
    site.solids.addWall(from, to, 0.05);
  }
}
