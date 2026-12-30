import * as THREE from "three";
import type { ScenePoint } from "../../types";
import { Facade } from "../buildings/Facade";
import { addCell } from "../buildings/facadeParts";
import { BUS_SIGN_CELL } from "../buildings/windowAtlas";
import type { ChunkedBatches } from "../ChunkedBatches";
import { addPost } from "../shapes";
import type { SiteIndex } from "../SiteIndex";

type ElevationFn = (x: number, z: number) => number;

const STEEL = new THREE.Color(0x8d9294);
const SIZE = 0.72;
const BOTTOM = 2.25;

export function addBusStop(
  chunks: ChunkedBatches,
  { at: { x, z }, angle }: { readonly at: ScenePoint; readonly angle: number },
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  const ground = getElevationAt(x, z);
  const batches = chunks.at(x, z);
  addPost(batches.paint, x, z, ground - 0.5, ground + BOTTOM + SIZE + 0.05, 0.038, STEEL, 8);
  const [dx, dz] = [(-Math.sin(angle) * SIZE) / 2, (Math.cos(angle) * SIZE) / 2];
  const sides = [{ x: x + dx, z: z + dz }, { x: x - dx, z: z - dz }] as const;
  for (const [from, to] of [[sides[0], sides[1]], [sides[1], sides[0]]] as const) {
    const plate = new Facade(from, to, ground);
    addCell(batches, plate, 0, SIZE, BOTTOM, BOTTOM + SIZE, BUS_SIGN_CELL, 0.05);
  }
  site.solids.addPost({ x, z }, 0.05);
  site.addSpot({ x, z }, 3);
}
