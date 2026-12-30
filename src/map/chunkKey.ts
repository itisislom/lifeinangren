import type { ScenePoint } from "../types";
import { CHUNK_SIZE } from "./mapConfig";

export function chunkKey({ x, z }: ScenePoint): string {
  return `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;
}
