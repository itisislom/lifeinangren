import type { ScenePoint } from "../../types";
import { GARDENS } from "../details/layout";
import { loadJson } from "../loadJson";
import type { SiteIndex } from "../SiteIndex";
import { streetPoint } from "../streetGrid";
import { nearestOnLine } from "../roadGeometry";
import { TREE_KINDS, type TreeName } from "./treeKinds";

export interface PlacedTree extends ScenePoint {
  readonly name: TreeName;
  readonly scale: number;
  readonly stretch: number;
  readonly yaw: number;
  readonly shade: number;
}

const TREES_PATH = "data/trees.json";
const FIELDS = 6;
const ROUNDING = 0.02;
const CLEARANCE: Readonly<Record<TreeName, number>> = { broad: 1.5, round: 1.1, conifer: 1.1, bush: 0.55 };
const SPOT: Readonly<Record<TreeName, number>> = { broad: 2.2, round: 1.2, conifer: 1.2, bush: 0.25 };
const CROWN_GAP = 2.2;
const BROAD_CROWN = 3.4;
const BUSH_REACH = 1.1;
const KERB = 0.12;
const MOST_SHIFTS = 4;

type TreeRow = readonly [x: number, z: number, scale: number, stretch: number, yaw: number, shade: number];

function isTreeRow(row: unknown): row is TreeRow {
  return Array.isArray(row) && row.length === FIELDS && row.every(Number.isFinite);
}

export async function loadTrees(): Promise<readonly PlacedTree[]> {
  const data = (await loadJson(TREES_PATH)) as Partial<Record<TreeName, unknown>>;
  return (Object.keys(TREE_KINDS) as TreeName[]).flatMap((name) => {
    const rows = data[name];
    if (!Array.isArray(rows) || !rows.every(isTreeRow)) throw new Error(`Файл ${TREES_PATH} имеет неверный формат`);
    return rows.map(([x, z, scale, stretch, yaw, shade]) => ({ name, x, z, scale, stretch, yaw, shade }));
  });
}

function besideRoads(bush: PlacedTree, { roads }: SiteIndex): PlacedTree {
  const reach = BUSH_REACH * bush.scale + KERB;
  let { x, z } = bush;
  for (let i = 0; i < MOST_SHIFTS; i++) {
    let isClear = true;
    for (const { points, width } of roads) {
      const foot = nearestOnLine({ x, z }, points);
      const away = Math.hypot(x - foot.x, z - foot.z);
      const lack = width / 2 + reach - away;
      if (lack <= 0 || away === 0) continue;
      x += ((x - foot.x) / away) * lack;
      z += ((z - foot.z) / away) * lack;
      isClear = false;
    }
    if (isClear) break;
  }
  return { ...bush, x, z };
}

export function fitTrees(trees: readonly PlacedTree[], site: SiteIndex): readonly PlacedTree[] {
  const placed = trees.map((tree) => (tree.name === "bush" ? besideRoads(tree, site) : tree));
  const fitting = placed.filter((tree) => {
    const { name, scale } = tree;
    if (!site.isFree(tree, CLEARANCE[name] - ROUNDING)) return false;
    return name === "bush" || site.isClearOfShapes(tree, (name === "broad" ? BROAD_CROWN * scale : CROWN_GAP) - ROUNDING);
  });
  for (const tree of fitting) {
    site.addSpot(tree, SPOT[tree.name]);
    if (tree.name !== "bush") site.solids.addPost(tree, TREE_KINDS[tree.name].trunkRadius * tree.scale * 1.2);
  }
  for (const { along: [a0, a1], across: [c0, c1] } of GARDENS) {
    site.addShape([streetPoint(a0, c0), streetPoint(a1, c0), streetPoint(a1, c1), streetPoint(a0, c1)]);
  }
  return fitting;
}
