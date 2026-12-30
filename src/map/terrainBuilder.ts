import * as THREE from "three";
import type { HeightGrid } from "../types";

export function buildTerrain(grid: HeightGrid, material: THREE.Material): THREE.Mesh {
  const { originX, originZ, cellSize, cols, rows, heights } = grid;
  const positions = new Float32Array(heights.length * 3);
  const uvs = new Float32Array(heights.length * 2);
  heights.forEach((height, i) => {
    positions[i * 3] = originX + (i % cols) * cellSize;
    positions[i * 3 + 1] = height;
    positions[i * 3 + 2] = originZ + Math.floor(i / cols) * cellSize;
    uvs[i * 2] = positions[i * 3]!;
    uvs[i * 2 + 1] = -positions[i * 3 + 2]!;
  });

  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let col = 0; col < cols - 1; col++) {
      const northWest = row * cols + col;
      const northEast = northWest + 1;
      const southWest = northWest + cols;
      const southEast = southWest + 1;
      indices.push(northWest, southWest, northEast, northEast, southWest, southEast);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = "terrain";
  return mesh;
}
