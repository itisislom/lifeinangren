import type * as THREE from "three";
import type { MeshBatch, Vec3 } from "./MeshBatch";

const SWAY = 1.6;

export function addSwayingWire(batch: MeshBatch, points: readonly Vec3[], radius: number, color: THREE.Color): void {
  const last = points.length - 1;
  const [from, to] = [points[0]!, points[last]!];
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const [nx, nz] = [-(to[2] - from[2]) / length, (to[0] - from[0]) / length];
  const weight = (i: number): number => SWAY * 4 * (i / last) * (1 - i / last);
  for (let i = 0; i < last; i++) {
    const [a, b] = [points[i]!, points[i + 1]!];
    for (const [x, y, z] of [[0, radius, 0], [nx * radius, 0, nz * radius]] as const) {
      const at = (p: Vec3, sign: number): Vec3 => [p[0] + x * sign, p[1] + y * sign, p[2] + z * sign];
      batch.polygon(
        [at(a, -1), at(b, -1), at(b, 1), at(a, 1)],
        [[0, weight(i)], [0, weight(i + 1)], [0, weight(i + 1)], [0, weight(i)]],
        color,
      );
    }
  }
}
