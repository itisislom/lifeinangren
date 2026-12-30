import type * as THREE from "three";

export interface FadeRange {
  readonly appears: readonly [start: number, end: number];
  readonly leaves: readonly [start: number, end: number];
}

const VERTEX_HEAD = `
uniform vec4 fadeRange;
varying float vDistanceFade;
`;

const VERTEX = `
#ifdef USE_INSTANCING
  float fadeGap = distance(instanceMatrix[3].xz, cameraPosition.xz);
  vDistanceFade = min(smoothstep(fadeRange.x, fadeRange.y, fadeGap), 1.0 - smoothstep(fadeRange.z, fadeRange.w, fadeGap));
#endif
`;

const FRAGMENT = `
if (vDistanceFade < 1.0) {
  float fadeGrain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  diffuseColor.a *= clamp(vDistanceFade * 1.25 - 0.25 * fadeGrain, 0.0, 1.0);
  if (diffuseColor.a < 0.02) discard;
}
`;

export function scaleRange({ appears, leaves }: FadeRange, factor: number): FadeRange {
  return { appears: [appears[0] * factor, appears[1] * factor], leaves: [leaves[0] * factor, leaves[1] * factor] };
}

export function addDistanceFade(material: THREE.Material, { appears, leaves }: FadeRange): void {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  const range = { value: [...appears, ...leaves] };
  material.alphaToCoverage = true;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms["fadeRange"] = range;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vDistanceFade;")
      .replace("#include <alphatest_fragment>", `#include <alphatest_fragment>\n${FRAGMENT}`);
  };
  material.customProgramCacheKey = () => `${previousKey}|fade`;
}
