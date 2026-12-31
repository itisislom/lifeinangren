import * as THREE from "three";
import { randomFrom } from "../buildings/buildingStyles";
import type { Facade } from "../buildings/Facade";
import { addAircon, addCell } from "../buildings/facadeParts";
import {
  BLUE_SHOP_DOOR_CELL, SHELVES_CELL, SHOPFRONT_CELL, SHOP_DOOR_CELL,
} from "../buildings/windowAtlas";
import { signSpot } from "../buildings/signSheet";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import type { Uv, Vec3 } from "../MeshBatch";
import { onFloor, ROOMS } from "../rooms/roomKinds";
import { addBeam, addTube } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { PEPSI_MARKETS, ShopSpot } from "./layout";
import { type ElevationFn, type ShopSite, openShop } from "./shopSite";

const CLEAR = new THREE.Color(1, 1, 1);
const BLUE = new THREE.Color(0x24569f);
const DEEP_BLUE = new THREE.Color(0x1b4585);
const WHITE = new THREE.Color(0xe7e6e0);
const FLOOR = new THREE.Color(0xa59c92);
const ROOF = new THREE.Color(0xb9bab7);
const PLINTH = new THREE.Color(0x55575b);
const STEEL = new THREE.Color(0x8a9092);
const CANVAS = new THREE.Color(0xe4ddcf);
const CRATES = [0xb8392f, 0x2f66b0, 0xd39a35, 0x4b8c4f, 0x7a4a34].map((hex) => new THREE.Color(hex));
const BAND = { height: 0.95, out: 0.32 } as const;
const CLOTH_CELLS = 5;
const SIGN = { width: 2048, height: 212 } as const;
const POSTER_SHAPE = 616 / 800;
const POSTER = signSpot(0, 224, 616, 800);

function addSign({ signs }: SiteBatches, wall: Facade, u0: number, u1: number, y0: number, y1: number, out: number): void {
  const shown = Math.min(1, ((u1 - u0) / (y1 - y0)) * (SIGN.height / SIGN.width));
  wall.panel(signs, u0, u1, y0, y1, out, CLEAR, signSpot((SIGN.width * (1 - shown)) / 2, 0, SIGN.width * shown, SIGN.height));
}

function addPosters({ signs }: SiteBatches, wall: Facade, u0: number, u1: number, y0: number, y1: number, out: number): void {
  const count = Math.max(1, Math.round((u1 - u0) / (y1 - y0) / POSTER_SHAPE));
  const step = (u1 - u0) / count;
  for (let i = 0; i < count; i++) {
    wall.panel(signs, u0 + i * step, u0 + (i + 1) * step, y0, y1, out, CLEAR, POSTER);
  }
}

function addSignBand({ batches, front, right, back, left }: ShopSite, height: number): void {
  const { paint, concrete } = batches;
  const { out } = BAND;
  const top = height + BAND.height;
  for (const wall of [front, right, back, left]) {
    wall.panel(paint, -out, wall.length + out, height, top, out, BLUE);
    wall.panel(paint, -out, wall.length + out, top - 0.07, top, out + 0.02, WHITE);
  }
  const bands: ReadonlyArray<readonly [Facade, number]> = [[front, 8.2], [right, 5.4], [left, 5.4]];
  for (const [wall, wanted] of bands) {
    const width = Math.min(wanted, wall.length + out);
    const middle = wall.length / 2;
    addSign(batches, wall, middle - width / 2, middle + width / 2, height + 0.02, top - 0.08, out + 0.025);
  }
  const depth = left.length;
  front.shelf(concrete, -out, front.length + out, top - 0.12, -depth - out, out, 1, ROOF);
  front.shelf(paint, -out, front.length + out, height, -depth - out, out, -1, WHITE);
}

function addCloth({ plants }: SiteBatches, corners: readonly [Vec3, Vec3, Vec3, Vec3]): void {
  const at = (i: number, j: number): readonly [Vec3, Uv] => {
    const [s, t] = [i / CLOTH_CELLS, j / CLOTH_CELLS];
    const slack = 16 * s * (1 - s) * t * (1 - t);
    const mix = (axis: 0 | 1 | 2): number =>
      (corners[0][axis] * (1 - s) + corners[1][axis] * s) * (1 - t) + (corners[3][axis] * (1 - s) + corners[2][axis] * s) * t;
    return [[mix(0), mix(1) - slack * 0.28, mix(2)], [0, slack * 1.3]];
  };
  for (let i = 0; i < CLOTH_CELLS; i++) {
    for (let j = 0; j < CLOTH_CELLS; j++) {
      const cell = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      plants.polygon(cell.map(([point]) => point), cell.map(([, uv]) => uv), CANVAS);
    }
  }
}

