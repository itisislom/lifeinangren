import * as THREE from "three";
import type { ScenePoint } from "../../types";
import { randomFrom } from "../buildings/buildingStyles";
import { Facade } from "../buildings/Facade";
import { addCell } from "../buildings/facadeParts";
import { addGroundDoor } from "../buildings/groundDoor";
import { DOOR_CELLS, SHOP_CELL } from "../buildings/windowAtlas";
import type { ChunkedBatches } from "../ChunkedBatches";
import { ROOMS } from "../rooms/roomKinds";
import type { SiteIndex } from "../SiteIndex";
import type { SHEDS } from "./layout";
import { squareToRoad } from "./squareToRoad";

type ElevationFn = (x: number, z: number) => number;

const EAVES = 0.4;
const DROP = 0.45;
const FASCIA = new THREE.Color(0x4f4a45);

export function addSheds(
  chunks: ChunkedBatches,
  sheds: typeof SHEDS,
  site: SiteIndex,
  getElevationAt: ElevationFn,
): number {
  let placed = 0;
  sheds.forEach(({ at, size: [length, depth, height], angle: drawn, wall, roof, open }, index) => {
    const angle = squareToRoad(at, drawn, site.roads);
    const right = { x: Math.cos(angle), z: Math.sin(angle) };
    const corner = (u: number, v: number): ScenePoint => ({
      x: at.x + right.x * u - right.z * v,
      z: at.z + right.z * u + right.x * v,
    });
    const ring = [
      corner(-length / 2, depth / 2),
      corner(length / 2, depth / 2),
      corner(length / 2, -depth / 2),
      corner(-length / 2, -depth / 2),
    ];
    if (![at, ...ring].every((p) => site.isClearOfShapes(p, 0.5) && site.isClearOfRoads(p, 0.3))) return;
    placed++;
    site.addShape(ring);
    site.solids.addRing(ring);
    const heights = ring.map((p) => getElevationAt(p.x, p.z));
    const floor = Math.max(...heights) + 0.08;
    const bottom = Math.min(...heights) - 0.4 - floor;
    const batches = chunks.at(at.x, at.z);
    const wallColor = new THREE.Color(wall);
    const roofColor = new THREE.Color(roof);
    const faces = [[1, 0], [2, 1], [3, 2], [0, 3]] as const;
    faces.forEach(([from, to], i) => {
      const facade = new Facade(ring[from]!, ring[to]!, floor);
      const isFront = i === 0;
      const top = open && isFront ? 1 : height;
      facade.panel(batches.plaster, 0, facade.length, bottom, top, 0, wallColor);
      if (open) {
        const back = new Facade(ring[to]!, ring[from]!, floor);
        back.panel(batches.plaster, 0, facade.length, 0, top, 0, wallColor);
      }
      if (!isFront) return;
      if (open) {
        for (let u = 0.1; u < facade.length; u += (facade.length - 0.2) / Math.round(facade.length / 3)) {
          facade.box(batches.paint, u - 0.06, u + 0.06, 1, height, -0.12, 0, wallColor);
        }
        return;
      }
      const door = Object.values(DOOR_CELLS)[Math.floor(randomFrom(index, 1) * 4)]!;
      addGroundDoor(batches, facade, 0.6, 1.8, door, getElevationAt);
      for (let u = 2.6; u + 1.6 < facade.length; u += 2.6) addCell(batches, facade, u, u + 1.5, 1, 2.1, SHOP_CELL, 0.03, ROOMS.store);
    });
    const front = new Facade(ring[1]!, ring[0]!, floor);
    const roofAt = (u: number, out: number, lift: number) =>
      front.point(u, height + lift + DROP * (1 + out / depth), out);
    const [u0, u1, near, far] = [-EAVES, length + EAVES, EAVES, -depth - EAVES];
    batches.metal.polygon(
      [roofAt(u0, near, 0.08), roofAt(u1, near, 0.08), roofAt(u1, far, 0.08), roofAt(u0, far, 0.08)],
      [[u0, 0], [u1, 0], [u1, far - near], [u0, far - near]],
      roofColor,
    );
    const rim = [[u0, near, u1, near], [u1, near, u1, far], [u1, far, u0, far], [u0, far, u0, near]] as const;
    for (const [ua, oa, ub, ob] of rim) {
      batches.paint.polygon(
        [roofAt(ua, oa, -0.1), roofAt(ub, ob, -0.1), roofAt(ub, ob, 0.08), roofAt(ua, oa, 0.08)],
        [[0, 0], [1, 0], [1, 1], [0, 1]],
        FASCIA,
      );
    }
    front.panel(batches.plaster, 0, length, height, height + DROP, 0, wallColor);
    const gable = [[0, 0], [depth, 0], [0, DROP]] as const;
    const high = height + DROP;
    batches.plaster.polygon(
      [front.point(length, height, 0), front.point(length, height, -depth), front.point(length, high, 0)],
      gable,
      wallColor,
    );
    batches.plaster.polygon(
      [front.point(0, height, -depth), front.point(0, height, 0), front.point(0, high, 0)],
      gable,
      wallColor,
    );
  });
  return placed;
}
