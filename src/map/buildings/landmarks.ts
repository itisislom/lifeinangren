import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches, SiteBatches } from "../ChunkedBatches";
import { isInsideRing } from "../ringGeometry";
import type { SiteIndex } from "../SiteIndex";
import { Facade } from "./Facade";
import type { LandmarkPlan } from "./landmarkPlans";
import { type WallContext, layoutLandmarkWall } from "./landmarkWalls";
import { addRoof } from "./roofs";

type ElevationFn = (x: number, z: number) => number;

const FLOOR_ABOVE_GROUND = 0.2;
const FOUNDATION_DEPTH = 0.5;
const PLINTH_HEIGHT = 0.5;
const PLINTH = new THREE.Color(0x8b8172);
const DORMER = new THREE.Color(0xc9bfa9);
const DORMER_ROOF = new THREE.Color(0x7d4a3e);
const TRIM = new THREE.Color(0xded9cb);

export function landmarkRing({ from, to, width }: LandmarkPlan): ScenePoint[] {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const half = width / 2 / Math.hypot(dx, dz);
  const [nx, nz] = [dz * half, -dx * half];
  return [
    { x: from[0] + nx, z: from[1] + nz },
    { x: to[0] + nx, z: to[1] + nz },
    { x: to[0] - nx, z: to[1] - nz },
    { x: from[0] - nx, z: from[1] - nz },
  ];
}

function addDormers({ paint }: SiteBatches, facade: Facade, { height, width }: LandmarkPlan): void {
  const out = -width / 4;
  for (let u = 11; u < facade.length - 8; u += 13) {
    facade.box(paint, u, u + 1.1, height + 0.6, height + 1.75, out - 1.4, out + 0.2, DORMER);
    facade.box(paint, u - 0.12, u + 1.22, height + 1.75, height + 1.85, out - 1.5, out + 0.35, DORMER_ROOF);
  }
}

export function addLandmarks(
  chunks: ChunkedBatches,
  plans: readonly LandmarkPlan[],
  site: SiteIndex,
  getElevationAt: ElevationFn,
): void {
  const rings = plans.map(landmarkRing);
  plans.forEach((plan, index) => {
    const ring = rings[index]!;
    const others = rings.filter((_, i) => i !== index);
    const grounds = ring.map((p) => getElevationAt(p.x, p.z));
    const level = plan.level ? getElevationAt(...plan.level) : Math.max(...grounds);
    const floorY = level + FLOOR_ABOVE_GROUND;
    const bottomY = Math.min(...grounds, level) - FOUNDATION_DEPTH;
    const batches = chunks.at(ring[0]!.x, ring[0]!.z);
    const wall = new THREE.Color(plan.wall);
    ring.forEach((from, i) => {
      const facade = new Facade(from, ring[(i + 1) % 4]!, floorY);
      facade.panel(batches.plaster, 0, facade.length, PLINTH_HEIGHT, plan.height, 0, wall);
      facade.box(batches.plaster, 0, facade.length, bottomY - floorY, PLINTH_HEIGHT, 0, 0.05, PLINTH);
      const context: WallContext = {
        batches,
        facade,
        height: plan.height,
        floors: plan.floors,
        seed: index * 100 + i,
        trim: TRIM,
        solids: site.solids,
        getElevationAt,
        isOpen: (u, out) => {
          const point = facade.ground(u, out);
          return !others.some((other) => isInsideRing(point, other));
        },
      };
      layoutLandmarkWall(plan.walls[i]!, context);
    });
    addRoof(
      batches,
      { ring, holes: [], floorY, sections: 1 },
      { height: plan.height, style: { facade: "plain", roof: plan.roof, roofColor: new THREE.Color(plan.roofColor), wall } },
    );
    if (plan.roof === "hip" && plan.floors > 1) addDormers(batches, new Facade(ring[2]!, ring[3]!, floorY), plan);
    site.addShape(ring);
    site.solids.addRing(ring);
  });
}
