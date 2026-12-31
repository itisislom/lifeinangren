import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";

type ElevationFn = (x: number, z: number) => number;

export interface PullUpBar {
  readonly at: ScenePoint;
  readonly angle: number;
}

const HALF = 1.1;
const HEIGHT = 2.35;
const POST = 0.04;
const BAR = 0.02;
const BLUE = new THREE.Color(0x3f9bd6);
const FOOTING = new THREE.Color(0x9c978d);

export function addPullUpBar(chunks: ChunkedBatches, { at, angle }: PullUpBar, site: SiteIndex, getElevationAt: ElevationFn): void {
  const { paint, concrete } = chunks.at(at.x, at.z);
  const spot = (side: number): ScenePoint => ({ x: at.x + Math.cos(angle) * side, z: at.z + Math.sin(angle) * side });
  const level = getElevationAt(at.x, at.z);
  const place = (side: number, y: number): Vec3 => {
    const { x, z } = spot(side);
    return [x, level + y, z];
  };
  for (const side of [-HALF, HALF]) {
    addTube(paint, place(side, -0.3), place(side, HEIGHT), POST, BLUE, 10);
    addTube(paint, place(side, HEIGHT), place(side, HEIGHT + 0.012), POST, BLUE, 10, 0.004);
    addBeam(concrete, place(side - 0.13, -0.08), place(side + 0.13, -0.08), 0.26, 0.24, FOOTING);
    site.solids.addPost(spot(side), POST);
  }
  addTube(paint, place(-HALF, HEIGHT - 0.06), place(HALF, HEIGHT - 0.06), BAR, BLUE, 10);
  site.addSpot(at, HALF + 0.3);
}
