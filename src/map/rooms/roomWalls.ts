import type { Vec3 } from "../MeshBatch";
import type { Pane } from "./roomTypes";

export interface RoomSpan {
  left: number;
  right: number;
  seed: number;
  picture: number;
}

interface Neighbour {
  readonly other: number;
  readonly gap: number;
}

type Side = "left" | "right";
type Near = (index: number) => readonly number[];

const SAME_WAY = 0.99;
const SAME_WALL = 0.5;
const SAME_FLOOR = 1;
const WIDEST_PIER = 1.8;
const THINNEST = 0.06;
const PAIRED: ReadonlySet<string | undefined> = new Set(["classroom", "canteen"]);

export function rightOf({ corners }: Pane): readonly [x: number, z: number, length: number] {
  const [a, b] = corners as readonly [Vec3, Vec3];
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
  return [(b[0] - a[0]) / length, (b[2] - a[2]) / length, length];
}

export function spanOf({ view }: Pane): RoomSpan {
  return {
    left: view.spots[0]![0],
    right: view.width - view.spots[1]![0],
    seed: view.seed,
    picture: view.picture,
  };
}

function floorOf({ corners, view }: Pane): number {
  return corners[0]![1] - view.spots[0]![1];
}

function nextOnWall(panes: readonly Pane[], near: Near, index: number, side: Side, fits: (other: number) => boolean): Neighbour | null {
  const pane = panes[index]!;
  const [rx, rz, length] = rightOf(pane);
  const [x, , z] = pane.corners[0]!;
  let best: Neighbour | null = null;
  for (const other of near(index)) {
    const second = panes[other]!;
    const [sx, sz, otherLength] = rightOf(second);
    if (rx * sx + rz * sz < SAME_WAY || Math.abs(floorOf(second) - floorOf(pane)) > SAME_FLOOR) continue;
    const [dx, dz] = [second.corners[0]![0] - x, second.corners[0]![2] - z];
    if (Math.abs(dx * rz - dz * rx) > SAME_WALL) continue;
    const along = dx * rx + dz * rz;
    const gap = side === "right" ? along - length : -along - otherLength;
    if (gap < 0 || (best && gap >= best.gap) || !fits(other)) continue;
    best = { other, gap };
  }
  return best;
}

export function pairClasses(panes: readonly Pane[], spans: RoomSpan[], near: Near, isTaken: (index: number) => boolean): void {
  const paired = new Set<number>();
  const isFree = (index: number): boolean =>
    PAIRED.has(panes[index]!.view.family) && !panes[index]!.view.isWhole && !isTaken(index) && !paired.has(index);
  panes.forEach((pane, i) => {
    if (!isFree(i)) return;
    const next = nextOnWall(panes, near, i, "right", () => true);
    if (!next || next.gap > WIDEST_PIER || !isFree(next.other) || panes[next.other]!.view.family !== pane.view.family) return;
    const [first, second] = [spans[i]!, spans[next.other]!];
    const farRight = next.gap + rightOf(panes[next.other]!)[2] + second.right;
    const farLeft = next.gap + rightOf(pane)[2] + first.left;
    spans[i] = { ...first, right: farRight };
    spans[next.other] = { ...first, left: farLeft, right: second.right };
    paired.add(i).add(next.other);
  });
}

export function keepApart(panes: readonly Pane[], spans: readonly RoomSpan[], near: Near, isSkipped: (index: number) => boolean): RoomSpan[] {
  const limit = (index: number, side: Side): number => {
    const own = spans[index]!;
    const wanted = own[side];
    const next = nextOnWall(panes, near, index, side, (other) => !isSkipped(other) && spans[other]!.seed !== own.seed);
    if (!next) return wanted;
    const theirs = spans[next.other]![side === "right" ? "left" : "right"];
    const extra = wanted + theirs - next.gap;
    if (extra <= 0) return wanted;
    const kept = Math.max(theirs - extra / 2, THINNEST);
    return Math.max(Math.min(wanted - extra / 2, next.gap - THINNEST), Math.min(next.gap - kept, wanted), THINNEST);
  };
  return spans.map((span, i) => (isSkipped(i) ? span : { ...span, left: limit(i, "left"), right: limit(i, "right") }));
}
