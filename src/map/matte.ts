import * as THREE from "three";

const MATTE = `
#ifdef SHEEN
  reflectedLight.directSpecular *= SHEEN;
  reflectedLight.indirectSpecular *= SHEEN;
#endif
#ifdef LEAF_GLOW
  reflectedLight.indirectDiffuse *= vec3(1.12, 1.2, 0.72) * LEAF_GLOW;
  reflectedLight.directDiffuse *= vec3(1.1, 1.08, 0.8);
#endif
`;

THREE.ShaderChunk.aomap_fragment += MATTE;

export function setSheen<T extends THREE.Material>(material: T, sheen: number): T {
  material.defines = { ...material.defines, SHEEN: sheen.toFixed(3) };
  return material;
}

export function setLeafGlow(material: THREE.Material, glow: number): void {
  material.defines = { ...material.defines, LEAF_GLOW: glow.toFixed(3) };
}
