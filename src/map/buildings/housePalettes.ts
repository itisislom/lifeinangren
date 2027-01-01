import type { DOOR_CELLS } from "./windowAtlas";

export type Accent = "none" | "panels" | "diamonds" | "dots";
export type Door = keyof typeof DOOR_CELLS;

export interface HousePalette {
  readonly wall: number;
  readonly yard: number;
  readonly trim: number;
  readonly strip: number;
  readonly stair: number;
  readonly plinth: number;
  readonly accent: Accent;
  readonly accentColor: number;
  readonly brick: number;
  readonly door: Door;
  readonly northEnd?: "stars" | "mosaic" | "shop" | "kiosk" | "bay";
}

const MAROON = 0x6a3f39;
const GREEN = 0x5f8d74;
const TEAL = 0x4f8d90;
const WHITE = 0xd5d2c8;

const BASE: HousePalette = {
  wall: 0xc4bba6,
  yard: 0xc8bfa9,
  trim: WHITE,
  strip: 0x9c9285,
  stair: 0xbdb5a4,
  plinth: 0x7a675a,
  accent: "none",
  accentColor: GREEN,
  brick: 0.15,
  door: "brown",
};

function house(changes: Partial<HousePalette>): HousePalette {
  return { ...BASE, ...changes };
}

const CONCRETE = { wall: 0xb5b2a8, yard: 0xb3b1a8, strip: 0x8d8a83, stair: 0xa8a59b, plinth: 0x6b6862 };
const ORANGE = { wall: 0xcf9a63, yard: 0xd2965a, strip: 0xa3664c, stair: 0xd6bb7f, plinth: MAROON };
const BEIGE = { wall: 0xcfbf9f, yard: 0xd2c19e, strip: 0xa9825f, stair: 0xddd3bd };
const PALE = { wall: 0xcbc9c0, yard: 0xd0cec5, strip: 0xa3a097, stair: 0xc3c1b8 };

const HOUSES: Readonly<Record<string, HousePalette>> = {
  "1": house({ wall: 0xcbb27a, yard: 0xccb482, stair: 0xc79c8d, strip: 0xb98476, door: "blue" }),
  "2": house({ ...BEIGE, wall: 0xcfa77a, yard: 0xc99a88, stair: 0xd0ab7e }),
  "3": house({ ...ORANGE, stair: 0xd8cba6, accent: "panels", accentColor: GREEN, brick: 0.1, door: "green" }),
  "4": house({ ...CONCRETE, accent: "panels", accentColor: GREEN }),
  "5": house({ ...CONCRETE, accent: "panels", accentColor: GREEN, brick: 0.3, door: "blue" }),
  "6": house({ ...ORANGE, door: "teal" }),
  "7": house({ ...CONCRETE, wall: 0xc8bc9f, accent: "panels", accentColor: GREEN, brick: 0.3, plinth: MAROON }),
  "8": house({ ...CONCRETE, accent: "panels", accentColor: GREEN, brick: 0.2 }),
  "9": house({ ...PALE, stair: 0x9db6c1, accent: "dots", brick: 0.3, door: "blue" }),
  "10": house({ ...PALE, strip: 0x7d5a52, brick: 0.1, door: "blue" }),
  "11": house({ wall: 0xc9a896, yard: 0xd3a983, trim: 0xd9ccb9, strip: 0xa3796a, stair: 0xcfae8c, plinth: MAROON }),
  "12": house({ ...ORANGE, yard: 0xd68a43, stair: 0xdab868, door: "blue", northEnd: "mosaic" }),
  "13": house({ ...PALE, stair: 0xd5c48c, accent: "dots", brick: 0.35, door: "blue", northEnd: "stars" }),
  "15": house({ ...ORANGE, accent: "dots", brick: 0.3 }),
  "16": house({ ...PALE, wall: 0xd2cbb8, brick: 0.4 }),
  "17": house({
    wall: 0xc4a35f, yard: 0xb3b1a8, trim: 0xb06f48, strip: 0xcfc8b9, stair: 0xa8a59b,
    plinth: 0x7c4438, accent: "panels", accentColor: GREEN,
  }),
  "18": house({ ...CONCRETE, accent: "panels", accentColor: TEAL, brick: 0.3, door: "teal", northEnd: "bay" }),
  "19": house({ ...BEIGE, stair: 0xa9c0c8, accent: "diamonds", brick: 0.3, door: "blue" }),
  "21": house({ ...CONCRETE, stair: 0x97adb8, accent: "diamonds" }),
  "22": house({ ...ORANGE, yard: 0xd38a48, accent: "diamonds", door: "blue" }),
  "23": house({ wall: 0xc4bba9, yard: 0xaaa59b, strip: 0x663a36, stair: 0x9c978d, plinth: MAROON, brick: 0.5 }),
  "24": house({ ...PALE, stair: 0xa3bccb, brick: 0.4 }),
  "25": house({ ...ORANGE, wall: 0xcda65f, stair: 0xd9bd6f }),
  "26": house({ ...PALE, yard: 0xc5cec1, accent: "diamonds", door: "blue" }),
  "27": house({ ...BEIGE, stair: WHITE, plinth: MAROON }),
  "29": house({ ...PALE, wall: 0xd2c69c, brick: 0.35 }),
  "30": house({ ...PALE, accent: "dots", door: "green" }),
  "31": house({ ...BEIGE, wall: 0x9db7c6, plinth: MAROON, door: "blue" }),
  "32": house({ ...PALE, accent: "dots", door: "green" }),
  "33": house({ ...CONCRETE, yard: 0xbdb39c }),
  "34": house({ ...ORANGE, wall: 0xd2a683, yard: 0xd4a983, stair: WHITE, accent: "dots", northEnd: "shop" }),
  "35": house({ ...CONCRETE, yard: 0xbfb59f, brick: 0.2, northEnd: "kiosk" }),
  "36": house({ ...BEIGE, yard: 0xd0a865, plinth: MAROON }),
  "36а": house({ ...PALE, stair: WHITE, accent: "diamonds", brick: 0.85 }),
  "37": house({ ...BEIGE, accent: "panels", accentColor: 0x8a9aa4 }),
  "38": house({ ...CONCRETE, yard: 0xc2b69c }),
  "40": house({ wall: 0xd6a17a, yard: 0xd6a17a, stair: 0xddd6ca, strip: 0xddd6ca, plinth: 0x87545a }),
};
const SMALL_HOUSE = house({ wall: 0xd0a184, yard: 0xd19c79, stair: 0xd9bca0 });

