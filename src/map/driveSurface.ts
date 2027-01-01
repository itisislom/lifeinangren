import type { CarSurface, SurfaceSample } from "../car/CarPhysics";
import type { Obstacle } from "../car/carCollision";
import type { Bounds, RoadData, ScenePoint } from "../types";
import { AREA_LIFT, COURT_LIFT, PATH_LIFT, ROAD_LIFT } from "./mapConfig";
import { isInsideRing } from "./ringGeometry";

const CELL_SIZE = 8;
const ROW = 4096;
const CLIMBABLE = 0.24;
const EDGE_MARGIN = 5;

const ROAD = { lift: ROAD_LIFT, grip: 0.95, drag: 0 };
const PATH = { lift: PATH_LIFT, grip: 0.86, drag: 0.004 };
const AREA = { lift: AREA_LIFT, grip: 0.86, drag: 0.004 };
const COURT = { lift: COURT_LIFT, grip: 0.86, drag: 0.004 };
const DIRT = { lift: 0, grip: 0.62, drag: 0.02 };
const GRASS = { lift: 0, grip: 0.55, drag: 0.04 };

export type Cover = typeof ROAD;

interface Strip {
  readonly a: ScenePoint;
  readonly dx: number;
  readonly dz: number;
  readonly lengthSquared: number;
  readonly half: number;
}

class StripIndex {
  private readonly cells = new Map<number, Strip[]>();

  constructor(lines: readonly RoadData[]) {
    for (const { points, width } of lines) {
      for (let i = 0; i + 1 < points.length; i++) this.add(points[i]!, points[i + 1]!, width / 2);
    }
  }

  covers(x: number, z: number): boolean {
    const strips = this.cells.get(Math.floor(x / CELL_SIZE) * ROW + Math.floor(z / CELL_SIZE));
    if (!strips) return false;
    return strips.some(({ a, dx, dz, lengthSquared, half }) => {
      const along = lengthSquared === 0 ? 0 : ((x - a.x) * dx + (z - a.z) * dz) / lengthSquared;
      const t = Math.min(Math.max(along, 0), 1);
      return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < half;
    });
  }

  private add(a: ScenePoint, b: ScenePoint, half: number): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const strip = { a, dx, dz, lengthSquared: dx * dx + dz * dz, half };
    const cell = (value: number): number => Math.floor(value / CELL_SIZE);
    for (let ix = cell(Math.min(a.x, b.x) - half); ix <= cell(Math.max(a.x, b.x) + half); ix++) {
      for (let iz = cell(Math.min(a.z, b.z) - half); iz <= cell(Math.max(a.z, b.z) + half); iz++) {
        const key = ix * ROW + iz;
        const strips = this.cells.get(key);
        if (strips) strips.push(strip);
        else this.cells.set(key, [strip]);
      }
    }
  }
}

class RingIndex {
  private readonly rings: ReadonlyArray<Bounds & { readonly ring: readonly ScenePoint[] }>;

  constructor(rings: ReadonlyArray<readonly ScenePoint[]>) {
    this.rings = rings.map((ring) => {
      const xs = ring.map((point) => point.x);
      const zs = ring.map((point) => point.z);
      return { ring, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    });
  }

  covers(point: ScenePoint): boolean {
    const { x, z } = point;
    return this.rings.some(
      ({ ring, minX, maxX, minZ, maxZ }) => x > minX && x < maxX && z > minZ && z < maxZ && isInsideRing(point, ring),
    );
  }
}

function edgeWalls({ minX, maxX, minZ, maxZ }: Bounds): Obstacle[] {
  const left = minX + EDGE_MARGIN;
  const right = maxX - EDGE_MARGIN;
  const top = minZ + EDGE_MARGIN;
  const bottom = maxZ - EDGE_MARGIN;
  const wide = right - left;
  const deep = bottom - top;
  return [
    { ax: left, az: top, dx: wide, dz: 0, radius: 0 },
    { ax: left, az: bottom, dx: wide, dz: 0, radius: 0 },
    { ax: left, az: top, dx: 0, dz: deep, radius: 0 },
    { ax: right, az: top, dx: 0, dz: deep, radius: 0 },
  ];
}

export interface CoverPlan {
  readonly roads: readonly RoadData[];
  readonly paths: readonly RoadData[];
  readonly corners: ReadonlyArray<readonly ScenePoint[]>;
  readonly areas: ReadonlyArray<readonly ScenePoint[]>;
  readonly court?: readonly ScenePoint[];
  readonly dirt?: ReadonlyArray<ScenePoint & { readonly radius: number }>;
}

export type CoverFn = (point: ScenePoint) => Cover | null;

export function createCover({ roads, paths, corners, areas, court, dirt = [] }: CoverPlan): CoverFn {
  const streets = new StripIndex(roads);
  const lanes = new StripIndex(paths);
  const rounded = new RingIndex(corners);
  const paved = new RingIndex(areas);
  const field = new RingIndex(court ? [court] : []);
  return (point) => {
    const { x, z } = point;
    if (streets.covers(x, z) || rounded.covers(point)) return ROAD;
    if (lanes.covers(x, z)) return PATH;
    if (field.covers(point)) return COURT;
    if (paved.covers(point)) return AREA;
    return dirt.some((spot) => Math.hypot(spot.x - x, spot.z - z) < spot.radius) ? DIRT : null;
  };
}

export interface DriveSite {
  readonly bounds: Bounds;
  coverAt(point: ScenePoint): Cover | null;
  groundAt(point: ScenePoint, terrain: number): number;
  wallsNear(point: ScenePoint, reach: number, climbable: number): Obstacle[];
  getElevationAt(x: number, z: number): number;
}

export function createDriveSurface(site: DriveSite): CarSurface {
  const { bounds } = site;
  const edges = edgeWalls(bounds);
  return {
    surfaceAt(x, z): SurfaceSample {
      const point = { x, z };
      const { lift, grip, drag } = site.coverAt(point) ?? GRASS;
      const terrain = site.getElevationAt(x, z);
      const height = terrain + lift;
      const top = Math.max(height, site.groundAt(point, terrain));
      return { height: top - height < CLIMBABLE ? top : height, grip, drag };
    },
    obstaclesNear(x, z, reach): readonly Obstacle[] {
      const walls = site.wallsNear({ x, z }, reach, site.getElevationAt(x, z) + CLIMBABLE);
      const isNearEdge =
        x - reach < bounds.minX + EDGE_MARGIN ||
        x + reach > bounds.maxX - EDGE_MARGIN ||
        z - reach < bounds.minZ + EDGE_MARGIN ||
        z + reach > bounds.maxZ - EDGE_MARGIN;
      return isNearEdge ? [...walls, ...edges] : walls;
    },
  };
}
