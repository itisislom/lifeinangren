import type * as THREE from "three";
import type { BuildingData, RoadData } from "../types";
import { CHUNK_SIZE, ROAD_LIFT } from "../map/mapConfig";
import { FarMasses, farRoads, joinTiles } from "./buildFar";
import type { CityLayer } from "./cityMessages";
import { FarRegion } from "./FarRegion";
import { awayFrom, boundsOfCell } from "./tileKeys";

const HIDE = 650;
const SHOW = 600;

interface Chunk {
  readonly meshes: THREE.Object3D[];
  isShown: boolean;
}

export class HomeBlock {
  readonly far: FarRegion;
  private readonly chunks = new Map<string, Chunk>();

  constructor(
    meshes: readonly THREE.Object3D[],
    buildings: readonly BuildingData[],
    roads: readonly RoadData[],
    getElevationAt: (x: number, z: number) => number,
    materials: Readonly<Record<CityLayer, THREE.Material>>,
  ) {
    for (const mesh of meshes) {
      const key = mesh.name.split(":")[1];
      if (!key) continue;
      const chunk = this.chunks.get(key);
      if (chunk) chunk.meshes.push(mesh);
      else this.chunks.set(key, { meshes: [mesh], isShown: true });
    }
    const masses = new FarMasses(getElevationAt);
    for (const building of buildings) masses.add(building);
    const layers = [
      joinTiles("farWalls", masses.geometries(() => true)),
      joinTiles("road", farRoads(roads, getElevationAt, ROAD_LIFT, () => true)),
    ].filter((layer) => layer !== null);
    this.far = new FarRegion(layers, materials, "home");
    for (const key of this.chunks.keys()) this.far.setHidden(key, true);
  }

  update({ x, z }: { readonly x: number; readonly z: number }): void {
    for (const [key, chunk] of this.chunks) {
      const away = awayFrom(boundsOfCell(key, CHUNK_SIZE), x, z);
      const isShown = away < (chunk.isShown ? HIDE : SHOW);
      if (isShown === chunk.isShown) continue;
      chunk.isShown = isShown;
      for (const mesh of chunk.meshes) mesh.visible = isShown;
      this.far.setHidden(key, isShown);
    }
  }
}
