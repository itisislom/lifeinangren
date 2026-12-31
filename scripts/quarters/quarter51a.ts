import { readFile } from "node:fs/promises";
import type { ScenePoint } from "../../src/types";
import type { ExtraBuilding, HouseFix, QuarterPlan, Shed } from "./quarterPlan";

const ALONG = -Math.PI / 6;
const ACROSS = Math.PI / 3;
const U = { x: Math.cos(ALONG), z: Math.sin(ALONG) };
const V = { x: -U.z, z: U.x };
const NORTH = { x: -V.x, z: -V.z };
const SOUTH = V;
const EAST = U;
const WEST = { x: -U.x, z: -U.z };

const RED = 0xa04a4f;
const GREY = 0xa9a79f;
const BROWN = 0x6d5a58;
const GREEN = 0x5f7a72;
const NAVY = 0x3f4468;
const WHITE = 0xd6d6d0;
const PINK = 0xc9a3ae;
const OCHRE_WALL = 0xd6ab62;
const YELLOW_WALL = 0xd9bf7e;
const CREAM_WALL = 0xd8d0ab;
const PEACH_WALL = 0xcfae8f;
const LIGHT_WALL = 0xcfccc1;
const ROSE_WALL = 0xc4a08c;
const LIGHT_BLUE = 0xbfd3dc;

const points = (...list: ReadonlyArray<readonly [x: number, z: number]>): ScenePoint[] => list.map(([x, z]) => ({ x, z }));

