import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

const SKY_PATH = "sky/sky.webp";
const LIGHT_PATH = "sky/light.hdr";

export interface SkyTextures {
  readonly sky: THREE.Texture;
  readonly light: THREE.Texture;
}

export async function loadSkyTextures(): Promise<SkyTextures> {
  const base = import.meta.env.BASE_URL;
  const fail = (path: string) => (): never => {
    throw new Error(`Небо ${path} не загрузилось`);
  };
  const [sky, light] = await Promise.all([
    new THREE.TextureLoader().loadAsync(base + SKY_PATH).catch(fail(SKY_PATH)),
    new HDRLoader().loadAsync(base + LIGHT_PATH).catch(fail(LIGHT_PATH)),
  ]);
  sky.colorSpace = THREE.SRGBColorSpace;
  sky.wrapS = THREE.RepeatWrapping;
  sky.generateMipmaps = false;
  sky.minFilter = THREE.LinearFilter;
  light.mapping = THREE.EquirectangularReflectionMapping;
  return { sky, light };
}
