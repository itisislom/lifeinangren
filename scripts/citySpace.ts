import type { ScenePoint } from "../src/types";
import { isInsideRing } from "../src/map/ringGeometry";

const CELL = 50;

interface Item {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

class Grid<T extends Item> {
  private readonly cells = new Map<string, T[]>();

  add(item: T): void {
    this.visit(item, (key) => {
      const list = this.cells.get(key);
      if (list) list.push(item);
      else this.cells.set(key, [item]);
    });
  }

  near({ x, z }: ScenePoint, reach: number): Set<T> {
    const found = new Set<T>();
    this.visit({ minX: x - reach, maxX: x + reach, minZ: z - reach, maxZ: z + reach }, (key) => {
      for (const item of this.cells.get(key) ?? []) found.add(item);
    });
    return found;
  }

  private visit({ minX, maxX, minZ, maxZ }: Item, act: (key: string) => void): void {
    for (let x = Math.floor(minX / CELL); x <= Math.floor(maxX / CELL); x++) {
      for (let z = Math.floor(minZ / CELL); z <= Math.floor(maxZ / CELL); z++) act(`${x},${z}`);
    }
  }
}

function segmentGap({ x, z }: ScenePoint, a: ScenePoint, b: ScenePoint): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const square = dx * dx + dz * dz;
  const t = square === 0 ? 0 : Math.min(Math.max(((x - a.x) * dx + (z - a.z) * dz) / square, 0), 1);
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}

interface Segment<T> extends Item {
  readonly a: ScenePoint;
  readonly b: ScenePoint;
  readonly half: number;
  readonly owner: T | null;
}

export class LineSpace<T = unknown> {
  private readonly grid = new Grid<Segment<T>>();

  add(points: readonly ScenePoint[], half: number, owner: T | null = null): void {
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      this.grid.add({
        a, b, half, owner,
        minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z),
      });
    }
  }

  gap(point: ScenePoint, reach: number): number {
    let best = reach;
    for (const { a, b, half } of this.grid.near(point, reach + 20)) best = Math.min(best, segmentGap(point, a, b) - half);
    return best;
  }

  owners(point: ScenePoint, reach: number): T[] {
    const found = new Set<T>();
    for (const { owner } of this.grid.near(point, reach)) if (owner !== null) found.add(owner);
    return [...found];
  }
}

interface Shape extends Item {
  readonly ring: readonly ScenePoint[];
}

export class RingSpace {
  private readonly grid = new Grid<Shape>();

  add(ring: readonly ScenePoint[]): void {
    const xs = ring.map((p) => p.x);
    const zs = ring.map((p) => p.z);
    this.grid.add({ ring, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
  }

  gap(point: ScenePoint, reach: number): number {
    let best = reach;
    for (const { ring } of this.grid.near(point, reach)) {
      if (isInsideRing(point, ring)) return -1;
      ring.forEach((a, i) => {
        best = Math.min(best, segmentGap(point, a, ring[(i + 1) % ring.length]!));
      });
    }
    return best;
  }

  covers(point: ScenePoint): boolean {
    for (const { ring } of this.grid.near(point, 0)) if (isInsideRing(point, ring)) return true;
    return false;
  }
}

export class DotSpace {
  private readonly grid = new Grid<Item & ScenePoint & { readonly radius: number }>();

  add({ x, z }: ScenePoint, radius: number): void {
    this.grid.add({ x, z, radius, minX: x, maxX: x, minZ: z, maxZ: z });
  }

  isFree(point: ScenePoint, radius: number, widest = 12): boolean {
    for (const dot of this.grid.near(point, radius + widest)) {
      if (Math.hypot(dot.x - point.x, dot.z - point.z) < dot.radius + radius) return false;
    }
    return true;
  }
}
