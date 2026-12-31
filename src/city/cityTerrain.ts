import * as THREE from "three";
import type { HeightGrid } from "../types";
import type { CityGround } from "./CityGround";

const PIECE = 32;
const AFTER_BUILDINGS = 0.5;

function buildPiece(
  { originX, originZ, cellSize, cols, rows, heights }: HeightGrid,
  ground: CityGround,
  fromCol: number,
  fromRow: number,
  isSkipped: (x: number, z: number) => boolean,
): THREE.BufferGeometry | null {
  const across = Math.min(PIECE, cols - 1 - fromCol);
  const down = Math.min(PIECE, rows - 1 - fromRow);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= down; row++) {
    for (let col = 0; col <= across; col++) {
      const x = originX + (fromCol + col) * cellSize;
      const z = originZ + (fromRow + row) * cellSize;
      positions.push(x, heights[(fromRow + row) * cols + fromCol + col]!, z);
      normals.push(...ground.normalAt(x, z));
      uvs.push(x, -z);
      if (row === down || col === across || isSkipped(x + cellSize / 2, z + cellSize / 2)) continue;
      const northWest = row * (across + 1) + col;
      const southWest = northWest + across + 1;
      indices.push(northWest, southWest, northWest + 1, northWest + 1, southWest, southWest + 1);
    }
  }
  if (indices.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function buildCityTerrain(ground: CityGround, material: THREE.Material): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  const add = (grid: HeightGrid, isSkipped: (x: number, z: number) => boolean): void => {
    for (let row = 0; row < grid.rows - 1; row += PIECE) {
      for (let col = 0; col < grid.cols - 1; col += PIECE) {
        const geometry = buildPiece(grid, ground, col, row, isSkipped);
        if (!geometry) continue;
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = "terrain";
        mesh.renderOrder = AFTER_BUILDINGS;
        mesh.receiveShadow = true;
        meshes.push(mesh);
      }
    }
  };
  add(ground.near.grid, () => false);
  add(ground.city.grid, (x, z) => ground.isNearHome(x, z));
  return meshes;
}
