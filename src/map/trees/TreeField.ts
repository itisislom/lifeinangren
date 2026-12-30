import * as THREE from "three";
import { createFoliageMaterial, createLeafTexture } from "./leafMaterials";
import { createFarMaterial, createFarQuad } from "./farTree";
import { bakeFarViews } from "./farViews";
import { createLeaves, createTrunk } from "./treeGeometry";
import { TREE_KINDS, type TreeName } from "./treeKinds";
import { addDistanceFade, type FadeRange, scaleRange } from "./distanceFade";
import type { PlacedTree } from "./treePlacement";

type ElevationFn = (x: number, z: number) => number;

const NEAR: FadeRange = { appears: [-2, -1], leaves: [46, 58] };
const MIDDLE: FadeRange = { appears: [34, 46], leaves: [134, 150] };
const FAR: FadeRange = { appears: [118, 134], leaves: [9000, 9001] };
const FAR_BUSH: FadeRange = { appears: [66, 74], leaves: [180, 220] };
const BUSH_FACTOR = 0.55;
const REFRESH_DISTANCE = 3;
const FULL_LEVEL = 1;

interface Level {
  readonly range: FadeRange;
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
  range: FadeRange,
  castShadow: boolean,
  receiveShadow: boolean,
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
    mesh.receiveShadow = receiveShadow;
    return [mesh];
  });
  return { range, matrices, colors, meshes };
}

function fill(grove: Grove, { matrices, colors, meshes }: Level, isShown: (x: number, z: number) => boolean): void {
  let count = 0;
  for (let i = 0; i < grove.count; i++) {
    if (!isShown(grove.matrices[i * 16 + 12]!, grove.matrices[i * 16 + 14]!)) continue;
    for (let k = 0; k < 16; k++) matrices.array[count * 16 + k] = grove.matrices[i * 16 + k]!;
    for (let k = 0; k < 3; k++) colors.array[count * 3 + k] = grove.colors[i * 3 + k]!;
    count++;
  }
  for (const mesh of meshes) mesh.count = count;
  for (const attribute of [matrices, colors]) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}

export class TreeField {
  readonly group = new THREE.Group();
  private readonly groves: Grove[];
  private readonly lastPosition = new THREE.Vector3(Infinity, 0, Infinity);

  constructor(
    trees: readonly PlacedTree[],
    barkMap: THREE.Texture,
    createBark: () => THREE.MeshStandardMaterial,
    renderer: THREE.WebGLRenderer,
    getElevationAt: ElevationFn,
  ) {
    const leafMap = createLeafTexture();
    this.group.name = "trees";
    this.groves = (Object.keys(TREE_KINDS) as TreeName[]).flatMap((name, seed) => {
      const own = trees.filter((tree) => tree.name === name);
      if (own.length === 0) return [];
      const kind = TREE_KINDS[name];
      const nearLeaves = createLeaves(kind, kind.cards[0], kind.cardSize[0], 41 + seed);
      const middleLeaves = createLeaves(kind, kind.cards[1], kind.cardSize[1], 41 + seed);
      const trunk = createTrunk(kind, 8);
      const farViews = bakeFarViews(renderer, [[nearLeaves, leafMap], ...(trunk ? [[trunk, barkMap] as const] : [])], kind.size);
      const isBush = name === "bush";
      const near = scaleRange(NEAR, isBush ? BUSH_FACTOR : 1);
      const middle = scaleRange(MIDDLE, isBush ? BUSH_FACTOR : 1);
      const far = isBush ? FAR_BUSH : FAR;
      const faded = <T extends THREE.Material>(material: T, range: FadeRange): T => {
        addDistanceFade(material, range);
        return material;
      };
      const leaves = (range: FadeRange) => faded(createFoliageMaterial(leafMap, true), range);
      const levels = [
        createLevel([[nearLeaves, leaves(near)], [trunk, faded(createBark(), near)]], own.length, near, true, true, `${name}:near`),
        createLevel(
          [[middleLeaves, leaves(middle)], [createTrunk(kind, 5), faded(createBark(), middle)]],
          own.length,
          middle,
          !isBush,
          !isBush,
          `${name}:middle`,
        ),
        createLevel(
          [[createFarQuad(kind.size), faded(createFarMaterial(farViews, kind.size[0]), far)]],
          own.length,
          far,
          false,
          true,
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
      for (const level of grove.levels) {
        const { appears, leaves } = level.range;
        fill(grove, level, (treeX, treeZ) => {
          const distance = Math.hypot(treeX - x, treeZ - z);
          return distance > appears[0] - REFRESH_DISTANCE && distance < leaves[1] + REFRESH_DISTANCE;
        });
      }
    }
  }

  showAll(): void {
    for (const grove of this.groves) grove.levels.forEach((level, rank) => fill(grove, level, () => rank === FULL_LEVEL));
  }

  forgetViewer(): void {
    this.lastPosition.setScalar(Infinity);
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
