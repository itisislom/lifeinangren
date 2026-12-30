import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import type { Vec3 } from "../MeshBatch";
import { addBeam } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import { sweepTube } from "../sweepTube";
import { GROUND, type PipeStop, PORTAL_HEIGHT, planPipes } from "./pipePath";
import type { PipeKind, PipeRoute } from "./pipeRoutes";

type ElevationFn = (x: number, z: number) => number;

interface PipeLook {
  readonly radius: number;
  readonly spacing: number;
  readonly sides: number;
  readonly colors: readonly THREE.Color[];
}

const LOOKS: Readonly<Record<PipeKind, PipeLook>> = {
  main: { radius: 0.42, spacing: 1.04, sides: 12, colors: [new THREE.Color(0x6f655c), new THREE.Color(0x857b70)] },
  yard: { radius: 0.29, spacing: 0.76, sides: 10, colors: [new THREE.Color(0xb9bdbe), new THREE.Color(0xa9adad)] },
};
const WHITEWASH = new THREE.Color(0xd0ccc1);
const CONCRETE = new THREE.Color(0xa8a398);
const RUSTY = new THREE.Color(0x5b4438);
const STEEL = new THREE.Color(0x6f7f7c);
const BAND = new THREE.Color(0x4b443e);
const BAND_LENGTH = 0.09;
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
  const at = (shift: number, y: number): Vec3 => [stop.x + stop.shiftX * shift, y, stop.z + stop.shiftZ * shift];
  if (stop.height === PORTAL_HEIGHT) {
    for (const leg of supportLegs(kind, stop)) solids.addPost(leg, 0.08);
    for (const shift of [-reach, reach]) addBeam(paint, at(shift, ground - 0.4), at(shift, top), 0.17, 0.17, RUSTY);
    addBeam(paint, at(-reach - 0.1, top - 0.07), at(reach + 0.1, top - 0.07), 0.14, 0.14, RUSTY);
  } else if (kind === "main") {
    solids.addPost(stop, 0.25);
    addBeam(plaster, at(0, ground - 0.4), at(0, ground + 1.1), 0.44, 0.44, WHITEWASH, false);
    addBeam(concrete, at(0, ground + 1.1), at(0, top - 0.2), 0.44, 0.44, CONCRETE, false);
    addBeam(concrete, at(-reach, top - 0.1), at(reach, top - 0.1), 0.3, 0.2, CONCRETE);
  } else {
    solids.addPost(stop, 0.08);
    addBeam(paint, at(0, ground - 0.4), at(0, top - 0.1), 0.17, 0.17, STEEL, false);
    addBeam(paint, at(-reach, top - 0.05), at(reach, top - 0.05), 0.12, 0.12, STEEL);
  }
}

export function addPipes(
  chunks: ChunkedBatches,
  routes: readonly PipeRoute[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  for (const { kind, stops, endHeights } of planPipes(routes, site)) {
    const { radius, spacing, sides, colors } = LOOKS[kind];
    const batchAt = (x: number, z: number) => (kind === "main" ? chunks.at(x, z).concrete : chunks.at(x, z).paint);
    [-spacing / 2, spacing / 2].forEach((shift, tube) => {
      const at = (stop: PipeStop, height: number): Vec3 => [
        stop.x + stop.shiftX * shift,
        getElevationAt(stop.x, stop.z) + height,
        stop.z + stop.shiftZ * shift,
      ];
      const corners: Vec3[] = [at(stops[0]!, endHeights[0])];
      stops.forEach((stop, i) => {
        const before = stops[i - 1];
        const after = stops[i + 1];
        if (before && before.height < stop.height) corners.push(at(stop, before.height));
        corners.push(at(stop, stop.height));
        if (after && after.height < stop.height) corners.push(at(stop, after.height));
      });
      corners.push(at(stops.at(-1)!, endHeights[1]));
      sweepTube(batchAt, corners, radius, colors[tube]!, sides);
      if (kind === "yard") return;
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
          sweepTube(batchAt, [along(share), along(share + BAND_LENGTH / length)], radius * 1.03, BAND, sides);
        }
      }
    });
    for (const stop of stops) {
      const legs = supportLegs(kind, stop);
      if (!legs.every((leg) => site.isClearOfRoads(leg, LEG_GAP)) || !site.isClearOfShapes(stop, 0.3)) continue;
      addSupport(chunks, kind, stop, getElevationAt(stop.x, stop.z), site.solids);
    }
    for (const [stop, height] of [[stops[0]!, endHeights[0]], [stops.at(-1)!, endHeights[1]]] as const) {
      if (height === GROUND) addChamber(chunks, kind, stop, getElevationAt(stop.x, stop.z), site.solids);
    }
  }
}
