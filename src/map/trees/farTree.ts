import * as THREE from "three";
import { setLeafGlow, setSheen } from "../matte";
import { addTreeWind } from "../wind";
import { type FarViews, VIEW_MARGIN, VIEWS } from "./farViews";
import { LEAF_GLOW, LEAF_SHEEN } from "./leafMaterials";

const VERTEX_HEAD = `
flat varying vec2 vTreeTurn;
flat varying vec3 vTreeView;
varying vec2 vTreePlace;
varying vec3 vSunShift;
`;

const VERTEX = `
vec3 toEye = cameraPosition - instanceMatrix[3].xyz;
toEye = normalize(vec3(toEye.x, 0.0, toEye.z));
vec3 treeAcross = normalize(instanceMatrix[0].xyz);
vec3 treeAlong = normalize(instanceMatrix[2].xyz);
float treeSide = atan(dot(toEye, treeAcross), dot(toEye, treeAlong));
float treeView = fract(treeSide / 6.2831853 + 1.0) * ${VIEWS.toFixed(1)};
transformed = vec3(cos(treeSide) * position.x, position.y, -sin(treeSide) * position.x);
vTreeTurn = treeAcross.xz;
vTreeView = vec3(floor(treeView), mod(floor(treeView) + 1.0, ${VIEWS.toFixed(1)}), smoothstep(0.3, 0.7, fract(treeView)));
vTreePlace = uv;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
  vSunShift = (directionalShadowMatrix[1] * vec4(toEye * length(instanceMatrix[0].xyz) * TREE_WIDTH, 0.0)).xyz;
#else
  vSunShift = vec3(0.0);
#endif
`;

const FRAGMENT_HEAD = `
uniform sampler2D farShape;
flat varying vec2 vTreeTurn;
flat varying vec3 vTreeView;
varying vec2 vTreePlace;
varying vec3 vSunShift;
vec3 sunShadowShift = vec3(0.0);
vec4 readView(sampler2D views, vec2 grainX, vec2 grainY) {
  float inside = clamp(vTreePlace.x, 0.004, 0.996);
  vec4 first = textureGrad(views, vec2((vTreeView.x + inside) / ${VIEWS.toFixed(1)}, vTreePlace.y), grainX, grainY);
  vec4 second = textureGrad(views, vec2((vTreeView.y + inside) / ${VIEWS.toFixed(1)}, vTreePlace.y), grainX, grainY);
  return mix(first, second, vTreeView.z);
}
`;

const COLOR = `
vec2 viewScale = vec2(1.0 / ${VIEWS.toFixed(1)}, 1.0);
vec2 grainX = dFdx(vTreePlace) * viewScale;
vec2 grainY = dFdy(vTreePlace) * viewScale;
vec4 farColor = readView(map, grainX, grainY);
vec4 farForm = readView(farShape, grainX, grainY);
vec2 farTexels = fwidth(vTreePlace) * 256.0;
farColor.a *= 1.0 + max(0.0, log2(max(max(farTexels.x, farTexels.y), 1e-4))) * 0.12;
diffuseColor *= farColor;
sunShadowShift = vSunShift * (farForm.a - 0.5);
`;

const NORMAL = `
vec3 farNormal = farForm.xyz * 2.0 - 1.0;
farNormal = vec3(vTreeTurn.x * farNormal.x - vTreeTurn.y * farNormal.z, farNormal.y, vTreeTurn.y * farNormal.x + vTreeTurn.x * farNormal.z);
normal = normalize((viewMatrix * vec4(farNormal, 0.0)).xyz);
nonPerturbedNormal = normal;
`;

export function createFarQuad([treeWidth, height]: readonly [number, number]): THREE.BufferGeometry {
  const half = (treeWidth * VIEW_MARGIN) / 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-half, 0, 0, half, 0, 0, half, height, 0, -half, height, 0], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

export function createFarMaterial({ color, shape }: FarViews, treeWidth: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: color, roughness: 0.85, alphaTest: 0.42, alphaToCoverage: true });
  addTreeWind(material, false);
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.defines = { ...material.defines, SUN_SHADOW_SHIFT: "" };
  const width = (treeWidth * VIEW_MARGIN).toFixed(3);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms["farShape"] = { value: shape };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n#define TREE_WIDTH ${width}\n${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <map_fragment>", COLOR)
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>\n${NORMAL}`);
  };
  material.customProgramCacheKey = () => `${previousKey}|far${width}`;
  setSheen(material, LEAF_SHEEN);
  setLeafGlow(material, LEAF_GLOW);
  return material;
}
