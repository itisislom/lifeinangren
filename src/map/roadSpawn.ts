import type { Pose, RoadData, ScenePoint } from "../types";

export function findNearestRoadPose(roads: readonly RoadData[], target: ScenePoint): Pose {
  let best: Pose | null = null;
  let bestDistance = Infinity;
  for (const { points } of roads) {
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const along = ((target.x - a.x) * dx + (target.z - a.z) * dz) / (dx * dx + dz * dz);
      const t = Math.min(Math.max(along, 0), 1);
      const x = a.x + dx * t;
      const z = a.z + dz * t;
      const distance = Math.hypot(target.x - x, target.z - z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { x, z, yaw: Math.atan2(-dx, -dz) };
      }
    }
  }
  if (!best) throw new Error("На карте нет ни одной дороги");
  return best;
}
