import * as THREE from "three";

const TREE_BEND = 0.0026;
const LOW_BEND = 0.045;
const LEAF_FLUTTER = 0.075;
const PLANT_SWAY = 0.16;

const windTime = { value: 0 };

const WIND_FIELD = `
uniform float windTime;
const vec2 WIND_FROM = vec2(0.82, 0.57);
float windGust(vec2 spot) {
  float along = dot(spot, WIND_FROM);
  float across = dot(spot, vec2(-WIND_FROM.y, WIND_FROM.x));
  float wave = sin(windTime * 0.55 - along * 0.035 + sin(across * 0.021) * 1.7);
  float ripple = sin(windTime * 1.7 - along * 0.11 + across * 0.05);
  return 0.55 + 0.33 * wave + 0.12 * ripple;
}
`;

const TREE_SWAY = `
#ifdef USE_INSTANCING
  vec2 windSpot = instanceMatrix[3].xz;
  float gust = windGust(windSpot);
  float ownPhase = fract(sin(dot(windSpot, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
  float rise = max(transformed.y, 0.0);
  float bend = (rise * rise * TREE_BEND + min(rise, 1.0) * LOW_BEND) * gust * (0.72 + 0.28 * sin(windTime * 1.35 + ownPhase));
  vec2 push = WIND_FROM * bend + vec2(-WIND_FROM.y, WIND_FROM.x) * bend * 0.3 * sin(windTime * 0.9 + ownPhase * 1.7);
  vec3 windPush = vec3(push.x, 0.0, push.y);
  FLUTTER
  mat3 turn = mat3(instanceMatrix);
  transformed += vec3(
    dot(turn[0], windPush) / dot(turn[0], turn[0]),
    dot(turn[1], windPush) / dot(turn[1], turn[1]),
    dot(turn[2], windPush) / dot(turn[2], turn[2])
  );
#endif
`;

const LEAF_MOTION = `
  vec3 leafPhase = position * 2.3 + ownPhase;
  windPush += vec3(
    sin(windTime * 3.1 + leafPhase.y + leafPhase.z),
    0.6 * sin(windTime * 3.9 + leafPhase.x),
    cos(windTime * 2.7 + leafPhase.x + leafPhase.y)
  ) * LEAF_FLUTTER * (0.35 + gust) * min(rise, 1.0);
`;

const PLANT_MOTION = `
  float windGrip = uv.y * PLANT_SWAY * (0.35 + windGust(position.xz));
  float windBeat = windTime * 1.9 + position.x * 0.45 + position.z * 0.37;
  transformed.xz += WIND_FROM * windGrip * (0.5 + 0.5 * sin(windBeat));
  transformed.xz += vec2(-WIND_FROM.y, WIND_FROM.x) * windGrip * 0.45 * sin(windBeat * 1.31);
  transformed.y += windGrip * 0.3 * sin(windBeat * 0.83);
`;

function defines(values: Readonly<Record<string, number>>): string {
  return Object.entries(values)
    .map(([name, value]) => `#define ${name} ${value.toFixed(5)}`)
    .join("\n");
}

function addVertexMotion(material: THREE.Material, header: string, motion: string): void {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms["windTime"] = windTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${header}${WIND_FIELD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${motion}`);
  };
  const key = `${previous.toString()}|${motion}`;
  material.customProgramCacheKey = () => key;
}

export function addTreeWind(material: THREE.Material, hasLeaves: boolean): void {
  const motion = TREE_SWAY.replace("FLUTTER", hasLeaves ? LEAF_MOTION : "");
  addVertexMotion(material, defines({ TREE_BEND, LOW_BEND, LEAF_FLUTTER }), motion);
}

export function createSwayingMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  addVertexMotion(material, defines({ PLANT_SWAY }), PLANT_MOTION);
  return material;
}

export function setWindTime(seconds: number): void {
  windTime.value = seconds;
}
