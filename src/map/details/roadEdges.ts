import type { ScenePoint } from "../../types";

export interface RoadEdge {
  readonly from: ScenePoint;
  readonly to: ScenePoint;
}

const PROBE = 0.6;
const LONGEST = 5;
const SHARPEST = 0.5;

function normal(a: ScenePoint, b: ScenePoint): ScenePoint {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: -(b.z - a.z) / length, z: (b.x - a.x) / length };
}

function miters(line: readonly ScenePoint[]): ScenePoint[] {
  const normals = line.slice(1).map((point, i) => normal(line[i]!, point));
  return line.map((_, i) => {
    const before = normals[i - 1] ?? normals[i]!;
    const after = normals[i] ?? before;
    const sum = { x: before.x + after.x, z: before.z + after.z };
    const length = Math.hypot(sum.x, sum.z);
    if (length < 0.1) return after;
    const stretch = 1 / Math.max(SHARPEST, (sum.x * after.x + sum.z * after.z) / length);
    return { x: (sum.x / length) * stretch, z: (sum.z / length) * stretch };
  });
}

export function roadEdges(
  line: readonly ScenePoint[],
  probeOut: number,
  shift: number,
  isOpen: (point: ScenePoint) => boolean,
): RoadEdge[] {
  const edges: RoadEdge[] = [];
  const turns = miters(line);
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b, turnA, turnB] = [line[i]!, line[i + 1]!, turns[i]!, turns[i + 1]!];
    const at = (t: number, out: number): ScenePoint => ({
      x: a.x + turnA.x * out + (b.x + turnB.x * out - a.x - turnA.x * out) * t,
      z: a.z + turnA.z * out + (b.z + turnB.z * out - a.z - turnA.z * out) * t,
    });
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / PROBE));
    const longest = Math.round(LONGEST / PROBE);
    let start = -1;
    for (let step = 0; step <= count; step++) {
      const open = step < count && isOpen(at((step + 0.5) / count, probeOut));
      if (start >= 0 && (!open || step - start === longest)) {
        edges.push({ from: at(start / count, probeOut + shift), to: at(step / count, probeOut + shift) });
        start = -1;
      }
      if (open && start < 0) start = step;
    }
  }
  return edges;
}
