export type RoomFamily = "home" | "classroom" | "canteen" | "shop";

export interface RoomKind {
  readonly pictures: readonly number[];
  readonly depth: number;
  readonly height: number;
  readonly sill: number;
  readonly margin: number;
  readonly curtains: number;
  readonly isWhole?: boolean;
  readonly family?: RoomFamily;
}

export function onFloor(kind: RoomKind, sill: number): RoomKind {
  return { ...kind, sill, isWhole: true };
}

export const PLAIN_ROOM = -1;
const UNFLIPPED = 0.2;
const FLIPPED = 0.4;

export const ROOMS = {
  home: { pictures: [0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 4], depth: 4.2, height: 2.6, sill: 0.8, margin: 0.75, curtains: 0.86, family: "home" },
  loggia: { pictures: [11, 11, 8, 7, 11], depth: 1.35, height: 2.55, sill: 1.02, margin: 0, curtains: 0.3 },
  loggiaSide: { pictures: [PLAIN_ROOM], depth: 2.6, height: 2.55, sill: 1.02, margin: 0, curtains: 0.3 },
  classroom: { pictures: [9], depth: 6.4, height: 3.1, sill: 0.85, margin: 1.4, curtains: 0.45, family: "classroom" },
  canteen: { pictures: [12], depth: 8, height: 3.1, sill: 0.85, margin: 2, curtains: 0.25, family: "canteen" },
  toilet: { pictures: [13], depth: 4.4, height: 3.1, sill: 0.85, margin: 0.8, curtains: 0 },
  shop: { pictures: [10], depth: 4.4, height: 2.8, sill: 0.8, margin: 0.8, curtains: 0, family: "shop" },
  store: { pictures: [6], depth: 3.4, height: 2.5, sill: 0.9, margin: 0.8, curtains: 0.3 },
  hall: { pictures: [17 + UNFLIPPED], depth: 6, height: 3, sill: 0.25, margin: 0, curtains: 0 },
  assembly: { pictures: [18 + UNFLIPPED], depth: 9, height: 3, sill: 0.25, margin: 0, curtains: 0 },
  gym: { pictures: [20 + UNFLIPPED], depth: 12, height: 3.1, sill: 0.95, margin: 0, curtains: 0, isWhole: true },
  gymFromYard: { pictures: [20 + FLIPPED], depth: 12, height: 3.1, sill: 0.85, margin: 0, curtains: 0, isWhole: true },
  washroom: { pictures: [19 + UNFLIPPED], depth: 3.6, height: 2.9, sill: 0, margin: 1.3, curtains: 0 },
  market: { pictures: [16], depth: 7, height: 3.1, sill: 0.22, margin: 0, curtains: 0, family: "shop" },
  stairs: { pictures: [14], depth: 4.2, height: 2.9, sill: 1.4, margin: 0.8, curtains: 0 },
  porch: { pictures: [14], depth: 4.2, height: 2.9, sill: 0, margin: 0.8, curtains: 0 },
  bathroom: { pictures: [15], depth: 2.4, height: 2.6, sill: 1.5, margin: 0.8, curtains: 0 },
} as const satisfies Readonly<Record<string, RoomKind>>;
