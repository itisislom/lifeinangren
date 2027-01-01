import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import type { Vec3 } from "../MeshBatch";
import { addBeam } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import { sweepTube } from "../sweepTube";
import { jointCorners } from "./pipeJoint";
import { LOOKS } from "./pipeLooks";
import { type PipePath, type PipeStop, PORTAL_HEIGHT, planPipes } from "./pipePath";
import type { PipeKind, PipeRoute } from "./pipeRoutes";

type ElevationFn = (x: number, z: number) => number;

const WHITEWASH = new THREE.Color(0xd0ccc1);
const CONCRETE = new THREE.Color(0xa8a398);
const RUSTY = new THREE.Color(0x5b4438);
const STEEL = new THREE.Color(0x6f7f7c);
const GREEN = new THREE.Color(0x1f7560);
const GAS_POST = new THREE.Color(0xb98a35);
const BAND = new THREE.Color(0x4b443e);
const BAND_LENGTH = 0.09;
const GROUND = -0.3;
const CHAMBER_HEIGHT = 0.62;
const LEG_GAP = 0.35;

function addChamber(chunks: ChunkedBatches, kind: PipeKind, stop: PipeStop, ground: number, solids: CollisionWorld): void {
  const { concrete, plaster } = chunks.at(stop.x, stop.z);
  const { radius, spacing } = LOOKS[kind];
  const half = spacing / 2 + radius + 0.22;
  const at = (shift: number, y: number): Vec3 => [stop.x + stop.shiftX * shift, ground + y, stop.z + stop.shiftZ * shift];
  const depth = radius * 2 + 0.44;
  addBeam(plaster, at(-half, CHAMBER_HEIGHT / 2 - 0.3), at(half, CHAMBER_HEIGHT / 2 - 0.3), depth, CHAMBER_HEIGHT + 0.6, WHITEWASH);
  addBeam(concrete, at(-half - 0.08, CHAMBER_HEIGHT + 0.05), at(half + 0.08, CHAMBER_HEIGHT + 0.05), depth + 0.16, 0.12, CONCRETE);
  const end = (shift: number) => ({ x: stop.x + stop.shiftX * shift, z: stop.z + stop.shiftZ * shift });
  solids.addWall(end(-half + depth / 2), end(half - depth / 2), depth / 2);
}

function supportReach(kind: PipeKind): number {
  const { radius, spacing } = LOOKS[kind];
  return spacing / 2 + radius + 0.08;
}

function supportLegs(kind: PipeKind, stop: PipeStop): ScenePoint[] {
  if (stop.height !== PORTAL_HEIGHT) return [stop];
  const reach = supportReach(kind);
  return [-reach, reach].map((shift) => ({ x: stop.x + stop.shiftX * shift, z: stop.z + stop.shiftZ * shift }));
}

function addSupport(
  chunks: ChunkedBatches,
  kind: PipeKind,
  stop: PipeStop,
  ground: number,
  solids: CollisionWorld,
): void {
  const { paint, plaster, concrete } = chunks.at(stop.x, stop.z);
  const { radius } = LOOKS[kind];
  const top = ground + stop.height - radius;
  const reach = supportReach(kind);
  const thin = kind === "gas" ? 0.06 : 0.17;
  const paintOf = kind === "heat" ? GREEN : kind === "gas" ? GAS_POST : null;
  const at = (shift: number, y: number): Vec3 => [stop.x + stop.shiftX * shift, y, stop.z + stop.shiftZ * shift];
  if (stop.height === PORTAL_HEIGHT) {
    for (const leg of supportLegs(kind, stop)) solids.addPost(leg, 0.08);
    for (const shift of [-reach, reach]) addBeam(paint, at(shift, ground - 0.4), at(shift, top), thin, thin, paintOf ?? RUSTY);
    addBeam(paint, at(-reach - 0.1, top - 0.07), at(reach + 0.1, top - 0.07), thin * 0.82, thin * 0.82, paintOf ?? RUSTY);
  } else if (kind === "main") {
    solids.addPost(stop, 0.25);
    addBeam(plaster, at(0, ground - 0.4), at(0, ground + 1.1), 0.44, 0.44, WHITEWASH, false);
    addBeam(concrete, at(0, ground + 1.1), at(0, top - 0.2), 0.44, 0.44, CONCRETE, false);
    addBeam(concrete, at(-reach, top - 0.1), at(reach, top - 0.1), 0.3, 0.2, CONCRETE);
  } else {
    solids.addPost(stop, 0.08);
    addBeam(paint, at(0, ground - 0.4), at(0, top - thin * 0.6), thin, thin, paintOf ?? STEEL, false);
    addBeam(paint, at(-reach, top - thin * 0.3), at(reach, top - thin * 0.3), thin * 0.7, thin * 0.7, paintOf ?? STEEL);
  }
}

