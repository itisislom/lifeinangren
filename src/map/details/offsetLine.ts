import type { ScenePoint } from "../../types";

const SHARPEST = 0.5;
const ROUND_FROM = 0.25;
const ROUND_STEP = Math.PI / 12;

function headingOf(a: ScenePoint, b: ScenePoint): number {
  return Math.atan2(b.x - a.x, a.z - b.z);
}

export function offsetLine(line: readonly ScenePoint[], out: number): ScenePoint[] {
  const headings = line.slice(1).map((point, i) => headingOf(line[i]!, point));
  return line.flatMap(({ x, z }, i) => {
    const before = headings[i - 1] ?? headings[i]!;
    const after = headings[i] ?? before;
    const turn = Math.atan2(Math.sin(after - before), Math.cos(after - before));
    const at = (angle: number, distance: number): ScenePoint => ({
      x: x + Math.cos(angle) * distance,
      z: z + Math.sin(angle) * distance,
    });
    if (turn * out < 0 && Math.abs(turn) > ROUND_FROM) {
      const steps = Math.ceil(Math.abs(turn) / ROUND_STEP);
      return Array.from({ length: steps + 1 }, (_, step) => at(before + (turn * step) / steps, out));
    }
    return [at(before + turn / 2, out / Math.max(SHARPEST, Math.cos(turn / 2)))];
  });
}
