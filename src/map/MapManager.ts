import * as THREE from "three";
import type { Bounds, Pose, ScenePoint } from "../types";
import { addBuildings } from "./buildingsBuilder";
import { applyBuildingChanges } from "./buildingChanges";
import { REPLACED_FOOTPRINTS } from "./buildings/landmarkPlans";
import { ChunkedBatches } from "./ChunkedBatches";
import { courtRing } from "./details/court";
import { COURT, DIRT_FIELDS } from "./details/layout";
import { MEDIANS, medianRing } from "./details/median";
import { EXTRA_PATHS, PAVED_AREAS } from "./details/pavedAreas";
import { addSurroundings } from "./details/surroundings";
import { YARD_ROADS } from "./details/yardRoads";
import { type Entrance, entranceLane } from "./entranceLanes";
import { parseGeoJson } from "./geoParser";
import { type HeightField, loadHeightField } from "./heightField";
import { buildHorizon, loadHorizon } from "./horizon";
import { loadJson } from "./loadJson";
import { AREA_LIFT, PATH_LIFT, ROAD_LIFT } from "./mapConfig";
import { loadMaterials } from "./materials";
import { applyRoadChanges } from "./roadChanges";
import { buildRoadMarkings } from "./roadMarkings";
import { buildAreas, buildRoads } from "./roadsBuilder";
import { findNearestRoadPose } from "./roadSpawn";
import { isInsideRing } from "./ringGeometry";
import { SiteIndex } from "./SiteIndex";
import { buildTerrain } from "./terrainBuilder";
import { TreeField } from "./trees/TreeField";
import { TreePlanter } from "./trees/treePlacement";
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
    private readonly trees: TreeField,
  ) {}

  static async load(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Promise<MapManager> {
    const [heightField, geoJson, horizon, materials] = await Promise.all([
      loadHeightField(),
      loadJson(MAP_PATH),
      loadHorizon(),
      loadMaterials(DIRT_FIELDS),
    ]);
    const { roads: mapped, paths, buildings: footprints } = parseGeoJson(geoJson);
    const streets = applyRoadChanges(mapped);
    const roads = [...streets, ...YARD_ROADS];
    const areas = PAVED_AREAS.map((line) => line.map(([x, z]) => ({ x, z })));
    const { grid, getElevationAt } = heightField;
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
    const objects = addSurroundings(chunks, site, getElevationAt);
    const trees = new TreeField(
      new TreePlanter(site, DIRT_FIELDS).plantAll(buildings),
      materials.bark,
      renderer,
      getElevationAt,
    );
    scene.add(
      buildHorizon(horizon),
      buildTerrain(grid, materials.terrain),
      ...buildAreas(areas, getElevationAt, { name: "areas", lift: AREA_LIFT, material: materials.path }),
      ...buildRoads(site.paths, getElevationAt, { name: "paths", lift: PATH_LIFT, material: materials.path }),
      ...buildRoads(roads, getElevationAt, { name: "roads", lift: ROAD_LIFT, material: materials.road }),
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
      nearestOpen: (point) => (isInsideRing(point, court) ? point : site.nearestClear(point, LANDING_MARGIN)),
    };
    return new MapManager(heightField, findNearestRoadPose(streets, { x: 0, z: 0 }), ground, trees);
  }

  update(viewer: THREE.Vector3): void {
    setWindTime(performance.now() / 1000);
    this.trees.update(viewer);
  }
}