function rectangle(x: number, z: number, along: number, across: number): ScenePoint[] {
  const at = (u: number, v: number): ScenePoint => ({
    x: x + (U.x * u * along + V.x * v * across) / 2,
    z: z + (U.z * u * along + V.z * v * across) / 2,
  });
  return [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
}

const closed = (ring: readonly ScenePoint[]): ScenePoint[] => [...ring, ring[0]!];

const HOUSES: Readonly<Record<string, HouseFix>> = {
  "way/211480794": { yard: SOUTH, palette: 1, wallColor: LIGHT_WALL },
  "way/211480708": { yard: SOUTH, palette: 0, wallColor: LIGHT_WALL },
  "way/211480613": { yard: SOUTH, height: 27, palette: 1, wallColor: CREAM_WALL },
  "way/211480577": { facade: "sections", yard: SOUTH, roof: "gable", roofColor: RED, palette: 8, wallColor: LIGHT_WALL },
  "way/211480667": { yard: SOUTH, palette: 8, wallColor: LIGHT_WALL },
  "way/211480600": { yard: SOUTH, roof: "gable", roofColor: RED, palette: 1, wallColor: LIGHT_WALL },
  "way/211480722": { yard: SOUTH, roof: "gable", roofColor: PINK, palette: 3, wallColor: LIGHT_WALL },
  "way/211480842": { yard: WEST, roof: "gable", roofColor: PINK, palette: 3, wallColor: LIGHT_WALL },
  "way/211480487": { yard: WEST, roof: "gable", roofColor: RED, palette: 9, wallColor: LIGHT_WALL },
  "way/211480894": { yard: WEST, roof: "gable", roofColor: RED, palette: 6, wallColor: YELLOW_WALL },
  "way/166557965": { yard: WEST, palette: 1, wallColor: OCHRE_WALL },
  "way/211480634": { yard: SOUTH, roof: "hip", roofColor: BROWN, palette: 1, wallColor: YELLOW_WALL },
  "way/211480520": { yard: NORTH, roof: "gable", roofColor: GREY, palette: 2, wallColor: PEACH_WALL },
  "way/211480557": { yard: NORTH, palette: 0, wallColor: PEACH_WALL },
  "way/211480909": { yard: NORTH, roof: "gable", roofColor: GREY, palette: 6, wallColor: ROSE_WALL },
  "way/211480792": { yard: NORTH, palette: 0, wallColor: LIGHT_WALL },
  "way/211480741": { yard: NORTH, palette: 3, wallColor: LIGHT_WALL },
  "way/211480507": { yard: NORTH, palette: 2, wallColor: OCHRE_WALL },
  "way/211480537": { yard: NORTH, palette: 3, wallColor: CREAM_WALL },
  "way/211480747": { yard: NORTH, palette: 0, wallColor: PEACH_WALL },
  "way/211480659": { yard: NORTH, palette: 6, wallColor: PEACH_WALL },
  "way/211480832": { yard: NORTH, palette: 2, wallColor: PEACH_WALL },
  "way/211480652": { yard: NORTH, palette: 9, wallColor: ROSE_WALL },
  "way/211480622": { yard: NORTH, palette: 3, wallColor: OCHRE_WALL },
  "way/211480691": { yard: EAST, roof: "gable", roofColor: GREY, palette: 3, wallColor: PEACH_WALL },
  "way/211480734": { yard: EAST, roof: "gable", roofColor: GREY, palette: 3, wallColor: PEACH_WALL },
  "way/211480788": { yard: EAST, palette: 8, wallColor: LIGHT_WALL },
  "way/211480874": { yard: SOUTH, palette: 6, wallColor: YELLOW_WALL },
  "way/211480839": { yard: NORTH, palette: 3, wallColor: OCHRE_WALL },
  "way/211480717": { yard: NORTH, palette: 6, wallColor: OCHRE_WALL },
  "way/211480686": { yard: NORTH, palette: 2, wallColor: OCHRE_WALL },
  "way/211480619": { roof: "hip", roofColor: GREEN, wallColor: 0xd8d3c0 },
  "way/211480499": { roof: "hip", roofColor: RED, wallColor: 0xe0d3b4, height: 6 },
  "relation/3321816": { roof: "hip", roofColor: RED, wallColor: 0xd9cfb2 },
};

const box = (
  id: string, x: number, z: number, along: number, across: number, height: number, look: Omit<ExtraBuilding, "id" | "at" | "size" | "height">,
): ExtraBuilding => ({ id: `drawn/51a-${id}`, at: { x, z }, size: [along, across], height, ...look });

const BUILDINGS: readonly ExtraBuilding[] = [
  box("polyclinic", -52.5, -279, 48, 15, 6.4, { facade: "plain", roof: "hip", roofColor: BROWN, wallColor: YELLOW_WALL, yard: SOUTH }),
  box("koohinoor", -101.5, -345, 11.5, 34, 6, { facade: "plain", roof: "gable", roofColor: 0x5a4f58, wallColor: 0xc9c4b8, yard: EAST }),
  box("tuning", -92, -304, 17, 13, 4.2, { facade: "plain", roof: "hip", roofColor: RED, wallColor: 0xcdb48c, yard: WEST }),
  box("long-white", -142, -359, 6.5, 24, 3.6, { facade: "plain", roof: "gable", roofColor: WHITE, wallColor: 0xc6c3b8, yard: WEST }),
  box("workshop", -115.5, -261.5, 14, 19, 4, { facade: "plain", roof: "flat", wallColor: 0xcfcbb8, yard: EAST }),
  box("dizayn-a", -97.5, -548, 20, 9.5, 4, { facade: "plain", roof: "flat", wallColor: 0xc9d1c0, yard: NORTH }),
  box("dizayn-b", -78, -558.5, 21, 11, 4.6, { facade: "plain", roof: "flat", wallColor: 0xd3cbb6, yard: NORTH }),
  box("blue-roof", 115, -509.5, 12.5, 23, 4, { facade: "plain", roof: "gable", roofColor: LIGHT_BLUE, wallColor: 0xd0cdc2, yard: WEST }),
  box("navy-a", -325.5, -131.5, 29, 15, 5.4, { facade: "plain", roof: "hip", roofColor: NAVY, wallColor: 0xddd6c2, yard: SOUTH }),
  box("navy-b", -328, -111, 12.5, 18, 5.4, { facade: "plain", roof: "hip", roofColor: NAVY, wallColor: 0xddd6c2, yard: EAST }),
  box("pool", -248, -160.5, 12, 22, 4.6, { facade: "blank", roof: "gable", roofColor: 0x9fd0d6, wallColor: 0xc3cfd2 }),
];

const shed = (x: number, z: number, length: number, depth: number, height: number, angle: number, wall: number, roof: number, door: Shed["door"]): Shed =>
  ({ at: { x, z }, size: [length, depth, height], angle, wall, roof, door });

const SHEDS: readonly Shed[] = [
  shed(-275, -256, 21, 5.6, 3, ALONG + Math.PI, 0xd8d3c0, RED, null),
  shed(-236.5, -281.5, 20, 5.6, 3, ALONG + Math.PI, 0xd8d3c0, RED, null),
  shed(9, -396.5, 5, 5, 2.8, ALONG, 0xe0d3b4, RED, null),
  shed(-164.5, -388.5, 16, 5, 3, ACROSS, 0xbdb9ae, 0x5c6468, "brown"),
  shed(-153, -390, 9, 7, 2.8, ALONG, 0xb5b0a4, 0xb9bdbd, "blue"),
  shed(-96, -287.5, 9, 6, 2.8, ALONG, 0xb0aa9c, 0xa9adb5, "teal"),
  shed(46.5, -340, 8, 5.5, 2.7, ALONG, 0xb8b2a2, WHITE, "brown"),
  shed(-62, -471, 13, 4.5, 2.7, ALONG + Math.PI, 0xa49d92, 0x6f625e, "brown"),
  shed(101, -538, 4.5, 4, 2.6, ACROSS, 0xc5c1b4, WHITE, "blue"),
  shed(-396.5, -249, 8, 5.5, 2.6, ALONG, 0xb5ad9d, WHITE, "brown"),
  shed(-381, -257, 7, 6, 2.6, ALONG, 0xaaa79c, WHITE, "blue"),
  shed(-407, -249.5, 6, 4, 2.6, ALONG, 0xaaa79c, WHITE, "green"),
  shed(-311.5, -167, 5, 5, 2.6, ACROSS, 0xb5ad9d, WHITE, "brown"),
  shed(-453, -179, 4, 4, 2.8, ALONG, 0xa8b7a2, RED, null),
  shed(-273.5, -402.5, 4.5, 4.5, 2.8, ALONG, 0xa8b7a2, RED, null),
];

const TEAL = 0x2f8074;
const BLUE = 0x3f8fae;
const BLOCK = 0xa9a59c;
const LIGHT_BLOCK = 0xcfccc0;

export async function loadQuarter51a(): Promise<QuarterPlan> {
  const trees = JSON.parse(await readFile(new URL("./quarter51aTrees.json", import.meta.url), "utf8")) as number[];
  return {
    area: points([-640, -292], [96, -712], [292, -374], [-432, 62]),
    houses: HOUSES,
    roads: {
      "way/1591426636": points([-414, -229], [-363, -258.5], [-351, -253], [-341.8, -237.5], [-325.8, -210.5], [-319, -195]),
      "way/1240099068": points([219, -500], [207, -492], [195, -483], [167, -470], [158, -470], [151, -475], [148, -479], [115, -533], [103, -553]),
      "way/1584564447": points([-241, -492], [-214, -448], [-192, -414], [-166, -370], [-132, -312], [-126, -302], [-84, -235], [-79.5, -228], [-71.5, -225], [-27.5, -251.5], [-21, -250], [-18, -243], [3, -215]),
      "way/1584564445": points([-166, -370], [-149, -376], [-131, -376.5], [-112, -372], [-103, -372], [-90, -350], [-83, -331], [30, -394]),
    },
    removed: new Set(["way/1275420050"]),
    buildings: BUILDINGS,
    garages: [
      { from: [-398, -231], to: [-363, -251], depth: 7, doubled: false },
      { from: [-383, -208], to: [-350, -227.5], depth: 7, doubled: false },
      { from: [-353, -231], to: [-337, -204], depth: 14, doubled: true },
      { from: [-367, -178.5], to: [-335, -197], depth: 13, doubled: true },
      { from: [-354, -160], to: [-324, -177.5], depth: 13, doubled: true },
      { from: [-322, -212.5], to: [-304.5, -222.6], depth: 13, doubled: true },
      { from: [-341, -256], to: [-326.5, -230.5], depth: 8, doubled: false },
      { from: [-349, -226.5], to: [-360, -245.5], depth: 7, doubled: false },
      { from: [-10.5, -356.5], to: [38, -384], depth: 7, doubled: false },
      { from: [-27, -350], to: [-10.5, -321.5], depth: 14.5, doubled: true },
      { from: [-59.5, -324.5], to: [-33.5, -339.5], depth: 13, doubled: true },
      { from: [24, -343.5], to: [5, -332.5], depth: 6.5, doubled: false },
      { from: [41, -356.5], to: [27.5, -348.7], depth: 6.5, doubled: false },
      { from: [-94.5, -381.5], to: [-73, -344.5], depth: 5.5, doubled: false },
      { from: [-165, -262.5], to: [-174.5, -279], depth: 6.5, doubled: false },
      { from: [-149, -235], to: [-160, -254], depth: 6.5, doubled: false },
      { from: [-194.5, -306], to: [-201.5, -318], depth: 6, doubled: false },
    ],
    sheds: SHEDS,
    pipes: [
      { kind: "yard", line: [[-16, -499], [97, -564.5]] },
      { kind: "yard", line: [[-22, -443], [7, -453], [44, -376], [144, -432]] },
      { kind: "yard", line: [[-233, -365], [-215, -335]] },
      { kind: "yard", line: [[-12, -275], [60, -316]] },
      { kind: "yard", line: [[-547, -229], [-551, -243], [-468, -287.5], [-404, -323], [-372, -340.5]] },
    ],
    lawns: [points([-315, -148], [-267, -176], [-243, -140], [-223, -112], [-297, -55], [-319, -95])],
    fenceless: [points([-347, -146], [-314, -152], [-298, -118], [-326, -92])],
    footings: Array.from({ length: 12 }, (_, i) => {
      const from = { x: -211 + i * 3 * U.x, z: -356 + i * 3 * U.z };
      return { from, to: { x: from.x + V.x * 14, z: from.z + V.z * 14 }, width: 0.5, height: 0.45 };
    }),
    paved: [
      rectangle(-161.5, -329, 24, 40),
      rectangle(6, -492, 24, 15),
      points([-222, -441], [-204, -450], [-187, -424], [-206, -414]),
      points([-9, -347], [38, -374], [45, -361], [-3, -333]),
      points([-394, -222], [-364, -240], [-354, -224], [-385, -206]),
      points([-370, -199], [-347, -213], [-338, -201], [-366, -185]),
    ],
    fences: [
      { kind: "blocks", color: LIGHT_BLOCK, line: points([-182, -341.5], [-162, -353]) },
      { kind: "rails", color: TEAL, line: points([-162, -353], [-141, -317.5], [-161.5, -305.5]) },
      { kind: "rails", color: TEAL, line: points([-182, -341.5], [-161.5, -305.5]) },
      { kind: "bars", color: BLUE, line: closed(points([-81, -283], [-42, -305.5], [-20.5, -271], [-65, -245.5])) },
      { kind: "parapet", color: BLUE, line: closed(points([-92.5, -405], [-11, -452], [15, -407], [-66.5, -360])) },
      { kind: "blocks", color: LIGHT_BLOCK, line: points([-315, -149], [-266, -176], [-243, -140]) },
      { kind: "masonry", color: BLOCK, line: points([-318, -146], [-303, -118], [-317, -108]) },
      { kind: "garden", color: BLUE, line: points([-420, -73], [-374, -99.5]) },
    ],
    playgrounds: points([-448, -190], [-404, -306], [-508, -260], [-262, -404], [55, -597], [-393, -66], [-112, -478], [70, -520], [66, -452], [-520, -160]),
    trashStations: [
      { left: { x: -45.5, z: -486 }, right: { x: -55.6, z: -480.2 }, depth: 5, roof: 0xa9d3b4, trim: 0x5d8a70, hasLaundry: false },
    ],
    trashCorners: [{ to: { x: -106.5, z: -285 }, from: { x: -101.5, z: -276.4 }, bins: [2.6, 6.6] }],
    trees,
  };
}
