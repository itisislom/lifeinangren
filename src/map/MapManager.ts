import * as THREE from "three";
import type { CarSurface } from "../car/CarPhysics";
import type { Bounds, Pose, RoadData, ScenePoint } from "../types";
import { addBuildings } from "./buildingsBuilder";
import { applyBuildingChanges } from "./buildingChanges";
import { REPLACED_FOOTPRINTS } from "./buildings/landmarkPlans";
import { ChunkedBatches } from "./ChunkedBatches";
import { courtRing } from "./details/court";
import { ADD_MARKET, BEIGE_SHOP, COURT, DIRT_FIELDS, PEPSI_MARKETS } from "./details/layout";
import { MEDIANS, medianRing } from "./details/median";
import { EXTRA_PATHS, PAVED_AREAS, PEBBLES } from "./details/pavedAreas";
import { shopTerrace } from "./details/shopSite";
import { addSurroundings } from "./details/surroundings";
import { YARD_ROADS } from "./details/yardRoads";
import { createDriveSurface } from "./driveSurface";
import { type Entrance, entranceLane } from "./entranceLanes";
import { parseGeoJson } from "./geoParser";
import { type HeightField, loadHeightField } from "./heightField";
import { buildHorizon, loadHorizon } from "./horizon";
import { loadJson } from "./loadJson";
import { AREA_LIFT, PATH_LIFT, ROAD_LIFT } from "./mapConfig";
import { loadMaterials } from "./materials";
import { applyRoadChanges } from "./roadChanges";
import { roundRoadCorners } from "./roadCorners";
import { buildRoadMarkings } from "./roadMarkings";
import { buildAreas, buildRoads } from "./roadsBuilder";
import { findNearestRoadPose } from "./roadSpawn";
import { isInsideRing } from "./ringGeometry";
import { SiteIndex } from "./SiteIndex";
import { buildTerraces } from "./terraces";
import { buildTerrain } from "./terrainBuilder";
import { TreeField } from "./trees/TreeField";
import { fitTrees, loadTrees } from "./trees/treeSpots";
import { setWindTime } from "./wind";

const MAP_PATH = "data/angren.geojson";
const ENTRANCE_CLEARANCE = 1.8;
const ENTRANCE_FRONT = 3;
const LANDING_MARGIN = 0.6;

export interface MapGround {
  readonly bounds: Bounds;
  getElevationAt(x: number, z: number): number;
  groundAt(point: ScenePoint, terrain: number): number;
  pushOut(point: { x: number; z: number }, radius: number): void;
  isBlocked(point: ScenePoint, radius: number): boolean;
  nearestOpen(point: ScenePoint): ScenePoint;
}

function addEntranceSite(site: SiteIndex, entrance: Entrance): void {
  const { door, out } = entrance;
  site.addSpot({ x: door.x + out.x * ENTRANCE_FRONT, z: door.z + out.z * ENTRANCE_FRONT }, ENTRANCE_CLEARANCE);
  const lane = entranceLane(entrance, site.roads);
  if (lane) site.addPath(lane);
}

export class MapManager {
  private constructor(
    readonly heightField: HeightField,
    readonly startPose: Pose,
    readonly ground: MapGround,
    readonly drive: CarSurface,
    readonly roads: readonly RoadData[],
    private readonly trees: TreeField,
  ) {}

  static async load(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Promise<MapManager> {
    const [heightField, geoJson, horizon, planted, materials] = await Promise.all([
      loadHeightField(),
      loadJson(MAP_PATH),
      loadHorizon(),
      loadTrees(),
      loadMaterials(DIRT_FIELDS),
    ]);
    const { roads: mapped, paths, buildings: footprints } = parseGeoJson(geoJson);
    const streets = applyRoadChanges(mapped);
    const roads = [...streets, ...YARD_ROADS];
    const areas = PAVED_AREAS.map((line) => line.map(([x, z]) => ({ x, z })));
    const { grid, terraces, getElevationAt, getTerrainAt } = heightField;
    terraces.push(...[ADD_MARKET, BEIGE_SHOP, ...PEPSI_MARKETS].map((shop) => shopTerrace(shop, roads, getTerrainAt)));
    const buildings = applyBuildingChanges(footprints.filter((building) => !REPLACED_FOOTPRINTS.has(building.id)));
    const site = new SiteIndex(roads, [...paths, ...EXTRA_PATHS], buildings);
    for (const area of areas) site.addPaved(area);
    for (const strip of MEDIANS) site.addPaved(medianRing(strip));
    const chunks = new ChunkedBatches();
    addBuildings(chunks, buildings, {
      solids: site.solids,
      roads,
      getElevationAt,
      onEntrance: (entrance) => addEntranceSite(site, entrance),
    });
    const corners = roundRoadCorners(roads, (point, margin) => site.isClearOfShapes(point, margin));
    for (const { outline } of corners) site.addPaved(outline);
    const objects = addSurroundings(chunks, site, corners, getElevationAt);
    const trees = new TreeField(
      fitTrees(planted, site),
      materials.bark,
      materials.createBark,
      renderer,
      getElevationAt,
    );
    const outlines = corners.map(({ outline }) => outline);
    scene.add(
      buildHorizon(horizon),
      buildTerrain(grid, materials.terrain),
      ...buildTerraces(terraces, getTerrainAt, materials.terrain),
      ...buildAreas(areas, getElevationAt, { name: "areas", lift: AREA_LIFT, material: materials.path }),
      ...buildRoads(site.paths.filter(({ highway }) => highway !== PEBBLES), getElevationAt, { name: "paths", lift: PATH_LIFT, material: materials.path }),
      ...buildRoads(site.paths.filter(({ highway }) => highway === PEBBLES), getElevationAt, { name: "pebbles", lift: PATH_LIFT, material: materials.pebbles }),
      ...buildRoads(roads, getElevationAt, { name: "roads", lift: ROAD_LIFT, material: materials.road }, outlines),
      ...buildRoadMarkings(roads, getElevationAt, materials.marking, new THREE.Color(1, 1, 1)),
      ...chunks.build(materials),
      ...objects,
      trees.group,
    );
    const { solids } = site;
    const court = courtRing(COURT, 0);
    const ground: MapGround = {
      bounds: heightField.bounds,
      getElevationAt,
      groundAt: (point, terrain) => solids.groundAt(point, terrain),
      pushOut: (point, radius) => solids.pushOut(point, radius),
      isBlocked: (point, radius) => solids.isBlocked(point, radius),
      nearestOpen: (point) => (isInsideRing(point, court) ? point : site.nearestClear(point, LANDING_MARGIN)),
    };
    const drive = createDriveSurface({ site, corners: outlines, areas, court, dirt: DIRT_FIELDS, bounds: heightField.bounds, getElevationAt });
    const startPose = findNearestRoadPose(streets, { x: 0, z: 0 });
    return new MapManager(heightField, startPose, ground, drive, roads, trees);
  }

  withEveryTree(draw: () => void): void {
    this.trees.showAll();
    draw();
    this.trees.forgetViewer();
  }

  update(viewer: THREE.Vector3): void {
    setWindTime(performance.now() / 1000);
    this.trees.update(viewer);
  }
}
