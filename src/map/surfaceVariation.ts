import * as THREE from "three";

export interface GrassLayer {
  readonly map: THREE.Texture;
  readonly tint: THREE.Color;
  readonly tileSize: number;
}

export interface BareField {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface SurfaceVariation {
  readonly strength: number;
  readonly scale: number;
  readonly flat?: { readonly color: THREE.Color; readonly amount: number };
  readonly grass?: GrassLayer;
  readonly bare?: readonly BareField[];
  readonly steady?: boolean;
}

const NOISE = `
varying vec3 vSurfacePosition;
uniform float uVariationStrength;
uniform float uVariationScale;
uniform vec3 uFlatColor;
uniform float uFlatAmount;
#ifdef USE_GRASS_LAYER
uniform sampler2D uGrassMap;
uniform vec3 uGrassTint;
uniform float uGrassScale;
uniform vec3 uBareFields[BARE_FIELDS];
#endif
float surfaceHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float surfaceNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(surfaceHash(i), surfaceHash(i + vec3(1, 0, 0)), f.x),
        mix(surfaceHash(i + vec3(0, 1, 0)), surfaceHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(surfaceHash(i + vec3(0, 0, 1)), surfaceHash(i + vec3(1, 0, 1)), f.x),
        mix(surfaceHash(i + vec3(0, 1, 1)), surfaceHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float surfaceFbm(vec3 p) {
  return surfaceNoise(p) * 0.55 + surfaceNoise(p * 2.7) * 0.3 + surfaceNoise(p * 7.1) * 0.15;
}
`;

const COLOR = `
#ifdef USE_MAP
  vec2 turnedUv = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.77 + 0.31;
  float tileMix = smoothstep(0.4, 0.6, surfaceNoise(vSurfacePosition * 0.4));
  #ifdef STEADY_TILES
  tileMix = 0.0;
  #endif
  vec4 surface = mix(texture2D(map, vMapUv), texture2D(map, turnedUv), tileMix);
  surface.rgb = mix(surface.rgb, uFlatColor, uFlatAmount);
  diffuseColor *= surface;
#endif
#ifdef USE_GRASS_LAYER
  vec3 grass = texture2D(uGrassMap, vSurfacePosition.xz * uGrassScale).rgb * uGrassTint;
  float cover = surfaceFbm(vSurfacePosition * 0.05) + 0.35 * (surfaceFbm(vSurfacePosition * 0.9) - 0.5);
  for (int i = 0; i < BARE_FIELDS; i++) {
    float edge = distance(vSurfacePosition.xz, uBareFields[i].xy) / uBareFields[i].z;
    cover -= 0.45 * (1.0 - smoothstep(0.75, 1.15, edge));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, grass, smoothstep(0.42, 0.62, cover) * 0.85);
#endif
  float variation = surfaceFbm(vSurfacePosition * uVariationScale) * 2.0 - 1.0;
  diffuseColor.rgb *= 1.0 + uVariationStrength * variation;
`;

export function addSurfaceVariation(
  material: THREE.MeshStandardMaterial,
  { strength, scale, flat, grass, bare = [], steady }: SurfaceVariation,
): void {
  if (grass) material.defines = { ...material.defines, USE_GRASS_LAYER: "", BARE_FIELDS: Math.max(bare.length, 1) };
  if (steady) material.defines = { ...material.defines, STEADY_TILES: "" };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uVariationStrength = { value: strength };
    shader.uniforms.uVariationScale = { value: scale };
    shader.uniforms.uFlatColor = { value: flat?.color ?? new THREE.Color() };
    shader.uniforms.uFlatAmount = { value: flat?.amount ?? 0 };
    if (grass) {
      shader.uniforms.uGrassMap = { value: grass.map };
      shader.uniforms.uGrassTint = { value: grass.tint };
      shader.uniforms.uBareFields = {
        value: bare.length ? bare.map((f) => new THREE.Vector3(f.x, f.z, f.radius)) : [new THREE.Vector3(0, 0, 1e-3)],
      };
      shader.uniforms.uGrassScale = { value: 1 / grass.tileSize };
    }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSurfacePosition;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSurfacePosition = (modelMatrix * vec4(position, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace("#include <map_fragment>", COLOR);
  };
}
