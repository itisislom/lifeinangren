import * as THREE from "three";
import { createWindowMaterial } from "./buildings/windowAtlas";
import { setSheen } from "./matte";
import { createPebbleMaterial } from "./pebbleMaterial";
import { createSlateMaterial } from "./slateMaterial";
import { type BareField, addSurfaceVariation } from "./surfaceVariation";
import { addTreeWind, createSwayingMaterial } from "./wind";

export interface MapMaterials {
  readonly terrain: THREE.Material;
  readonly road: THREE.Material;
  readonly path: THREE.Material;
  readonly pebbles: THREE.Material;
  readonly marking: THREE.Material;
  readonly plaster: THREE.Material;
  readonly concrete: THREE.Material;
  readonly metal: THREE.Material;
  readonly windows: THREE.Material;
  readonly paint: THREE.Material;
  readonly signs: THREE.Material;
  readonly grille: THREE.Material;
  readonly plants: THREE.Material;
  readonly bark: THREE.Texture;
  readonly createBark: () => THREE.MeshStandardMaterial;
}

type Rgb = readonly [red: number, green: number, blue: number];

interface TextureSet {
  readonly map: THREE.Texture;
  readonly normalMap: THREE.Texture;
  readonly roughnessMap: THREE.Texture;
}

const loader = new THREE.TextureLoader();

async function loadTexture(path: string, tileSize: number, isColor: boolean): Promise<THREE.Texture> {
  const texture = await loader.loadAsync(`${import.meta.env.BASE_URL}textures/${path}`).catch(() => {
    throw new Error(`Текстура ${path} не загрузилась`);
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / tileSize);
  texture.anisotropy = 8;
  if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

async function loadSet(name: string, tileSize: number): Promise<TextureSet> {
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTexture(`${name}/diff.jpg`, tileSize, true),
    loadTexture(`${name}/nor.jpg`, tileSize, false),
    loadTexture(`${name}/arm.jpg`, tileSize, false),
  ]);
  return { map, normalMap, roughnessMap };
}

function tintTo(target: Rgb, average: Rgb): THREE.Color {
  return new THREE.Color(target[0] / average[0], target[1] / average[1], target[2] / average[2]);
}

const ASPHALT_AVERAGE: Rgb = [0.104, 0.102, 0.09];
const SOIL_AVERAGE: Rgb = [0.175, 0.105, 0.049];
const GRASS_AVERAGE: Rgb = [0.079, 0.048, 0.008];
const PLASTER_AVERAGE: Rgb = [0.407, 0.365, 0.35];
const CONCRETE_AVERAGE: Rgb = [0.206, 0.196, 0.176];
const GROUND_SHEEN = 0.22;
const WALL_SHEEN = 0.35;
const WHITE: Rgb = [1, 1, 1];

function ground(set: Partial<TextureSet>, color: THREE.Color, offset: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    ...set,
    color,
    normalScale: new THREE.Vector2(0.6, 0.6),
    polygonOffset: offset !== 0,
    polygonOffsetFactor: -offset,
    polygonOffsetUnits: -offset,
  });
  return setSheen(material, GROUND_SHEEN);
}

const BARK_AVERAGE: Rgb = [0.124, 0.101, 0.06];
const WHITEWASH_FLATNESS = 0.78;

function createBarkMaterial(set: TextureSet): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ ...set, vertexColors: true });
  const [red, green, blue] = BARK_AVERAGE;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `vec4 bark = texture2D(map, vMapUv);
      float whitewash = smoothstep(3.0, 4.0, vColor.r) * ${WHITEWASH_FLATNESS};
      bark.rgb = mix(bark.rgb, vec3(${red}, ${green}, ${blue}), whitewash);
      diffuseColor *= bark;`,
    );
  };
  addTreeWind(material, false);
  return material;
}