export function addPipes(chunks: ChunkedBatches, routes: readonly PipeRoute[], site: SiteIndex, getElevationAt: ElevationFn): void {
  drawPipes(chunks, planPipes(routes, site), site, getElevationAt);
}

export function drawPipes(chunks: ChunkedBatches, paths: readonly PipePath[], site: SiteIndex, getElevationAt: ElevationFn): void {
  for (const { kind, stops, joints } of paths) {
    const { radius, spacing, sides, colors } = LOOKS[kind];
    const batchAt = (x: number, z: number) => (kind === "main" ? chunks.at(x, z).concrete : chunks.at(x, z).paint);
    (spacing === 0 ? [0] : [-spacing / 2, spacing / 2]).forEach((shift, tube) => {
      const at = (stop: PipeStop, height: number): Vec3 => [
        stop.x + stop.shiftX * shift,
        getElevationAt(stop.x, stop.z) + height,
        stop.z + stop.shiftZ * shift,
      ];
      const [first, last] = joints.map((joint, i) => {
        const [stop, next] = i === 0 ? [stops[0]!, stops[1]!] : [stops.at(-1)!, stops.at(-2)!];
        const ground = getElevationAt(stop.x, stop.z);
        if (joint) return jointCorners(kind, stop, next, joint, shift, ground);
        return [Math.min(stop.height, next.height), stop.height, GROUND].map((height) => at(stop, height));
      });
      const corners: Vec3[] = [...first!].reverse();
      stops.forEach((stop, i) => {
        if (i === 0 || i === stops.length - 1) return;
        const before = stops[i - 1];
        const after = stops[i + 1];
        if (before && before.height < stop.height) corners.push(at(stop, before.height));
        corners.push(at(stop, stop.height));
        if (after && after.height < stop.height) corners.push(at(stop, after.height));
      });
      corners.push(...last!);
      sweepTube(batchAt, corners, radius, colors[tube]!, sides);
      if (kind !== "main") return;
      for (let i = 0; i + 1 < stops.length; i++) {
        const a = stops[i]!;
        const b = stops[i + 1]!;
        if (a.height !== b.height) continue;
        const from = at(a, a.height);
        const to = at(b, b.height);
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        for (const share of [0.25, 0.5, 0.75]) {
          const along = (t: number): Vec3 => [
            from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t,
            from[2] + (to[2] - from[2]) * t,
          ];
          sweepTube(batchAt, [along(share), along(share + BAND_LENGTH / length)], (radius * 1.03) / Math.cos(Math.PI / sides), BAND, sides);
        }
      }
    });
    stops.forEach((stop, i) => {
      if ((i === 0 && joints[0]) || (i === stops.length - 1 && joints[1])) return;
      const legs = supportLegs(kind, stop);
      if (!legs.every((leg) => site.isClearOfRoads(leg, LEG_GAP)) || !site.isClearOfShapes(stop, 0.3)) return;
      addSupport(chunks, kind, stop, getElevationAt(stop.x, stop.z), site.solids);
    });
    for (const [stop, joint] of [[stops[0]!, joints[0]], [stops.at(-1)!, joints[1]]] as const) {
      if (!joint && kind !== "gas") addChamber(chunks, kind, stop, getElevationAt(stop.x, stop.z), site.solids);
    }
  }
}
