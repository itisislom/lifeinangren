import * as THREE from "three";
import type { MapMaterials } from "../map/materials";
import type { CityLayer } from "./cityMessages";

const SIZE = 128;
const WALL = "#ffffff";
const FRAME = "#d9dad6";
const GLASS = "#3f4a50";
const PANE = { left: 0.2, right: 0.8, top: 0.24, bottom: 0.72 } as const;

function createWindowWall(): THREE.Material {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Браузер не дал нарисовать дальние окна");
  const { left, right, top, bottom } = PANE;
  const box = (x0: number, y0: number, x1: number, y1: number, color: string): void => {
    context.fillStyle = color;
    context.fillRect(x0 * SIZE, y0 * SIZE, (x1 - x0) * SIZE, (y1 - y0) * SIZE);
  };
  box(0, 0, 1, 1, WALL);
  box(left - 0.03, top - 0.03, right + 0.03, bottom + 0.03, FRAME);
  box(left, top, 0.49, bottom, GLASS);
  box(0.51, top, right, bottom, GLASS);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.9 });
}

function createWater(): THREE.Material {
  return new THREE.MeshStandardMaterial({
    color: 0x4d5f58,
    roughness: 0.12,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
}

export function createCityMaterials(map: MapMaterials): Readonly<Record<CityLayer, THREE.Material>> {
  const { plaster, concrete, metal, windows, paint, signs, grille, plants, road, path, marking } = map;
  return { plaster, concrete, metal, windows, paint, signs, grille, plants, road, path, marking, water: createWater(), farWalls: createWindowWall() };
}
