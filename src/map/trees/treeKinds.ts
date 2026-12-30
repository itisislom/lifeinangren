import type { Vec3 } from "../MeshBatch";

export type TreeName = "broad" | "round" | "conifer" | "bush";

export interface Lobe {
  readonly center: Vec3;
  readonly radius: Vec3;
}

export interface TreeKind {
  readonly lobes: readonly Lobe[];
  readonly trunkTop: number;
  readonly trunkRadius: number;
  readonly whitewash: number;
  readonly leafTint: Vec3;
  readonly cards: readonly [near: number, middle: number];
  readonly cardSize: readonly [near: number, middle: number];
  readonly size: readonly [width: number, height: number];
}

export const TREE_KINDS: Readonly<Record<TreeName, TreeKind>> = {
  broad: {
    lobes: [
      { center: [0, 9.4, 0], radius: [3.9, 3.8, 3.9] },
      { center: [2.7, 7.9, 0.9], radius: [2.7, 2.3, 2.7] },
      { center: [-2.4, 8.3, 1.7], radius: [2.8, 2.5, 2.8] },
      { center: [0.3, 7.7, -2.8], radius: [2.7, 2.3, 2.7] },
      { center: [0.4, 11.9, 0.2], radius: [3.3, 2.7, 3.3] },
    ],
    trunkTop: 8.5,
    trunkRadius: 0.27,
    whitewash: 1.5,
    leafTint: [0.92, 1, 0.8],
    cards: [420, 130],
    cardSize: [1.65, 2.9],
    size: [11.6, 15.4],
  },
  round: {
    lobes: [
      { center: [0, 4.7, 0], radius: [2.4, 2, 2.4] },
      { center: [0.9, 5.7, 0.3], radius: [1.6, 1.3, 1.6] },
      { center: [-0.9, 4.2, -0.8], radius: [1.7, 1.3, 1.7] },
    ],
    trunkTop: 4.4,
    trunkRadius: 0.13,
    whitewash: 1.1,
    leafTint: [1.08, 1.12, 0.78],
    cards: [190, 60],
    cardSize: [1.2, 2.1],
    size: [5.8, 7.4],
  },
  conifer: {
    lobes: [
      { center: [0, 2.6, 0], radius: [2, 1.3, 2] },
      { center: [0, 4.3, 0], radius: [1.65, 1.4, 1.65] },
      { center: [0, 6.1, 0], radius: [1.25, 1.4, 1.25] },
      { center: [0, 7.9, 0], radius: [0.8, 1.3, 0.8] },
      { center: [0, 9.3, 0], radius: [0.35, 1, 0.35] },
    ],
    trunkTop: 8,
    trunkRadius: 0.15,
    whitewash: 1,
    leafTint: [0.55, 0.76, 0.66],
    cards: [230, 70],
    cardSize: [1.1, 1.8],
    size: [5, 10.8],
  },
  bush: {
    lobes: [
      { center: [0, 0.55, 0], radius: [0.75, 0.6, 0.75] },
      { center: [0.5, 0.5, 0.2], radius: [0.55, 0.5, 0.55] },
    ],
    trunkTop: 0,
    trunkRadius: 0,
    whitewash: 0,
    leafTint: [0.9, 1.05, 0.7],
    cards: [34, 12],
    cardSize: [0.75, 1.15],
    size: [2.6, 1.7],
  },
};
