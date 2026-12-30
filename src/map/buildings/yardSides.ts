import type { ScenePoint } from "../../types";

export type YardSide = "north" | "east" | "south" | "west";

const DIRECTIONS: Readonly<Record<YardSide, ScenePoint>> = {
  north: { x: 0, z: -1 },
  east: { x: 1, z: 0 },
  south: { x: 0, z: 1 },
  west: { x: -1, z: 0 },
};

const HOUSES: Readonly<Record<YardSide, readonly string[]>> = {
  north: ["4", "5", "7", "11", "17", "23", "25", "28", "29", "30", "36", "36а"],
  east: ["6", "8", "15", "21", "24", "34", "37"],
  south: ["1", "2", "9", "10", "13", "16", "19", "22", "26", "33", "35", "38", "39а", "39б", "39в", "40"],
  west: ["3", "12", "18", "27", "31"],
};

const SIDES: ReadonlyMap<string, ScenePoint> = new Map(
  (Object.keys(HOUSES) as YardSide[]).flatMap((side) => HOUSES[side].map((number) => [number, DIRECTIONS[side]] as const)),
);

export function yardDirection(houseNumber: string | null): ScenePoint | null {
  return (houseNumber && SIDES.get(houseNumber)) || null;
}
