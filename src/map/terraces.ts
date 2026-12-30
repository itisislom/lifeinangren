import * as THREE from "three";
import type { ScenePoint } from "../types";
import { isInsideRing } from "./ringGeometry";
import { distanceToLine } from "./roadGeometry";

const LEVEL_MARGIN = 1.2;
const SLOPE = 0.16;
const EASE = 1;
const REACH = 7;
const CELL = 0.7;

export class Terrace {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  private readonly closed: readonly ScenePoint[];

  constructor(
    private readonly ring: readonly ScenePoint[],
    readonly level: number,
  ) {
    const xs = ring.map((p) => p.x);
    const zs = ring.map((p) => p.z);
    this.minX = Math.min(...xs) - REACH;
    this.maxX = Math.max(...xs) + REACH;
    this.minZ = Math.min(...zs) - REACH;
    this.maxZ = Math.max(...zs) + REACH;
    this.closed = [...ring, ring[0]!];
  }

  heightAt(x: number, z: number): number {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return -Infinity;
    const point = { x, z };
    const away = isInsideRing(point, this.ring) ? 0 : Math.max(distanceToLine(point, this.closed) - LEVEL_MARGIN, 0);
    return this.level - (SLOPE * away * away) / (away + EASE);
  }
}

export function buildTerraces(terraces: readonly Terrace[], groundAt: (x: number, z: number) => number, material: THREE.Material): THREE.Mesh[] {
  return terraces.map((terrace, index) => {
    const { minX, maxX, minZ, maxZ } = terrace;
    const cols = Math.ceil((maxX - minX) / CELL);
    const rows = Math.ceil((maxZ - minZ) / CELL);
    const positions: number[] = [];
    const uvs: number[] = [];
    const isRaised: boolean[] = [];
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const x = minX + ((maxX - minX) * col) / cols;
        const z = minZ + ((maxZ - minZ) * row) / rows;
        const height = terrace.heightAt(x, z);
        positions.push(x, height, z);
        uvs.push(x, -z);
        isRaised.push(height > groundAt(x, z));
      }
    }
    const indices: number[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const a = row * (cols + 1) + col;
        const [b, c, d] = [a + 1, a + cols + 1, a + cols + 2];
        if (![a, b, c, d].some((i) => isRaised[i])) continue;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.name = `terrace:${index}`;
    return mesh;
  });
}
