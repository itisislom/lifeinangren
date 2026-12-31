import * as THREE from "three";
import type { BuildingData, BuildingLook } from "../../types";
import { type Accent, type Door, type HousePalette, housePalette, plainWall, sectionLook } from "./housePalettes";

export type FacadeKind = BuildingLook["facade"];
export type RoofKind = "flat" | "gable" | "hip";

export interface BuildingStyle {
  readonly facade: FacadeKind;
  readonly roof: RoofKind;
  readonly wall: THREE.Color;
  readonly trim: THREE.Color;
  readonly strip: THREE.Color;
  readonly plinth: THREE.Color;
  readonly yard: THREE.Color;
  readonly stair: THREE.Color;
  readonly accent: Accent;
  readonly accentColor: THREE.Color;
  readonly brick: number;
  readonly door: Door;
  readonly roofColor: THREE.Color;
  readonly northEnd: HousePalette["northEnd"];
}

export interface BuildingSpec {
  readonly id: string;
  readonly style: BuildingStyle;
  readonly height: number;
  readonly seed: number;
}

const FLAT_ROOF = 0xc3c1b9;
const BROWN_ROOF = 0x6f4a42;
const RED_ROOF = 0x8a4a40;
const PINK_ROOF = 0xa5605c;
const BLUE_ROOF = 0x9fb9cc;
const GREEN_ROOF = 0x86ab98;
const TOWER_HEIGHT = 20;

const TOWER: Partial<HousePalette> = { wall: 0xb9b6b0, trim: 0x4f8d90, strip: 0xccd3cf, plinth: 0x8a5746 };
const WARM_TOWER: Partial<HousePalette> = {
  wall: 0xc89a86, trim: 0xb4b9b7, strip: 0xccd3cf, plinth: 0x7d8d98, yard: 0xa3adb3, accent: "diamonds",
};
const WARM_TOWERS: ReadonlySet<string> = new Set(["20", "20а"]);
const PUBLIC: Partial<HousePalette> = { wall: 0xd3cbb6, trim: 0xe0dacb, strip: 0xa9825f, plinth: 0x837767 };
const PUBLIC_WALLS: Readonly<Record<string, number>> = {
  "way/211480637": 0x74aba6,
  "way/211480654": 0xcfc9b4,
  "way/317616353": 0xc3cfd2,
  "way/211480603": 0xdad8d0,
};

const KINDERGARTENS: ReadonlySet<string> = new Set(["way/211480637", "way/211480654", "way/317616353"]);

const ROOFS = [0x9b9c98, 0x8d8f8d, BROWN_ROOF, 0xa3a39c, GREEN_ROOF, 0x96938b, RED_ROOF, 0xa9aaa5, BLUE_ROOF, 0x8f8a80] as const;

const GABLE_ROOFS: Readonly<Record<string, number>> = {
  "11": PINK_ROOF,
  "23": BROWN_ROOF,
  "25": BROWN_ROOF,
};
const HIP_ROOFS: Readonly<Record<string, number>> = {
  "way/317616353": BLUE_ROOF,
  "way/211480637": RED_ROOF,
  "way/211480603": GREEN_ROOF,
};

export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

export function randomFrom(seed: number, index: number): number {
  let value = Math.imul(seed ^ Math.imul(index + 1, 0x9e3779b1), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
}

function paletteOf({ facade, palette, wallColor }: BuildingLook): HousePalette {
  const base = housePalette("");
  const own = wallColor === undefined ? {} : { wall: wallColor, yard: wallColor };
  if (facade === "sections") return { ...base, ...sectionLook(palette), ...own };
  if (facade === "tower") return { ...base, ...(palette % 3 === 0 ? WARM_TOWER : TOWER), ...own };
  return { ...base, ...PUBLIC, wall: plainWall(palette), ...own };
}

export function describeBuilding({ id, houseNumber, height, look }: BuildingData): BuildingSpec {
  if (look) {
    const pitched = look.roofColor ?? ROOFS[look.palette % ROOFS.length]!;
    return { id, height, seed: hashString(id), style: toStyle(look.facade, look.roof, paletteOf(look), look.roof === "flat" ? FLAT_ROOF : pitched) };
  }
  const number = houseNumber ?? "";
  const isTower = height >= TOWER_HEIGHT;
  const isHouse = houseNumber !== null && height >= 12;
  const facade: FacadeKind = isTower ? "tower" : isHouse ? "sections" : KINDERGARTENS.has(id) ? "kindergarten" : "plain";
  const palette: HousePalette = {
    ...housePalette(number),
    ...(isTower ? (WARM_TOWERS.has(number) ? WARM_TOWER : TOWER) : isHouse ? {} : PUBLIC),
    ...(PUBLIC_WALLS[id] === undefined ? {} : { wall: PUBLIC_WALLS[id] }),
  };
  const roof: RoofKind = GABLE_ROOFS[number] && !isTower ? "gable" : HIP_ROOFS[id] ? "hip" : "flat";
  const roofColor =
    (roof === "gable" ? GABLE_ROOFS[number] : roof === "hip" ? HIP_ROOFS[id] : undefined) ?? FLAT_ROOF;
  return { id, seed: hashString(id), height, style: toStyle(facade, roof, palette, roofColor) };
}

function toStyle(facade: FacadeKind, roof: RoofKind, palette: HousePalette, roofColor: number): BuildingStyle {
  return {
    facade,
    roof,
    wall: new THREE.Color(palette.wall),
    trim: new THREE.Color(palette.trim),
    strip: new THREE.Color(palette.strip),
    plinth: new THREE.Color(palette.plinth),
    yard: new THREE.Color(palette.yard),
    stair: new THREE.Color(palette.stair),
    accent: palette.accent,
    accentColor: new THREE.Color(palette.accentColor),
    brick: palette.brick,
    door: palette.door,
    northEnd: palette.northEnd,
    roofColor: new THREE.Color(roofColor),
  };
}
