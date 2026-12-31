import * as THREE from "three";
import type { CarSurface } from "../car/CarPhysics";
import { CITY_BOUNDS, CITY_DATA } from "../city/cityConfig";
import { CityGround, isWithin } from "../city/CityGround";
import { createCityMaterials } from "../city/cityMaterials";
import { CityStreamer } from "../city/CityStreamer";
import { buildCityTerrain } from "../city/cityTerrain";
import { HomeBlock } from "../city/HomeBlock";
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
import { createCover, createDriveSurface } from "./driveSurface";
import { type Entrance, entranceLane } from "./entranceLanes";
import { parseGeoJson } from "./geoParser";
import { isHeightGrid, loadHeightField } from "./heightField";
import { buildHorizon, loadHorizon } from "./horizon";
import { loadJson } from "./loadJson";
import { AREA_LIFT, DISTRICT_BOUNDARY, PATH_LIFT, ROAD_LIFT } from "./mapConfig";
import { lonLatToScene } from "./projection";
import { distanceToLine } from "./roadGeometry";
import { loadMaterials } from "./materials";
import { applyRoadChanges } from "./roadChanges";
import { roundRoadCorners } from "./roadCorners";
import { buildRoadMarkings } from "./roadMarkings";
import { buildAreas, buildRoads } from "./roadsBuilder";
import { findNearestRoadPose } from "./roadSpawn";
import { isInsideRing } from "./ringGeometry";
import { SiteIndex } from "./SiteIndex";
import { buildTerraces } from "./terraces";
import { composeTrees } from "./trees/composeTrees";
import { TREE_KINDS, type TreeName } from "./trees/treeKinds";
import { TreeField } from "./trees/TreeField";
import { fitTrees, loadTrees } from "./trees/treeSpots";
import { setWindTime } from "./wind";

const MAP_PATH = "data/angren.geojson";
const ENTRANCE_CLEARANCE = 1.8;
const ENTRANCE_FRONT = 3;
const LANDING_MARGIN = 0.6;
const HOME = "home";
const DISTRICT_MARGIN = 10;
const SHADOW_REACH = 640;
const SHADOW_STEP = 240;
const SHADOW_PAUSE = 1500;
const SHADOW_CORNER = 1.5;

export interface MapGround {
  readonly bounds: Bounds;
  getElevationAt(x: number, z: number): number;
  groundAt(point: ScenePoint, terrain: number): number;
  pushOut(point: { x: number; z: number }, radius: number): void;
  isBlocked(point: ScenePoint, radius: number): boolean;
  nearestOpen(point: ScenePoint): ScenePoint;
}

export interface MapLight {
  readonly coverMapWithShadow: (bounds: Bounds, height: number) => void;
  readonly refreshNearShadow: () => void;
}

const DISTRICT = DISTRICT_BOUNDARY.map(lonLatToScene);
const DISTRICT_EDGE = [...DISTRICT, DISTRICT[0]!];

function isOwnGround(point: ScenePoint): boolean {
  return isInsideRing(point, DISTRICT) || distanceToLine(point, DISTRICT_EDGE) < DISTRICT_MARGIN;
}

function addEntranceSite(site: SiteIndex, entrance: Entrance): void {
  const { door, out } = entrance;
  site.addSpot({ x: door.x + out.x * ENTRANCE_FRONT, z: door.z + out.z * ENTRANCE_FRONT }, ENTRANCE_CLEARANCE);
  const lane = entranceLane(entrance, site.roads);
  if (lane) site.addPath(lane);
}

export class MapManager {
  private constructor(
    readonly startPose: Pose,
    readonly ground: MapGround,
    readonly drive: CarSurface,
    readonly roads: readonly RoadData[],
    private readonly trees: TreeField,
    private readonly city: CityStreamer,
    private readonly home: HomeBlock,
    private readonly horizon: THREE.Object3D,
    private readonly land: CityGround,
    private readonly light: MapLight,
  ) {}

  private shadow = { x: Infinity, z: Infinity, isHome: false, time: -Infinity, version: -1 };