function createGrilleMaterial(): THREE.Material {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Браузер не дал нарисовать сетку");
  context.strokeStyle = "#ffffff";
  context.lineWidth = 5;
  for (const shift of [-size, 0, size]) {
    context.beginPath();
    context.moveTo(shift, 0);
    context.lineTo(shift + size, size);
    context.moveTo(shift + size, 0);
    context.lineTo(shift, size);
    context.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.setScalar(1 / 0.12);
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.6,
  });
}

export async function loadMaterials(bareFields: readonly BareField[]): Promise<MapMaterials> {
  const [asphalt, soil, grassMap, plasterSet, concreteSet, barkSet, pictures, depths, signs] = await Promise.all([
    loadSet("asphalt_02", 3),
    loadSet("brown_mud_dry", 2.2),
    loadTexture("sparse_grass/diff.jpg", 1, true),
    loadSet("painted_plaster_wall", 2.5),
    loadSet("concrete_layers_02", 3),
    loadSet("bark_brown_02", 1.4),
    loadTexture("rooms.webp", 1, true),
    loadTexture("rooms_depth.webp", 1, false),
    loadTexture("signs.webp", 1, true),
  ]);

  const terrain = ground({ map: soil.map, normalMap: soil.normalMap }, tintTo([0.255, 0.196, 0.13], SOIL_AVERAGE), 0);
  addSurfaceVariation(terrain, {
    strength: 0.22,
    scale: 0.11,
    flat: { color: new THREE.Color(...SOIL_AVERAGE), amount: 0.42 },
    bare: bareFields,
    grass: { map: grassMap, tint: tintTo([0.135, 0.145, 0.05], GRASS_AVERAGE), tileSize: 2 },
  });

  const road = ground(asphalt, tintTo([0.12, 0.114, 0.106], ASPHALT_AVERAGE), 4);
  addSurfaceVariation(road, {
    strength: 0.28,
    scale: 0.23,
    flat: { color: new THREE.Color(...ASPHALT_AVERAGE), amount: 0.72 },
  });

  const path = ground(asphalt, tintTo([0.27, 0.225, 0.19], ASPHALT_AVERAGE), 2);
  addSurfaceVariation(path, {
    strength: 0.25,
    scale: 0.3,
    flat: { color: new THREE.Color(...ASPHALT_AVERAGE), amount: 0.55 },
  });

  const marking = new THREE.MeshStandardMaterial({
    color: 0xd8d8d2,
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });
  addSurfaceVariation(marking, { strength: 0.45, scale: 1.7 });

  const plaster = new THREE.MeshStandardMaterial({
    ...plasterSet,
    color: tintTo(WHITE, PLASTER_AVERAGE),
    vertexColors: true,
  });
  setSheen(plaster, WALL_SHEEN);
  addSurfaceVariation(plaster, { strength: 0.16, scale: 0.35 });

  const concrete = new THREE.MeshStandardMaterial({
    ...concreteSet,
    color: tintTo(WHITE, CONCRETE_AVERAGE),
    normalScale: new THREE.Vector2(0.35, 0.35),
    vertexColors: true,
  });
  setSheen(concrete, WALL_SHEEN);
  addSurfaceVariation(concrete, {
    strength: 0.22,
    scale: 0.3,
    flat: { color: new THREE.Color(...CONCRETE_AVERAGE), amount: 0.6 },
  });

  const metal = setSheen(createSlateMaterial(), WALL_SHEEN);
  addSurfaceVariation(metal, { strength: 0.32, scale: 0.5, steady: true });

  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  addSurfaceVariation(paint, { strength: 0.3, scale: 1.1 });

  return {
    terrain,
    road,
    path,
    pebbles: setSheen(createPebbleMaterial(), GROUND_SHEEN),
    marking,
    plaster,
    concrete,
    metal,
    windows: createWindowMaterial({ pictures, depths }),
    paint,
    signs: new THREE.MeshStandardMaterial({ map: signs, roughness: 0.42 }),
    grille: createGrilleMaterial(),
    plants: createSwayingMaterial(),
    bark: barkSet.map,
    createBark: () => createBarkMaterial(barkSet),
  };
}
