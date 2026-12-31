import type * as THREE from "three";
import { LANDMARKS } from "../buildings/landmarkPlans";
import { addLandmarks } from "../buildings/landmarks";
import type { ChunkedBatches } from "../ChunkedBatches";
import { DISTRICT_BOUNDARY } from "../mapConfig";
import { lonLatToScene } from "../projection";
import { isInsideRing } from "../ringGeometry";
import type { SiteIndex } from "../SiteIndex";
import { addBasketballHoops } from "./basketballHoops";
import { addCourtEquipment, buildCourtSurface, courtRing } from "./court";
import { FENCES, GATES } from "./fenceLines";
import { addFences } from "./fences";
import { addGarages, garageRing } from "./garages";
import { addGardens } from "./gardens";
import { addGates } from "./gates";
import { addKerbs } from "./kerbs";
import type { RoadCorner } from "../roadCorners";
import { MEDIANS, addMedians } from "./median";
import {
  ADD_MARKET,
  BEIGE_SHOP,
  BUS_STOP,
  COURT,
  GARAGE_ROWS,
  GARDENS,
  HOOPS,
  PEPSI_MARKETS,
  PLAYGROUNDS,
  SHEDS,
  PULL_UP_BAR,
  STONE_BLOCKS,
  SWINGS,
  TIRE_BENCH,
  TRASH_CORNER,
  TRASH_STATIONS,
} from "./layout";
import { PIPE_ROUTES } from "./pipeRoutes";
import { addPipes } from "./pipes";
import { addMarket, MARKET_LOOKS } from "./addMarket";
import { addBusStop } from "./busStop";
import { addPepsiMarkets } from "./pepsiMarkets";
import { addPlaygrounds, addSwings } from "./playground";
import { addPullUpBar } from "./pullUpBar";
import { addPoles } from "./poles";
import { addSheds } from "./sheds";
import { addStoneBlocks } from "./stoneBlocks";
import { addTireBench } from "./tireBench";
import { addTrashCorner, addTrashStation } from "./trashStation";

type ElevationFn = (x: number, z: number) => number;

const DISTRICT = DISTRICT_BOUNDARY.map(lonLatToScene);
const PIPE_CLEARANCE = 1.2;
const PIPE_SPOT_STEP = 3;

export function addSurroundings(
  chunks: ChunkedBatches,
  site: SiteIndex,
  corners: readonly RoadCorner[],
  getElevationAt: ElevationFn,
): THREE.Object3D[] {
  addLandmarks(chunks, LANDMARKS, site, getElevationAt);
  addGarages(chunks, GARAGE_ROWS, site, getElevationAt);
  for (const row of GARAGE_ROWS) site.addShape(garageRing(row));
  site.addShape(courtRing(COURT, 1.5));
  addCourtEquipment(chunks, COURT, site.solids, getElevationAt);
  addMarket(chunks, ADD_MARKET, MARKET_LOOKS.maroon, site, getElevationAt);
  addMarket(chunks, BEIGE_SHOP, MARKET_LOOKS.beige, site, getElevationAt);
  addPepsiMarkets(chunks, PEPSI_MARKETS, site, getElevationAt);
  addSheds(chunks, SHEDS, site, getElevationAt);
  for (const station of TRASH_STATIONS) addTrashStation(chunks, station, site, getElevationAt);
  addBasketballHoops(chunks, HOOPS, site, getElevationAt);
  addStoneBlocks(chunks, STONE_BLOCKS, site, getElevationAt);
  addGardens(chunks, GARDENS, getElevationAt);
  addKerbs(chunks, site, corners, getElevationAt, { goesOn: (end) => !isInsideRing(end, DISTRICT) });
  addPipes(chunks, PIPE_ROUTES, site, getElevationAt);
  addFences(chunks, FENCES, site, getElevationAt);
  addGates(chunks, GATES, site, getElevationAt);
  addMedians(chunks, MEDIANS, site, getElevationAt);
  addBusStop(chunks, BUS_STOP, site, getElevationAt);
  for (const { line } of PIPE_ROUTES) {
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i]!;
      const [bx, bz] = line[i + 1]!;
      const count = Math.ceil(Math.hypot(bx - ax, bz - az) / PIPE_SPOT_STEP);
      for (let step = 0; step <= count; step++) {
        site.addSpot({ x: ax + ((bx - ax) * step) / count, z: az + ((bz - az) * step) / count }, PIPE_CLEARANCE);
      }
    }
  }
  addPoles(chunks, site, getElevationAt);
  addPlaygrounds(chunks, PLAYGROUNDS, site, getElevationAt);
  addSwings(chunks, SWINGS, site, getElevationAt);
  addTireBench(chunks, TIRE_BENCH, site, getElevationAt);
  addPullUpBar(chunks, PULL_UP_BAR, site, getElevationAt);
  addTrashCorner(chunks, TRASH_CORNER, site, getElevationAt);
  return [buildCourtSurface(COURT, getElevationAt)];
}
