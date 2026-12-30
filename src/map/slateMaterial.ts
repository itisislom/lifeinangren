import * as THREE from "three";
import { randomFrom } from "./buildings/buildingStyles";

const SIZE = 1024;
const TILE = 3.36;
const WAVES = 14;
const SHEET_COLUMNS = 3;
const SHEET_ROWS = 2;
const WAVE_SLOPE = 0.85;

function drawSlate(): { color: Uint8Array; normal: Uint8Array } {
  const color = new Uint8Array(SIZE * SIZE * 4);
  const normal = new Uint8Array(SIZE * SIZE * 4);
  const columnShade = Array.from({ length: WAVES }, (_, i) => 0.94 + 0.08 * randomFrom(512, i));
  const sheetShade = Array.from({ length: SHEET_COLUMNS * SHEET_ROWS }, (_, i) => 0.86 + 0.18 * randomFrom(513, i));
  for (let y = 0; y < SIZE; y++) {
    const row = Math.floor((y / SIZE) * SHEET_ROWS);
    const toJoint = ((y / SIZE) * SHEET_ROWS) % 1;
    for (let x = 0; x < SIZE; x++) {
      const wave = (x / SIZE) * WAVES;
      const phase = wave * Math.PI * 2;
      const crest = 0.5 + 0.5 * Math.cos(phase);
      const sheet = row * SHEET_COLUMNS + Math.floor((x / SIZE) * SHEET_COLUMNS);
      const grain = randomFrom(514, y * SIZE + x);
      const streak = randomFrom(515, Math.floor(x / 5) * 97 + Math.floor(y / 90));
      const joint = toJoint < 0.012 ? 0.5 : toJoint > 0.93 ? 0.93 : 1;
      const shade =
        (0.5 + 0.68 * crest) *
        columnShade[Math.floor(wave)]! *
        sheetShade[sheet]! *
        joint *
        (0.93 + 0.1 * grain) *
        (streak > 0.86 ? 0.9 : 1);
      const i = (y * SIZE + x) * 4;
      color[i] = Math.min(shade * 236, 255);
      color[i + 1] = Math.min(shade * 235, 255);
      color[i + 2] = Math.min(shade * 230, 255);
      color[i + 3] = 255;
      const tilt = Math.sin(phase) * WAVE_SLOPE;
      const length = Math.hypot(tilt, 1);
      normal[i] = Math.round((tilt / length) * 127 + 128);
      normal[i + 1] = 128;
      normal[i + 2] = Math.round((1 / length) * 127 + 128);
      normal[i + 3] = 255;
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
  texture.anisotropy = 16;
  texture.needsUpdate = true;
  return texture;
}

export function createSlateMaterial(): THREE.MeshStandardMaterial {
  const { color, normal } = drawSlate();
  const map = toTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map,
    normalMap: toTexture(normal),
    vertexColors: true,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
}
