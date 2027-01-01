import { readFile } from "node:fs/promises";
import type { StoneBlock } from "../../src/map/details/layout";
import type { YardItem } from "../../src/map/details/playground";
import type { ScenePoint } from "../../src/types";
import type { ExtraBuilding, HouseFix, QuarterPlan, QuarterStreet, Shed } from "./quarterPlan";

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
  "way/211480600": { yard: SOUTH, roof: "gable", roofColor: RED, palette: 24 },
  "way/211480722": { yard: SOUTH, height: 15.4, roof: "gable", roofColor: PINK, palette: 25 },
  "way/211480842": { yard: WEST, height: 15.4, roof: "gable", roofColor: PINK, palette: 10 },
  "way/211480487": { yard: WEST, height: 15.4, roof: "gable", roofColor: RED, palette: 11 },
  "way/211480894": { yard: WEST, height: 15.4, roof: "hip", roofColor: RED, palette: 12 },
  "way/166557965": { yard: WEST, palette: 1, wallColor: OCHRE_WALL },
  "way/211480634": { yard: SOUTH, roof: "hip", roofColor: BROWN, palette: 1, wallColor: YELLOW_WALL },
  "way/211480520": { yard: NORTH, roof: "gable", roofColor: GREY, palette: 13 },
  "way/211480557": { yard: NORTH, palette: 14 },
  "way/211480909": { yard: NORTH, roof: "gable", roofColor: GREY, palette: 15 },
  "way/211480792": { yard: NORTH, palette: 16 },
  "way/211480741": { yard: NORTH, palette: 17 },
  "way/211480507": { yard: NORTH, palette: 18 },
  "way/211480537": { yard: NORTH, palette: 3, wallColor: CREAM_WALL },
  "way/211480747": { yard: NORTH, palette: 23 },
  "way/211480659": { yard: NORTH, palette: 22 },
  "way/211480832": { yard: NORTH, palette: 2, wallColor: PEACH_WALL },
  "way/211480652": { yard: NORTH, palette: 20 },
  "way/211480622": { yard: NORTH, palette: 3, wallColor: OCHRE_WALL },
  "way/211480691": { yard: EAST, roof: "gable", roofColor: GREY, palette: 21 },
  "way/211480734": { yard: EAST, roof: "gable", roofColor: GREY, palette: 19 },
  "way/211480788": { yard: EAST, palette: 26 },
  "way/211480874": { yard: SOUTH, palette: 6, wallColor: 0xd9a266 },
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
  box("polyclinic", -65, -271.5, 48, 15, 10, { facade: "plain", roof: "hip", roofColor: BROWN, wallColor: 0xd6bd8e, yard: SOUTH }),
  box("koohinoor", -115.5, -341.6, 11.5, 24, 7.4, { facade: "plain", roof: "gable", roofColor: 0x5a4f58, wallColor: 0xcfccc2, yard: EAST }),
  box("nurchi", -106.7, -326.4, 12.5, 10.4, 3.9, { facade: "plain", roof: "flat", wallColor: 0xcbbd9f, yard: SOUTH }),
  box("first-annex", 95.6, -596.9, 13, 5, 3.9, { facade: "plain", roof: "flat", wallColor: 0xc4b6ae, yard: SOUTH }),
  box("bank", 208, -412.6, 12, 10, 4.2, { facade: "plain", roof: "flat", wallColor: 0xd2d1ca, yard: WEST }),
  box("transformer", 165.5, -348, 14, 5, 3.4, { facade: "blank", roof: "gable", roofColor: 0x3f7f78, wallColor: 0xd5d1c4 }),
  box("tuning", -103.5, -296.5, 17, 13, 4.2, { facade: "plain", roof: "gable", roofColor: RED, wallColor: 0x2f3740, yard: WEST }),
  box("long-white", -153, -353, 7.5, 25, 3.6, { facade: "plain", roof: "gable", roofColor: WHITE, wallColor: 0xc6c3b8, yard: WEST }),
  box("workshop", -127, -254, 14, 19, 4, { facade: "plain", roof: "flat", wallColor: 0xcfcbb8, yard: EAST }),
  box("dizayn-a", -109, -540.5, 20, 9.5, 4, { facade: "plain", roof: "flat", wallColor: 0xc9d1c0, yard: NORTH }),
  box("dizayn-b", -89.5, -551, 21, 11, 4.6, { facade: "plain", roof: "flat", wallColor: 0xd3cbb6, yard: NORTH }),
  box("blue-roof", 109, -508, 12.5, 21, 6.4, { facade: "plain", roof: "flat", wallColor: 0xc9bfa6, yard: NORTH }),
  box("navy-a", -337, -124, 29, 15, 5.4, { facade: "plain", roof: "hip", roofColor: NAVY, wallColor: 0xddd6c2, yard: SOUTH }),
  box("navy-b", -339.5, -103.5, 12.5, 18, 5.4, { facade: "plain", roof: "hip", roofColor: NAVY, wallColor: 0xddd6c2, yard: EAST }),
  box("pool", -259.5, -153, 12, 22, 4.6, { facade: "blank", roof: "gable", roofColor: 0x9fd0d6, wallColor: 0xc3cfd2 }),
];