function addOpenMarket(shop: ShopSite, { size: [length, depth, height] }: ShopSpot, site: SiteIndex, getElevationAt: ElevationFn): void {
  const { batches, front, right, back, left, bottom } = shop;
  const { paint, concrete, plaster } = batches;
  const { solids } = site;
  const split = length * 0.42;
  const inner = -depth * 0.55;
  front.box(concrete, -0.2, length + 0.2, bottom, 0, -depth, 0.7, FLOOR);
  solids.addPlatform(front.footprint(-0.2, length + 0.2, -depth, 0.7), front.baseY);
  back.panel(plaster, 0, length, 0, height, 0, WHITE);
  left.panel(plaster, 0, depth, 0, height, 0, WHITE);
  right.panel(plaster, -inner, depth, 0, height, 0, WHITE);
  solids.addRing(front.footprint(0, split, -depth, 0));
  solids.addRing(front.footprint(split, length, -depth, inner));

  front.panel(plaster, 0, split, 0, height, 0, WHITE);
  front.side(plaster, split, 0, height, inner, 0, 1, WHITE);
  front.panel(plaster, split, length, 0, height, inner, WHITE);
  addPosters(batches, front, 0.25, 1.35, 0.7, height - 0.15, 0.03);
  addCell(batches, front, 1.5, 2.75, 0, 2.25, SHOP_DOOR_CELL, 0.03, onFloor(ROOMS.shop, 0), [0, split]);
  addCell(batches, front, 2.9, split - 0.15, 0.7, height - 0.15, SHOPFRONT_CELL, 0.03, onFloor(ROOMS.shop, 0.7), [0, split]);
  front.box(paint, 0.1, 1.42, 0, 0.62, 0, 0.05, BLUE);
  front.box(paint, 2.85, split - 0.05, 0, 0.62, 0, 0.05, BLUE);
  addPosters(batches, left, 0.6, depth - 0.6, 0.7, 2.3, 0.03);
  const shelf = front.shifted(inner);
  for (let u = split + 0.2; u + 1.9 < length; u += 2) addCell(batches, shelf, u, u + 1.9, 0.05, 2.2, SHELVES_CELL, 0.04);

  for (const u of [split + 0.05, length - 0.12]) {
    front.box(paint, u - 0.07, u + 0.07, 0, height, -0.2, -0.06, BLUE);
    solids.addPost(front.ground(u, -0.13), 0.08);
  }
  front.box(plaster, length - 0.2, length, 0, 0.95, inner, -0.2, WHITE);
  solids.addWall(front.ground(length - 0.1, inner), front.ground(length - 0.1, -0.2), 0.1);
  for (let i = 0; i < 9; i++) {
    const u = split + 0.9 + randomFrom(881, i * 3) * (length - split - 2);
    const out = inner + 0.45 + randomFrom(881, i * 3 + 1) * 0.5;
    const tall = 0.28 + randomFrom(881, i * 3 + 2) * 0.55;
    front.box(paint, u - 0.24, u + 0.24, 0, tall, out - 0.18, out + 0.18, CRATES[i % CRATES.length]!);
  }

  const pole = (u: number, out: number, y: number): Vec3 => {
    const { x, z } = front.ground(u, out);
    const ground = getElevationAt(x, z);
    addTube(paint, [x, ground - 0.4, z], [x, front.baseY + y + 0.06, z], 0.045, STEEL, 7);
    solids.addPost({ x, z }, 0.06);
    return [x, front.baseY + y, z];
  };
  addCloth(batches, [
    front.point(length + BAND.out, height + 0.05, -depth * 0.55),
    front.point(length + BAND.out, height + 0.05, BAND.out),
    pole(length + 6.4, 1.9, height - 0.1),
    pole(length + 6.4, -depth * 0.55, height - 0.1),
  ]);
}

function addClosedMarket(shop: ShopSite, { size: [length, depth, height] }: ShopSpot, site: SiteIndex): void {
  const { batches, front, right, back, left, bottom, ring } = shop;
  const { paint, concrete } = batches;
  site.solids.addRing(ring);
  for (const wall of [front, right, back, left]) {
    wall.panel(paint, 0, wall.length, 0.3, height, 0, wall === front ? BLUE : DEEP_BLUE);
    wall.box(concrete, 0, wall.length, bottom, 0.3, 0, 0.06, PLINTH);
  }
  const cases: ReadonlyArray<readonly [number, number]> = [[1, 3.9], [5.7, 7.6], [8.6, 13]];
  for (const [u0, u1] of cases) {
    front.box(paint, u0 - 0.1, u1 + 0.1, 0.42, 2.45, 0, 0.05, WHITE);
    const parts = Math.max(1, Math.round((u1 - u0) / 1.5));
    const step = (u1 - u0) / parts;
    for (let i = 0; i < parts; i++) {
      const [a, b] = [u0 + i * step + 0.03, u0 + (i + 1) * step - 0.03];
      if (i % 2) addCell(batches, front, a, b, 0.5, 2.37, SHOPFRONT_CELL, 0.07, onFloor(ROOMS.market, 0.5), [0, length]);
      else addPosters(batches, front, a, b, 0.5, 2.37, 0.07);
    }
  }
  addCell(batches, front, 4.15, 5.45, 0, 2.3, BLUE_SHOP_DOOR_CELL, 0.09, onFloor(ROOMS.market, 0), [0, length]);
  for (const [u0, u1] of [[1, 5.4], [8.6, 13]] as const) {
    addSign(batches, front, u0, u1, 2.52, 3.02, 0.03);
  }
  for (const u of [0.25, 8.1, length - 0.25]) front.box(paint, u - 0.22, u + 0.22, 0.3, height, 0, 0.14, DEEP_BLUE);
  front.box(concrete, 3.4, 6.2, bottom - 0.2, 0, 0.06, 1.3, FLOOR);
  site.solids.addPlatform(front.footprint(3.4, 6.2, 0, 1.3), front.baseY);
  addAircon(batches, right, depth * 0.6, 2.1, 0);
  addBeam(paint, back.point(1, height, 0.1), back.point(1, 0.1, 0.1), 0.09, 0.09, STEEL);
}

export function addPepsiMarkets(
  chunks: ChunkedBatches,
  markets: typeof PEPSI_MARKETS,
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  for (const market of markets) {
    const shop = openShop(chunks, market, site, getElevationAt);
    addSignBand(shop, market.size[2]);
    if (market.kind === "open") addOpenMarket(shop, market, site, getElevationAt);
    else addClosedMarket(shop, market, site);
  }
}
