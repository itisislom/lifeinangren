import * as THREE from "three";
import type { ScenePoint } from "../types";
import { addBuildings } from "../map/buildingsBuilder";
import { LAYER_NAMES } from "../map/ChunkedBatches";
import type { FenceLine } from "../map/details/fenceLines";
import { addFences } from "../map/details/fences";
import { addKerbs } from "../map/details/kerbs";
import { drawPipes } from "../map/details/pipes";
import { addPlaygrounds, addYardItems } from "../map/details/playground";
import { AREA_LIFT, CHUNK_SIZE, PATH_LIFT, ROAD_LIFT } from "../map/mapConfig";
import { roundRoadCorners } from "../map/roadCorners";
import { drawRoadMarkings } from "../map/roadMarkings";
import { flatGeometry, layRoads, RoadSurface } from "../map/roadsBuilder";
import { SiteIndex } from "../map/SiteIndex";
import { TREE_KINDS } from "../map/trees/treeKinds";
import { SITE_MARGIN } from "./cityConfig";
import type { CityLayer, LayerData, TileData } from "./cityMessages";
import { ballast, toBuilding, toLots, toPoints, toRoad } from "./cityParse";
import { toTrees } from "./cityTrees";
import type { CityFence, CityRegion } from "./cityTypes";
import { POLE_FIELDS } from "./cityTypes";
import { packGeometry } from "./geometryData";
import { addPrivateYards } from "./privateYards";
import { addYardObjects, flatten } from "./yardObjects";
import { TileBatches } from "./TileBatches";
import { awayFrom, boundsOfCell, touches } from "./tileKeys";
import { addBanks, addCityPoles, addRails } from "./waysideDetails";

type ElevationFn = (x: number, z: number) => number;

const SOLID_MARGIN = 12;
const TRUNK_SHARE = 1.2;
const WHITE = new THREE.Color(1, 1, 1);
const GREY = 0xa9a59c;
const FENCE_COLORS: Readonly<Partial<Record<CityFence["k"], number>>> = { bars: 0x2f8074, parapet: 0x3f8fae, blocks: 0xa9a59c };
const BANKED = new Set(["canal", "ditch"]);

function chunksOf(flat: readonly number[], size: number, isWanted: (x: number, z: number) => boolean): number[] {
  const found: number[] = [];
  for (let i = 0; i < flat.length; i += size) {
    if (isWanted(flat[i]!, flat[i + 1]!)) for (let k = 0; k < size; k++) found.push(flat[i + k]!);
  }
  return found;
}

export function buildTile(key: string, regionKey: string, region: CityRegion, getElevationAt: ElevationFn): TileData {
  const around = boundsOfCell(key, CHUNK_SIZE, SITE_MARGIN);
  const own = boundsOfCell(key, CHUNK_SIZE);
  const isOwn = (x: number, z: number): boolean => awayFrom(own, x, z) === 0;
  const roadLines = region.roads.filter(({ p, w }) => touches(around, p, w));
  const kerbed = new Set(roadLines.filter(({ k }) => k).map(({ i }) => i));
  const roads = roadLines.map(toRoad);
  const paths = region.paths.filter(({ p }) => touches(around, p)).map(toRoad);
  const rails = region.rails.filter((line) => touches(around, line, 2));
  const lots = toLots(region.lots).filter(({ x, z }) => awayFrom(around, x, z) === 0);
  const buildings = [...region.buildings.filter(({ o }) => touches(around, o)).map(toBuilding), ...lots.map(({ house }) => house)];
  const areas = region.pitches.filter((ring) => touches(around, ring)).map(toPoints);

  const site = new SiteIndex(roads, paths, buildings);
  for (const area of areas) site.addPaved(area);
  const chunks = new TileBatches(key);
  addBuildings(chunks, buildings, { roads, getElevationAt, solids: site.solids });
  addYardObjects(chunks, region, site, around, getElevationAt);
  const corners = roundRoadCorners(roads, (point, margin) => site.isClearOfShapes(point, margin));
  const outlines = corners.map(({ outline }) => outline);
  addKerbs(chunks, site, corners, getElevationAt, { isKerbed: ({ id }) => kerbed.has(id) });
  addFences(
    chunks,
    region.fences
      .filter(({ p }) => touches(around, p))
      .map(({ k, c, w, p }): FenceLine => ({ kind: k, color: c ?? FENCE_COLORS[k] ?? GREY, ...(w === undefined ? {} : { wall: w }), line: toPoints(p).map(({ x, z }) => [x, z] as const) })),
    site,
    getElevationAt,
  );
  addPrivateYards(chunks, lots, site, getElevationAt);
  addCityPoles(chunks, chunksOf(region.poles, POLE_FIELDS, isOwn), site, getElevationAt);
  drawPipes(chunks, (region.pipes ?? []).filter(({ stops }) => touches(around, flatten(stops))), site, getElevationAt);
  addYardItems(chunks, (region.yardItems ?? []).filter(({ at }) => awayFrom(around, at.x, at.z) === 0), site, getElevationAt);
  const playgrounds = toPoints(region.playgrounds).filter(({ x, z }) => awayFrom(around, x, z) === 0);
  addPlaygrounds(chunks, playgrounds.map((center) => ({ ...center, seed: Math.abs(Math.round(center.x + center.z)) })), site, getElevationAt);
  addRails(chunks, rails.map(toPoints), getElevationAt);
  addBanks(
    chunks,
    region.streams.filter(({ h, p }) => BANKED.has(h) && touches(around, p)).map(({ p, w }) => ({ points: toPoints(p), width: w })),
    site,
    getElevationAt,
  );
  for (const tree of toTrees(regionKey, region.trees)) {
    if (tree.name !== "bush" && awayFrom(own, tree.x, tree.z) < SOLID_MARGIN) {
      site.solids.addPost(tree, TREE_KINDS[tree.name].trunkRadius * tree.scale * TRUNK_SHARE);
    }
  }

  const layers: LayerData[] = [];
  const addLayer = (name: CityLayer, geometry: THREE.BufferGeometry): void => {
    layers.push({ name, geometry: packGeometry(geometry) });
  };
  const addSurface = (name: CityLayer, surface: RoadSurface): void => {
    const positions = surface.layers.get(key);
    if (positions?.length) addLayer(name, flatGeometry(positions));
  };
  const roadSurface = new RoadSurface(getElevationAt, ROAD_LIFT, key);
  layRoads(roadSurface, roads, outlines);
  addSurface("road", roadSurface);
  const pathSurface = new RoadSurface(getElevationAt, PATH_LIFT, key);
  layRoads(pathSurface, [...paths, ...ballast(rails)]);
  addSurface("path", pathSurface);
  const areaSurface = new RoadSurface(getElevationAt, AREA_LIFT, key);
  for (const area of areas) areaSurface.addArea(area);
  addSurface("path", areaSurface);
  const marking = drawRoadMarkings(roads, getElevationAt, WHITE, true).get(key);
  if (marking && !marking.isEmpty) addLayer("marking", marking.toGeometry());
  for (const name of LAYER_NAMES) {
    const batch = chunks.own[name];
    if (!batch.isEmpty) addLayer(name, batch.toGeometry());
  }

  const shapes: ReadonlyArray<readonly ScenePoint[]> = buildings.flatMap(({ polygons }) => polygons.map(({ outer }) => outer));
  return {
    layers,
    solids: site.solids.copyWithin(boundsOfCell(key, CHUNK_SIZE, SOLID_MARGIN)),
    shapes,
    roads,
    paths: [...paths, ...ballast(rails)],
    corners: outlines,
    areas,
  };
}