const shed = (x: number, z: number, length: number, depth: number, height: number, angle: number, wall: number, roof: number, door: Shed["door"]): Shed =>
  ({ at: { x, z }, size: [length, depth, height], angle, wall, roof, door });

const SHEDS: readonly Shed[] = [
  shed(-286.5, -248.5, 21, 5.6, 3, ALONG + Math.PI, 0xd8d3c0, RED, null),
  shed(-248, -274, 20, 5.6, 3, ALONG + Math.PI, 0xd8d3c0, RED, null),
  shed(-2.5, -389, 5, 5, 2.8, ALONG, 0xe0d3b4, RED, null),
  shed(-176, -381, 16, 5, 3, ACROSS, 0xbdb9ae, 0x5c6468, "brown"),
  shed(-164.5, -382.5, 9, 7, 2.8, ALONG, 0xb5b0a4, 0xb9bdbd, "blue"),
  shed(-107.5, -280, 9, 6, 2.8, ALONG, 0xb0aa9c, 0xa9adb5, "teal"),
  shed(35, -332.5, 8, 5.5, 2.7, ALONG, 0xb8b2a2, WHITE, "brown"),
  shed(-73.5, -463.5, 13, 4.5, 2.7, ALONG + Math.PI, 0xa49d92, 0x6f625e, "brown"),
  shed(89.5, -530.5, 4.5, 4, 2.6, ACROSS, 0xc5c1b4, WHITE, "blue"),
  shed(-408, -241.5, 8, 5.5, 2.6, ALONG, 0xb5ad9d, WHITE, "brown"),
  shed(-392.5, -249.5, 7, 6, 2.6, ALONG, 0xaaa79c, WHITE, "blue"),
  shed(-418.5, -242, 6, 4, 2.6, ALONG, 0xaaa79c, WHITE, "green"),
  shed(-323, -159.5, 5, 5, 2.6, ACROSS, 0xb5ad9d, WHITE, "brown"),
];

const TEAL = 0x2f8074;
const BLUE = 0x3f8fae;
const BLOCK = 0xa9a59c;
const LIGHT_BLOCK = 0xcfccc0;

const BARE: readonly string[] = [
  "way/799611790", "way/799611791", "way/1240099063", "way/1240099064", "way/1240099065", "way/1240099066", "way/1240099067",
  "way/1584564442", "way/1584564443", "way/1584564444", "way/1584564445", "way/1584564446",
  "way/1591426632", "way/1591426633", "way/1591426634", "way/1591426635", "way/1591426636", "way/1591426637", "way/1591426638",
  "way/1591426639", "way/1591426640",
];

