import * as THREE from "three";
import { loadJson } from "./loadJson";

const HORIZON_PATH = "data/horizon.json";
const RADII = [2330, 2370, 2410];
const COLORS = [
  [0xa9b6bc, 0xbfcad0],
  [0xb2bfc9, 0xc6d1d8],
  [0xbcc9d3, 0xcdd7de],
].map(([top, bottom]) => [new THREE.Color(top), new THREE.Color(bottom)] as const);
const SUBDIVISIONS = 4;
const FOOT = -500;

export type HorizonLayers = ReadonlyArray<readonly number[]>;

export async function loadHorizon(): Promise<HorizonLayers> {
  const data = await loadJson(HORIZON_PATH);
  const layers = (data as { layers?: unknown }).layers;
  const isValid =
    Array.isArray(layers) &&
    layers.length === RADII.length &&
    layers.every((slopes) => Array.isArray(slopes) && slopes.length > 8 && slopes.every(Number.isFinite));
  if (!isValid) throw new Error(`Файл ${HORIZON_PATH} имеет неверный формат`);
  return layers as HorizonLayers;
}

function ripple(angle: number, layer: number): number {
  return Math.sin(angle * 37 + layer * 2.1) * 0.5 + Math.sin(angle * 83 + layer) * 0.3 + Math.sin(angle * 151) * 0.2;
}

export function buildHorizon(layers: HorizonLayers): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  layers.forEach((slopes, layer) => {
    const radius = RADII[layer]!;
    const [top, bottom] = COLORS[layer]!;
    const count = slopes.length * SUBDIVISIONS;
    const first = positions.length / 3;
    for (let i = 0; i <= count; i++) {
      const position = (i % count) / SUBDIVISIONS;
      const index = Math.floor(position);
      const t = position - index;
      const slope = slopes[index]! + (slopes[(index + 1) % slopes.length]! - slopes[index]!) * t * t * (3 - 2 * t);
      const angle = ((i % count) / count) * Math.PI * 2;
      const height = radius * slope + ripple(angle, layer) * radius * 0.0035;
      const x = Math.sin(angle) * radius;
      const z = -Math.cos(angle) * radius;
      positions.push(x, FOOT, z, x, Math.max(height, FOOT + 1), z);
      colors.push(bottom.r, bottom.g, bottom.b, top.r, top.g, top.b);
      if (i === count) continue;
      const a = first + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: THREE.DoubleSide }),
  );
  mesh.name = "horizon";
  mesh.frustumCulled = false;
  return mesh;
}
