import type { ScenePoint } from "../../types";
import { Facade } from "../buildings/Facade";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import type { SiteIndex } from "../SiteIndex";
import type { ShopSpot } from "./layout";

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

export function openShop(
  chunks: ChunkedBatches,
  { at, size: [length, depth], angle }: ShopSpot,
  site: SiteIndex,
  getElevationAt: ElevationFn,
): ShopSite {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const corner = (u: number, v: number): ScenePoint => ({ x: at.x + c * u - s * v, z: at.z + s * u + c * v });
  const [a, b, d, e] = [
    corner(-length / 2, depth / 2),
    corner(length / 2, depth / 2),
    corner(length / 2, -depth / 2),
    corner(-length / 2, -depth / 2),
  ];
  const ring = [a, b, d, e];
  const heights = ring.map((p) => getElevationAt(p.x, p.z));
  const floor = Math.max(...heights) + FLOOR_LIFT;
  site.addShape(ring);
  for (let u = -length / 2; u <= length / 2; u += FRONT_REACH) {
    site.addSpot(corner(u, depth / 2 + FRONT_REACH), FRONT_REACH);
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
