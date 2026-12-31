import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { MeshBatch, Vec3 } from "../MeshBatch";
import { cellUvs, MASONRY_CELL } from "../buildings/windowAtlas";
import { addBeam } from "../shapes";
import type { SiteIndex } from "../SiteIndex";
import type { FenceKind, FenceLine } from "./fenceLines";

type ElevationFn = (x: number, z: number) => number;

interface FenceLook {
  readonly wallHeight: number;
  readonly wallWidth: number;
  readonly wall: THREE.Color;
  readonly top: number;
  readonly barStep: number;
  readonly mesh: boolean;
  readonly cross: boolean;
  readonly strut?: boolean;
}

const PIECE = 2.5;
const POST = 0.08;
const CLEAR = new THREE.Color(1, 1, 1);
const CREAM = new THREE.Color(0xd8d1bd);
const WHITE = new THREE.Color(0xcfccc2);
const GREY = new THREE.Color(0x9a968d);
const CAP = new THREE.Color(0xbab5a9);
const GARDEN = [0x3f8fae, 0xc98fa0, 0xd8d2b4, 0x4f9d98, 0xd8d2b4].map((hex) => new THREE.Color(hex));
const CROSS_HEIGHT = 0.3;
const CROSS_COUNT = 5;

const LOOKS: Readonly<Record<FenceKind, FenceLook>> = {
  bars: { wallHeight: 0.42, wallWidth: 0.3, wall: CREAM, top: 2.3, barStep: 0.16, mesh: false, cross: false },
  parapet: { wallHeight: 1, wallWidth: 0.22, wall: WHITE, top: 1.85, barStep: 0, mesh: true, cross: false },
  garden: { wallHeight: 0.42, wallWidth: 0.24, wall: WHITE, top: 1.3, barStep: 0, mesh: true, cross: true },
  rails: { wallHeight: 0, wallWidth: 0, wall: WHITE, top: 1.45, barStep: 0.2, mesh: false, cross: false },
  lawn: { wallHeight: 0, wallWidth: 0, wall: WHITE, top: 0.8, barStep: 0.62, mesh: false, cross: false, strut: true },
  blocks: { wallHeight: 1.75, wallWidth: 0.24, wall: GREY, top: 0, barStep: 0, mesh: false, cross: false },
  masonry: { wallHeight: 2.15, wallWidth: 0.34, wall: GREY, top: 0, barStep: 0, mesh: false, cross: false },
};

function addMasonryFaces(
  windows: MeshBatch,
  concrete: MeshBatch,
  point: (t: number, y: number) => Vec3,
  width: number,
  height: number,
): void {
  const [a, b] = [point(0, 0), point(1, 0)];
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const [nx, nz] = [-(b[2] - a[2]) / length, (b[0] - a[0]) / length];
  const out = width / 2 + 0.015;
  const uvs = cellUvs(MASONRY_CELL);
  for (const side of [1, -1] as const) {
    const at = (t: number, y: number): Vec3 => {
      const [x, level, z] = point(t, y);
      return [x + nx * out * side, level, z + nz * out * side];
    };
    const [from, to] = side === 1 ? [0, 1] : [1, 0];
    windows.polygon([at(from, 0.1), at(to, 0.1), at(to, height), at(from, height)], uvs, CLEAR);
  }
  addBeam(concrete, point(0, -0.2), point(1, -0.2), width + 0.16, 0.66, CAP);
}

export function addFences(
  chunks: ChunkedBatches,
  fences: readonly FenceLine[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  for (const { kind, color: hex, line } of fences) {
    const { wallHeight, wallWidth, wall, top, barStep, mesh, cross, strut } = LOOKS[kind];
    const plain = new THREE.Color(hex);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i]!;
      const [bx, bz] = line[i + 1]!;
      const count = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / PIECE));
      const at = (step: number): ScenePoint => ({ x: ax + ((bx - ax) * step) / count, z: az + ((bz - az) * step) / count });
      for (let step = 0; step < count; step++) {
        const a = at(step);
        const b = at(step + 1);
        const middle = at(step + 0.5);
        if (!site.isClearOfRoads(middle, 0.9) || !site.isClearOfShapes(middle, 0.1)) continue;
        site.solids.addWall(a, b, Math.max(wallWidth / 2, POST / 2));
        const color = cross ? GARDEN[(i * 3 + step) % GARDEN.length]! : plain;
        const { paint, plaster, concrete, grille, windows } = chunks.at(a.x, a.z);
        const ya = getElevationAt(a.x, a.z);
        const yb = getElevationAt(b.x, b.z);
        const point = (t: number, y: number): Vec3 => [
          a.x + (b.x - a.x) * t,
          ya + (yb - ya) * t + y,
          a.z + (b.z - a.z) * t,
        ];
        if (wallHeight > 0) {
          const batch = kind === "blocks" ? concrete : plaster;
          const tint = kind === "blocks" || kind === "masonry" ? color : wall;
          addBeam(batch, point(0, wallHeight / 2 - 0.2), point(1, wallHeight / 2 - 0.2), wallWidth, wallHeight + 0.4, tint);
          if (kind !== "blocks" && kind !== "masonry") {
            addBeam(batch, point(0, wallHeight + 0.03), point(1, wallHeight + 0.03), wallWidth + 0.08, 0.07, CAP);
          }
          if (kind === "masonry") addMasonryFaces(windows, concrete, point, wallWidth, wallHeight);
        }
        if (top === 0) continue;
        addBeam(paint, point(0, -0.3), point(0, top + 0.08), POST, POST, color);
        addBeam(paint, point(0, top - 0.12), point(1, top - 0.12), 0.04, 0.05, color, false);
        addBeam(paint, point(0, wallHeight + 0.18), point(1, wallHeight + 0.18), 0.04, 0.05, color, false);
        if (cross) {
          const low = top - 0.12 - CROSS_HEIGHT;
          addBeam(paint, point(0, low), point(1, low), 0.04, 0.05, color, false);
          for (let part = 0; part < CROSS_COUNT; part++) {
            const [y0, y1] = part % 2 === 0 ? [low, top - 0.12] : [top - 0.12, low];
            addBeam(paint, point(part / CROSS_COUNT, y0), point((part + 1) / CROSS_COUNT, y1), 0.03, 0.03, color, false);
          }
        }
        if (mesh) {
          grille.polygon(
            [point(0, wallHeight), point(1, wallHeight), point(1, top), point(0, top)],
            [[0, 0], [PIECE, 0], [PIECE, top - wallHeight], [0, top - wallHeight]],
            color,
          );
          continue;
        }
        const bars = Math.round(PIECE / barStep);
        for (let bar = 1; bar < bars; bar++) {
          addBeam(paint, point(bar / bars, wallHeight + 0.08), point(bar / bars, strut ? top - 0.12 : top), 0.024, 0.024, color, false);
          if (strut && bar % 2 === 1) addBeam(paint, point((bar - 1) / bars, 0.18), point(bar / bars, top - 0.12), 0.024, 0.024, color, false);
        }
      }
    }
  }
}
