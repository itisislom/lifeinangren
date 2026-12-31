import type { Bounds, BuildingData, RoadData, ScenePoint } from "../types";
import { CollisionWorld } from "./CollisionWorld";
import { isInsideRing } from "./ringGeometry";
import { distanceToLine } from "./roadGeometry";

const LANDING_REACH = 60;

interface Shape extends Bounds {
  readonly ring: readonly ScenePoint[];
  readonly closed: readonly ScenePoint[];
}

function toShape(ring: readonly ScenePoint[]): Shape {
  const xs = ring.map((p) => p.x);
  const zs = ring.map((p) => p.z);
  return {
    ring,
    closed: [...ring, ring[0]!],
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

export class SiteIndex {
  readonly solids = new CollisionWorld();
  private readonly shapes: Shape[] = [];
  private readonly paved: Shape[] = [];
  private readonly spots: Array<ScenePoint & { readonly radius: number }> = [];
  private readonly lanes: RoadData[];

  constructor(
    readonly roads: readonly RoadData[],
    paths: readonly RoadData[],
    buildings: readonly BuildingData[],
  ) {
    this.lanes = [...paths];
    for (const { polygons } of buildings) {
      for (const { outer, holes } of polygons) {
        this.addShape(outer);
        for (const ring of [outer, ...holes]) this.solids.addRing(ring);
      }
    }
  }

  addShape(ring: readonly ScenePoint[]): void {
    this.shapes.push(toShape(ring));
  }

  get paths(): readonly RoadData[] {
    return this.lanes;
  }

  addPath(path: RoadData): void {
    this.lanes.push(path);
  }

  addPaved(ring: readonly ScenePoint[]): void {
    this.paved.push(toShape(ring));
  }

  addSpot({ x, z }: ScenePoint, radius: number): void {
    this.spots.push({ x, z, radius });
  }

  isPaved(point: ScenePoint): boolean {
    const { x, z } = point;
    return this.paved.some(
      ({ ring, minX, maxX, minZ, maxZ }) => x >= minX && x <= maxX && z >= minZ && z <= maxZ && isInsideRing(point, ring),
    );
  }

  isClearOfShapes(point: ScenePoint, margin: number): boolean {
    return !this.shapes.some(
      ({ ring, closed, minX, maxX, minZ, maxZ }) =>
        point.x > minX - margin &&
        point.x < maxX + margin &&
        point.z > minZ - margin &&
        point.z < maxZ + margin &&
        (isInsideRing(point, ring) || distanceToLine(point, closed) < margin),
    );
  }

  isClearOfRoads(point: ScenePoint, margin: number, ignored?: RoadData): boolean {
    return !this.roads.some(
      (road) => road !== ignored && distanceToLine(point, road.points) < road.width / 2 + margin,
    );
  }

  isFree(point: ScenePoint, margin: number): boolean {
    return (
      this.isClearOfShapes(point, margin) &&
      this.isClearOfRoads(point, margin) &&
      !this.paths.some((path) => distanceToLine(point, path.points) < path.width / 2 + margin * 0.5) &&
      !this.isPaved(point) &&
      !this.spots.some((spot) => Math.hypot(spot.x - point.x, spot.z - point.z) < spot.radius + margin)
    );
  }

  nearestClear({ x, z }: ScenePoint, margin: number, isAllowed: (point: ScenePoint) => boolean = () => true): ScenePoint {
    for (let distance = 0; distance < LANDING_REACH; distance += 1) {
      const steps = Math.max(1, Math.round(distance * 6));
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const point = { x: x + Math.cos(angle) * distance, z: z + Math.sin(angle) * distance };
        if (this.isClearOfShapes(point, margin) && isAllowed(point)) return point;
      }
    }
    return { x, z };
  }

  settle(wanted: ScenePoint, radius: number, reach: number, wallMargin = radius): ScenePoint | null {
    for (let distance = 0; distance <= reach; distance += 1.5) {
      const steps = Math.max(1, Math.round(distance * 3));
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const point = { x: wanted.x + Math.cos(angle) * distance, z: wanted.z + Math.sin(angle) * distance };
        if (this.isClearOfShapes(point, wallMargin) && this.isFree(point, radius)) return point;
      }
    }
    return null;
  }
}
