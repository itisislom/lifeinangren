import * as THREE from "three";
import type { MeshBatch, Uv, Vec3 } from "./MeshBatch";

const forward = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const X_AXIS = new THREE.Vector3(1, 0, 0);

function setFrame(a: Vec3, b: Vec3): number {
  forward.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const length = forward.length();
  forward.divideScalar(length);
  side.crossVectors(THREE.Object3D.DEFAULT_UP, forward);
  if (side.lengthSq() < 1e-6) side.copy(X_AXIS);
  side.normalize();
  up.crossVectors(forward, side);
  return length;
}

export function addBeam(
  batch: MeshBatch,
  a: Vec3,
  b: Vec3,
  width: number,
  height: number,
  color: THREE.Color,
  capped = true,
): void {
  const length = setFrame(a, b);
  const at = (end: Vec3, s: number, u: number): Vec3 => [
    end[0] + side.x * s * width + up.x * u * height,
    end[1] + side.y * s * width + up.y * u * height,
    end[2] + side.z * s * width + up.z * u * height,
  ];
  const corners = [
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
    [-0.5, -0.5],
  ] as const;
  const near = corners.map(([s, u]) => at(a, s, u));
  const far = corners.map(([s, u]) => at(b, s, u));
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const breadth = i % 2 === 0 ? height : width;
    batch.polygon(
      [near[i]!, near[j]!, far[j]!, far[i]!],
      [[0, 0], [0, breadth], [length, breadth], [length, 0]],
      color,
    );
  }
  if (!capped) return;
  const cap: Uv[] = [[0, 0], [0, height], [width, height], [width, 0]];
  batch.polygon(far, cap, color);
  batch.polygon([...near].reverse(), cap, color);
}

export function addTube(
  batch: MeshBatch,
  a: Vec3,
  b: Vec3,
  radius: number,
  color: THREE.Color,
  sides = 6,
  endRadius = radius,
): void {
  const length = setFrame(a, b);
  const ring = (center: Vec3, r: number): { points: Vec3[]; normals: Vec3[] } => {
    const points: Vec3[] = [];
    const normals: Vec3[] = [];
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const normal: Vec3 = [side.x * c + up.x * s, side.y * c + up.y * s, side.z * c + up.z * s];
      normals.push(normal);
      points.push([center[0] + normal[0] * r, center[1] + normal[1] * r, center[2] + normal[2] * r]);
    }
    return { points, normals };
  };
  batch.band(ring(a, radius), ring(b, endRadius), Math.PI * 2 * radius, length, color);
}

export function addPost(
  batch: MeshBatch,
  x: number,
  z: number,
  bottom: number,
  top: number,
  radius: number,
  color: THREE.Color,
  sides = 6,
): void {
  addTube(batch, [x, bottom, z], [x, top, z], radius, color, sides);
}
