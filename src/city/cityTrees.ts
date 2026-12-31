import { randomFrom } from "../map/buildings/buildingStyles";
import type { PlacedTree } from "../map/trees/treeSpots";
import { REGION_SIZE } from "./cityConfig";
import { TREE_FIELDS, TREE_ORDER } from "./cityTypes";

export function toTrees(regionKey: string, flat: readonly number[]): PlacedTree[] {
  const [col, row] = regionKey.split(",").map(Number) as [number, number];
  return Array.from({ length: flat.length / TREE_FIELDS }, (_, i) => {
    const [x, z, look] = flat.slice(i * TREE_FIELDS, (i + 1) * TREE_FIELDS) as [number, number, number];
    const seed = (x * 7919 + z * 104729) >>> 0;
    return {
      name: TREE_ORDER[Math.floor(look / 1000)]!,
      x: col * REGION_SIZE + x / 10,
      z: row * REGION_SIZE + z / 10,
      scale: (look % 1000) / 100,
      stretch: 0.9 + randomFrom(seed, 1) * 0.25,
      yaw: randomFrom(seed, 2) * Math.PI * 2,
      shade: randomFrom(seed, 3),
    };
  });
}
