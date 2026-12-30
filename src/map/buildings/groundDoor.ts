import * as THREE from "three";
import type { SiteBatches } from "../ChunkedBatches";
import { onFloor, ROOMS } from "../rooms/roomKinds";
import type { Facade } from "./Facade";
import { addCell } from "./facadeParts";

const HEIGHT = 2.05;
const RISE = 0.12;
const DOOR_OUT = 0.08;
const STEP_OUT = 0.4;
const STEP_COLOR = new THREE.Color(0x9d978c);

export function addGroundDoor(
  batches: SiteBatches,
  facade: Facade,
  u0: number,
  u1: number,
  cell: number,
  getElevationAt: (x: number, z: number) => number,
): void {
  const grounds = [u0, (u0 + u1) / 2, u1].flatMap((u) =>
    [0, STEP_OUT].map((out) => {
      const { x, z } = facade.ground(u, out);
      return getElevationAt(x, z) - facade.baseY;
    }),
  );
  const sill = Math.max(...grounds) + RISE;
  facade.box(batches.concrete, u0 - 0.1, u1 + 0.1, Math.min(...grounds) - 0.2, sill, 0, STEP_OUT, STEP_COLOR);
  addCell(batches, facade, u0, u1, sill, sill + HEIGHT, cell, DOOR_OUT, onFloor(ROOMS.store, 0));
}