const SECTION_LOOKS: ReadonlyArray<Partial<HousePalette>> = [
  { ...CONCRETE, brick: 0.2 },
  { ...PALE, accent: "dots", brick: 0.3, door: "blue" },
  { ...ORANGE, brick: 0.15 },
  { ...BEIGE, plinth: MAROON },
  { ...CONCRETE, accent: "panels", accentColor: GREEN, brick: 0.3, door: "green" },
  { ...PALE, yard: 0xc5cec1, accent: "diamonds", door: "blue" },
  { ...BEIGE, wall: 0xcfa77a, yard: 0xc99a88, stair: 0xd0ab7e, brick: 0.4 },
  { ...CONCRETE, yard: 0xbdb39c, accent: "panels", accentColor: TEAL, door: "teal" },
  { ...PALE, wall: 0xd2cbb8, stair: 0xa3bccb, brick: 0.45 },
  { ...ORANGE, wall: 0xd2a683, yard: 0xd4a983, stair: WHITE, accent: "dots" },
  { ...PALE, wall: 0xd6d4cc, yard: 0xd2d0c8, stair: 0xe3cc78, plinth: 0xb9b7b0, brick: 0.1 },
  { wall: 0xb7cfc6, yard: 0xb7cfc6, strip: 0x8fa9a0, stair: 0xdcdcd4, plinth: 0xa9bdb6, brick: 0.25, door: "blue" },
  { wall: 0xdda552, yard: 0xdca650, strip: 0xc98f3f, stair: 0xe2e0d8, plinth: 0xb98848, brick: 0.05, door: "blue" },
  { wall: 0xcfb28f, yard: 0xb58061, strip: 0xc9a988, stair: 0xc4b09a, plinth: 0xb07f72, brick: 0.4 },
  { ...CONCRETE, yard: 0xc1805c, stair: 0xb5b2a8, brick: 0.45, door: "blue" },
  { ...CONCRETE, wall: 0xc7845f, yard: 0xbdb39c, brick: 0.35, door: "teal" },
  { wall: 0xc0b7a4, yard: 0xc39a82, strip: 0x9a8b7c, stair: 0xb9b2a4, plinth: 0x7d766b, brick: 0.5 },
  { wall: 0xcdbb9b, yard: 0xc9b897, strip: 0xb9a888, stair: 0xd5c8ae, plinth: 0x3a3735, brick: 0.1 },
  { wall: 0xd99a72, yard: 0xd49468, strip: 0xa35a48, stair: 0xddc6a8, plinth: 0x9b8f82, brick: 0.2 },
  { wall: 0xc4ccd0, yard: 0xbd9a80, strip: 0xd5d2c8, stair: 0xa9c3cf, plinth: 0x6a2f33, brick: 0.6, door: "blue" },
  { wall: 0xb9b5ab, yard: 0xcfa189, strip: 0xd9d4c8, stair: 0xd9d4c8, plinth: 0xb98c84, accent: "panels", accentColor: 0x6d2c40, brick: 0.45, door: "blue" },
  { wall: 0xa88a78, yard: 0xcdbdb2, stair: 0xd8d4ca, accent: "panels", accentColor: 0xc9674a, brick: 0.3, door: "blue" },
  { wall: 0xb8b0a0, yard: 0xc9c6bd, strip: 0x9c9285, stair: 0xbcb7ab, brick: 0.3 },
  { ...CONCRETE, wall: 0xb0a898, yard: 0xb9b2a4, brick: 0.3 },
  { wall: 0xd8cda4, yard: 0xd3c79d, strip: 0xb6ab86, stair: 0xd9d2b6, plinth: 0x8a857a },
  { ...CONCRETE, wall: 0xc6c5bf, yard: 0xc6c5bf, strip: 0x8f8d88, stair: 0xd5c795, plinth: 0xaeaca5 },
  { wall: 0xc4a684, yard: 0xc09f79, strip: 0x8e6d55, stair: 0xd0bea0, plinth: MAROON, brick: 0.3 },
];
const PLAIN_WALLS = [0xd3cbb6, 0xc9c4b8, 0xd8cfae, 0xc8a98a, 0xb9b6ac, 0xd9d3c4, 0xbfc7c4, 0xcdb48c, 0xb98f78, 0xdedacd];

export function sectionLook(index: number): Partial<HousePalette> {
  return SECTION_LOOKS[index % SECTION_LOOKS.length]!;
}

export function plainWall(index: number): number {
  return PLAIN_WALLS[index % PLAIN_WALLS.length]!;
}

export function housePalette(number: string): HousePalette {
  return HOUSES[number] ?? (number.startsWith("39") ? SMALL_HOUSE : BASE);
}
