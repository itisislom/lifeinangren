import type { Vec3 } from "../MeshBatch";
import type { Pane } from "./roomTypes";
import { type RoomSpan, keepApart, pairClasses, rightOf, spanOf } from "./roomWalls";

export interface RoomLook {
  readonly spots: ReadonlyArray<readonly [x: number, y: number]>;
  readonly size: readonly [width: number, height: number, depth: number];
  readonly picture: number;
  readonly seed: number;
  readonly turn: number;
  readonly pane: readonly [from: number, to: number];
  readonly other: readonly [from: number, to: number, bottom: number, top: number];
}

interface Meeting {
  readonly side: 1 | -1;
  readonly gap: number;
  readonly from: number;
  readonly to: number;
  readonly lift: number;
}

interface Neighbour {
  readonly other: number;
  readonly meeting: Meeting;
}

interface Corner {
  readonly index: number;
  readonly neighbours: readonly Neighbour[];
}

const CELL = 8;
const STOREY = 3;
const LONGEST_GAP = 2.6;
const SQUARE = 0.1;
const SAME_FLOOR = 0.4;
const WALL_GAP = 0.4;
const FAR_MARGIN = 0.5;
const THIN_WALL = 0.06;
const FRAME = 0.2;
const SLACK = 0.02;
const NOTHING = [0, 0, 0, 0] as const;
const FORCE_STRAIGHT = 0.2;
const FORCE_MIRROR = 0.4;
const FULL_PICTURE = 0;
const SPARE_PICTURE = 1;
const FREE_SIDES: ReadonlyMap<number, 1 | -1> = new Map([[3, -1], [4, -1], [5, -1]]);

function meet(first: Pane, second: Pane): Meeting | null {
  const [rx, rz, length] = rightOf(first);
  const [sx, sz] = rightOf(second);
  if (Math.abs(rx * sx + rz * sz) > SQUARE) return null;
  const side = -sz * rx + sx * rz > 0 ? 1 : -1;
  const origin = first.corners[0]!;
  const [start, end] = second.corners as readonly [Vec3, Vec3];
  const along = (start[0] - origin[0]) * rx + (start[2] - origin[2]) * rz;
  const depth = ([x, , z]: Vec3): number => (x - origin[0]) * rz - (z - origin[2]) * rx;
  return {
    side,
    gap: side === 1 ? along - length : -along,
    from: Math.min(depth(start), depth(end)),
    to: Math.max(depth(start), depth(end)),
    lift: start[1] - origin[1],
  };
}

function plainLook(pane: Pane, { left, right, seed, picture }: RoomSpan): RoomLook {
  const { spots, height, depth, margin, width } = pane.view;
  const [, , length] = rightOf(pane);
  const size = left + length + right;
  const isPart = width - margin * 2 > length + SLACK;
  return {
    spots: spots.map(([, y], i) => [i === 1 || i === 2 ? left + length : left, y]),
    size: [size, height, depth],
    picture,
    seed,
    turn: 0,
    pane: isPart ? [Math.min(margin, left), size - Math.min(margin, right)] : [left, left + length],
    other: NOTHING,
  };
}

function cornerPicture(picture: number, side: 1 | -1): number {
  const shown = picture === FULL_PICTURE ? SPARE_PICTURE : picture;
  return shown + ((FREE_SIDES.get(shown) ?? 1) === side ? FORCE_STRAIGHT : FORCE_MIRROR);
}

function sideSpots(pane: Pane, { side, from, to }: Meeting, bottom: number): RoomLook["spots"] {
  const [low, high] = [bottom, bottom + pane.corners[2]![1] - pane.corners[0]![1]];
  const [start, end] = side === 1 ? [from, to] : [to, from];
  return [[start, low], [end, low], [end, high], [start, high]];
}

function farSide({ side }: Meeting): "left" | "right" {
  return side === 1 ? "right" : "left";
}

function joinCorners({ index, neighbours }: Corner, panes: readonly Pane[], spans: readonly RoomSpan[]): readonly [RoomLook, ...RoomLook[]] {
  const { view } = panes[index]!;
  const [main] = neighbours as readonly [Neighbour, ...Neighbour[]];
  const wallAt = (side: 1 | -1): number => neighbours.find(({ meeting }) => meeting.side === side)?.meeting.gap ?? spans[index]![side === 1 ? "right" : "left"];
  const [bottom, top] = [view.spots[0]![1], view.spots[2]![1]];
  const left = wallAt(-1);
  const right = left + view.spots[1]![0] - view.spots[0]![0];
  const seconds = neighbours.map(({ other, meeting }) => ({
    meeting,
    spots: sideSpots(panes[other]!, meeting, bottom + meeting.lift),
    height: panes[other]!.view.height,
  }));
  const shared = {
    size: [
      right + wallAt(1),
      Math.max(view.height, ...seconds.map(({ height }) => height)),
      Math.max(
        Math.min(...neighbours.map(({ other, meeting }) => meeting.to + spans[other]![farSide(meeting)])),
        ...neighbours.map(({ meeting }) => meeting.to + THIN_WALL),
      ),
    ],
    picture: cornerPicture(view.picture, main.meeting.side),
    seed: view.seed,
  } as const;
  const { spots } = seconds[0]!;
  return [
    {
      ...shared,
      spots: [[left, bottom], [right, bottom], [right, top], [left, top]],
      turn: main.meeting.side * 2,
      pane: [left, right],
      other: [main.meeting.from, main.meeting.to, spots[0]![1], spots[2]![1]],
    },
    ...seconds.map(({ meeting, spots: place }): RoomLook => ({
      ...shared,
      spots: place,
      turn: meeting.side,
      pane: [meeting.from, meeting.to],
      other: [left, right, bottom, top],
    })),
  ];
}

