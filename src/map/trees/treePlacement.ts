import type { BuildingData, RoadData, ScenePoint } from "../../types";
import { randomFrom } from "../buildings/buildingStyles";
import { BUSH_FIELD, GARDENS } from "../details/layout";
import { DISTRICT_BOUNDARY } from "../mapConfig";
import { lonLatToScene } from "../projection";
import { isInsideRing } from "../ringGeometry";
import { streetPoint } from "../streetGrid";
import type { SiteIndex } from "../SiteIndex";
import type { BareField } from "../surfaceVariation";
import { TREE_KINDS, type TreeName } from "./treeKinds";

export interface PlacedTree extends ScenePoint {
  readonly name: TreeName;
  readonly scale: number;
  readonly stretch: number;
  readonly yaw: number;
  readonly shade: number;
}

const BELTS: ReadonlyArray<readonly [x: number, z: number, radius: number, step: number]> = [
  [-72, 52, 15, 6],
  [-100, 58, 13, 6],
  [-130, 68, 12, 6.5],
  [-58, -72, 14, 7],
  [22, -28, 20, 7],
  [38, 38, 18, 6.5],
  [90, -8, 16, 6.5],
  [112, -88, 14, 7],
  [-200, 24, 14, 7],
  [-170, 100, 16, 7],
  [-222, 160, 12, 7],
  [-196, 288, 18, 7],
  [100, 80, 14, 7],
  [20, 118, 14, 6.5],
  [264, 20, 14, 7],
  [340, -50, 16, 7],
];
const ROW_OFFSETS = [5.2, 12.8];
const SHADE_ROADS = new Set(["residential", "trunk", "secondary", "service"]);
const YARD_STEP = 9;
const HEDGE_STEP = 1.2;
const EDGE_REACH = 180;
const BUSH_STEP = 2.3;

export class TreePlanter {
  readonly trees: PlacedTree[] = [];
  private counter = 0;

  constructor(
    private readonly site: SiteIndex,
    private readonly bareFields: readonly BareField[],
  ) {}

  plantAll(buildings: readonly BuildingData[]): readonly PlacedTree[] {
    this.plantGardens();
    this.plantBushField();
    for (const [x, z, radius, step] of BELTS) this.fillCircle(x, z, radius, step);
    for (const building of buildings) this.lineHouse(building);
    for (const road of this.site.roads) if (SHADE_ROADS.has(road.highway)) this.lineRoad(road);
    this.scatterYards();
    return this.trees;
  }

  private plantGardens(): void {
    for (const { along: [a0, a1], across: [c0, c1] } of GARDENS) {
      const corners = [streetPoint(a0, c0), streetPoint(a1, c0), streetPoint(a1, c1), streetPoint(a0, c1)];
      corners.forEach((from, side) => {
        const to = corners[(side + 1) % 4]!;
        const count = Math.round(Math.hypot(to.x - from.x, to.z - from.z) / HEDGE_STEP);
        for (let i = 0; i < count; i++) {
          const t = (i + this.random() * 0.4) / count;
          const x = from.x + (to.x - from.x) * t;
          const z = from.z + (to.z - from.z) * t;
          if (i % 7 === 3) this.plant(x, z, "round", 0.45 + this.random() * 0.2);
          else this.plant(x, z, "bush", 0.75 + this.random() * 0.75);
        }
      });
      this.site.addShape(corners);
    }
  }

