import type * as THREE from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const CAR_PATH = "models/malibu/malibu.glb";
const DRIVER_PATH = "models/driver/driver.glb";
const DECODER_PATH = "draco/";

export interface CarAssets {
  readonly car: THREE.Object3D;
  readonly driver: THREE.Object3D;
}

export async function loadCarAssets(): Promise<CarAssets> {
  const decoder = new DRACOLoader().setDecoderPath(DECODER_PATH);
  const loader = new GLTFLoader().setDRACOLoader(decoder);
  const [car, driver] = await Promise.all([loader.loadAsync(CAR_PATH), loader.loadAsync(DRIVER_PATH)]);
  decoder.dispose();
  return { car: car.scene, driver: driver.scene };
}
