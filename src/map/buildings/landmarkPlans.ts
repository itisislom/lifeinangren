export type WallKind = "blind" | "classes" | "yard" | "entrance" | "mural" | "panels" | "ribbon" | "gym" | "passage" | "booth" | "court" | "canteen" | "toilet";

export interface LandmarkPlan {
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  readonly width: number;
  readonly height: number;
  readonly floors: number;
  readonly roof: "flat" | "gable" | "hip";
  readonly roofColor: number;
  readonly wall: number;
  readonly walls: readonly [left: WallKind, end: WallKind, right: WallKind, start: WallKind];
  readonly level?: readonly [x: number, z: number];
}

export const REPLACED_FOOTPRINTS: ReadonlySet<string> = new Set(["way/211480910", "relation/3321817"]);

const CREAM = 0xe6d3a6;
const PALE = 0xc6c3b8;
const SLATE = 0xd6d4cc;
const BEIGE_SHEET = 0xd3cbb6;
const RED_SHEET = 0x94473e;
const ENTRANCE_LEVEL = [-103, 39] as const;

const school = { height: 7, floors: 2, wall: CREAM, level: ENTRANCE_LEVEL } as const;

export const LANDMARKS: readonly LandmarkPlan[] = [
  { ...school, from: [-189.1, -16.2], to: [-146, -42.3], width: 9, roof: "gable", roofColor: SLATE, walls: ["classes", "blind", "classes", "classes"] },
  { ...school, from: [-146.5, -47], to: [-133.3, -24], width: 10, roof: "gable", roofColor: SLATE, walls: ["classes", "blind", "court", "classes"] },
  { ...school, from: [-175.7, 7.2], to: [-133, -18.2], width: 9.4, roof: "gable", roofColor: SLATE, walls: ["classes", "blind", "classes", "classes"] },
  { ...school, from: [-133.6, -24.4], to: [-102, 31], width: 11.6, height: 7.7, roof: "hip", roofColor: BEIGE_SHEET, walls: ["classes", "blind", "court", "blind"] },
  { ...school, from: [-162.5, 30], to: [-117, 2.7], width: 9.8, roof: "hip", roofColor: BEIGE_SHEET, walls: ["classes", "blind", "classes", "classes"] },
  { ...school, from: [-149, 52.6], to: [-103, 26.4], width: 10.8, roof: "hip", roofColor: BEIGE_SHEET, walls: ["classes", "blind", "yard", "toilet"] },
  { ...school, from: [-101.6, 31.2], to: [-94.6, 43], width: 9.6, height: 6.9, roof: "flat", roofColor: SLATE, walls: ["classes", "blind", "entrance", "blind"] },
  { ...school, from: [-95.9, 50], to: [-79.4, 40.1], width: 12.2, height: 7.8, roof: "flat", roofColor: PALE, walls: ["classes", "blind", "canteen", "mural"] },
  { ...school, from: [-79.4, 40.1], to: [-63.6, 30.6], width: 12, height: 7.1, roof: "flat", roofColor: SLATE, walls: ["classes", "panels", "canteen", "blind"] },
  { ...school, from: [-93, -2.9], to: [-73.5, 30], width: 13, roof: "flat", roofColor: SLATE, wall: PALE, walls: ["ribbon", "blind", "gym", "blind"], level: [-93, -3] },
  { ...school, from: [-103, 17.4], to: [-88, 9], width: 6, height: 3.8, floors: 1, roof: "flat", roofColor: PALE, walls: ["blind", "blind", "passage", "blind"] },
  { from: [-132.3, 87.8], to: [-128.9, 85.8], width: 3.2, height: 2.7, floors: 1, roof: "hip", roofColor: 0x70453a, wall: 0xd9d7cf, walls: ["blind", "booth", "booth", "booth"] },
  { from: [-217, -27], to: [-190, -42], width: 13, height: 4.4, floors: 1, roof: "gable", roofColor: RED_SHEET, wall: 0xcfc7b4, walls: ["classes", "blind", "classes", "blind"] },
  { from: [-41.8, -138.5], to: [-26.2, -147.5], width: 11, height: 4, floors: 1, roof: "flat", roofColor: 0xdedcd5, wall: 0xc9c3b3, walls: ["classes", "blind", "blind", "blind"] },
];
