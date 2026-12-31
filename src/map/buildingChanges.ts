import type { BuildingData, ScenePoint } from "../types";
import { streetPoint } from "./streetGrid";

const SHIFTS: Readonly<Record<string, ScenePoint>> = {
  "way/211480654": streetPoint(-19, 0),
};

export function applyBuildingChanges(buildings: readonly BuildingData[]): BuildingData[] {
  return buildings.map((building) => {
    const shift = SHIFTS[building.id];
    if (!shift) return building;
    const move = ({ x, z }: ScenePoint): ScenePoint => ({ x: x + shift.x, z: z + shift.z });
    const polygons = building.polygons.map(({ outer, holes }) => ({
      outer: outer.map(move),
      holes: holes.map((ring) => ring.map(move)),
    }));
    return { ...building, polygons };
  });
}
