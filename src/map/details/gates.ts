import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import { addBeam } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { Gate } from "./fenceLines";

type ElevationFn = (x: number, z: number) => number;

const POST = 0.16;
const POST_HEIGHT = 2.15;
const LEAF_HEIGHT = 1.75;
const LEAF_SHARE = 0.46;
const BARS = 7;
const SWING = 1.25;

export function addGates(chunks: ChunkedBatches, gates: readonly Gate[], site: SiteIndex, getElevationAt: ElevationFn): void {
  for (const { color: hex, from, to } of gates) {
    const color = new THREE.Color(hex);
    const width = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const { paint } = chunks.at(from[0], from[1]);
    for (const [[x, z], heading] of [[from, angle + SWING], [to, angle + Math.PI - SWING]] as const) {
      const ground = getElevationAt(x, z);
      const leaf = width * LEAF_SHARE;
      const place = (distance: number): ScenePoint => ({ x: x + Math.cos(heading) * distance, z: z + Math.sin(heading) * distance });
      const at = (distance: number, y: number): Vec3 => {
        const point = place(distance);
        return [point.x, ground + y, point.z];
      };
      addBeam(paint, at(0, -0.4), at(0, POST_HEIGHT), POST, POST, color);
      for (const y of [0.2, 0.95, LEAF_HEIGHT]) addBeam(paint, at(0, y), at(leaf, y), 0.05, 0.06, color);
      for (let bar = 1; bar <= BARS; bar++) {
        const distance = (leaf * bar) / BARS;
        addBeam(paint, at(distance, 0.2), at(distance, LEAF_HEIGHT + (bar === BARS ? 0.05 : 0.12)), 0.03, 0.03, color);
      }
      site.solids.addPost({ x, z }, POST / 2);
      site.solids.addWall({ x, z }, place(leaf), 0.04);
    }
  }
}
