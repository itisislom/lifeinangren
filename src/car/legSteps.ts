import type * as THREE from "three";
import { SEATED_EYE } from "./boarding";
import { type Key, smoothTrack } from "./keyTrack";

interface FootTrack {
  readonly out: readonly Key[];
  readonly up: readonly Key[];
  readonly back: readonly Key[];
  readonly yaw: readonly Key[];
  readonly seated: readonly [start: number, end: number];
  readonly slide: readonly [start: number, end: number];
}

export type FootOrder = "inner" | "outer";

const ANKLE_HEIGHT = 0.09;
const SLIDE_LIFT = 0.16;

const TRACKS: Readonly<Record<FootOrder, FootTrack>> = {
  inner: {
    out: [[1.25, 0.95], [1.6, 0.76], [1.85, 0.5], [2.1, 0.14], [2.4, -0.13]],
    up: [[1.25, 0], [1.6, 0.42], [1.85, 0.58], [2.1, 0.56], [2.4, 0.42]],
    back: [[1.25, 0.54], [1.6, 0.26], [1.85, -0.14], [2.1, -0.5], [2.4, -0.8]],
    yaw: [[1.4, 1.15], [2.3, 0]],
    seated: [1.35, 2.4],
    slide: [0, 0.65],
  },
  outer: {
    out: [[0.9, 1.05], [1.25, 0.84], [2.3, 0.84], [2.6, 0.64], [2.8, 0.44], [3.1, 0.13]],
    up: [[0.9, 0], [1.08, 0.08], [1.25, 0], [2.3, 0], [2.6, 0.44], [2.8, 0.56], [3.1, 0.42]],
    back: [[0.9, 0.3], [1.25, 0.12], [2.3, 0.12], [2.6, -0.16], [2.8, -0.42], [3.1, -0.8]],
    yaw: [[2.3, 1.05], [3, 0]],
    seated: [2.4, 3.1],
    slide: [0.35, 1],
  },
};

function share(value: number, [start, end]: readonly [number, number]): number {
  const t = Math.min(Math.max((value - start) / (end - start), 0), 1);
  return t * t * (3 - 2 * t);
}

export interface FootSeat {
  readonly side: -1 | 1;
  readonly from: number;
  readonly to: number;
  readonly slide: number;
  readonly ground: number;
}

export function writeFoot(
  out: THREE.Vector3,
  order: FootOrder,
  time: number,
  { side, from, to, slide, ground }: FootSeat,
  rest: THREE.Vector3,
): number {
  const track = TRACKS[order];
  const moved = share(slide, track.slide);
  const seated = share(time, track.seated);
  const lift = SLIDE_LIFT * Math.sin(Math.PI * moved);
  out.set(side * smoothTrack(track.out, time), smoothTrack(track.up, time) + (ground + ANKLE_HEIGHT) * (1 - seated), smoothTrack(track.back, time));
  if (time >= track.seated[1]) out.set(rest.x, SEATED_EYE.height + rest.y, SEATED_EYE.back + rest.z);
  out.x += from + (to - from) * moved;
  out.y += lift;
  out.z += lift;
  return side * smoothTrack(track.yaw, time);
}