  static async load(scene: THREE.Scene, renderer: THREE.WebGLRenderer, light: MapLight): Promise<MapManager> {
    const [heightField, geoJson, layers, planted, materials, cityHeights] = await Promise.all([
      loadHeightField(),
      loadJson(MAP_PATH),
      loadHorizon(),
      loadTrees(),
      loadMaterials(DIRT_FIELDS),
      loadJson(`${CITY_DATA}ground.json`),
    ]);
    if (!isHeightGrid(cityHeights)) throw new Error("Файл высот города имеет неверный формат");
    const { roads: mapped, paths, buildings: footprints } = parseGeoJson(geoJson);
    const streets = applyRoadChanges(mapped);
    const roads = [...streets, ...YARD_ROADS];
    const areas = PAVED_AREAS.map((line) => line.map(([x, z]) => ({ x, z })));
    const { terraces, getElevationAt, getTerrainAt } = heightField;
    const land = new CityGround(heightField, cityHeights);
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
    const trees = new TreeField(materials.bark, materials.createBark, renderer);
    const planting = fitTrees(planted.filter(isOwnGround), site);
    trees.addPatch(
      HOME,
      (Object.keys(TREE_KINDS) as TreeName[]).map((name) => ({ name, ...composeTrees(planting.filter((tree) => tree.name === name), getElevationAt) })),
    );
    const outlines = corners.map(({ outline }) => outline);
    const cityMaterials = createCityMaterials(materials);
    const details = [
      ...buildAreas(areas, getElevationAt, { name: "areas", lift: AREA_LIFT, material: materials.path }),
      ...buildRoads(site.paths.filter(({ highway }) => highway !== PEBBLES), getElevationAt, { name: "paths", lift: PATH_LIFT, material: materials.path }),
      ...buildRoads(site.paths.filter(({ highway }) => highway === PEBBLES), getElevationAt, { name: "pebbles", lift: PATH_LIFT, material: materials.pebbles }),
      ...buildRoads(roads, getElevationAt, { name: "roads", lift: ROAD_LIFT, material: materials.road }, outlines),
      ...buildRoadMarkings(roads, getElevationAt, materials.marking, new THREE.Color(1, 1, 1)),
      ...chunks.build(materials),
    ];
    const home = new HomeBlock(details, applyBuildingChanges(footprints), roads, getElevationAt, cityMaterials);
    const horizon = buildHorizon(layers);
    scene.add(
      horizon,
      ...buildCityTerrain(land, materials.terrain),
      ...buildTerraces(terraces, getTerrainAt, materials.terrain),
      ...details,
      ...home.far.parts.map(({ mesh }) => mesh),
      ...objects,
      trees.group,
    );
    const city = await CityStreamer.create(scene, land, cityMaterials, trees, light.refreshNearShadow);
    const { solids } = site;
    const court = courtRing(COURT, 0);
    const homeCover = createCover({ roads: site.roads, paths: site.paths, corners: outlines, areas, court, dirt: DIRT_FIELDS });
    const ground: MapGround = {
      bounds: CITY_BOUNDS,
      getElevationAt: land.getElevationAt,
      groundAt: (point, terrain) => city.tileAt(point.x, point.z)?.solids.groundAt(point, solids.groundAt(point, terrain)) ?? solids.groundAt(point, terrain),
      pushOut: (point, radius) => {
        solids.pushOut(point, radius);
        city.tileAt(point.x, point.z)?.solids.pushOut(point, radius);
      },
      isBlocked: (point, radius) => solids.isBlocked(point, radius) || city.tileAt(point.x, point.z)?.solids.isBlocked(point, radius) === true,
      nearestOpen: (point) =>
        isInsideRing(point, court)
          ? point
          : site.nearestClear(point, LANDING_MARGIN, (spot) => city.tileAt(spot.x, spot.z)?.shapes.isClearOfShapes(spot, LANDING_MARGIN) ?? true),
    };
    const drive = createDriveSurface({
      bounds: CITY_BOUNDS,
      coverAt: (point) =>
        (isWithin(heightField.bounds, point.x, point.z) ? homeCover(point) : null) ?? city.tileAt(point.x, point.z)?.coverAt(point) ?? null,
      groundAt: ground.groundAt,
      wallsNear: (point, reach, climbable) => [
        ...solids.wallsNear(point, reach, climbable),
        ...(city.tileAt(point.x, point.z)?.solids.wallsNear(point, reach, climbable) ?? []),
      ],
      getElevationAt: land.getElevationAt,
    });
    const startPose = findNearestRoadPose(streets, { x: 0, z: 0 });
    return new MapManager(startPose, ground, drive, roads, trees, city, home, horizon, land, light);
  }

  isReadyAt(x: number, z: number): boolean {
    return isWithin(this.land.home.bounds, x, z) || this.city.tileAt(x, z) !== undefined || this.city.isEmptyAt(x, z);
  }

  update(viewer: THREE.Vector3): void {
    const now = performance.now();
    setWindTime(now / 1000);
    this.city.update(viewer, now);
    this.home.update(viewer);
    this.horizon.position.set(viewer.x, this.land.city.getTerrainAt(viewer.x, viewer.z), viewer.z);
    this.coverWithShadow(viewer, now);
    this.trees.update(viewer);
  }

  private coverWithShadow({ x, z }: THREE.Vector3, now: number): void {
    const { shadow, city, land } = this;
    const { bounds } = land.home;
    const isHome = isWithin(bounds, x, z);
    const isMoved = shadow.isHome !== isHome || (!isHome && Math.hypot(x - shadow.x, z - shadow.z) > SHADOW_STEP);
    const isOutdated = shadow.version !== city.version && now - shadow.time > SHADOW_PAUSE && !city.isWaitingFar({ x, z }, SHADOW_REACH);
    if (!isMoved && !isOutdated) return;
    this.shadow = { x, z, isHome, time: now, version: city.version };
    const area = isHome ? bounds : { minX: x - SHADOW_REACH, maxX: x + SHADOW_REACH, minZ: z - SHADOW_REACH, maxZ: z + SHADOW_REACH };
    const middle = { x: (area.minX + area.maxX) / 2, z: (area.minZ + area.maxZ) / 2 };
    this.trees.showAll(middle, SHADOW_REACH * SHADOW_CORNER);
    city.withFarOnly(() => this.light.coverMapWithShadow(area, isHome ? 0 : land.getTerrainAt(x, z)));
    this.trees.forgetViewer();
  }
}
