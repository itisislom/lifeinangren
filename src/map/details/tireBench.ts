import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { MeshBatch, Vec3 } from "../MeshBatch";
import type { SiteIndex } from "../SiteIndex";

type ElevationFn = (x: number, z: number) => number;
type Spot = readonly [across: number, radius: number];

export interface TireBench {
  readonly at: ScenePoint;
  readonly angle: number;
}

const HALF_PROFILE: readonly Spot[] = [
  [0, 0.615], [0.12, 0.613], [0.162, 0.6], [0.186, 0.565], [0.197, 0.5], [0.191, 0.42], [0.166, 0.345], [0.142, 0.297], [0.116, 0.29],
  [0.112, 0.33], [0.148, 0.4], [0.162, 0.49], [0.138, 0.562], [0.08, 0.585], [0, 0.59],
];
const PROFILE: readonly Spot[] = [
  ...HALF_PROFILE,
  ...HALF_PROFILE.slice(1, -1).reverse().map(([across, radius]): Spot => [-across, radius]),
  HALF_PROFILE[0]!,
];
const RINGS = 40;
const BURIED = 0.3;
const LUGS = 30;
const LUG = { inner: 0.018, outer: 0.182, low: 0.6, top: 0.638, edge: 0.618, turn: 0.034, lean: 0.12 } as const;
const HALF_LENGTH = 0.62;
const HALF_WIDTH = 0.2;
const RUBBER = new THREE.Color(0x1f1f21);
const TREAD = new THREE.Color(0x29292b);

function profileNormals(): Spot[] {
  const last = PROFILE.length - 1;
  return PROFILE.map((_, i) => {
    const [ax, ar] = PROFILE[i === 0 ? last - 1 : i - 1]!;
    const [bx, br] = PROFILE[i === last ? 1 : i + 1]!;
    const length = Math.hypot(bx - ax, br - ar);
    return [-(br - ar) / length, (bx - ax) / length];
  });
}

function addLug(batch: MeshBatch, place: (across: number, radius: number, turn: number) => Vec3, turn: number, side: 1 | -1): void {
  const corner = (isOuter: boolean, isTop: boolean, shift: number): Vec3 =>
    place(
      side * (isOuter ? LUG.outer : LUG.inner),
      isTop ? (isOuter ? LUG.edge : LUG.top) : LUG.low - (isOuter ? 0.03 : 0),
      turn + shift * LUG.turn + (isOuter ? LUG.lean : 0),
    );
  const face = (...corners: Vec3[]): void =>
    batch.polygon(side === 1 ? corners : corners.reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], TREAD);
  face(corner(false, true, -1), corner(false, true, 1), corner(true, true, 1), corner(true, true, -1));
  face(corner(true, true, -1), corner(true, true, 1), corner(true, false, 1), corner(true, false, -1));
  face(corner(false, false, -1), corner(false, false, 1), corner(false, true, 1), corner(false, true, -1));
  face(corner(false, false, -1), corner(false, true, -1), corner(true, true, -1), corner(true, false, -1));
  face(corner(false, true, 1), corner(false, false, 1), corner(true, false, 1), corner(true, true, 1));
}

export function addTireBench(chunks: ChunkedBatches, { at, angle }: TireBench, site: SiteIndex, getElevationAt: ElevationFn): void {
  const { paint } = chunks.at(at.x, at.z);
  const ground = getElevationAt(at.x, at.z);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const place = (across: number, radius: number, turn: number): Vec3 => {
    const along = Math.cos(turn) * radius;
    return [at.x + c * along - s * across, ground + Math.sin(turn) * radius, at.z + s * along + c * across];
  };
  const normals = profileNormals();
  const ring = (turn: number): { points: Vec3[]; normals: Vec3[] } => ({
    points: PROFILE.map(([across, radius]) => place(across, radius, turn)),
    normals: normals.map(([across, out]): Vec3 => {
      const along = Math.cos(turn) * out;
      return [c * along - s * across, Math.sin(turn) * out, s * along + c * across];
    }),
  });
  const start = -BURIED;
  const sweep = Math.PI + BURIED * 2;
  for (let i = 0; i < RINGS; i++) {
    paint.band(ring(start + (sweep * i) / RINGS), ring(start + (sweep * (i + 1)) / RINGS), 1, 0.1, RUBBER);
  }
  const step = (Math.PI * 2) / LUGS;
  for (let turn = start; turn < start + sweep - LUG.lean; turn += step) {
    addLug(paint, place, turn, 1);
    addLug(paint, place, turn + step / 2, -1);
  }
  const end = (side: number): ScenePoint => ({ x: at.x + c * side, z: at.z + s * side });
  site.solids.addWall(end(-HALF_LENGTH + HALF_WIDTH), end(HALF_LENGTH - HALF_WIDTH), HALF_WIDTH);
  site.addSpot(at, 1);
}
