import { DISTRICT_BOUNDARY } from "../src/map/mapConfig";
import { lonLatToScene } from "../src/map/projection";
import type { ScenePoint } from "../src/types";

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const districtPolygon: readonly ScenePoint[] = DISTRICT_BOUNDARY.map(lonLatToScene);

export function signedArea(ring: readonly ScenePoint[]): number {
  let sum = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    sum += a.x * b.z - b.x * a.z;
  });
  return sum / 2;
}

export function centroid(ring: readonly ScenePoint[]): ScenePoint {
  const base = ring[0]!;
  const area = signedArea(ring);
  let x = 0;
  let z = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const ax = a.x - base.x;
    const az = a.z - base.z;
    const bx = b.x - base.x;
    const bz = b.z - base.z;
    const cross = ax * bz - bx * az;
    x += (ax + bx) * cross;
    z += (az + bz) * cross;
  });
  return { x: base.x + x / (6 * area), z: base.z + z / (6 * area) };
}

export function isInside(point: ScenePoint, ring: readonly ScenePoint[]): boolean {
  let inside = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const crosses = a.z > point.z !== b.z > point.z;
    if (crosses && point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  });
  return inside;
}

export function boundsOf(ring: readonly ScenePoint[], margin: number): Bounds {
  const xs = ring.map((p) => p.x);
  const zs = ring.map((p) => p.z);
  return {
    minX: Math.min(...xs) - margin,
    maxX: Math.max(...xs) + margin,
    minZ: Math.min(...zs) - margin,
    maxZ: Math.max(...zs) + margin,
  };
}

export function expandConvex(ring: readonly ScenePoint[], margin: number): ScenePoint[] {
  const side = Math.sign(signedArea(ring));
  const lines = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = (side * (b.z - a.z)) / length;
    const nz = (-side * (b.x - a.x)) / length;
    return { nx, nz, d: nx * a.x + nz * a.z + margin };
  });
  return lines.map((line, i) => {
    const previous = lines[(i + lines.length - 1) % lines.length]!;
    const det = previous.nx * line.nz - line.nx * previous.nz;
    return {
      x: (previous.d * line.nz - line.d * previous.nz) / det,
      z: (previous.nx * line.d - line.nx * previous.d) / det,
    };
  });
}

function clipSegment(
  a: ScenePoint,
  b: ScenePoint,
  ring: readonly ScenePoint[],
): readonly [number, number] | null {
  const side = Math.sign(signedArea(ring));
  let start = 0;
  let end = 1;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!;
    const q = ring[(i + 1) % ring.length]!;
    const nx = -side * (q.z - p.z);
    const nz = side * (q.x - p.x);
    const distance = nx * (a.x - p.x) + nz * (a.z - p.z);
    const speed = nx * (b.x - a.x) + nz * (b.z - a.z);
    if (speed === 0) {
      if (distance < 0) return null;
      continue;
    }
    const t = -distance / speed;
    if (speed > 0) start = Math.max(start, t);
    else end = Math.min(end, t);
    if (start >= end) return null;
  }
  return [start, end];
}

export function clipLine(
  line: readonly ScenePoint[],
  convexRing: readonly ScenePoint[],
): ScenePoint[][] {
  const pieces: ScenePoint[][] = [];
  let current: ScenePoint[] | null = null;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const range = clipSegment(a, b, convexRing);
    if (!range) {
      current = null;
      continue;
    }
    const at = (t: number): ScenePoint =>
      t === 0 ? a : t === 1 ? b : { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    if (!current || range[0] > 0) {
      current = [at(range[0])];
      pieces.push(current);
    }
    current.push(at(range[1]));
    if (range[1] < 1) current = null;
  }
  return pieces;
}
