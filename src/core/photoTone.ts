import * as THREE from "three";

const CONTRAST = 1.2;
const PIVOT = 0.42;
const SATURATION = 1.1;

const IDENTITY = "vec3 CustomToneMapping( vec3 color ) { return color; }";

const PHOTO = `
vec3 CustomToneMapping( vec3 color ) {
  vec3 shown = pow(AgXToneMapping(color), vec3(1.0 / 2.2));
  float light = dot(shown, vec3(0.2126, 0.7152, 0.0722));
  shown = mix(vec3(light), shown, ${SATURATION.toFixed(3)});
  shown = max((shown - ${PIVOT.toFixed(3)}) * ${CONTRAST.toFixed(3)} + ${PIVOT.toFixed(3)}, 0.25 * shown);
  return pow(clamp(shown, 0.0, 1.0), vec3(2.2));
}
`;

export function installPhotoTone(): THREE.ToneMapping {
  const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (chunk.includes(IDENTITY)) THREE.ShaderChunk.tonemapping_pars_fragment = chunk.replace(IDENTITY, PHOTO);
  return THREE.CustomToneMapping;
}