const ROADS: Readonly<Record<string, readonly ScenePoint[]>> = {
  ...Object.fromEntries(BARE.map((id) => [id, []])),
  "way/127721212": points([-431.7, 69.4], [-444.1, 48.4], [-462, 20], [-573, -151], [-627, -244], [-638.1, -278.9]),
  "way/257435536": points([-300.2, -37], [-312, -57], [-322, -62], [-331, -73], [-340, -87], [-350, -103], [-358, -117], [-366, -133], [-375, -152], [-387, -172], [-400, -193], [-412, -213], [-421, -232]),
  "way/1240099068": points([219, -500], [207, -492], [195, -485], [176, -476.5], [162.5, -468.5]),
  "way/1240099069": points([-85, -586], [-76, -567.5], [-63, -546], [-55, -533], [-45, -513], [-33, -490], [-25, -470], [-12, -445], [3, -423], [17, -400], [28, -385], [37, -369], [45, -352], [53, -335], [64, -318], [77, -304], [91, -297], [103.3, -276.4]),
  "way/1240100014": points([173.4, -318], [159, -338], [153.5, -346.5], [149, -349.5], [142, -346.5], [89, -314], [70, -311]),
  "way/1559133972": points([195.3, -331], [187.5, -344.6], [182.1, -353.8], [175, -366], [171, -380], [171, -395], [177, -410], [176, -428], [164, -451], [162.5, -468.5], [154.5, -474.5], [146, -482], [133.5, -501], [104, -551], [95.8, -566], [93, -582]),
  "way/1584564447": points([-241.4, -491.7], [-230, -470], [-214, -445], [-197, -414], [-184, -388], [-172, -363], [-163, -347], [-151, -329], [-143, -310], [-130, -294], [-115, -273], [-100, -246], [-88, -229], [-79.5, -226], [-71.5, -228.5], [-36, -249], [-23, -250], [-17.6, -243.4], [3.4, -215.2]),
};

const street = (id: string, ...line: ReadonlyArray<readonly [x: number, z: number]>): QuarterStreet => ({ id: `drawn/51a-${id}`, highway: "service", width: 4, line: points(...line) });
const walk = (id: string, width: number, ...line: ReadonlyArray<readonly [x: number, z: number]>): QuarterStreet => ({ id: `drawn/51a-${id}`, highway: "path", width, line: points(...line) });

