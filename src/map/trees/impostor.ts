import * as THREE from "three";

const SIZE = 256;
const SAMPLES = 4;

function toSrgbByte(linear: number): number {
  const value = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(Math.max(value, 0), 1) * 255);
}

function toBytes(halves: Uint16Array): Uint8Array {
  const bytes = new Uint8Array(halves.length);
  const sums = [0, 0, 0];
  let covered = 0;
  for (let i = 0; i < halves.length; i += 4) {
    const alpha = THREE.DataUtils.fromHalfFloat(halves[i + 3]!);
    if (alpha < 0.02) continue;
    covered++;
    for (let channel = 0; channel < 3; channel++) {
      const value = toSrgbByte(THREE.DataUtils.fromHalfFloat(halves[i + channel]!) / alpha);
      bytes[i + channel] = value;
      sums[channel]! += value;
    }
    bytes[i + 3] = Math.round(Math.min(alpha, 1) * 255);
  }
  for (let i = 0; i < bytes.length; i += 4) {
    if (bytes[i + 3] !== 0) continue;
    for (let channel = 0; channel < 3; channel++) bytes[i + channel] = sums[channel]! / Math.max(covered, 1);
  }
  return bytes;
}

export function bakeImpostor(
  renderer: THREE.WebGLRenderer,
  parts: ReadonlyArray<readonly [geometry: THREE.BufferGeometry, map: THREE.Texture | null]>,
  [width, height]: readonly [number, number],
): THREE.Texture {
  const scene = new THREE.Scene();
  const materials = parts.map(([geometry, map]) => {
    const material = new THREE.MeshBasicMaterial({
      map,
      vertexColors: true,
      side: THREE.DoubleSide,
      alphaTest: 0.42,
      toneMapped: false,
    });
    scene.add(new THREE.Mesh(geometry, material));
    return material;
  });
  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height, 0, 0.1, 100);
  camera.position.set(0, 0, 50);
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: SAMPLES });
  const clearColor = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  const halves = new Uint16Array(SIZE * SIZE * 4);
  renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, halves);
  renderer.setRenderTarget(null);
  renderer.setClearColor(clearColor, clearAlpha);
  target.dispose();
  for (const material of materials) material.dispose();

  const texture = new THREE.DataTexture(toBytes(halves), SIZE, SIZE);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
