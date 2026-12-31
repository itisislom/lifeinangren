export type LonLat = readonly [lon: number, lat: number];

export interface ScenePoint {
  readonly x: number;
  readonly z: number;
}

export interface HeightGrid {
  readonly originX: number;
  readonly originZ: number;
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  readonly heights: readonly number[];
}

export interface RoadData {
  readonly id: string;
  readonly highway: string;
  readonly width: number;
  readonly points: readonly ScenePoint[];
}

export interface BuildingPolygon {
  readonly outer: readonly ScenePoint[];
  readonly holes: ReadonlyArray<readonly ScenePoint[]>;
}

export interface BuildingLook {
  readonly facade: "sections" | "tower" | "kindergarten" | "plain" | "blank";
  readonly roof: "flat" | "gable" | "hip";
  readonly palette: number;
  readonly entranceEdge: number | null;
  readonly wallColor?: number;
  readonly roofColor?: number;
}

export interface BuildingData {
  readonly id: string;
  readonly kind: string;
  readonly houseNumber: string | null;
  readonly height: number;
  readonly polygons: readonly BuildingPolygon[];
  readonly look?: BuildingLook;
}

export interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface Pose extends ScenePoint {
  readonly yaw: number;
}

export interface WalkInput {
  readonly forward: number;
  readonly right: number;
  readonly run: boolean;
}

export interface FlyInput extends WalkInput {
  readonly rise: number;
}
