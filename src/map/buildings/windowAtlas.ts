import * as THREE from "three";
import type { Uv } from "../MeshBatch";
import { type RoomKind, ROOMS } from "../rooms/roomKinds";
import { addRooms, type RoomTextures } from "../rooms/roomShader";
import {
  CELL,
  CellPainter,
  paintAircon,
  paintBrick,
  paintDiamonds,
  paintDoor,
  paintDots,
  paintGate,
  paintGlazing,
  paintSlot,
} from "./cellPainters";
import { paintBin, paintCarpets, paintNumber, paintOrnament, paintShopDoor, paintShopSign } from "./signPainters";
import {
  paintBlueShopDoor,
  paintBusSign,
  paintLongSigns,
  paintMasonry,
  paintSchoolDoor,
  paintShelves,
  paintShopPoster,
  paintShopfront,
  paintZigzag,
} from "./shopPainters";
import { paintBanner, paintBlueMosaic, paintMedallion, paintMural, paintStar, paintWhiteDoor } from "./muralPainters";

const COLUMNS = 8;
const ROWS = 8;

export const WINDOW_CELLS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export const SLOT_CELL = 8;
export const LOGGIA_CELLS = [10, 11] as const;
export const SHOP_CELL = 12;
export const GARAGE_GATES = [13, 14, 15, 16, 17, 18, 13, 15, 17] as const;
export const BRICK_CELL = 19;
export const DIAMOND_CELL = 20;
export const DOT_CELL = 21;
export const RIBBON_CELLS = [22, 23, 24, 22, 10, 11] as const;
export const DOOR_CELLS = { brown: 9, blue: 25, green: 26, teal: 27 } as const;
export const AIRCON_CELL = 28;
export const WHITE_DOOR_CELL = 29;
export const GLASS_CELL = 30;
export const BLUE_MOSAIC_CELL = 31;
const BANNER_CELLS = [32, 35] as const;
const MURAL_CELLS = [36, 37] as const;
export const MEDALLION_CELL = 38;
export const STAR_CELL = 39;
export const ORNAMENT_CELL = 40;
export const SHOP_DOOR_CELL = 41;
const SHOP_SIGN_CELLS = [42, 43] as const;
export const NUMBER_CELLS = { shopHouse: 44, trashStation: 45 } as const;
export const CARPET_CELL = 46;
export const BIN_CELL = 47;
const LONG_SIGN_CELLS = [48, 49, 50, 51] as const;
export const MASONRY_CELL = 52;
export const SCHOOL_DOOR_CELL = 53;
export const POSTER_CELL = 54;
export const SHELVES_CELL = 55;
export const BUS_SIGN_CELL = 56;
export const ZIGZAG_CELL = 57;
export const SHOPFRONT_CELL = 58;
export const BLUE_SHOP_DOOR_CELL = 59;

const ROOMS_BEHIND: ReadonlyMap<number, RoomKind> = new Map<number, RoomKind>([
  ...WINDOW_CELLS.map((cell) => [cell, ROOMS.home] as const),
  ...RIBBON_CELLS.map((cell) => [cell, ROOMS.loggia] as const),
  [SHOP_CELL, ROOMS.shop],
  [GLASS_CELL, ROOMS.hall],
  [SLOT_CELL, ROOMS.stairs],
  ...Object.values(DOOR_CELLS).map((cell) => [cell, ROOMS.porch] as const),
  [WHITE_DOOR_CELL, ROOMS.porch],
  ...[SHOPFRONT_CELL, SHOP_DOOR_CELL, BLUE_SHOP_DOOR_CELL].map((cell) => [cell, ROOMS.shop] as const),
]);

export function roomBehind(cell: number): RoomKind | undefined {
  return ROOMS_BEHIND.get(cell);
}

type Context = CanvasRenderingContext2D;

