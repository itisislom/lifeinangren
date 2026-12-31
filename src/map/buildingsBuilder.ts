import type * as THREE from "three";
import type { BuildingData, RoadData, ScenePoint } from "../types";
import { type Block, toBlocks } from "./buildings/blocks";
import { type BuildingSpec, describeBuilding } from "./buildings/buildingStyles";
import { Facade } from "./buildings/Facade";
import { type FacadeContext, layoutPlain, layoutStreet, layoutTower } from "./buildings/facadeLayouts";
import { addRepairShop } from "./buildings/repairShop";
import { layoutKindergarten } from "./buildings/kindergartenLayout";
import { addRoof } from "./buildings/roofs";
import { layoutEnd, layoutYard } from "./buildings/yardLayout";
import type { ChunkedBatches } from "./ChunkedBatches";
import type { CollisionWorld } from "./CollisionWorld";
import type { Entrance } from "./entranceLanes";
import { distanceToLine } from "./roadGeometry";

type ElevationFn = (x: number, z: number) => number;

const YARD_ROADS = new Set(["service", "living_street", "residential"]);
const STREETS = new Set(["trunk", "secondary"]);
const STREET_FRONT_DISTANCE = 60;
const PLINTH_HEIGHT = 0.65;
const PLINTH_OUT = 0.05;
const SIDE_SALT = 5000;
const TOWER_END = 20;

function addWalls({ batches, spec, block }: FacadeContext, facade: Facade, color: THREE.Color): void {
  const bottom = block.bottomY - facade.baseY;
  facade.panel(batches.plaster, 0, facade.length, PLINTH_HEIGHT, spec.height, 0, color);
  facade.box(batches.plaster, 0, facade.length, bottom, PLINTH_HEIGHT, 0, PLINTH_OUT, spec.style.plinth);
}

function addFacades(context: FacadeContext): void {
  const { block, spec } = context;
  const { facade: kind, wall, yard, accent } = spec.style;
  [block.ring, ...block.holes].forEach((ring, ringIndex) => {
    ring.forEach((from, i) => {
      const facade = new Facade(from, ring[(i + 1) % ring.length]!, block.floorY);
      const salt = (ringIndex * 10 + i) * SIDE_SALT + Math.round(Math.abs(from.x) + Math.abs(from.z));
      const isYardSide = ringIndex === 0 && i === block.entranceEdge;
      const isGreyEnd = kind === "tower" && accent !== "none" && facade.length < TOWER_END;
      addWalls(context, facade, (kind === "sections" && isYardSide) || isGreyEnd ? yard : wall);
      if (kind === "blank") return;
      if (kind === "plain") layoutPlain(context, facade, salt, isYardSide);
      else if (kind === "kindergarten") layoutKindergarten(context, facade, salt);
      else if (kind === "tower") layoutTower(context, facade, isYardSide, salt);
      else if (block.edges?.[i] === "joint") return;
      else if (block.edges?.[i] !== "main") layoutEnd(context, facade, salt);
      else if (isYardSide) layoutYard(context, facade, salt);
      else {
        layoutStreet(context, facade, salt);
        addRepairShop(context, facade);
      }
    });
  });
}

export interface BuildingSurroundings {
  readonly roads: readonly RoadData[];
  readonly getElevationAt: ElevationFn;
  readonly onEntrance?: (entrance: Entrance) => void;
  readonly solids: CollisionWorld;
}

export function createStreetSideCost(roads: readonly RoadData[]): (point: ScenePoint) => number {
  const yardRoads = roads.filter((road) => YARD_ROADS.has(road.highway));
  const streets = roads.filter((road) => STREETS.has(road.highway));
  const nearest = (point: ScenePoint, lines: readonly RoadData[]): number =>
    Math.min(...lines.map((road) => distanceToLine(point, road.points)));
  return (point) => {
    const street = nearest(point, streets);
    return street < STREET_FRONT_DISTANCE ? 1000 - street : nearest(point, yardRoads);
  };
}

export function addBuildings(
  chunks: ChunkedBatches,
  buildings: readonly BuildingData[],
  { roads, getElevationAt, onEntrance, solids }: BuildingSurroundings,
): void {
  const streetSideCost = createStreetSideCost(roads);
  const roadGap = (point: ScenePoint): number =>
    Math.min(...roads.map((road) => distanceToLine(point, road.points) - road.width / 2));

  const addBlock = (block: Block, spec: BuildingSpec): void => {
    const corner = block.ring[0]!;
    const batches = chunks.at(corner.x, corner.z);
    addFacades({ batches, spec, block, solids, getElevationAt, roadGap, ...(onEntrance ? { onEntrance } : {}) });
    addRoof(batches, block, spec);
  };
  for (const building of buildings) {
    const spec = describeBuilding(building);
    for (const block of toBlocks(building, spec, getElevationAt, streetSideCost)) addBlock(block, spec);
  }
}
