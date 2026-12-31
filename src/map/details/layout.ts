import type { ScenePoint } from "../../types";
import { street, streetPoint } from "../streetGrid";

const ALONG = -Math.PI / 6;
const ACROSS = Math.PI / 3;

export type Line = ReadonlyArray<readonly [x: number, z: number]>;

export interface GarageRow {
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  readonly depth: number;
  readonly doubled: boolean;
  readonly moved?: { readonly unit: number; readonly out: number };
}

export const GARAGE_ROWS: readonly GarageRow[] = [
  { from: [-196, 175], to: [-120, 131], depth: 14, doubled: true },
  { from: [-151, 124], to: [-138, 117], depth: 7, doubled: false },
  { from: [151.82, -104.73], to: [178, -120], depth: 7, doubled: false },
  { from: [168, -120], to: [198, -133], depth: 12, doubled: true },
  { from: [212, -114], to: [200, -136], depth: 6, doubled: false },
  { from: [158, -70], to: [146, -91], depth: 6, doubled: false },
  { from: [177, -41], to: [164, -64], depth: 6, doubled: false },
  { from: [162, -102], to: [190, -54], depth: 13, doubled: true },
  { from: [187, -108], to: [208, -74], depth: 12, doubled: true },
  { from: [214, -104], to: [233, -72], depth: 6, doubled: false },
  { from: [223.7, -101.1], to: [230.3, -104.9], depth: 15, doubled: true },
  { from: [195, -51], to: [223, -66], depth: 7, doubled: false },
  { from: [101, 11], to: [127, -4], depth: 6, doubled: false },
  { from: street(18, -31.3), to: street(-2.6, -31.3), depth: 6, doubled: false, moved: { unit: 4, out: 1.45 } },
  { from: street(-218.8, 31.9), to: street(-193, 31.9), depth: 7, doubled: false },
];

export const COURT = { center: { x: -83, z: 88.5 }, length: 38, width: 21, angle: Math.atan2(-19, 34) };

export interface Hoop {
  readonly at: ScenePoint;
  readonly toward: ScenePoint;
}

const HOOP_ENDS = [{ x: -58.7, z: 56 }, { x: -44.3, z: 81.5 }] as const;

export const HOOPS: readonly Hoop[] = [
  { at: HOOP_ENDS[0], toward: HOOP_ENDS[1] },
  { at: HOOP_ENDS[1], toward: HOOP_ENDS[0] },
];

export interface TrashStation {
  readonly left: ScenePoint;
  readonly right: ScenePoint;
  readonly depth: number;
  readonly roof: number;
  readonly trim: number;
  readonly hasLaundry: boolean;
}

export const TRASH_STATIONS: readonly TrashStation[] = [
  { left: { x: -17, z: 60 }, right: { x: -11.2, z: 70.2 }, depth: 4.8, roof: 0xa9d3b4, trim: 0x5d8a70, hasLaundry: true },
  { left: streetPoint(13, -53.2), right: streetPoint(13, -41.5), depth: 6.6, roof: 0xd0a29b, trim: 0x8d5a52, hasLaundry: false },
  { left: { x: 223.16, z: -127.53 }, right: { x: 216.64, z: -137.25 }, depth: 6.6, roof: 0xd0a29b, trim: 0x8d5a52, hasLaundry: false },
];

export interface TrashCorner {
  readonly from: ScenePoint;
  readonly to: ScenePoint;
  readonly bins: readonly number[];
}

export const TRASH_CORNER: TrashCorner = { from: { x: -133.1, z: 86.4 }, to: { x: -138, z: 78.3 }, bins: [2.6, 6.6] };

export const TIRE_BENCH = { at: { x: -67.5, z: 112.35 }, angle: ALONG } as const;
export const PULL_UP_BAR = { at: { x: -65, z: 110.9 }, angle: ALONG } as const;

export interface StoneBlock {
  readonly from: ScenePoint;
  readonly to: ScenePoint;
  readonly width: number;
  readonly height: number;
}

