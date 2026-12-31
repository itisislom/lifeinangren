import * as THREE from "three";
import { createFoliageMaterial, createLeafTexture } from "./leafMaterials";
import { createFarMaterial, createFarQuad } from "./farTree";
import { bakeFarViews } from "./farViews";
import { createLeaves, createTrunk } from "./treeGeometry";
import { TREE_KINDS, type TreeName } from "./treeKinds";
import { addDistanceFade, type FadeRange, scaleRange } from "./distanceFade";
import type { TreeRows } from "./composeTrees";

const NEAR: FadeRange = { appears: [-2, -1], leaves: [46, 58] };
const MIDDLE: FadeRange = { appears: [34, 46], leaves: [134, 150] };
const FAR: FadeRange = { appears: [118, 134], leaves: [2000, 2200] };
const FAR_BUSH: FadeRange = { appears: [66, 74], leaves: [180, 220] };
const BUSH_FACTOR = 0.55;
const REFRESH_DISTANCES = [3, 6, 20] as const;
const FULL_LEVEL = 1;
const FIRST_CAPACITY = 256;
const GROWTH = 1.5;
const MATRIX = 16;
const COLOR = 3;

interface Level {
  readonly range: FadeRange;
  readonly refreshDistance: number;
  readonly meshes: readonly THREE.InstancedMesh[];
  matrices: THREE.InstancedBufferAttribute;
  colors: THREE.InstancedBufferAttribute;
  lastX: number;
  lastZ: number;
}

interface Patch extends TreeRows {
  readonly count: number;
  readonly x: number;
  readonly z: number;
  readonly reach: number;
}

interface Grove {
  readonly name: TreeName;
  readonly patches: Map<string, Patch>;
  readonly levels: readonly Level[];
}

export interface KindRows extends TreeRows {
  readonly name: TreeName;
}

function createRows(count: number, size: number): THREE.InstancedBufferAttribute {
  return new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
}

function useRows({ meshes, matrices, colors }: Level): void {
  meshes.forEach((mesh, i) => {
    mesh.instanceMatrix = matrices;
    if (i === 0) mesh.instanceColor = colors;
  });
}

function createLevel(
  parts: ReadonlyArray<readonly [THREE.BufferGeometry | null, THREE.Material]>,
  range: FadeRange,
  refreshDistance: number,
  castShadow: boolean,
  receiveShadow: boolean,
  name: string,
): Level {
  const meshes = parts.flatMap(([geometry, material], i) => {
    if (!geometry) return [];
    const mesh = new THREE.InstancedMesh(geometry, material, 0);
    mesh.name = `${name}:${i}`;
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return [mesh];
  });
  const level = {
    range,
    refreshDistance,
    meshes,
    matrices: createRows(FIRST_CAPACITY, MATRIX),
    colors: createRows(FIRST_CAPACITY, COLOR),
    lastX: Infinity,
    lastZ: Infinity,
  };
  useRows(level);
  return level;
}

function ensureRoom(level: Level, count: number): void {
  if (level.matrices.count >= count) return;
  const capacity = Math.ceil(count * GROWTH);
  for (const mesh of level.meshes) mesh.dispose();
  level.matrices = createRows(capacity, MATRIX);
  level.colors = createRows(capacity, COLOR);
  useRows(level);
}

function fill({ patches }: Grove, level: Level, x: number, z: number, from: number, to: number): void {
  const near = [...patches.values()].filter((patch) => Math.hypot(patch.x - x, patch.z - z) - patch.reach < to);
  ensureRoom(level, near.reduce((sum, { count }) => sum + count, 0));
  const matrices = level.matrices.array;
  const colors = level.colors.array;
  let count = 0;
  for (const patch of near) {
    for (let i = 0; i < patch.count; i++) {
      const distance = Math.hypot(patch.matrices[i * MATRIX + 12]! - x, patch.matrices[i * MATRIX + 14]! - z);
      if (distance <= from || distance >= to) continue;
      for (let k = 0; k < MATRIX; k++) matrices[count * MATRIX + k] = patch.matrices[i * MATRIX + k]!;
      for (let k = 0; k < COLOR; k++) colors[count * COLOR + k] = patch.colors[i * COLOR + k]!;
      count++;
    }
  }
  for (const mesh of level.meshes) mesh.count = count;
  for (const attribute of [level.matrices, level.colors]) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}

function toPatch({ matrices, colors }: TreeRows): Patch {
  const count = matrices.length / MATRIX;
  let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    minX = Math.min(minX, matrices[i * MATRIX + 12]!);
    maxX = Math.max(maxX, matrices[i * MATRIX + 12]!);
    minZ = Math.min(minZ, matrices[i * MATRIX + 14]!);
    maxZ = Math.max(maxZ, matrices[i * MATRIX + 14]!);
  }
  return { matrices, colors, count, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, reach: Math.hypot(maxX - minX, maxZ - minZ) / 2 };
}

export class TreeField {
  readonly group = new THREE.Group();
  private readonly groves: readonly Grove[];

  constructor(barkMap: THREE.Texture, createBark: () => THREE.MeshStandardMaterial, renderer: THREE.WebGLRenderer) {
    const leafMap = createLeafTexture();
    this.group.name = "trees";
    this.groves = (Object.keys(TREE_KINDS) as TreeName[]).map((name, seed) => {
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
      const [nearStep, middleStep, farStep] = REFRESH_DISTANCES;
      const levels = [
        createLevel([[nearLeaves, leaves(near)], [trunk, faded(createBark(), near)]], near, nearStep, true, true, `${name}:near`),
        createLevel(
          [[middleLeaves, leaves(middle)], [createTrunk(kind, 5), faded(createBark(), middle)]],
          middle,
          middleStep,
          !isBush,
          !isBush,
          `${name}:middle`,
        ),
        createLevel([[createFarQuad(kind.size), faded(createFarMaterial(farViews, kind.size[0]), far)]], far, farStep, false, true, `${name}:far`),
      ];
      for (const level of levels) this.group.add(...level.meshes);
      return { name, patches: new Map(), levels };
    });
  }

  addPatch(key: string, rows: readonly KindRows[]): void {
    for (const { name, matrices, colors } of rows) {
      if (matrices.length === 0) continue;
      this.groves.find((grove) => grove.name === name)?.patches.set(key, toPatch({ matrices, colors }));
    }
    this.forgetViewer();
  }

  removePatch(key: string): void {
    for (const { patches } of this.groves) patches.delete(key);
    this.forgetViewer();
  }

  update({ x, z }: THREE.Vector3): void {
    for (const grove of this.groves) {
      for (const level of grove.levels) {
        const { appears, leaves } = level.range;
        const { refreshDistance } = level;
        if (Math.hypot(x - level.lastX, z - level.lastZ) < refreshDistance) continue;
        level.lastX = x;
        level.lastZ = z;
        fill(grove, level, x, z, appears[0] - refreshDistance, leaves[1] + refreshDistance);
      }
    }
  }

  showAll({ x, z }: { readonly x: number; readonly z: number }, reach: number): void {
    for (const grove of this.groves) grove.levels.forEach((level, rank) => fill(grove, level, x, z, -1, rank === FULL_LEVEL ? reach : -1));
  }

  forgetViewer(): void {
    for (const { levels } of this.groves) for (const level of levels) level.lastX = Infinity;
  }
}
