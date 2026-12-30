import type { RoadData, ScenePoint } from "../types";
import { distanceToLine } from "./roadGeometry";

const RADIUS = 5;
const SMALLEST_RADIUS = 1.5;
const RADIUS_STEP = 0.5;
const LONGEST_TANGENT = 9;
const SHARPEST = 0.3;
const WIDEST = 2.6;
const ARC_STEP = 0.2;
const OVERLAP = 0.4;
const SAME_HEADING = 0.985;
const NODE_REACH = 0.3;
const HOUSE_GAP = 0.45;

export interface RoadCorner {
  readonly outline: readonly ScenePoint[];
  readonly arc: readonly ScenePoint[];
}

const LOOP_EDGE: readonly ScenePoint[] = [
  { x: 380.9, z: -34.7 }, { x: 383.4, z: -36.1 }, { x: 386.2, z: -37.2 }, { x: 389.2, z: -37.4 },
  { x: 392, z: -36.6 }, { x: 394.3, z: -34.9 }, { x: 396, z: -32.6 },
];

const WIDENINGS: readonly RoadCorner[] = [
  {
    outline: [...LOOP_EDGE, { x: 396, z: -27 }, { x: 392.6, z: -24.5 }, { x: 388.4, z: -25.3 }, { x: 383.5, z: -31 }],
    arc: LOOP_EDGE,
  },
];

interface Arm {
  readonly from: ScenePoint;
  readonly x: number;
  readonly z: number;
  readonly half: number;
  readonly length: number;
  readonly heading: number;
}

function createArm(line: readonly ScenePoint[], half: number): Arm | null {
  const from = line[0]!;
  const next = line.find((point) => Math.hypot(point.x - from.x, point.z - from.z) > 0.05);
  if (!next) return null;
  let length = Math.hypot(next.x - from.x, next.z - from.z);
  const x = (next.x - from.x) / length;
  const z = (next.z - from.z) / length;
  for (let i = line.indexOf(next); i + 1 < line.length; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const part = Math.hypot(b.x - a.x, b.z - a.z);
    if (part > 0 && ((b.x - a.x) * x + (b.z - a.z) * z) / part < SAME_HEADING) break;
    length += part;
  }
  return { from, x, z, half, length, heading: Math.atan2(z, x) };
}

function armsAt(node: ScenePoint, roads: readonly RoadData[]): Arm[] {
  const arms: Arm[] = [];
  for (const { points, width } of roads) {
    const half = width / 2;
    let best = half + NODE_REACH;
    let split: { index: number; point: ScenePoint } | null = null;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.min(Math.max(((node.x - a.x) * dx + (node.z - a.z) * dz) / (dx * dx + dz * dz), 0), 1);
      const point = { x: a.x + dx * t, z: a.z + dz * t };
      const distance = Math.hypot(node.x - point.x, node.z - point.z);
      if (distance >= best) continue;
      best = distance;
      split = { index: i, point };
    }
    if (!split) continue;
    const { index, point } = split;
    const lines = [
      [point, ...points.slice(index + 1)],
      [point, ...points.slice(0, index + 1).reverse()],
    ];
    for (const line of lines) {
      const arm = createArm(line, half);
      if (arm && arm.length > half) arms.push(arm);
    }
  }
  return arms.sort((a, b) => a.heading - b.heading);
}

function roundCorner(first: Arm, second: Arm, isFree: (point: ScenePoint) => boolean): RoadCorner | null {
  const angle = (second.heading - first.heading + Math.PI * 2) % (Math.PI * 2);
  if (angle < SHARPEST || angle > WIDEST) return null;
  const edgeA = { x: first.from.x - first.z * first.half, z: first.from.z + first.x * first.half };
  const edgeB = { x: second.from.x + second.z * second.half, z: second.from.z - second.x * second.half };
  const along = ((edgeB.x - edgeA.x) * second.z - (edgeB.z - edgeA.z) * second.x) / Math.sin(angle);
  const corner = { x: edgeA.x + first.x * along, z: edgeA.z + first.z * along };
  const alongSecond = (corner.x - second.from.x) * second.x + (corner.z - second.from.z) * second.z;
  const room = Math.min(first.length - along, second.length - alongSecond, LONGEST_TANGENT);
  const slope = Math.tan(angle / 2);
  const middle = first.heading + angle / 2;
  const toward = { x: Math.cos(middle), z: Math.sin(middle) };

  for (let radius = Math.min(RADIUS, room * slope); radius >= SMALLEST_RADIUS; radius -= RADIUS_STEP) {
    const distance = radius / Math.sin(angle / 2);
    const center = { x: corner.x + toward.x * distance, z: corner.z + toward.z * distance };
    const sweep = Math.PI - angle;
    const steps = Math.max(3, Math.ceil(sweep / ARC_STEP));
    const start = first.heading - Math.PI / 2;
    const arc = Array.from({ length: steps + 1 }, (_, i) => {
      const turn = start - (sweep * i) / steps;
      return { x: center.x + Math.cos(turn) * radius, z: center.z + Math.sin(turn) * radius };
    });
    if (!arc.every(isFree)) continue;
    const from = arc[0]!;
    const to = arc[steps]!;
    const outline = [
      { x: corner.x - toward.x * OVERLAP, z: corner.z - toward.z * OVERLAP },
      { x: from.x + first.z * OVERLAP, z: from.z - first.x * OVERLAP },
      ...arc,
      { x: to.x - second.z * OVERLAP, z: to.z + second.x * OVERLAP },
    ];
    return { outline, arc };
  }
  return null;
}

export function roundRoadCorners(
  roads: readonly RoadData[],
  isClearOfHouses: (point: ScenePoint, margin: number) => boolean,
): RoadCorner[] {
  const nodes: ScenePoint[] = [];
  for (const { points } of roads) {
    for (const point of points) {
      if (!nodes.some((node) => Math.hypot(node.x - point.x, node.z - point.z) < NODE_REACH)) nodes.push(point);
    }
  }
  const corners = [...WIDENINGS];
  for (const node of nodes) {
    const arms = armsAt(node, roads);
    if (arms.length < 2) continue;
    arms.forEach((arm, i) => {
      const corner = roundCorner(arm, arms[(i + 1) % arms.length]!, (point) => isClearOfHouses(point, HOUSE_GAP));
      if (corner && corner.arc.some((point) => roads.every((road) => distanceToLine(point, road.points) > road.width / 2))) {
        corners.push(corner);
      }
    });
  }
  return corners;
}
