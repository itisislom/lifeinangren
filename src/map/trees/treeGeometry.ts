import * as THREE from "three";
import { randomFrom } from "../buildings/buildingStyles";
import { MeshBatch, type Vec3 } from "../MeshBatch";
import { addTube } from "../shapes";
import type { TreeKind } from "./treeKinds";

const LEAF_CELLS = 2;
const BARK = new THREE.Color(1.5, 1.4, 1.45);
const WHITEWASH = new THREE.Color(5.2, 6.1, 9.6);
const UP = new THREE.Vector3(0, 1, 0);
const CARD_CORNERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5],
] as const;

export function createLeaves(kind: TreeKind, count: number, cardSize: number, seed: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const weights = kind.lobes.map(({ radius }) => radius[0] * radius[1]);
  const total = weights.reduce((sum, w) => sum + w, 0);
  const bottom = Math.min(...kind.lobes.map(({ center, radius }) => center[1] - radius[1]));
  const top = Math.max(...kind.lobes.map(({ center, radius }) => center[1] + radius[1]));
  const direction = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const core = new THREE.Vector3(0, bottom + (top - bottom) * 0.35, 0);

  for (let i = 0; i < count; i++) {
    const random = (k: number): number => randomFrom(seed, i * 12 + k);
    let roll = ((i + 0.5) / count) * total;
    let lobeIndex = 0;
    while (roll > weights[lobeIndex]! && lobeIndex < weights.length - 1) roll -= weights[lobeIndex++]!;
    const { center, radius } = kind.lobes[lobeIndex]!;
    const height = 1 - 2 * random(0);
    const angle = random(1) * Math.PI * 2;
    const ring = Math.sqrt(1 - height * height);
    direction.set(Math.cos(angle) * ring, height, Math.sin(angle) * ring);
    const depth = 0.62 + 0.4 * Math.sqrt(random(2));
    const x = center[0] + direction.x * radius[0] * depth;
    const y = center[1] + direction.y * radius[1] * depth;
    const z = center[2] + direction.z * radius[2] * depth;
    facing
      .copy(direction)
      .add(vertex.set(random(3) - 0.5, random(4) - 0.3, random(5) - 0.5).multiplyScalar(2.1))
      .normalize();
    right.crossVectors(UP, facing).normalize();
    up.crossVectors(facing, right);
    const spin = (random(6) - 0.5) * 1.4;
    const size = cardSize * (0.78 + 0.44 * random(7));
    const cell = Math.floor(random(8) * LEAF_CELLS * LEAF_CELLS);
    const lift = (y - bottom) / (top - bottom);
    const shade = (0.42 + 0.62 * lift) * (0.55 + 0.45 * depth) * (0.84 + 0.32 * random(9));
    const warmth = 0.92 + 0.2 * random(10);
    const first = positions.length / 3;
    for (const [a, b] of CARD_CORNERS) {
      const u = (a * Math.cos(spin) - b * Math.sin(spin)) * size;
      const v = (a * Math.sin(spin) + b * Math.cos(spin)) * size;
      vertex.set(x, y, z).addScaledVector(right, u).addScaledVector(up, v);
      positions.push(vertex.x, vertex.y, vertex.z);
      normal.copy(vertex).sub(core).normalize().addScaledVector(direction, 0.6).addScaledVector(UP, 0.25).normalize();
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(((cell % LEAF_CELLS) + a + 0.5) / LEAF_CELLS, (Math.floor(cell / LEAF_CELLS) + b + 0.5) / LEAF_CELLS);
      colors.push(kind.leafTint[0] * shade * warmth, kind.leafTint[1] * shade, kind.leafTint[2] * shade);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

export function createTrunk(kind: TreeKind, sides: number): THREE.BufferGeometry | null {
  const { trunkTop, trunkRadius, whitewash, lobes } = kind;
  if (trunkTop === 0) return null;
  const batch = new MeshBatch();
  const bend = trunkRadius * 0.9;
  const fork: Vec3 = [bend, trunkTop * 0.5, -bend * 0.6];
  addTube(batch, [0, -0.6, 0], [0, whitewash, 0], trunkRadius * 1.25, WHITEWASH, sides, trunkRadius);
  addTube(batch, [0, whitewash, 0], [0, whitewash + 0.015, 0], trunkRadius, WHITEWASH, sides, trunkRadius * 0.88);
  addTube(batch, [0, whitewash - 0.05, 0], fork, trunkRadius * 0.94, BARK, sides, trunkRadius * 0.82);
  addTube(batch, fork, [0, trunkTop, 0], trunkRadius * 0.82, BARK, sides, trunkRadius * 0.4);
  if (lobes.length === 5 && sides > 5) {
    for (const { center } of lobes.slice(1, 4)) {
      addTube(batch, fork, [center[0] * 0.8, center[1], center[2] * 0.8], trunkRadius * 0.55, BARK, 5, trunkRadius * 0.2);
    }
  }
  return batch.toGeometry();
}

export function createBillboard([width, height]: readonly [number, number]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const normal = new THREE.Vector3();
  for (let plane = 0; plane < 2; plane++) {
    const c = plane === 0 ? 1 : 0;
    const s = 1 - c;
    const first = positions.length / 3;
    for (const [a, b] of CARD_CORNERS) {
      const across = a * width;
      positions.push(across * c, (b + 0.5) * height, across * s);
      normal.set(a * 1.3 * c, 0.35 + (b + 0.5) * 0.55, a * 1.3 * s).normalize();
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(a + 0.5, b + 0.5);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}