const STREETS: readonly QuarterStreet[] = [
  street("bakery", [-96, -474], [-88, -484], [-70, -492], [-52, -500], [-41.5, -506]),
  street("yard-16", [-195.5, -411.3], [-188, -417.5], [-107, -467], [-96, -474]),
  street("yard-14", [-218, -452.5], [-212, -455.5], [-131, -504.5], [-119, -511], [-110, -497], [-96, -474]),
  street("bakery-gate", [-119, -511], [-129, -528], [-140.5, -548.5]),
  { ...street("koohinoor", [-96, -474], [-86, -462], [-84, -454], [-87, -438], [-96, -414], [-106, -390], [-112, -376], [-114, -366], [-107, -349], [-96, -331], [-83, -317], [-67, -308], [-55, -305], [-44, -297], [-34, -284], [-26, -268], [-23, -250]), width: 3.6 },
  { ...street("long-white", [-173, -365], [-160, -371], [-150, -373], [-133, -369], [-114, -366]), width: 3.2 },
  street("nurchi", [-89.5, -324], [-104, -314], [-117, -307], [-133, -298]),
  { ...street("garages-4", [-96, -331], [-80, -332.5], [-65, -339], [-47, -348.5], [-23, -362.5], [0, -376.5], [12, -383.5], [24, -391]), width: 3.2 },
  street("garage-court", [39.7, -364], [30, -361], [12, -350]),
  street("yard-33", [-28, -272], [-16, -279.5], [33, -307.5], [49, -317], [58, -327]),
  street("yard-32", [-23, -250], [61, -296], [74, -307]),
  street("yard-55", [-22, -618.5], [-8, -594], [3, -583.5], [57, -615.5], [66, -614.5], [81.5, -591], [93, -582]),
  street("yard-57", [3, -583.5], [-7, -578.5], [-58, -549.5], [-62, -544.5]),
  street("yard-4", [-47, -517], [-38, -522], [81, -591.5], [93, -582]),
  street("first-house", [93, -582], [106, -594.5], [122, -606], [135, -615]),
  street("yard-5", [-22, -463], [-3.8, -462.5], [84, -515], [100, -526], [117, -529]),
  street("yard-6", [10, -411], [29, -408], [146, -476.5], [154.5, -474.5]),
  street("yard-7", [46, -350], [60, -357], [148, -409], [160, -404], [171, -395]),
  street("yard-17", [-197, -414], [-208, -408.5], [-290, -360.5]),
  { ...walk("field-17", 3.2, [-290, -360.5], [-304, -352], [-311, -341], [-320, -329.5], [-327, -312], [-335, -292], [-345, -276], [-357, -264], [-366, -257]) },
  street("yard-15", [-214, -445], [-228, -445.5], [-311, -395.5], [-320, -394], [-328, -405], [-341, -434]),
  { ...walk("15-17", 3, [-311, -395.5], [-303, -378], [-290, -360.5]) },
  street("tower-18", [-396, -403], [-390, -383], [-381, -366], [-374, -349], [-366, -334], [-352, -322]),
  street("yard-19", [-374, -349], [-386, -345], [-468, -298], [-478, -288]),
  street("yard-20", [-478, -288], [-487, -292], [-572, -247.5], [-586, -240], [-598, -232], [-617.5, -226.5]),
  street("ekonom", [-500, -339], [-492, -312], [-484, -297], [-478, -288], [-472, -280], [-466, -267], [-462, -254], [-455, -244.5], [-444, -239.5], [-430, -236], [-421, -232]),
  street("yard-23", [-465, -264], [-452, -263.5], [-352, -322], [-343, -327], [-330, -331], [-320, -329.5]),
  street("yard-22", [-450, -242], [-525, -193.5], [-531, -184]),
  street("yard-21", [-572, -247.5], [-566, -238], [-531, -180], [-526, -174]),
  street("bakht-gate", [-526, -174], [-541, -168], [-560, -157], [-576, -156]),
  street("yard-25", [-526, -174], [-474, -84], [-471.5, -77], [-483, -71.5], [-494, -65], [-516, -63]),
  street("yard-27", [-471.5, -77], [-465, -85.5], [-377, -136], [-366, -133]),
  street("yard-26", [-512, -149], [-497, -146], [-483, -147.5], [-469, -156], [-411, -190], [-400, -193]),
  street("yard-28", [-471.5, -77], [-468, -72], [-437, -18], [-444, -6], [-462, 20]),
  street("yard-29", [-437, -18], [-430, -7.5], [-339, -63], [-331, -73]),
  street("garages-22", [-421, -232], [-411, -234.6], [-390, -245.2], [-374, -253.5], [-366, -257], [-361, -243], [-354, -231], [-348, -221], [-340, -205], [-335, -195.5], [-331, -189.7]),
  { ...street("garages-south", [-375, -152], [-358, -171], [-345, -180], [-322, -196], [-305, -208], [-280, -224], [-250, -243], [-225, -257], [-200, -271], [-177, -285], [-152, -301], [-143, -310]), width: 5 },
  { ...street("workshop", [-171, -288.5], [-173, -276], [-166, -261], [-153, -239]), width: 3.2 },
  walk("sadik-path", 1.8, [-186, -280], [-198, -300], [-205, -313], [-218, -320], [-242, -322], [-270, -331], [-295, -340], [-308, -346]),
];

const ring = (x: number, z: number, radius: number, sides: number): ScenePoint[] =>
  Array.from({ length: sides }, (_, i) => ({ x: x + Math.cos((i / sides) * Math.PI * 2) * radius, z: z + Math.sin((i / sides) * Math.PI * 2) * radius }));

const BASINS: ReadonlyArray<readonly ScenePoint[]> = [ring(-446, -124, 5.2, 8), rectangle(-404.5, -58.5, 13, 9), rectangle(-517, -237.5, 15, 9)];

const basinWalls = (): StoneBlock[] =>
  BASINS.flatMap((basin) => basin.map((from, i) => ({ from, to: basin[(i + 1) % basin.length]!, width: 0.32, height: 0.5 })));

const item = (kind: YardItem["kind"], x: number, z: number, angle: number, color: number, second = color): YardItem => ({ kind, at: { x, z }, angle, color, second });
const TOY_RED = 0xb23a30;
const TOY_YELLOW = 0xd6a62e;
const TOY_GREEN = 0x1f7f5c;

