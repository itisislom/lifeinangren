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
  { road: "way/1258476451", near: [-128.4, 242.8], points: [[-130.5, 244.1]] },
  { road: "way/1258476451", near: [-236.3, 310.5], points: [[-237.5, 308.6], [-256.5, 320.5]] },
  { road: "way/1258476450", near: [-236.3, 310.5], points: [[-237.5, 308.6]] },
  {
    road: "way/1258476452",
    near: [-128.4, 242.8],
    points: [[-134.4, 235.3], [-130.5, 244.1], [-125.7, 252.2], [-118.2, 259.6]],
  },
  { road: "way/1258476445", near: [94.9, 102.5], points: [[92.2, 102]] },
  { road: "way/1258476445", near: [94.5, 107.5], points: [[91.6, 106.6]] },
  { road: "way/1258476445", near: [96.9, 110.8], points: [[94.2, 112.3], [114.9, 144.9]] },
  { road: "way/1258476445", near: [122.1, 70.5], points: [[120.6, 67.9]] },
  { road: "way/1258476445", near: [116.9, 75.5], points: [[113.9, 73.9]] },
  { road: "way/1258476445", near: [114.7, 85.9], points: [[112.4, 85]] },
  { road: "way/1258476447", near: [96.9, 110.8], points: [[94.2, 112.3]] },
  { road: "way/1584562975", near: [381.9, -33], points: [[381.9, -33]] },
  { road: "way/1584562975", near: [385.9, -28.5], points: [] },
  { road: "way/1584562975", near: [389, -24.6], points: [] },
  { road: "way/1584562975", near: [393, -23], points: [] },
  { road: "way/1584562975", near: [396, -23.8], points: [] },
  { road: "way/1584562975", near: [396.1, -28.2], points: [] },
  { road: "way/1584562975", near: [388.7, -37.6], points: [] },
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
