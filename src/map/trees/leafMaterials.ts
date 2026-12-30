import * as THREE from "three";
import { randomFrom } from "../buildings/buildingStyles";
import { setLeafGlow, setSheen } from "../matte";
import { addTreeWind } from "../wind";

const SIZE = 1024;
const CELL = SIZE / 2;
const LEAVES = 300;
export const LEAF_SHEEN = 0.4;
export const LEAF_GLOW = 1.5;
const TONES = ["#4d6a2c", "#5b7a33", "#6b8a3b", "#46622a", "#7c9a48", "#557031"];

function bleedColor(pixels: Uint8ClampedArray): void {
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! < 200) continue;
    red += pixels[i]!;
    green += pixels[i + 1]!;
    blue += pixels[i + 2]!;
    count++;
  }
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! >= 40) continue;
    pixels[i] = red / count;
    pixels[i + 1] = green / count;
    pixels[i + 2] = blue / count;
  }
}

function paintClump(context: CanvasRenderingContext2D, left: number, top: number, seed: number): void {
  for (let i = 0; i < LEAVES; i++) {
    const angle = randomFrom(seed, i * 5) * Math.PI * 2;
    const reach = randomFrom(seed, i * 5 + 1) ** 0.72 * CELL * (0.3 + 0.17 * Math.sin(angle * 3 + seed) ** 2);
    const length = CELL * (0.026 + 0.022 * randomFrom(seed, i * 5 + 2));
    context.save();
    context.translate(left + CELL / 2 + Math.cos(angle) * reach, top + CELL / 2 + Math.sin(angle) * reach);
    context.rotate(angle + (randomFrom(seed, i * 5 + 3) - 0.5) * 2);
    context.globalAlpha = 1;
    context.fillStyle = TONES[Math.floor(randomFrom(seed, i * 5 + 4) * TONES.length)]!;
    context.beginPath();
    context.moveTo(-length, 0);
    context.quadraticCurveTo(0, -length * 0.75, length, 0);
    context.quadraticCurveTo(0, length * 0.75, -length, 0);
    context.fill();
    context.strokeStyle = "rgba(30,45,15,0.45)";
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(-length, 0);
    context.lineTo(length, 0);
    context.stroke();
    context.restore();
  }
}

export function createLeafTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Браузер не дал нарисовать листву");
  for (let i = 0; i < 4; i++) paintClump(context, (i % 2) * CELL, Math.floor(i / 2) * CELL, 700 + i);
  const { data } = context.getImageData(0, 0, SIZE, SIZE);
  bleedColor(data);
  const texture = new THREE.DataTexture(new Uint8Array(data.buffer), SIZE, SIZE);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createFoliageMaterial(map: THREE.Texture, vertexColors: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map,
    vertexColors,
    roughness: 0.85,
    alphaTest: 0.42,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
  });
  const chunk = THREE.ShaderChunk;
  const oneSided = chunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0");
  const keepCoverage = `${chunk.map_fragment}
  vec2 leafTexel = vMapUv * vec2(textureSize(map, 0));
  float leafLevel = max(0.0, 0.5 * log2(min(dot(dFdx(leafTexel), dFdx(leafTexel)), dot(dFdy(leafTexel), dFdy(leafTexel))) + 1e-4));
  diffuseColor.a *= 1.0 + leafLevel * 0.24;`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_fragment>", keepCoverage)
      .replace("#include <normal_fragment_begin>", oneSided);
  };
  setSheen(material, LEAF_SHEEN);
  setLeafGlow(material, LEAF_GLOW);
  addTreeWind(material, vertexColors);
  return material;
}