export const STONE_BLOCKS: readonly StoneBlock[] = [
  { from: streetPoint(-169, 45.3), to: streetPoint(-169.1, 44.2), width: 0.75, height: 0.5 },
  { from: streetPoint(-169.2, 43.8), to: streetPoint(-169.5, 41), width: 0.95, height: 0.62 },
];

export interface Garden {
  readonly along: readonly [from: number, to: number];
  readonly across: readonly [from: number, to: number];
}

export const GARDENS: readonly Garden[] = [
  { along: [-18.6, -11.2], across: [81, 96] },
  { along: [-98.8, -92.6], across: [80, 93.5] },
];

export const DIRT_FIELDS: ReadonlyArray<ScenePoint & { readonly radius: number }> = [
  { x: 240, z: -8, radius: 19 },
  { x: 222, z: 8, radius: 12 },
  { x: 328, z: -78, radius: 15 },
  { x: 222, z: -250, radius: 14 },
  { x: -83, z: 88, radius: 27 },
  { x: -80, z: -48, radius: 26 },
  { x: -58, z: 4, radius: 16 },
  { x: -32, z: 58, radius: 16 },
  { x: 20, z: 134, radius: 11 },
  { x: -262, z: 148, radius: 12 },
  { x: -178, z: 176, radius: 13 },
  { x: -160, z: 165, radius: 13 },
  { x: -142, z: 154, radius: 13 },
  { x: -124, z: 143, radius: 13 },
  { x: -178, z: 156, radius: 12 },
  { x: -150, z: 138, radius: 12 },
  { x: 172, z: -84, radius: 34 },
  { x: 212, z: -76, radius: 26 },
];

export const PLAYGROUNDS: ReadonlyArray<ScenePoint & { readonly hasOwnSwing?: boolean; readonly seed?: number }> = [
  { x: 40, z: 120, hasOwnSwing: false },
  { x: -8, z: 150 },
  { x: 112, z: 62 },
  { x: 246, z: -4 },
  { x: 330, z: -74 },
  { x: 303, z: -119.5 },
  { x: 232, z: -238 },
  { x: 140, z: -212 },
  { x: 96, z: -188 },
  { x: -118, z: 214 },
  { x: -196, z: 250 },
  { x: -232, z: 272 },
  { x: -302, z: 120 },
  { x: -252, z: 38 },
  { x: -248, z: 160 },
  { x: 24, z: -64 },
  { x: -36, z: -66 },
];

export interface SwingSpot {
  readonly at: ScenePoint;
  readonly angle: number;
  readonly colors: readonly [left: number, right: number, beam: number, firstSeat: number, secondSeat: number];
}

export const SWINGS: readonly SwingSpot[] = [
  { at: { x: 52.6, z: 129.3 }, angle: ALONG, colors: [0xa8443a, 0xa8443a, 0xa8443a, 0x9a6f4c, 0x9a6f4c] },
  { at: { x: 39, z: 99.7 }, angle: -0.35, colors: [0x2f66b0, 0xb8392f, 0xd8a92f, 0xd8a92f, 0x2f66b0] },
];

export interface ShopSpot {
  readonly at: ScenePoint;
  readonly size: readonly [length: number, depth: number, height: number];
  readonly angle: number;
  readonly frontReach?: number;
}

export const ADD_MARKET: ShopSpot = { at: { x: 175, z: 81 }, size: [13, 8, 3.3], angle: ALONG };

export const BEIGE_SHOP: ShopSpot = { at: { x: 230.85, z: -111.43 }, size: [10.5, 5.2, 3.3], angle: -2.177, frontReach: 1.8 };

export const PEPSI_MARKETS: ReadonlyArray<ShopSpot & { readonly kind: "open" | "closed" }> = [
  { kind: "open", at: { x: 44, z: 178 }, size: [11, 6, 2.75], angle: ALONG },
  { kind: "closed", at: { x: -50, z: 218 }, size: [14, 9, 3.1], angle: ALONG },
];

export const BUS_STOP = { at: { x: 127.7, z: 138.9 }, angle: ALONG } as const;

