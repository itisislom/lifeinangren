import type { ScenePoint } from "../../types";

const MERGE_DISTANCE = 0.8;

interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

function uniqueSorted(values: readonly number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.filter((value, i) => i === 0 || value - sorted[i - 1]! > MERGE_DISTANCE);
}

function isInside(x: number, z: number, ring: readonly ScenePoint[]): boolean {
  let inside = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  });
  return inside;
}

function longestEdgeAngle(ring: readonly ScenePoint[]): number {
  let best = 0;
  let angle = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length > best) {
      best = length;
      angle = Math.atan2(b.z - a.z, b.x - a.x);
    }
  });
  return angle;
}

export function coverWithRectangles(ring: readonly ScenePoint[]): ScenePoint[][] {
  const angle = longestEdgeAngle(ring);
  const rotate = ({ x, z }: ScenePoint, by: number): ScenePoint => ({
    x: x * Math.cos(by) - z * Math.sin(by),
    z: x * Math.sin(by) + z * Math.cos(by),
  });
  const local = ring.map((point) => rotate(point, -angle));
  const xs = uniqueSorted(local.map((p) => p.x));
  const zs = uniqueSorted(local.map((p) => p.z));
  const open = new Set<string>();
  const filled = (i: number, j: number): boolean =>
    isInside((xs[i]! + xs[i + 1]!) / 2, (zs[j]! + zs[j + 1]!) / 2, local);
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < zs.length; j++) if (filled(i, j)) open.add(`${i},${j}`);
  }

  const result: Rect[] = [];
  while (open.size > 0) {
    let best: { rect: Rect; cells: string[]; gain: number } | null = null;
    for (let i0 = 0; i0 + 1 < xs.length; i0++) {
      for (let i1 = i0; i1 + 1 < xs.length; i1++) {
        for (let j0 = 0; j0 + 1 < zs.length; j0++) {
          for (let j1 = j0; j1 + 1 < zs.length; j1++) {
            const cells: string[] = [];
            let isFull = true;
            for (let i = i0; i <= i1 && isFull; i++) {
              for (let j = j0; j <= j1 && isFull; j++) {
                isFull = filled(i, j);
                cells.push(`${i},${j}`);
              }
            }
            if (!isFull || !cells.some((cell) => open.has(cell))) continue;
            const rect = { x0: xs[i0]!, x1: xs[i1 + 1]!, z0: zs[j0]!, z1: zs[j1 + 1]! };
            const gain = (rect.x1 - rect.x0) * (rect.z1 - rect.z0);
            if (!best || gain > best.gain) best = { rect, cells, gain };
          }
        }
      }
    }
    if (!best) break;
    result.push(best.rect);
    best.cells.forEach((cell) => open.delete(cell));
  }

  return result.map(({ x0, x1, z0, z1 }) => {
    const corners = [
      { x: x0, z: z0 },
      { x: x1, z: z0 },
      { x: x1, z: z1 },
      { x: x0, z: z1 },
    ];
    const ordered = x1 - x0 >= z1 - z0 ? corners : [...corners.slice(1), corners[0]!];
    return ordered.map((point) => rotate(point, angle));
  });
}
