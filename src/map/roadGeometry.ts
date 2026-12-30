import type { ScenePoint } from "../types";

export function nearestOnLine(point: ScenePoint, line: readonly ScenePoint[]): ScenePoint {
  let best = line[0]!;
  let bestDistance = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const along = ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz);
    const t = Math.min(Math.max(along, 0), 1);
    const nearest = { x: a.x + dx * t, z: a.z + dz * t };
    const distance = Math.hypot(point.x - nearest.x, point.z - nearest.z);
    if (distance >= bestDistance) continue;
    best = nearest;
    bestDistance = distance;
  }
  return best;
}

export function distanceToLine(point: ScenePoint, line: readonly ScenePoint[]): number {
  const { x, z } = nearestOnLine(point, line);
  return Math.hypot(point.x - x, point.z - z);
}