export const SHEDS: ReadonlyArray<{
  readonly at: ScenePoint;
  readonly size: readonly [length: number, depth: number, height: number];
  readonly angle: number;
  readonly wall: number;
  readonly roof: number;
  readonly door: "brown" | "blue" | "green" | "teal" | null;
}> = [
  { at: { x: -206, z: 160 }, size: [9, 5, 2.7], angle: ALONG, wall: 0xb5ad9d, roof: 0xd4d3ce, door: "brown" },
  { at: { x: -195, z: 149 }, size: [5, 5, 2.6], angle: ALONG, wall: 0xaaa79c, roof: 0xc9c7c0, door: "teal" },
  { at: { x: -178, z: 141 }, size: [8, 5, 2.7], angle: ALONG, wall: 0xb8b2a2, roof: 0xd4d3ce, door: "teal" },
  { at: { x: 3, z: -90 }, size: [6, 6, 2.7], angle: ALONG + Math.PI, wall: 0xb2a994, roof: 0xa58a7d, door: "brown" },
  { at: streetPoint(24.5, 41.2), size: [17, 4, 2.9], angle: ALONG, wall: 0xb9b19d, roof: 0xb9b5aa, door: null },
  { at: streetPoint(-1.6, 37.7), size: [10, 5.4, 2.6], angle: ACROSS, wall: 0xc5c1b4, roof: 0xd4d6d4, door: "brown" },
  { at: { x: 61, z: -55 }, size: [9, 4, 2.6], angle: ACROSS, wall: 0x8fa9a8, roof: 0xc6c3b9, door: null },
  { at: { x: 93, z: -76 }, size: [9, 4, 2.6], angle: ACROSS, wall: 0x8fa9a8, roof: 0xc6c3b9, door: null },
  { at: { x: 137, z: -8 }, size: [14, 7, 3.2], angle: ALONG, wall: 0xc3b89f, roof: 0xb9b3a6, door: "teal" },
  { at: { x: -118, z: 263 }, size: [7, 4, 2.8], angle: ACROSS, wall: 0xb8b2a2, roof: 0x6f8fae, door: "teal" },
  { at: { x: -163, z: 108 }, size: [14, 5, 3], angle: ALONG, wall: 0x74aba6, roof: 0xb9ad99, door: null },
  { at: { x: -212, z: 139 }, size: [14, 6, 3], angle: ALONG, wall: 0x74aba6, roof: 0xb3ab9b, door: null },
  { at: { x: 74, z: -118 }, size: [23, 5, 3], angle: ALONG, wall: 0xcac4b3, roof: 0xd9d9d4, door: "brown" },
  { at: { x: -248, z: 83 }, size: [10, 5, 2.8], angle: ACROSS, wall: 0xb5ad9d, roof: 0xbbb9b2, door: "blue" },
  { at: { x: -230, z: 73 }, size: [8, 5, 2.8], angle: ALONG, wall: 0xaaa79c, roof: 0xc5c5c0, door: "brown" },
  { at: { x: -280, z: 66 }, size: [6, 6, 2.6], angle: ACROSS, wall: 0xaca699, roof: 0xb4bcbf, door: "blue" },
  { at: { x: -237, z: 101 }, size: [12, 6, 2.7], angle: ACROSS, wall: 0xb0a897, roof: 0xb9b6ad, door: "brown" },
  { at: { x: -221, z: 80 }, size: [8, 6, 2.7], angle: ALONG, wall: 0xb2ab9c, roof: 0xd2d0c9, door: "blue" },
  { at: { x: -213, z: 62 }, size: [4, 12, 2.6], angle: ALONG, wall: 0xb5ad9d, roof: 0xcdcbc4, door: "blue" },
  { at: { x: -204, z: 45 }, size: [6, 5, 2.6], angle: ALONG, wall: 0xb5ad9d, roof: 0xdddbd4, door: "blue" },
  { at: { x: 170.3, z: 66.9 }, size: [13, 7, 3], angle: ACROSS - Math.PI, wall: 0xe4e3dc, roof: 0xc9cbc9, door: "brown" },
  { at: { x: 212, z: 50 }, size: [9, 4, 2.7], angle: ACROSS, wall: 0xb2a48c, roof: 0xb7b2a6, door: "blue" },
];
