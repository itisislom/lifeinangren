import * as THREE from "three";
import type { RoadData, ScenePoint } from "../types";
import { chunkKey } from "./chunkKey";
import { ROAD_MAX_EDGE, ROAD_MAX_SEGMENT } from "./mapConfig";

type ElevationFn = (x: number, z: number) => number;

const FAN_STEP = Math.PI / 12;
const PATCH_SEGMENTS = 24;

function midpoint(a: ScenePoint, b: ScenePoint): ScenePoint {
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

export function flatGeometry(positions: readonly number[]): THREE.BufferGeometry {
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < uvs.length / 2; i++) {
    uvs[i * 2] = positions[i * 3]!;
    uvs[i * 2 + 1] = -positions[i * 3 + 2]!;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

export class RoadSurface {
  private readonly chunks = new Map<string, number[]>();

  constructor(
    private readonly getElevationAt: ElevationFn,
    private readonly lift: number,
    private readonly wantedChunk: string | null = null,
    private readonly maxEdge = ROAD_MAX_EDGE,
  ) {}

  get layers(): ReadonlyMap<string, readonly number[]> {
    return this.chunks;
  }

  addTriangle(anchor: ScenePoint, a: ScenePoint, b: ScenePoint, c: ScenePoint): void {
    if (this.wantedChunk !== null && chunkKey(anchor) !== this.wantedChunk) return;
    const ab = Math.hypot(b.x - a.x, b.z - a.z);
    const bc = Math.hypot(c.x - b.x, c.z - b.z);
    const ca = Math.hypot(a.x - c.x, a.z - c.z);
    const longest = Math.max(ab, bc, ca);
    if (longest <= this.maxEdge) {
      this.pushTriangle(anchor, a, b, c);
    } else if (longest === ab) {
      const middle = midpoint(a, b);
      this.addTriangle(anchor, a, middle, c);
      this.addTriangle(anchor, middle, b, c);
    } else if (longest === bc) {
      const middle = midpoint(b, c);
      this.addTriangle(anchor, b, middle, a);
      this.addTriangle(anchor, middle, c, a);
    } else {
      const middle = midpoint(c, a);
      this.addTriangle(anchor, c, middle, b);
      this.addTriangle(anchor, middle, a, b);
    }
  }

  addFan(center: ScenePoint, radius: number, from: number, sweep: number, steps: number): void {
    const rim = (i: number): ScenePoint => {
      const angle = from + (sweep * i) / steps;
      return { x: center.x + Math.cos(angle) * radius, z: center.z + Math.sin(angle) * radius };
    };
    for (let i = 0; i < steps; i++) {
      if (sweep > 0) this.addTriangle(center, center, rim(i + 1), rim(i));
      else this.addTriangle(center, center, rim(i), rim(i + 1));
    }
  }

  addArea(outline: readonly ScenePoint[]): void {
    const contour = outline.map(({ x, z }) => new THREE.Vector2(x, -z));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, []) as Array<[number, number, number]>) {
      const [a, b, c] = [outline[i]!, outline[j]!, outline[k]!];
      const facesUp = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0;
      if (facesUp) this.addTriangle(a, a, b, c);
      else this.addTriangle(a, a, c, b);
    }
  }

  private pushTriangle(anchor: ScenePoint, a: ScenePoint, b: ScenePoint, c: ScenePoint): void {
    const key = chunkKey(anchor);
    let positions = this.chunks.get(key);
    if (!positions) this.chunks.set(key, (positions = []));
    for (const p of [a, b, c]) {
      positions.push(p.x, this.getElevationAt(p.x, p.z) + this.lift, p.z);
    }
  }

  buildMeshes(material: THREE.Material, name: string): THREE.Mesh[] {
    return [...this.chunks].map(([key, positions]) => {
      const mesh = new THREE.Mesh(flatGeometry(positions), material);
      mesh.name = `${name}:${key}`;
      mesh.receiveShadow = true;
      return mesh;
    });
  }
}

function addSegment(surface: RoadSurface, a: ScenePoint, b: ScenePoint, halfWidth: number): void {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.ceil(length / ROAD_MAX_SEGMENT);
  const rightX = (-(b.z - a.z) / length) * halfWidth;
  const rightZ = ((b.x - a.x) / length) * halfWidth;
  const at = (step: number, side: number): ScenePoint => ({
    x: a.x + ((b.x - a.x) * step) / steps + rightX * side,
    z: a.z + ((b.z - a.z) * step) / steps + rightZ * side,
  });
  for (let step = 0; step < steps; step++) {
    const middle = at(step + 0.5, 0);
    surface.addTriangle(middle, at(step, -1), at(step, 1), at(step + 1, 1));
    surface.addTriangle(middle, at(step, -1), at(step + 1, 1), at(step + 1, -1));
  }
}

function addTurn(
  surface: RoadSurface,
  before: ScenePoint,
  corner: ScenePoint,
  after: ScenePoint,
  halfWidth: number,
): void {
  const heading = Math.atan2(corner.z - before.z, corner.x - before.x);
  const nextHeading = Math.atan2(after.z - corner.z, after.x - corner.x);
  const turn = Math.atan2(Math.sin(nextHeading - heading), Math.cos(nextHeading - heading));
  if (turn === 0) return;
  const outerSide = turn > 0 ? -Math.PI / 2 : Math.PI / 2;
  surface.addFan(corner, halfWidth, heading + outerSide, turn, Math.ceil(Math.abs(turn) / FAN_STEP));
}

function addJunctions(surface: RoadSurface, roads: readonly RoadData[]): void {
  const nodes = new Map<string, { point: ScenePoint; radius: number; roads: number }>();
  for (const road of roads) {
    for (const point of new Set(road.points)) {
      const key = `${point.x},${point.z}`;
      const node = nodes.get(key);
      if (node) {
        node.roads++;
        node.radius = Math.max(node.radius, road.width / 2);
      } else {
        nodes.set(key, { point, radius: road.width / 2, roads: 1 });
      }
    }
  }
  for (const node of nodes.values()) {
    if (node.roads > 1) surface.addFan(node.point, node.radius, 0, Math.PI * 2, PATCH_SEGMENTS);
  }
}

export interface RoadLook {
  readonly name: string;
  readonly lift: number;
  readonly material: THREE.Material;
}

export function buildRoads(
  roads: readonly RoadData[],
  getElevationAt: ElevationFn,
  { name, lift, material }: RoadLook,
  corners: ReadonlyArray<readonly ScenePoint[]> = [],
): THREE.Mesh[] {
  const surface = new RoadSurface(getElevationAt, lift);
  layRoads(surface, roads, corners);
  return surface.buildMeshes(material, name);
}

export function layRoads(
  surface: RoadSurface,
  roads: readonly RoadData[],
  corners: ReadonlyArray<readonly ScenePoint[]> = [],
): void {
  for (const { points, width } of roads) {
    for (let i = 0; i + 1 < points.length; i++) {
      addSegment(surface, points[i]!, points[i + 1]!, width / 2);
      if (i > 0) addTurn(surface, points[i - 1]!, points[i]!, points[i + 1]!, width / 2);
    }
  }
  addJunctions(surface, roads);
  for (const corner of corners) surface.addArea(corner);
}

export function buildAreas(
  outlines: ReadonlyArray<readonly ScenePoint[]>,
  getElevationAt: ElevationFn,
  { name, lift, material }: RoadLook,
): THREE.Mesh[] {
  const surface = new RoadSurface(getElevationAt, lift);
  for (const outline of outlines) surface.addArea(outline);
  return surface.buildMeshes(material, name);
}
