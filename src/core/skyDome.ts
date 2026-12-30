import * as THREE from "three";

const RADIUS = 1000;

const VERTEX = `
varying vec3 vDirection;
void main() {
  vDirection = position;
  vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}
`;

const FRAGMENT = `
varying vec3 vDirection;
uniform sampler2D uSky;
uniform vec3 uHaze;
uniform float uCoverage;
void main() {
  vec3 direction = normalize(vDirection);
  float across = atan(direction.z, direction.x) * RECIPROCAL_PI2 + 0.5;
  float down = 0.5 - asin(clamp(direction.y, -1.0, 1.0)) * RECIPROCAL_PI;
  vec3 color = texture2D(uSky, vec2(across, 1.0 - min(down / uCoverage, 0.999))).rgb;
  float haze = 1.0 - smoothstep(0.0, 0.2, direction.y);
  color = mix(color, uHaze, haze * haze * 0.85);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

export function createSkyDome(sky: THREE.Texture, coverage: number, haze: THREE.Color): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: `#include <common>\n${FRAGMENT}`,
    uniforms: { uSky: { value: sky }, uHaze: { value: haze }, uCoverage: { value: coverage } },
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 32, 16), material);
  dome.name = "sky";
  dome.frustumCulled = false;
  dome.renderOrder = 1;
  return dome;
}
