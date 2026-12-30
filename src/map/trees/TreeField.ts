import * as THREE from "three";
import { createFoliageMaterial, createLeafTexture } from "./leafMaterials";
import { bakeImpostor } from "./impostor";
import { createBillboard, createLeaves, createTrunk } from "./treeGeometry";
import { TREE_KINDS, type TreeName } from "./treeKinds";
import type { PlacedTree } from "./treePlacement";

type ElevationFn = (x: number, z: number) => number;

const NEAR_DISTANCE = 42;
const MIDDLE_DISTANCE = 108;
const BUSH_FACTOR = 0.55;
const BUSH_LIMIT = 220;
const REFRESH_DISTANCE = 3;

interface Level {
  readonly limit: number;
  readonly matrices: THREE.InstancedBufferAttribute;
  readonly colors: THREE.InstancedBufferAttribute;
  readonly meshes: readonly THREE.InstancedMesh[];
}

interface Grove {
  readonly count: number;
  readonly matrices: Float32Array;
  readonly colors: Float32Array;
  readonly levels: readonly Level[];
}

function createLevel(
  parts: ReadonlyArray<readonly [THREE.BufferGeometry | null, THREE.Material]>,
  count: number,
  limit: number,
  castShadow: boolean,
  name: string,
): Level {
  const matrices = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16).setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const meshes = parts.flatMap(([geometry, material], i) => {
    if (!geometry) return [];
    const mesh = new THREE.InstancedMesh(geometry, material, 0);
    mesh.instanceMatrix = matrices;
    if (i === 0) mesh.instanceColor = colors;
    mesh.name = `${name}:${i}`;
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    return [mesh];
  });
  return { limit, matrices, colors, meshes };
}

export class TreeField {
  readonly group = new THREE.Group();
  private readonly groves: Grove[];
  private readonly lastPosition = new THREE.Vector3(Infinity, 0, Infinity);

  constructor(
    trees: readonly PlacedTree[],
    barkMaterial: THREE.MeshStandardMaterial,
    renderer: THREE.WebGLRenderer,
    getElevationAt: ElevationFn,
  ) {
    const leafMap = createLeafTexture();
    const foliage = createFoliageMaterial(leafMap, true);
    this.group.name = "trees";
    this.groves = (Object.keys(TREE_KINDS) as TreeName[]).flatMap((name, seed) => {
      const own = trees.filter((tree) => tree.name === name);
      if (own.length === 0) return [];
      const kind = TREE_KINDS[name];
      const nearLeaves = createLeaves(kind, kind.cards[0], kind.cardSize[0], 41 + seed);
      const middleLeaves = createLeaves(kind, kind.cards[1], kind.cardSize[1], 41 + seed);
      const trunk = createTrunk(kind, 8);
      const impostor = bakeImpostor(
        renderer,
        [[nearLeaves, leafMap], ...(trunk ? [[trunk, barkMaterial.map] as const] : [])],
        kind.size,
      );
      const factor = name === "bush" ? BUSH_FACTOR : 1;
      const levels = [
        createLevel([[nearLeaves, foliage], [trunk, barkMaterial]], own.length, NEAR_DISTANCE * factor, true, `${name}:near`),
        createLevel(
          [[middleLeaves, foliage], [createTrunk(kind, 5), barkMaterial]],
          own.length,
          MIDDLE_DISTANCE * factor,
          name !== "bush",
          `${name}:middle`,
        ),
        createLevel(
          [[createBillboard(kind.size), createFoliageMaterial(impostor, false)]],
          own.length,
          name === "bush" ? BUSH_LIMIT : Infinity,
          false,
          `${name}:far`,
        ),
      ];
      for (const level of levels) this.group.add(...level.meshes);
      return [{ ...this.placeAll(own, getElevationAt), levels }];
    });
  }

  update({ x, z }: THREE.Vector3): void {
    if (Math.hypot(x - this.lastPosition.x, z - this.lastPosition.z) < REFRESH_DISTANCE) return;
    this.lastPosition.set(x, 0, z);
    for (const grove of this.groves) {
      const { levels } = grove;
      for (const level of levels) for (const mesh of level.meshes) mesh.count = 0;
      for (let i = 0; i < grove.count; i++) {
        const distance = Math.hypot(grove.matrices[i * 16 + 12]! - x, grove.matrices[i * 16 + 14]! - z);
        let rank = 0;
        while (rank < levels.length && distance >= levels[rank]!.limit) rank++;
        const level = levels[rank];
        if (!level) continue;
        const slot = level.meshes[0]!.count;
        for (let k = 0; k < 16; k++) level.matrices.array[slot * 16 + k] = grove.matrices[i * 16 + k]!;
        for (let k = 0; k < 3; k++) level.colors.array[slot * 3 + k] = grove.colors[i * 3 + k]!;
        for (const mesh of level.meshes) mesh.count = slot + 1;
      }
      for (const level of levels) {
        level.matrices.needsUpdate = true;
        level.colors.needsUpdate = true;
      }
    }
  }

  private placeAll(trees: readonly PlacedTree[], getElevationAt: ElevationFn): Omit<Grove, "levels"> {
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
    return { count: trees.length, matrices, colors };
  }
}
