import * as THREE from "three";
import type { PlacedTree } from "./treeSpots";

type ElevationFn = (x: number, z: number) => number;

export interface TreeRows {
  readonly matrices: Float32Array;
  readonly colors: Float32Array;
}

export function composeTrees(trees: ReadonlyArray<Omit<PlacedTree, "name">>, getElevationAt: ElevationFn): TreeRows {
  const matrices = new Float32Array(trees.length * 16);
  const colors = new Float32Array(trees.length * 3);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  trees.forEach((tree, i) => {
    turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tree.yaw);
    position.set(tree.x, getElevationAt(tree.x, tree.z), tree.z);
    scale.set(tree.scale, tree.scale * tree.stretch, tree.scale);
    matrix.compose(position, turn, scale).toArray(matrices, i * 16);
    const light = 0.78 + tree.shade * 0.4;
    colors[i * 3] = light * (0.86 + ((tree.shade * 7.3) % 1) * 0.3);
    colors[i * 3 + 1] = light;
    colors[i * 3 + 2] = light * (0.8 + ((tree.shade * 3.7) % 1) * 0.25);
  });
  return { matrices, colors };
}
