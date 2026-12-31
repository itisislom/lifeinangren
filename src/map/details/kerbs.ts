import * as THREE from "three";
import type { RoadData } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { RoadCorner } from "../roadCorners";
import { addBeam } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import { kerbLines } from "./kerbLines";

type ElevationFn = (x: number, z: number) => number;

const KERB_WIDTH = 0.1;
const KERB_HEIGHT = 0.3;
const KERB_LIFT = 0.04;
const LONGEST = 5;

const WHITE = new THREE.Color(0xcfccc2);

export function addKerbs(chunks: ChunkedBatches, site: SiteIndex, corners: readonly RoadCorner[], getElevationAt: ElevationFn, isKerbed?: (road: RoadData) => boolean): void {
  const top = (x: number, z: number): [number, number, number] => [x, getElevationAt(x, z) + KERB_LIFT, z];
  for (const line of kerbLines(site, corners, KERB_WIDTH / 2, isKerbed)) {
    for (let i = 0; i + 1 < line.length; i++) {
      const from = line[i]!;
      const to = line[i + 1]!;
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const count = Math.ceil(Math.hypot(dx, dz) / LONGEST);
      for (let step = 0; step < count; step++) {
        const x = from.x + (dx * step) / count;
        const z = from.z + (dz * step) / count;
        const next = top(from.x + (dx * (step + 1)) / count, from.z + (dz * (step + 1)) / count);
        addBeam(chunks.at(x, z).plaster, top(x, z), next, KERB_WIDTH, KERB_HEIGHT, WHITE);
      }
    }
  }
}
