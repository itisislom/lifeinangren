import * as THREE from "three";
import type { BuildingData, RoadData } from "../types";
import { toBlocks } from "../map/buildings/blocks";
import { describeBuilding } from "../map/buildings/buildingStyles";
import { Facade } from "../map/buildings/Facade";
import { addRoof } from "../map/buildings/roofs";
import type { SiteBatches } from "../map/ChunkedBatches";
import { chunkKey } from "../map/chunkKey";
import { AREA_LIFT, PATH_LIFT, ROAD_LIFT } from "../map/mapConfig";
import { MeshBatch, type Uv, type Vec3 } from "../map/MeshBatch";
import { flatGeometry, layRoads, RoadSurface } from "../map/roadsBuilder";
import { composeTrees } from "../map/trees/composeTrees";
import { REGION_SIZE } from "./cityConfig";
import type { CityLayer, FarLayer, RegionData } from "./cityMessages";
import { ballast, toBuilding, toLots, toPoints, toRoad } from "./cityParse";
import { toTrees } from "./cityTrees";
import { type CityRegion, TREE_ORDER } from "./cityTypes";
import { packGeometry } from "./geometryData";
import { NOWHERE } from "./TileBatches";
import { cellKey } from "./tileKeys";

type ElevationFn = (x: number, z: number) => number;

const BAY = 3.1;
const SHORTEST_WALL = 4;
const LONGEST_EDGE = 40;
const WATER_EDGE = 20;
const WATER_LIFT = 0.05;
const LAKE_LIFT = 0.3;
const ALWAYS = "";
const NO_WINDOW: Uv = [0.03, 0.03];
const CABIN = { half: 1.9, near: -5.2, far: -8.6, rise: 2.75 } as const;
const CABIN_COLOR = new THREE.Color(0xb4b1a7);
const DOORLESS: ReadonlySet<string> = new Set(["blank"]);

class PlainBatch extends MeshBatch {
  constructor(private readonly target: MeshBatch) {
    super();
  }

  override polygon(corners: readonly Vec3[], _uvs: readonly Uv[], color: THREE.Color): void {
    this.target.polygon(corners, corners.map(() => NO_WINDOW), color);
  }
}

interface Mass {
  readonly walls: MeshBatch;
  readonly site: SiteBatches;
}

function createMass(): Mass {
  const walls = new MeshBatch();
  const plain = new PlainBatch(walls);
  return { walls, site: { ...NOWHERE, plaster: plain, concrete: plain, metal: plain } };
}

export class FarMasses {
  private readonly masses = new Map<string, Mass>();

  constructor(private readonly getElevationAt: ElevationFn) {}

  add(building: BuildingData): void {
    const spec = describeBuilding(building);
    const { style, height } = spec;
    const storeys = Math.max(1, Math.round(height / 3));
    for (const block of toBlocks(building, spec, this.getElevationAt, () => 0)) {
      const key = chunkKey(block.ring[0]!);
      let mass = this.masses.get(key);
      if (!mass) this.masses.set(key, (mass = createMass()));
      const { walls, site } = mass;
      [block.ring, ...block.holes].forEach((ring, ringIndex) =>
        ring.forEach((from, i) => {
          const facade = new Facade(from, ring[(i + 1) % ring.length]!, block.floorY);
          const kind = block.edges?.[i] ?? "main";
          if (kind === "joint") return;
          const color = ringIndex === 0 && i === block.entranceEdge && style.facade === "sections" ? style.yard : style.wall;
          const hasWindows = !DOORLESS.has(style.facade) && facade.length > SHORTEST_WALL && !(kind === "end" && style.facade === "sections");
          const bays = Math.max(1, Math.round(facade.length / BAY));
          facade.panel(walls, 0, facade.length, 0, height, 0, color, hasWindows ? [[0, 0], [bays, 0], [bays, storeys], [0, storeys]] : [NO_WINDOW, NO_WINDOW, NO_WINDOW, NO_WINDOW]);
          facade.panel(site.plaster, 0, facade.length, block.bottomY - block.floorY, 0, 0, style.plinth);
        }),
      );
      addRoof(site, block, { height, style: { ...style, facade: "plain" } });
      if (style.facade !== "sections" && style.facade !== "tower") continue;
      const roof = new Facade(block.ring[0]!, block.ring[1]!, block.floorY);
      for (let s = 0; s < block.sections; s++) {
        const u = ((s + 0.46) * roof.length) / block.sections;
        roof.box(site.concrete, u - CABIN.half, u + CABIN.half, height, height + CABIN.rise, CABIN.far, CABIN.near, CABIN_COLOR);
      }
    }
  }

