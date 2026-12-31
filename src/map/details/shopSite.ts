import type { RoadData, ScenePoint } from "../../types";
import { Facade } from "../buildings/Facade";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import type { SiteIndex } from "../SiteIndex";
import type { ShopSpot } from "./layout";
import { Terrace } from "../terraces";
import { squareToRoad } from "./squareToRoad";

export type ElevationFn = (x: number, z: number) => number;

export interface ShopSite {
  readonly batches: SiteBatches;
  readonly front: Facade;
  readonly right: Facade;
  readonly back: Facade;
  readonly left: Facade;
  readonly bottom: number;
  readonly ring: readonly ScenePoint[];
}

const FLOOR_LIFT = 0.18;
const FRONT_REACH = 4;
const STEP_SIDES = 0.6;
const STEP_ROOM = 2;

function shopPlan({ at, angle: drawn }: ShopSpot, roads: readonly RoadData[]): (u: number, v: number) => ScenePoint {
  const angle = squareToRoad(at, drawn, roads);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return (u, v) => ({ x: at.x + c * u - s * v, z: at.z + s * u + c * v });
}

export function shopTerrace(spot: ShopSpot, roads: readonly RoadData[], getElevationAt: ElevationFn): Terrace {
  const [length, depth] = spot.size;
  const corner = shopPlan(spot, roads);
  const half = length / 2 + STEP_SIDES;
  const front = depth / 2 + STEP_ROOM;
  const ring = [corner(-half, front), corner(half, front), corner(half, -depth / 2), corner(-half, -depth / 2)];
  return new Terrace(ring, Math.max(...ring.map(({ x, z }) => getElevationAt(x, z))));
}

export function openShop(
  chunks: ChunkedBatches,
  spot: ShopSpot,
  site: SiteIndex,
  getElevationAt: ElevationFn,
  lift = FLOOR_LIFT,
): ShopSite {
  const { at, size: [length, depth], frontReach = FRONT_REACH } = spot;
  const corner = shopPlan(spot, site.roads);
  const [a, b, d, e] = [
    corner(-length / 2, depth / 2),
    corner(length / 2, depth / 2),
    corner(length / 2, -depth / 2),
    corner(-length / 2, -depth / 2),
  ];
  const ring = [a, b, d, e];
  const heights = ring.map((p) => getElevationAt(p.x, p.z));
  const floor = Math.max(...heights) + lift;
  site.addShape(ring);
  for (let u = -length / 2; u <= length / 2; u += frontReach) {
    site.addSpot(corner(u, depth / 2 + frontReach), frontReach);
  }
  return {
    batches: chunks.at(at.x, at.z),
    front: new Facade(b, a, floor),
    right: new Facade(d, b, floor),
    back: new Facade(e, d, floor),
    left: new Facade(a, e, floor),
    bottom: Math.min(...heights) - 0.4 - floor,
    ring,
  };
}