export function cellUvs(cell: number): readonly Uv[] {
  const insetU = 1.5 / (CELL * COLUMNS);
  const insetV = 1.5 / (CELL * ROWS);
  const u0 = (cell % COLUMNS) / COLUMNS + insetU;
  const u1 = u0 + 1 / COLUMNS - insetU * 2;
  const v1 = 1 - Math.floor(cell / COLUMNS) / ROWS - insetV;
  const v0 = v1 - 1 / ROWS + insetV * 2;
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

function spanUvs([first, last]: readonly [number, number]): readonly Uv[] {
  const [a, , , d] = cellUvs(first) as [Uv, Uv, Uv, Uv];
  const [, b, c] = cellUvs(last) as [Uv, Uv, Uv, Uv];
  return [a, b, c, d];
}

export const BANNER_UVS = spanUvs(BANNER_CELLS);
export const MURAL_UVS = spanUvs(MURAL_CELLS);
export const SHOP_SIGN_UVS = spanUvs(SHOP_SIGN_CELLS);

function halfUvs([a, b, c, d]: readonly Uv[], isTop: boolean): readonly Uv[] {
  const middle = (a![1] + c![1]) / 2;
  const inset = 1 / (CELL * ROWS);
  return isTop
    ? [[a![0], middle + inset], [b![0], middle + inset], c!, d!]
    : [a!, b!, [c![0], middle - inset], [d![0], middle - inset]];
}

const LONG_SIGN_UVS = spanUvs([LONG_SIGN_CELLS[0], LONG_SIGN_CELLS[3]]);
export const PEPSI_SIGN_UVS = halfUvs(LONG_SIGN_UVS, true);
export const ADD_SIGN_UVS = halfUvs(LONG_SIGN_UVS, false);

function paintAll(color: Context, rough: Context): void {
  const cell = (index: number): CellPainter =>
    new CellPainter(color, rough, (index % COLUMNS) * CELL, Math.floor(index / COLUMNS) * CELL);
  paintGlazing(cell(0), 2, "#e4e5e2");
  paintGlazing(cell(1), 3, "#e8e8e5");
  paintGlazing(cell(2), 2, "#dfe0dc");
  paintGlazing(cell(3), 3, "#e6e6e2");
  paintGlazing(cell(4), 3, "#6a4a36");
  paintGlazing(cell(5), 2, "#7b5a41");
  paintGlazing(cell(6), 3, "#b8b2a2");
  paintGlazing(cell(7), 2, "#3a3836");
  paintSlot(cell(SLOT_CELL));
  paintGlazing(cell(10), 4, "#dcdedb");
  paintGlazing(cell(11), 4, "#a89f8f");
  paintGlazing(cell(SHOP_CELL), 3, "#cfd3d6");
  paintGate(cell(13), "#6d8390", "#50626d", 0.7, 401);
  paintGate(cell(14), "#7a4a3c", "#5e382e", 0.5, 402);
  paintGate(cell(15), "#85888a", "#66696b", 0.9, 403);
  paintGate(cell(16), "#4a7d7b", "#386361", 0.6, 404);
  paintGate(cell(17), "#9fb4bd", "#7b919b", 0.8, 405);
  paintGate(cell(18), "#4f6378", "#3b4b5c", 0.35, 406);
  paintBrick(cell(BRICK_CELL));
  paintDiamonds(cell(DIAMOND_CELL));
  paintDots(cell(DOT_CELL));
  paintGlazing(cell(22), 5, "#e2e3e0");
  paintGlazing(cell(23), 5, "#6f4c36");
  paintGlazing(cell(24), 4, "#7d97a8");
  paintDoor(cell(DOOR_CELLS.brown), "#6b5546", "#51402f");
  paintDoor(cell(DOOR_CELLS.blue), "#3f6a96", "#2f5175");
  paintDoor(cell(DOOR_CELLS.green), "#4c7a55", "#385d40");
  paintDoor(cell(DOOR_CELLS.teal), "#4b8587", "#386668");
  paintAircon(cell(AIRCON_CELL));
  paintWhiteDoor(cell(WHITE_DOOR_CELL));
  paintGlazing(cell(GLASS_CELL), 2, "#e6e7e3");
  paintBlueMosaic(cell(BLUE_MOSAIC_CELL));
  paintBanner(color, rough, 0, (BANNER_CELLS[0] / COLUMNS) * CELL, CELL * 4);
  paintMural(MURAL_CELLS.map(cell));
  paintMedallion(cell(MEDALLION_CELL), "#e6d3a6");
  paintStar(cell(STAR_CELL));
  paintOrnament(cell(ORNAMENT_CELL));
  paintShopDoor(cell(SHOP_DOOR_CELL));
  paintShopSign([cell(SHOP_SIGN_CELLS[0]), cell(SHOP_SIGN_CELLS[1])]);
  paintNumber(cell(NUMBER_CELLS.shopHouse), "34", "#cdbd9f");
  paintNumber(cell(NUMBER_CELLS.trashStation), "25", "#ddd6c4");
  paintCarpets(cell(CARPET_CELL));
  paintBin(cell(BIN_CELL));
  paintLongSigns(LONG_SIGN_CELLS.map(cell));
  paintMasonry(cell(MASONRY_CELL));
  paintSchoolDoor(cell(SCHOOL_DOOR_CELL));
  paintShopPoster(cell(POSTER_CELL));
  paintShelves(cell(SHELVES_CELL));
  paintBusSign(cell(BUS_SIGN_CELL));
  paintZigzag(cell(ZIGZAG_CELL));
  paintShopfront(cell(SHOPFRONT_CELL));
  paintBlueShopDoor(cell(BLUE_SHOP_DOOR_CELL));
}

function createCanvas(): Context {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * COLUMNS;
  canvas.height = CELL * ROWS;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Браузер не дал нарисовать окна");
  return context;
}

export function createWindowMaterial(rooms: RoomTextures): THREE.Material {
  const color = createCanvas();
  const rough = createCanvas();
  paintAll(color, rough);
  const map = new THREE.CanvasTexture(color.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, roughnessMap, envMapIntensity: 1.6 });
  addRooms(material, rooms);
  return material;
}
