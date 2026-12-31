import type { Uv } from "../MeshBatch";

const WIDTH = 2048;
const HEIGHT = 1024;

export function signSpot(x: number, y: number, width: number, height: number): readonly [Uv, Uv, Uv, Uv] {
  const [left, right] = [x / WIDTH, (x + width) / WIDTH];
  const [low, top] = [1 - (y + height) / HEIGHT, 1 - y / HEIGHT];
  return [[left, low], [right, low], [right, top], [left, top]];
}
