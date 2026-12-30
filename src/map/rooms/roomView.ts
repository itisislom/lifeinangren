import { randomFrom } from "../buildings/buildingStyles";
import type { Vec3 } from "../MeshBatch";
import type { RoomKind } from "./roomKinds";
import type { RoomView } from "./roomTypes";

const CEILING_GAP = 0.12;

export interface GlassPlace {
  readonly from: number;
  readonly to: number;
  readonly bottom: number;
  readonly top: number;
  readonly roomFrom: number;
  readonly roomTo: number;
}

function placeSeed([x, y, z]: Vec3): number {
  return Math.imul(Math.round(x * 20), 73856093) ^ Math.imul(Math.round(y * 20), 19349663) ^ Math.imul(Math.round(z * 20), 83492791);
}

export function roomView(kind: RoomKind, { from, to, bottom, top, roomFrom, roomTo }: GlassPlace, corner: Vec3): RoomView {
  const seed = placeSeed(corner);
  const left = roomFrom - kind.margin;
  const lift = kind.sill;
  const high = lift + top - bottom;
  const hasCurtains = randomFrom(seed, 1) < kind.curtains;
  return {
    spots: [[from - left, lift], [to - left, lift], [to - left, high], [from - left, high]],
    width: roomTo + kind.margin - left,
    height: Math.max(kind.height, high + CEILING_GAP),
    depth: kind.depth,
    margin: kind.margin,
    picture: kind.pictures[Math.floor(randomFrom(seed, 2) * kind.pictures.length)]!,
    seed: (0.001 + randomFrom(seed, 3) * 0.998) * (hasCurtains ? 1 : -1),
    family: kind.family,
    isWhole: kind.isWhole ?? false,
  };
}