  private plantBushField(): void {
    const ring = BUSH_FIELD.map(([x, z]) => ({ x, z }));
    const xs = ring.map((p) => p.x);
    const zs = ring.map((p) => p.z);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += BUSH_STEP) {
      for (let z = Math.min(...zs); z < Math.max(...zs); z += BUSH_STEP) {
        const point = { x: x + (this.random() - 0.5) * BUSH_STEP, z: z + (this.random() - 0.5) * BUSH_STEP };
        const size = this.random();
        if (this.random() < 0.86 && isInsideRing(point, ring)) this.plant(point.x, point.z, "bush", 0.9 + size * size * 1.3, true);
      }
    }
  }

  private random(): number {
    return randomFrom(90210, this.counter++);
  }

  private plant(x: number, z: number, name: TreeName, scale: number, onBareField = false): void {
    const clearance = name === "bush" ? 0.55 : name === "broad" ? 1.5 : 1.1;
    const point = { x, z };
    const isTree = name !== "bush";
    if (!this.site.isFree(point, clearance)) return;
    if (isTree && !this.site.isClearOfShapes(point, name === "broad" ? 3.4 * scale : 2.2)) return;
    if (!onBareField && this.bareFields.some((f) => Math.hypot(f.x - x, f.z - z) < f.radius)) return;
    this.site.addSpot(point, isTree ? (name === "broad" ? 2.2 : 1.2) : 0.25);
    if (isTree) this.site.solids.addPost(point, TREE_KINDS[name].trunkRadius * scale * 1.2);
    this.trees.push({
      ...point,
      name,
      scale,
      stretch: 0.9 + this.random() * 0.25,
      yaw: this.random() * Math.PI * 2,
      shade: this.random(),
    });
  }

  private plantAny(x: number, z: number, broadShare: number): void {
    const roll = this.random();
    const size = this.random();
    if (roll < broadShare) this.plant(x, z, "broad", 0.68 + size * 0.42);
    else if (roll < 0.95) this.plant(x, z, "round", 0.75 + size * 0.6);
    else this.plant(x, z, "conifer", 0.7 + size * 0.5);
  }

  private fillCircle(x: number, z: number, radius: number, step: number): void {
    for (let u = -radius; u <= radius; u += step) {
      for (let v = -radius; v <= radius; v += step) {
        const px = x + u + (this.random() - 0.5) * step * 0.7;
        const pz = z + v + (this.random() - 0.5) * step * 0.7;
        if (Math.hypot(px - x, pz - z) <= radius) this.plantAny(px, pz, 0.8);
      }
    }
  }

  private lineHouse({ polygons }: BuildingData): void {
    for (const { outer } of polygons) {
      if (outer.length !== 4) continue;
      outer.forEach((a, i) => {
        const b = outer[(i + 1) % 4]!;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        if (length < 26) return;
        const along = { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
        const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        const inward = isInsideRing({ x: middle.x - along.z, z: middle.z + along.x }, outer);
        const sign = inward ? -1 : 1;
        const place = (distance: number, out: number): ScenePoint => ({
          x: a.x + along.x * distance - along.z * out * sign,
          z: a.z + along.z * distance + along.x * out * sign,
        });
        ROW_OFFSETS.forEach((offset, row) => {
          for (let d = 3; d < length - 2; d += 6.4) {
            if (this.random() < 0.18) continue;
            const { x, z } = place(d + (this.random() - 0.5) * 3, offset + (this.random() - 0.5) * 2);
            this.plantAny(x, z, row === 0 ? 0.55 : 0.75);
          }
        });
        for (let d = 1; d < length - 1; d += 1.5) {
          if (this.random() < 0.42) continue;
          const { x, z } = place(d + this.random(), 2.3 + this.random() * 1.6);
          this.plant(x, z, "bush", 0.7 + this.random() * 0.7);
        }
      });
    }
  }

  private lineRoad(road: RoadData): void {
    for (const side of [1, -1]) {
      let distance = 4;
      for (let i = 0; i + 1 < road.points.length; i++) {
        const a = road.points[i]!;
        const b = road.points[i + 1]!;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const nx = (-(b.z - a.z) / length) * side;
        const nz = ((b.x - a.x) / length) * side;
        while (distance < length) {
          const out = road.width / 2 + 3 + this.random() * 1.6;
          const t = distance / length;
          const x = a.x + (b.x - a.x) * t + nx * out;
          const z = a.z + (b.z - a.z) * t + nz * out;
          if (this.random() < 0.85) this.plantAny(x, z, road.highway === "residential" || road.highway === "service" ? 0.65 : 0.45);
          distance += 7.5 + this.random() * 2.5;
        }
        distance -= length;
      }
    }
  }

  private scatterYards(): void {
    const corners = DISTRICT_BOUNDARY.map(lonLatToScene);
    const xs = corners.map((p) => p.x);
    const zs = corners.map((p) => p.z);
    for (let x = Math.min(...xs) - EDGE_REACH; x < Math.max(...xs) + EDGE_REACH; x += YARD_STEP) {
      for (let z = Math.min(...zs) - EDGE_REACH; z < Math.max(...zs) + EDGE_REACH; z += YARD_STEP) {
        const px = x + (this.random() - 0.5) * YARD_STEP;
        const pz = z + (this.random() - 0.5) * YARD_STEP;
        const isInside = isInsideRing({ x: px, z: pz }, corners);
        if (this.random() < (isInside ? 0.72 : 0.32)) this.plantAny(px, pz, 0.6);
        else if (isInside && this.random() < 0.6) this.plant(px, pz, "bush", 0.8 + this.random() * 0.8);
      }
    }
  }
}
