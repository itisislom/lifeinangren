import * as THREE from "three";
import { randomFrom } from "./buildings/buildingStyles";

const SIZE = 512;
const TILE = 1.2;
const CELLS = 40;
const STONE = [168, 160, 147] as const;
const CEMENT = [150, 144, 133] as const;
const RELIEF = 3;

interface Pebble {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly stretch: number;
  readonly cos: number;
  readonly sin: number;
  readonly shade: number;
}

function scatterPebbles(): Pebble[] {
  return Array.from({ length: CELLS * CELLS }, (_, i) => {
    const roll = (key: number): number => randomFrom(7700 + key, i);
    const angle = roll(4) * Math.PI;
    return {
      x: (i % CELLS) + 0.5 + (roll(0) - 0.5) * 0.7,
      y: Math.floor(i / CELLS) + 0.5 + (roll(1) - 0.5) * 0.7,
      radius: 0.34 + roll(2) * 0.3,
      stretch: 0.68 + roll(3) * 0.32,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      shade: 0.78 + roll(5) * 0.36,
    };
  });
}

function drawPebbles(): { color: Uint8Array; normal: Uint8Array } {
  const pebbles = scatterPebbles();
  const color = new Uint8Array(SIZE * SIZE * 4);
  const normal = new Uint8Array(SIZE * SIZE * 4);
  const heights = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const [u, v] = [((i % SIZE) / SIZE) * CELLS, (Math.floor(i / SIZE) / SIZE) * CELLS];
    const [column, row] = [Math.floor(u), Math.floor(v)];
    let height = 0;
    let shade = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const [cx, cy] = [(column + dx + CELLS) % CELLS, (row + dy + CELLS) % CELLS];
        const pebble = pebbles[cy * CELLS + cx]!;
        const x = u - (pebble.x - cx + column + dx);
        const y = v - (pebble.y - cy + row + dy);
        const along = (x * pebble.cos + y * pebble.sin) / pebble.radius;
        const across = (y * pebble.cos - x * pebble.sin) / (pebble.radius * pebble.stretch);
        const top = Math.sqrt(Math.max(0, 1 - along * along - across * across)) * (0.7 + pebble.radius * 0.5);
        if (top <= height) continue;
        height = top;
        shade = pebble.shade;
      }
    }
    const grain = 0.93 + 0.12 * randomFrom(7790, i);
    const cover = Math.min(1, height * 4);
    const light = (0.84 + 0.18 * height) * grain;
    heights[i] = height;
    for (let k = 0; k < 3; k++) {
      color[i * 4 + k] = Math.min(255, (CEMENT[k]! * (1 - cover) + STONE[k]! * shade * cover) * light);
    }
    color[i * 4 + 3] = 255;
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const at = (px: number, py: number): number => heights[((py + SIZE) % SIZE) * SIZE + ((px + SIZE) % SIZE)]!;
      const slope = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * RELIEF, (at(x, y - 1) - at(x, y + 1)) * RELIEF, 2).normalize();
      const i = (y * SIZE + x) * 4;
      normal.set([slope.x * 127 + 128, slope.y * 127 + 128, slope.z * 127 + 128, 255], i);
    }
  }
  return { color, normal };
}

function toTexture(data: Uint8Array): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / TILE);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function createPebbleMaterial(): THREE.MeshStandardMaterial {
  const { color, normal } = drawPebbles();
  const map = toTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap: toTexture(normal),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
