import type { Bounds, ScenePoint } from "../types";
import { isInsideRing } from "./ringGeometry";

interface Wall {
  readonly ax: number;
  readonly az: number;
  readonly dx: number;
  readonly dz: number;
  readonly lengthSquared: number;
  readonly radius: number;
}

interface Platform {
  readonly edges: readonly Wall[];
  readonly ring: readonly ScenePoint[];
  readonly top: number;
  readonly followsGround: boolean;
}

interface Cell {
  readonly walls: Wall[];
  readonly platforms: Platform[];
}

const CELL_SIZE = 6;
const REACH = 1;
const ROW = 4096;
const PASSES = 4;
const WALL_FIELDS = 5;

export interface SolidsCopy {
  readonly walls: Float32Array;
  readonly platforms: ReadonlyArray<{ readonly ring: readonly ScenePoint[]; readonly top: number; readonly followsGround: boolean }>;
}

function cellIndex(value: number): number {
  return Math.floor(value / CELL_SIZE) + ROW / 2;
}

function createWall(a: ScenePoint, b: ScenePoint, radius: number): Wall {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return { ax: a.x, az: a.z, dx, dz, lengthSquared: dx * dx + dz * dz, radius };
}

export class CollisionWorld {
  private readonly cells = new Map<number, Cell>();

  addWall(a: ScenePoint, b: ScenePoint, radius = 0): void {
    const wall = createWall(a, b, radius);
    const { dx, dz } = wall;
    const margin = radius + REACH;
    const pieces = Math.max(1, Math.ceil(Math.hypot(dx, dz) / CELL_SIZE));
    const touched = new Set<Cell>();
    for (let i = 0; i < pieces; i++) {
      const x0 = a.x + (dx * i) / pieces;
      const x1 = a.x + (dx * (i + 1)) / pieces;
      const z0 = a.z + (dz * i) / pieces;
      const z1 = a.z + (dz * (i + 1)) / pieces;
      this.visit(Math.min(x0, x1) - margin, Math.max(x0, x1) + margin, Math.min(z0, z1) - margin, Math.max(z0, z1) + margin, touched);
    }
    for (const cell of touched) cell.walls.push(wall);
  }

  copyWithin({ minX, maxX, minZ, maxZ }: Bounds): SolidsCopy {
    const walls = new Set<Wall>();
    const platforms = new Set<Platform>();
    for (const cell of this.cells.values()) {
      for (const wall of cell.walls) {
        const { ax, az, dx, dz, radius } = wall;
        const isNear =
          Math.min(ax, ax + dx) - radius < maxX && Math.max(ax, ax + dx) + radius > minX &&
          Math.min(az, az + dz) - radius < maxZ && Math.max(az, az + dz) + radius > minZ;
        if (isNear) walls.add(wall);
      }
      for (const platform of cell.platforms) {
        if (platform.ring.some(({ x, z }) => x > minX && x < maxX && z > minZ && z < maxZ)) platforms.add(platform);
      }
    }
    return {
      walls: Float32Array.from([...walls].flatMap(({ ax, az, dx, dz, radius }) => [ax, az, ax + dx, az + dz, radius])),
      platforms: [...platforms].map(({ ring, top, followsGround }) => ({ ring, top, followsGround })),
    };
  }

  static restore({ walls, platforms }: SolidsCopy): CollisionWorld {
    const world = new CollisionWorld();
    for (let i = 0; i < walls.length; i += WALL_FIELDS) {
      world.addWall({ x: walls[i]!, z: walls[i + 1]! }, { x: walls[i + 2]!, z: walls[i + 3]! }, walls[i + 4]!);
    }
    for (const { ring, top, followsGround } of platforms) world.addPlatform(ring, top, followsGround);
    return world;
  }

  addRing(ring: readonly ScenePoint[]): void {
    ring.forEach((point, i) => this.addWall(point, ring[(i + 1) % ring.length]!));
  }

  addPost(point: ScenePoint, radius: number): void {
    this.addWall(point, point, radius);
  }

  addPlatform(ring: readonly ScenePoint[], top: number, followsGround = false): void {
    const xs = ring.map((p) => p.x);
    const zs = ring.map((p) => p.z);
    const touched = new Set<Cell>();
    this.visit(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), touched);
    const edges = ring.map((point, i) => createWall(point, ring[(i + 1) % ring.length]!, 0));
    const platform = { edges, ring, top, followsGround };
    for (const cell of touched) cell.platforms.push(platform);
  }

  groundAt(point: ScenePoint, terrain: number): number {
    const cell = this.cellAt(point);
    let ground = terrain;
    if (cell) for (const { ring, top, followsGround } of cell.platforms) {
      const level = followsGround ? terrain + top : top;
      if (level > ground && isInsideRing(point, ring)) ground = level;
    }
    return ground;
  }

  wallsNear({ x, z }: ScenePoint, reach: number, climbable: number): Wall[] {
    const found = new Set<Wall>();
    for (let ix = cellIndex(x - reach); ix <= cellIndex(x + reach); ix++) {
      for (let iz = cellIndex(z - reach); iz <= cellIndex(z + reach); iz++) {
        const cell = this.cells.get(ix * ROW + iz);
        if (!cell) continue;
        for (const wall of cell.walls) found.add(wall);
        for (const { edges, top, followsGround } of cell.platforms) if (!followsGround && top > climbable) for (const edge of edges) found.add(edge);
      }
    }
    return [...found];
  }

  pushOut(point: { x: number; z: number }, bodyRadius: number): void {
    for (let pass = 0; pass < PASSES; pass++) {
      const cell = this.cellAt(point);
      if (!cell) return;
      let isTouching = false;
      for (const { ax, az, dx, dz, lengthSquared, radius } of cell.walls) {
        const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - ax) * dx + (point.z - az) * dz) / lengthSquared));
        const awayX = point.x - ax - dx * t;
        const awayZ = point.z - az - dz * t;
        const distance = Math.hypot(awayX, awayZ);
        const wanted = bodyRadius + radius;
        if (distance >= wanted || distance === 0) continue;
        point.x += (awayX / distance) * (wanted - distance);
        point.z += (awayZ / distance) * (wanted - distance);
        isTouching = true;
      }
      if (!isTouching) return;
    }
  }

  isBlocked(point: ScenePoint, bodyRadius: number): boolean {
    const cell = this.cellAt(point);
    if (!cell) return false;
    return cell.walls.some(({ ax, az, dx, dz, lengthSquared, radius }) => {
      const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - ax) * dx + (point.z - az) * dz) / lengthSquared));
      return Math.hypot(point.x - ax - dx * t, point.z - az - dz * t) < bodyRadius + radius - 0.01;
    });
  }

  private cellAt({ x, z }: ScenePoint): Cell | undefined {
    return this.cells.get(cellIndex(x) * ROW + cellIndex(z));
  }

  private visit(minX: number, maxX: number, minZ: number, maxZ: number, touched: Set<Cell>): void {
    for (let ix = cellIndex(minX); ix <= cellIndex(maxX); ix++) {
      for (let iz = cellIndex(minZ); iz <= cellIndex(maxZ); iz++) {
        const key = ix * ROW + iz;
        let cell = this.cells.get(key);
        if (!cell) this.cells.set(key, (cell = { walls: [], platforms: [] }));
        touched.add(cell);
      }
    }
  }
}