  geometries(isWanted: (key: string) => boolean): Map<string, THREE.BufferGeometry> {
    return new Map([...this.masses].filter(([key]) => isWanted(key)).map(([key, { walls }]) => [key, walls.toGeometry()]));
  }
}

export function joinTiles(name: CityLayer, parts: ReadonlyMap<string, THREE.BufferGeometry>): FarLayer | null {
  if (parts.size === 0) return null;
  const geometries = [...parts.values()];
  const names = Object.keys(geometries[0]!.attributes);
  const joined = new THREE.BufferGeometry();
  for (const attribute of names) {
    const arrays = geometries.map((geometry) => geometry.getAttribute(attribute).array as Float32Array);
    const values = new Float32Array(arrays.reduce((sum, { length }) => sum + length, 0));
    let offset = 0;
    for (const array of arrays) {
      values.set(array, offset);
      offset += array.length;
    }
    joined.setAttribute(attribute, new THREE.BufferAttribute(values, geometries[0]!.getAttribute(attribute).itemSize));
  }
  const tiles: Array<{ key: string; start: number; count: number }> = [];
  const isIndexed = geometries[0]!.index !== null;
  const index: number[] = [];
  let first = 0;
  let start = 0;
  for (const [key, geometry] of parts) {
    const vertices = geometry.getAttribute("position").count;
    const count = geometry.index?.count ?? vertices;
    if (geometry.index) for (const value of geometry.index.array) index.push(value + first);
    tiles.push({ key, start, count });
    first += vertices;
    start += count;
  }
  if (isIndexed) joined.setIndex(index);
  return { name, geometry: packGeometry(joined), tiles };
}

export function farRoads(roads: readonly RoadData[], getElevationAt: ElevationFn, lift: number, isWanted: (key: string) => boolean): Map<string, THREE.BufferGeometry> {
  const surface = new RoadSurface(getElevationAt, lift, null, LONGEST_EDGE);
  layRoads(surface, roads);
  return new Map([...surface.layers].filter(([key]) => isWanted(key)).map(([key, positions]) => [key, flatGeometry(positions)]));
}

export function buildRegion(regionKey: string, region: CityRegion, getElevationAt: ElevationFn): RegionData {
  const [regionCol, regionRow] = regionKey.split(",").map(Number) as [number, number];
  const tilesAcross = REGION_SIZE / 250;
  const isOwn = (key: string): boolean => {
    const [col, row] = key.split(",").map(Number) as [number, number];
    return Math.floor(col / tilesAcross) === regionCol && Math.floor(row / tilesAcross) === regionRow;
  };
  const masses = new FarMasses(getElevationAt);
  for (const building of region.buildings) masses.add(toBuilding(building));
  for (const { house } of toLots(region.lots)) masses.add(house);

  const water = new RoadSurface(getElevationAt, WATER_LIFT, null, WATER_EDGE);
  layRoads(water, region.streams.map(toRoad));
  const lakes = new RoadSurface(getElevationAt, LAKE_LIFT, null, WATER_EDGE);
  for (const ring of region.water) lakes.addArea(toPoints(ring));
  const wet = [water, lakes].flatMap((surface) =>
    [...surface.layers.values()].flatMap((positions) => {
      const own: number[] = [];
      for (let i = 0; i < positions.length; i += 9) {
        const middleX = (positions[i]! + positions[i + 3]! + positions[i + 6]!) / 3;
        const middleZ = (positions[i + 2]! + positions[i + 5]! + positions[i + 8]!) / 3;
        if (cellKey(middleX, middleZ, REGION_SIZE) === regionKey) for (let k = 0; k < 9; k++) own.push(positions[i + k]!);
      }
      return own;
    }),
  );

  const areas = new RoadSurface(getElevationAt, AREA_LIFT, null, LONGEST_EDGE);
  for (const ring of region.pitches) areas.addArea(toPoints(ring));
  const trees = toTrees(regionKey, region.trees);
  return {
    layers: [
      joinTiles("farWalls", masses.geometries(isOwn)),
      joinTiles("road", farRoads(region.roads.map(toRoad), getElevationAt, ROAD_LIFT, isOwn)),
      joinTiles("path", farRoads([...region.paths.filter(({ h }) => h === "track").map(toRoad), ...ballast(region.rails)], getElevationAt, PATH_LIFT, isOwn)),
      joinTiles("path", new Map([...areas.layers].filter(([key]) => isOwn(key)).map(([key, positions]) => [key, flatGeometry(positions)]))),
      joinTiles("water", wet.length ? new Map([[ALWAYS, flatGeometry(wet)]]) : new Map()),
    ].filter((layer) => layer !== null),
    trees: TREE_ORDER.map((name) => ({ name, ...composeTrees(trees.filter((tree) => tree.name === name), getElevationAt) })),
  };
}