function lookIntoHall(hall: Pane, second: Pane): RoomLook | null {
  const { view } = hall;
  const meeting = meet(hall, second);
  if (!meeting) return null;
  const edge = meeting.side === 1 ? view.width - view.spots[1]![0] : view.spots[0]![0];
  if (Math.abs(meeting.gap - edge) > WALL_GAP || meeting.from < 0 || meeting.to > view.depth) return null;
  const [bottom, top] = [view.spots[0]![1], view.spots[2]![1]];
  return {
    spots: sideSpots(second, meeting, bottom + meeting.lift),
    size: [view.width, view.height, view.depth],
    picture: view.picture,
    seed: view.seed,
    turn: meeting.side,
    pane: [meeting.from, meeting.to],
    other: [FRAME, view.width - FRAME, bottom, top],
  };
}

function isCorner(first: Pane, second: Pane, { gap, from, lift }: Meeting): boolean {
  const floors = lift - second.view.spots[0]![1] + first.view.spots[0]![1];
  return gap > 0 && gap < LONGEST_GAP && from > 0 && from < LONGEST_GAP && Math.abs(floors) < SAME_FLOOR;
}

function findNear(panes: readonly Pane[]): (index: number) => number[] {
  const cells = new Map<string, number[]>();
  const keyAt = (x: number, z: number): string => `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`;
  panes.forEach(({ corners }, i) => {
    const key = keyAt(corners[0]![0], corners[0]![2]);
    const cell = cells.get(key);
    if (cell) cell.push(i);
    else cells.set(key, [i]);
  });
  const found = new Map<number, number[]>();
  return (index) => {
    const known = found.get(index);
    if (known) return known;
    const [x, y, z] = panes[index]!.corners[0]!;
    const others = [-1, 0, 1]
      .flatMap((dx) => [-1, 0, 1].flatMap((dz) => cells.get(keyAt(x + dx * CELL, z + dz * CELL)) ?? []))
      .filter((other) => other !== index && Math.abs(panes[other]!.corners[0]![1] - y) < STOREY);
    found.set(index, others);
    return others;
  };
}

function findHallSides(panes: readonly Pane[], nearKin: (index: number) => number[]): Map<number, RoomLook> {
  const sides = new Map<number, RoomLook>();
  panes.forEach((pane, i) => {
    if (!pane.view.family || !pane.view.isWhole) return;
    for (const other of nearKin(i)) {
      if (sides.has(other) || panes[other]!.view.width >= pane.view.width) continue;
      const look = lookIntoHall(pane, panes[other]!);
      if (look) sides.set(other, look);
    }
  });
  return sides;
}

function findCorners(panes: readonly Pane[], nearKin: (index: number) => number[], taken: Set<number>): Corner[] {
  const corners: Corner[] = [];
  const neighboursOf = (index: number): Neighbour[] => {
    const pane = panes[index]!;
    if (!pane.view.family || pane.view.isWhole || taken.has(index)) return [];
    const found = nearKin(index).flatMap((other): Neighbour[] => {
      const second = panes[other]!;
      if (taken.has(other) || second.view.isWhole) return [];
      const meeting = meet(pane, second);
      return meeting && isCorner(pane, second, meeting) ? [{ other, meeting }] : [];
    });
    found.sort((a, b) => a.meeting.gap + a.meeting.from - b.meeting.gap - b.meeting.from);
    return found.filter(({ meeting }, i) => found.findIndex((item) => item.meeting.side === meeting.side) === i);
  };
  for (const wanted of [2, 1]) {
    panes.forEach((_, index) => {
      const neighbours = neighboursOf(index);
      if (neighbours.length !== wanted) return;
      corners.push({ index, neighbours });
      taken.add(index);
      for (const { other } of neighbours) taken.add(other);
    });
  }
  return corners;
}

export function lookIntoRooms(panes: readonly Pane[]): RoomLook[] {
  const near = findNear(panes);
  const nearKin = (index: number): number[] => near(index).filter((other) => panes[other]!.view.family === panes[index]!.view.family);
  const hallSides = findHallSides(panes, nearKin);
  const taken = new Set(hallSides.keys());
  const corners = findCorners(panes, nearKin, taken);
  const wanted = panes.map(spanOf);
  for (const { index, neighbours } of corners) {
    const { depth, seed } = panes[index]!.view;
    for (const { other, meeting } of neighbours) {
      const span = wanted[other]!;
      span.seed = seed;
      span[farSide(meeting)] = Math.max(FAR_MARGIN, depth - meeting.to);
    }
  }
  pairClasses(panes, wanted, near, (index) => taken.has(index));
  const spans = keepApart(panes, wanted, near, (index) => hallSides.has(index));
  const looks = panes.map((pane, i) => hallSides.get(i) ?? plainLook(pane, spans[i]!));
  for (const corner of corners) {
    const [own, ...others] = joinCorners(corner, panes, spans);
    looks[corner.index] = own;
    corner.neighbours.forEach(({ other }, i) => {
      looks[other] = others[i]!;
    });
  }
  return looks;
}
