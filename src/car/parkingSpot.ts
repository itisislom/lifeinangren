import type { Pose, RoadData } from "../types";
import { CAR } from "./carConfig";
import { findContact } from "./carCollision";
import type { CarSurface } from "./CarPhysics";

const KERB_GAP = 0.2;
const DOOR_ROOM = 0.3;
const NARROWEST = 3.8;
const NEAR = 5;
const FAR = 45;
const WANTED_DISTANCE = 9;

export function isPoseClear(surface: CarSurface, { x, z, yaw }: Pose, margin: number): boolean {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return surface.obstaclesNear(x, z, CAR.halfLength + margin + 1).every(({ ax, az, dx, dz, radius }) => {
    const r0 = (ax - x) * cos - (az - z) * sin;
    const a0 = -(ax - x) * sin - (az - z) * cos;
    return !findContact(r0, a0, r0 + dx * cos - dz * sin, a0 - dx * sin - dz * cos, radius + margin);
  });
}

export function findParkingSpot(roads: readonly RoadData[], near: Pose, surface: CarSurface): Pose {
  let best: Pose = near;
  let bestCost = Infinity;
  for (const { points, width } of roads) {
    if (width < NARROWEST) continue;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const ahead = { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
      for (let along = 3; along < length - 3; along += 1) {
        for (const way of [1, -1]) {
          const side = width / 2 - CAR.halfWidth - KERB_GAP;
          const x = a.x + ahead.x * along - ahead.z * way * side;
          const z = a.z + ahead.z * along + ahead.x * way * side;
          const distance = Math.hypot(x - near.x, z - near.z);
          if (distance < NEAR || distance > FAR) continue;
          const inView = (-(x - near.x) * Math.sin(near.yaw) - (z - near.z) * Math.cos(near.yaw)) / distance;
          const cost = Math.abs(distance - WANTED_DISTANCE) + (1 - inView) * 12;
          if (cost >= bestCost) continue;
          const pose = { x, z, yaw: Math.atan2(-ahead.x * way, -ahead.z * way) };
          if (!isPoseClear(surface, pose, DOOR_ROOM)) continue;
          best = pose;
          bestCost = cost;
        }
      }
    }
  }
  return best;
}
