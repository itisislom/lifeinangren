import * as THREE from "three";

export const VIEWS = 8;
export const VIEW_MARGIN = 1.12;
const SIZE = 256;
const SAMPLES = 4;
const LEAF_SHADE = 1.16;
const TRUNK_SHADE = 0.55;

export interface FarViews {
  readonly color: THREE.Texture;
  readonly shape: THREE.Texture;
}

const VERTEX = `
varying vec2 vPlace;
varying vec3 vColorTint;
varying vec3 vOutward;
varying float vDepth;
uniform vec3 uToward;
uniform float uWidth;
void main() {
  vPlace = uv;
  vColorTint = color;
  vOutward = normal;
  vDepth = dot(position, uToward) / uWidth + 0.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = `
varying vec2 vPlace;
varying vec3 vColorTint;
varying vec3 vOutward;
varying float vDepth;
uniform sampler2D uMap;
uniform bool uShape;
uniform float uShade;
const vec3 BARK = vec3(0.124, 0.101, 0.06);
void main() {
  vec4 texel = texture2D(uMap, vPlace);
  if (texel.a < 0.42) discard;
  vec3 tone = mix(texel.rgb, BARK, smoothstep(3.0, 4.0, vColorTint.r) * 0.78) * vColorTint * uShade;
  gl_FragColor = uShape ? vec4(normalize(vOutward) * 0.5 + 0.5, vDepth) : vec4(min(tone, vec3(1.0)), 1.0);
}
`;

function toSrgb(linear: number): number {
  return linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
}

function toByte(value: number): number {
  return Math.round(Math.min(Math.max(value, 0), 1) * 255);
}

function toBytes(halves: Uint16Array, coverage: Uint16Array, isColor: boolean): Uint8Array {
  const bytes = new Uint8Array(halves.length);
  const sums = [0, 0, 0, 0];
  let covered = 0;
  const read = THREE.DataUtils.fromHalfFloat;
  for (let i = 0; i < halves.length; i += 4) {
    const alpha = read(coverage[i + 3]!);
    if (alpha < 0.02) continue;
    covered++;
    for (let channel = 0; channel < 4; channel++) {
      const value = read(halves[i + channel]!) / alpha;
      const byte = toByte(isColor && channel < 3 ? toSrgb(value) : value);
      bytes[i + channel] = byte;
      sums[channel]! += byte;
    }
    if (isColor) bytes[i + 3] = toByte(alpha);
  }
  for (let i = 0; i < bytes.length; i += 4) {
    if (read(coverage[i + 3]!) >= 0.02) continue;
    for (let channel = 0; channel < (isColor ? 3 : 4); channel++) bytes[i + channel] = sums[channel]! / Math.max(covered, 1);
  }
  return bytes;
}

function toTexture(bytes: Uint8Array, isColor: boolean): THREE.Texture {
  const texture = new THREE.DataTexture(bytes, SIZE * VIEWS, SIZE);
  if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function bakeFarViews(
  renderer: THREE.WebGLRenderer,
  parts: ReadonlyArray<readonly [geometry: THREE.BufferGeometry, map: THREE.Texture]>,
  [treeWidth, height]: readonly [number, number],
): FarViews {
  const width = treeWidth * VIEW_MARGIN;
  const scene = new THREE.Scene();
  const toward = { value: new THREE.Vector3() };
  const shape = { value: false };
  const materials = parts.map(([geometry, map], part) => {
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      vertexColors: true,
      side: THREE.DoubleSide,
      uniforms: { uMap: { value: map }, uToward: toward, uWidth: { value: width }, uShape: shape, uShade: { value: part === 0 ? LEAF_SHADE : TRUNK_SHADE } },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return material;
  });
  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height, 0, 0.1, 100);
  const target = new THREE.WebGLRenderTarget(SIZE * VIEWS, SIZE, { type: THREE.HalfFloatType, samples: SAMPLES });
  const clearColor = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  const { autoClear } = renderer;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const draw = (isShape: boolean): Uint16Array => {
    shape.value = isShape;
    renderer.setRenderTarget(target);
    renderer.clear();
    for (let view = 0; view < VIEWS; view++) {
      const angle = (view / VIEWS) * Math.PI * 2;
      toward.value.set(Math.sin(angle), 0, Math.cos(angle));
      camera.position.copy(toward.value).multiplyScalar(50);
      camera.lookAt(0, 0, 0);
      target.viewport.set(view * SIZE, 0, SIZE, SIZE);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    }
    const halves = new Uint16Array(SIZE * VIEWS * SIZE * 4);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE * VIEWS, SIZE, halves);
    return halves;
  };
  const colors = draw(false);
  const shapes = draw(true);
  renderer.setRenderTarget(null);
  renderer.setClearColor(clearColor, clearAlpha);
  renderer.autoClear = autoClear;
  target.dispose();
  for (const material of materials) material.dispose();
  return { color: toTexture(toBytes(colors, colors, true), true), shape: toTexture(toBytes(shapes, colors, false), false) };
}
