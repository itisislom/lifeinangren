import * as THREE from "three";

const NEAR_END = 60;
const FAR_START = 82;
const GRAZING_LIFT = 0.22;
const GRAZING_START = 0.7;

const BLEND = `
#ifdef SUN_SHADOW_SHIFT
  #define FAR_SUN_SPOT vDirectionalShadowCoord[ 1 ] + vec4( sunShadowShift, 0.0 )
#else
  #define FAR_SUN_SPOT vDirectionalShadowCoord[ 1 ]
#endif
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
float sunShadow( float gap ) {
  float wide = smoothstep( ${NEAR_END.toFixed(1)}, ${FAR_START.toFixed(1)}, gap );
  float close = 1.0;
  float distant = 1.0;
  if ( wide < 1.0 ) close = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
  if ( wide > 0.0 ) distant = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, FAR_SUN_SPOT );
  return mix( close, distant, wide );
}
#endif
`;

const SUN_LOOP = `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
    directLight.color *= ( directLight.visible && receiveShadow ) ? sunShadow( length( vViewPosition ) ) : 1.0;
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;

const LOOP_START = "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )";
const LOOP_END = "#pragma unroll_loop_end";

const NORMAL_LIFT = "shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias";

function liftGrazing({ x, y, z }: THREE.Vector3): string {
  const sun = `vec3( ${[x, y, z].map((value) => value.toFixed(5)).join(", ")} )`;
  const slope = `smoothstep( ${GRAZING_START.toFixed(2)}, 1.0, length( cross( shadowWorldNormal, ${sun} ) ) )`;
  return `shadowWorldNormal * ( directionalLightShadows[ i ].shadowNormalBias + ${GRAZING_LIFT.toFixed(2)} * ${slope} )`;
}

export function installSunShadow(sunDirection: THREE.Vector3): void {
  const chunks = THREE.ShaderChunk;
  if (chunks.shadowmap_pars_fragment.includes("sunShadow(")) return;
  const lights = chunks.lights_fragment_begin;
  const start = lights.indexOf(LOOP_START);
  const end = lights.indexOf("#endif", lights.indexOf(LOOP_END, start));
  if (start < 0 || end < 0 || !chunks.shadowmap_vertex.includes(NORMAL_LIFT)) throw new Error("Не удалось подключить дальние тени: движок изменился");
  chunks.shadowmap_vertex = chunks.shadowmap_vertex.replace(NORMAL_LIFT, liftGrazing(sunDirection));
  chunks.shadowmap_pars_fragment += BLEND;
  chunks.lights_fragment_begin = lights.slice(0, start) + SUN_LOOP + lights.slice(end + "#endif".length);
}
