import type { RoadData, ScenePoint } from "../types";

interface RoadChange {
  readonly road: string;
  readonly near: readonly [x: number, z: number];
  readonly points: ReadonlyArray<readonly [x: number, z: number]>;
}

const REACH = 3;

const CHANGES: readonly RoadChange[] = [
  {
    road: "way/1258476452",
    near: [192, -186],
    points: [[146.6, -258.7], [157.2, -239.5], [162.7, -221.9], [185.3, -181.7], [195.2, -166.7], [203.7, -160]],
  },
  { road: "way/1258476436", near: [192, -186], points: [[185.3, -181.7]] },
  { road: "way/1258476434", near: [307, -214], points: [[302.2, -211]] },
  { road: "way/1258476435", near: [277, -267], points: [[271.5, -264.2]] },
  { road: "way/1258476435", near: [307, -214], points: [[302.2, -211]] },
  { road: "way/1258476435", near: [328, -178], points: [[322.8, -174.9]] },
];

export function applyRoadChanges(roads: readonly RoadData[]): RoadData[] {
  return roads.map((road) => {
    const changes = CHANGES.filter((change) => change.road === road.id);
    if (changes.length === 0) return road;
    const points = road.points.flatMap((point): ScenePoint[] => {
      const change = changes.find(({ near: [x, z] }) => Math.hypot(point.x - x, point.z - z) < REACH);
      return change ? change.points.map(([x, z]) => ({ x, z })) : [point];
    });
    return { ...road, points };
  });
}
