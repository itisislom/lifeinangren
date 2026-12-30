import * as THREE from "three";
import type { MeshBatch, Vec3 } from "./MeshBatch";

const tangent = new THREE.Vector3();
const previous = new THREE.Vector3();
const following = new THREE.Vector3();
const miter = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const spoke = new THREE.Vector3();
const turn = new THREE.Quaternion();
const X_AXIS = new THREE.Vector3(1, 0, 0);

function direct(target: THREE.Vector3, a: Vec3, b: Vec3): number {
  target.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const length = target.length();
  target.divideScalar(length);
  return length;
}

function ringAt(center: Vec3, plane: THREE.Vector3, radius: number, sides: number): { points: Vec3[]; normals: Vec3[] } {
  const points: Vec3[] = [];
  const normals: Vec3[] = [];
  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    spoke.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
    normals.push([spoke.x, spoke.y, spoke.z]);
    spoke.multiplyScalar(radius);
    spoke.addScaledVector(tangent, -spoke.dot(plane) / tangent.dot(plane));
    points.push([center[0] + spoke.x, center[1] + spoke.y, center[2] + spoke.z]);
  }
  return { points, normals };
}

export function sweepTube(
  batchAt: (x: number, z: number) => MeshBatch,
  corners: readonly Vec3[],
  radius: number,
  color: THREE.Color,
  sides: number,
): void {
  const path = corners.filter((point, i) => {
    const before = corners[i - 1];
    return !before || Math.hypot(point[0] - before[0], point[1] - before[1], point[2] - before[2]) > 0.01;
  });
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!;
    const b = path[i + 1]!;
    const length = direct(tangent, a, b);
    if (i === 0) {
      side.crossVectors(THREE.Object3D.DEFAULT_UP, tangent);
      if (side.lengthSq() < 1e-6) side.copy(X_AXIS);
      side.normalize();
      previous.copy(tangent);
    } else {
      side.applyQuaternion(turn.setFromUnitVectors(previous, tangent));
    }
    up.crossVectors(tangent, side);
    miter.copy(previous).add(tangent).normalize();
    const start = ringAt(a, miter, radius, sides);
    const after = path[i + 2];
    if (after) direct(following, b, after);
    else following.copy(tangent);
    miter.copy(following).add(tangent).normalize();
    const end = ringAt(b, miter, radius, sides);
    batchAt(a[0], a[2]).band(start, end, Math.PI * 2 * radius, length, color);
    previous.copy(tangent);
  }
}
