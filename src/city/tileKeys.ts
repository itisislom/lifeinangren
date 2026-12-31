import type { Bounds } from "../types";

export function boundsOfCell(key: string, size: number, margin = 0): Bounds {
  const [col, row] = key.split(",").map(Number) as [number, number];
  return {
    minX: col * size - margin,
    maxX: (col + 1) * size + margin,
    minZ: row * size - margin,
    maxZ: (row + 1) * size + margin,
  };
}

export function cellKey(x: number, z: number, size: number): string {
  return `${Math.floor(x / size)},${Math.floor(z / size)}`;
}

export function awayFrom({ minX, maxX, minZ, maxZ }: Bounds, x: number, z: number): number {
  return Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
}

export function touches({ minX, maxX, minZ, maxZ }: Bounds, flat: readonly number[], reach = 0): boolean {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < flat.length; i += 2) {
    x0 = Math.min(x0, flat[i]!);
    x1 = Math.max(x1, flat[i]!);
    z0 = Math.min(z0, flat[i + 1]!);
    z1 = Math.max(z1, flat[i + 1]!);
  }
  return x0 - reach < maxX && x1 + reach > minX && z0 - reach < maxZ && z1 + reach > minZ;
}