const YARD_ITEMS: readonly YardItem[] = [
  item("gazebo", -434.5, -290, ALONG, RED, 0x7c4438),
  item("gazebo", -393, -313, ALONG, RED, 0x7c4438),
  item("gazebo", -524, -266, ALONG, RED, 0x7c4438),
  item("gazebo", -465, -173, ALONG, RED, 0x7c4438),
  item("gazebo", -246, -424, ALONG, 0x7a4a44, 0x7c4438),
  item("elephant", -386, -84, ALONG, TOY_RED, TOY_YELLOW),
  item("ladder", -393, -78, ACROSS, TOY_RED, TOY_YELLOW),
  item("slide", -398, -71.5, ALONG, TOY_YELLOW, TOY_RED),
  item("elephant", -396, -138, ALONG + Math.PI, TOY_GREEN, TOY_RED),
  item("swing", -412, -131, ALONG, TOY_GREEN),
  item("swing", -431, -121, ALONG, TOY_GREEN, TOY_YELLOW),
  item("slide", 16, -569.5, ALONG, TOY_GREEN, 0x3f6fa0),
  item("bench", -404, -130.5, ALONG, TOY_YELLOW),
];

export async function loadQuarter51a(): Promise<QuarterPlan> {
  const trees = JSON.parse(await readFile(new URL("./quarter51aTrees.json", import.meta.url), "utf8")) as number[];
  return {
    area: points([-640, -292], [96, -712], [292, -374], [-432, 62]),
    houses: HOUSES,
    roads: ROADS,
    streets: STREETS,
    removed: new Set(["way/1275420050"]),
    buildings: BUILDINGS,
    garages: [
      { from: [-409.5, -223.5], to: [-374.5, -243.5], depth: 7, doubled: false },
      { from: [-394.5, -200.5], to: [-361.5, -220], depth: 7, doubled: false },
      { from: [-364.5, -223.5], to: [-348.5, -196.5], depth: 14, doubled: true },
      { from: [-378.5, -171], to: [-346.5, -189.5], depth: 13, doubled: true },
      { from: [-365.5, -152.5], to: [-335.5, -170], depth: 13, doubled: true },
      { from: [-333.5, -205], to: [-316, -215.1], depth: 13, doubled: true },
      { from: [-352.5, -248.5], to: [-338, -223], depth: 8, doubled: false },
      { from: [-360.5, -219], to: [-371.5, -238], depth: 7, doubled: false },
      { from: [-22, -349], to: [26.5, -376.5], depth: 7, doubled: false },
      { from: [-38.5, -342.5], to: [-22, -314], depth: 14.5, doubled: true },
      { from: [-71, -317], to: [-45, -332], depth: 13, doubled: true },
      { from: [12.5, -336], to: [-6.5, -325], depth: 6.5, doubled: false },
      { from: [29.5, -349], to: [16, -341.2], depth: 6.5, doubled: false },
      { from: [-106, -374], to: [-84.5, -337], depth: 5.5, doubled: false },
      { from: [-176.5, -255], to: [-186, -271.5], depth: 6.5, doubled: false },
      { from: [-160.5, -227.5], to: [-171.5, -246.5], depth: 6.5, doubled: false },
      { from: [-206, -298.5], to: [-213, -310.5], depth: 6, doubled: false },
    ],
    sheds: SHEDS,
    pipes: [
      { kind: "heat", line: [[-50.5, -535.5], [-40.5, -516.5], [-28.5, -493], [-20.5, -473], [-7.5, -448], [7.5, -426], [21.5, -403], [32.5, -388], [41.5, -372], [49.5, -355], [57.5, -338], [68, -322]] },
      { kind: "yard", line: [[-26.8, -492.2], [85.5, -557]] },
      { kind: "yard", line: [[42.6, -373], [132.5, -424.5]] },
      { kind: "yard", line: [[-242, -359], [-221, -328]] },
      { kind: "yard", line: [[-23.5, -267.5], [48.5, -308.5]] },
      { kind: "yard", line: [[-551, -241.5], [-479.5, -280], [-415.5, -315.5], [-383.5, -333]] },
      { kind: "heat", line: [[-518, -168], [-494, -127.5], [-469.5, -86.5]] },
      { kind: "gas", line: [[-463, -237.5], [-490, -221], [-526.5, -199.5]] },
      { kind: "gas", line: [[-463, -92.5], [-420, -117], [-381, -139.5]] },
    ],
    lawns: [points([-326.5, -140.5], [-278.5, -168.5], [-254.5, -132.5], [-234.5, -104.5], [-308.5, -47.5], [-330.5, -87.5])],
    fenceless: [points([-358.5, -138.5], [-325.5, -144.5], [-309.5, -110.5], [-337.5, -84.5])],
    footings: [...basinWalls(), ...Array.from({ length: 12 }, (_, i) => {
      const from = { x: -222.5 + i * 3 * U.x, z: -348.5 + i * 3 * U.z };
      return { from, to: { x: from.x + V.x * 14, z: from.z + V.z * 14 }, width: 0.5, height: 0.45 };
    })],
    yardItems: YARD_ITEMS,
    hedges: [
      points([-463, -91], [-426, -112.5]),
      points([-447, -92.5], [-438, -97.8]),
      points([-402, -118.3], [-392, -124]),
      points([-521, -160], [-514, -148]),
      points([-505, -133], [-498, -121]),
    ],
    paved: [
      ...BASINS,
      points([-136, -480], [-130, -490], [-121, -478], [-110, -471], [-119, -465.5]),
      points([-378, -98], [-362, -106], [-347, -84], [-364, -75]),
      points([112, -407], [122, -413], [129, -402], [118.5, -396]),
      rectangle(-173, -321.5, 24, 40),
      points([-233.5, -433.5], [-215.5, -442.5], [-198.5, -416.5], [-217.5, -406.5]),
      points([-20.5, -339.5], [26.5, -366.5], [33.5, -353.5], [-14.5, -325.5]),
      points([-405.5, -214.5], [-375.5, -232.5], [-365.5, -216.5], [-396.5, -198.5]),
      points([-381.5, -191.5], [-358.5, -205.5], [-349.5, -193.5], [-377.5, -177.5]),
    ],
    fences: [
      { kind: "blocks", color: LIGHT_BLOCK, line: points([-193.5, -334], [-173.5, -345.5]) },
      { kind: "rails", color: TEAL, line: points([-173.5, -345.5], [-152.5, -310], [-173, -298]) },
      { kind: "rails", color: TEAL, line: points([-193.5, -334], [-173, -298]) },
      { kind: "sheets", color: BLUE, line: points([-92.5, -275.5], [-53.5, -298]) },
      { kind: "bars", color: BLUE, line: points([-53.5, -298], [-33, -265], [-76.5, -240], [-92.5, -275.5]) },
      { kind: "pillars", color: 0x9a8c80, line: points([-113, -313.2], [-133.5, -301.8], [-140, -313], [-149.5, -333]) },
      { kind: "panels", color: LIGHT_BLOCK, line: points([-190, -270], [-222, -252], [-247, -238], [-277, -219], [-299, -204.5]) },
      { kind: "masonry", color: BLOCK, line: points([-19.4, -485], [1.4, -497], [8.4, -484.9], [-5, -477.1]) },
      { kind: "masonry", color: BLOCK, line: points([-8.5, -475.1], [-12.4, -472.9], [-19.4, -485]) },
      { kind: "bars", color: 0x3a3a40, wall: 0xc08f92, line: points([-418.5, -108], [-409.6, -113.1], [-394, -122.1]) },
      { kind: "parapet", color: BLUE, line: closed(points([-98, -395], [-22.5, -444.5], [-3, -411], [-74, -356])) },
      { kind: "blocks", color: LIGHT_BLOCK, line: points([-326.5, -141.5], [-277.5, -168.5], [-254.5, -132.5]) },
      { kind: "masonry", color: BLOCK, line: points([-329.5, -138.5], [-314.5, -110.5], [-328.5, -100.5]) },
      { kind: "garden", color: BLUE, line: points([-431.5, -65.5], [-385.5, -92]) },
    ],
    playgrounds: points([-476, -190], [-415.5, -298.5], [-519.5, -256], [-266, -391], [43.5, -589.5], [-424, -142], [-165, -462], [57, -529], [44, -440], [88, -388], [-430, -40]),
    trashStations: [
      { left: { x: -57, z: -478.5 }, right: { x: -67.1, z: -472.7 }, depth: 5, roof: 0xa9d3b4, trim: 0x5d8a70, hasLaundry: false },
    ],
    trashCorners: [{ to: { x: -128.5, z: -277.5 }, from: { x: -123.5, z: -268.9 }, bins: [2.6, 6.6] }],
    trees,
  };
}
