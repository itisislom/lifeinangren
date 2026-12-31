import * as THREE from "three";
import type { Facade } from "../buildings/Facade";
import { addCell, addWindow } from "../buildings/facadeParts";
import { ADD_SIGN_UVS, SHOPFRONT_CELL, SHOP_DOOR_CELL } from "../buildings/windowAtlas";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import { onFloor, ROOMS } from "../rooms/roomKinds";
import { addBeam } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { ShopSpot } from "./layout";
import { type ElevationFn, openShop } from "./shopSite";

const CLEAR = new THREE.Color(1, 1, 1);
const ROOF = new THREE.Color(0x9b9a95);
const STEEL = new THREE.Color(0x5c6163);

interface MarketLook {
  readonly wall: THREE.Color;
  readonly roof: THREE.Color;
  readonly roofEdge: THREE.Color;
  readonly base: THREE.Color;
  readonly hasSign: boolean;
}

export const MARKET_LOOKS = {
  maroon: {
    wall: new THREE.Color(0xe6e4dc),
    roof: new THREE.Color(0x74303c),
    roofEdge: new THREE.Color(0x4f1f28),
    base: new THREE.Color(0x3b3a3c),
    hasSign: true,
  },
  beige: {
    wall: new THREE.Color(0xe2c48c),
    roof: new THREE.Color(0xeeece6),
    roofEdge: new THREE.Color(0xd8d4ca),
    base: new THREE.Color(0x7d7263),
    hasSign: false,
  },
} as const satisfies Readonly<Record<string, MarketLook>>;

const FASCIA = { out: 0.95, rise: 1.15, drop: 0.12 } as const;
const BAYS = 5;
const STEPS = [{ out: 1.5, top: 0 }, { out: 1.85, top: -0.17 }] as const;

function addMansard({ metal, paint }: SiteBatches, wall: Facade, height: number, { roof, roofEdge }: MarketLook): void {
  const { out, rise, drop } = FASCIA;
  const low = height - drop;
  const slope = Math.hypot(out, rise);
  const length = wall.length;
  metal.polygon(
    [wall.point(-out, low, out), wall.point(length + out, low, out), wall.point(length, low + rise, 0), wall.point(0, low + rise, 0)],
    [[-out, 0], [length + out, 0], [length, slope], [0, slope]],
    roof,
  );
  paint.polygon(
    [wall.point(0, low, 0), wall.point(length, low, 0), wall.point(length + out, low, out), wall.point(-out, low, out)],
    [[0, 0], [1, 0], [1, 1], [0, 1]],
    roofEdge,
  );
  wall.box(paint, -0.04, length + 0.04, low + rise, low + rise + 0.09, -0.12, 0.05, roofEdge);
}

export function addMarket(
  chunks: ChunkedBatches,
  spot: ShopSpot,
  look: MarketLook,
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  const { wall: paintColor, base, hasSign } = look;
  const { batches, front, right, back, left, bottom, ring } = openShop(chunks, spot, site, getElevationAt, STEPS.length * 0.17);
  const { plaster, concrete, paint, windows } = batches;
  const [length, , height] = spot.size;
  site.solids.addRing(ring);
  for (const wall of [right, back, left]) wall.panel(plaster, 0, wall.length, 0, height, 0, paintColor);
  for (const wall of [front, right, back, left]) {
    wall.panel(concrete, 0, wall.length, bottom, 0, 0.01, base);
    addMansard(batches, wall, height, look);
  }
  for (const u of [1.6, 4.2]) addWindow(batches, right, u, 1.3, 0.9, 1.1, SHOPFRONT_CELL, paintColor, onFloor(ROOMS.shop, 1.3), [0, right.length]);
  addWindow(batches, left, left.length / 2, 1.1, 1.6, 1.3, SHOPFRONT_CELL, paintColor, onFloor(ROOMS.shop, 1.1), [0, left.length]);

  front.panel(plaster, 0, length, 0, height, 0, paintColor);
  const bay = (length - 0.4) / BAYS;
  for (let i = 0; i < BAYS; i++) {
    const u = 0.2 + i * bay;
    const isDoor = i === BAYS - 1;
    const bottom = isDoor ? 0 : 0.22;
    const cell = isDoor ? SHOP_DOOR_CELL : SHOPFRONT_CELL;
    addCell(batches, front, u + 0.16, u + bay - 0.16, bottom, height - 0.35, cell, 0.03, onFloor(ROOMS.market, bottom), [0, length]);
  }
  for (let i = 0; i <= BAYS; i++) {
    const u = 0.2 + i * bay;
    front.box(paint, u - 0.13, u + 0.13, 0, height - 0.12, 0, 0.3, paintColor);
  }
  STEPS.forEach(({ out, top }, i) => {
    const back0 = i === 0 ? 0 : STEPS[i - 1]!.out;
    front.box(concrete, -0.3 - i * 0.3, length + 0.3 + i * 0.3, bottom - 0.3, top, back0, out, base);
    site.solids.addPlatform(front.footprint(-0.3, length + 0.3, back0, out), front.baseY + top);
  });

  const roof = height - FASCIA.drop + FASCIA.rise;
  front.shelf(concrete, 0, length, roof, -spot.size[1], 0, 1, ROOF);
  if (!hasSign) return;
  const [s0, s1] = [length * 0.14, length * 0.76];
  for (const u of [s0 + 0.4, (s0 + s1) / 2, s1 - 0.4]) {
    addBeam(paint, front.point(u, roof, -0.35), front.point(u, roof + 0.3, -0.35), 0.06, 0.06, STEEL);
  }
  front.box(paint, s0, s1, roof + 0.2, roof + 1.05, -0.42, -0.28, base);
  front.panel(windows, s0 + 0.03, s1 - 0.03, roof + 0.23, roof + 1.02, -0.26, CLEAR, ADD_SIGN_UVS);
  back.shifted(-spot.size[1] + 0.42).panel(paint, length - s1, length - s0, roof + 0.2, roof + 1.05, 0, base);
}
