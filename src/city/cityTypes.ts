export const FACADES = ["sections", "tower", "kindergarten", "plain", "blank"] as const;
export const ROOFS = ["flat", "gable", "hip"] as const;
export const TREE_ORDER = ["broad", "round", "conifer", "bush"] as const;

export interface CityLine {
  readonly i: string;
  readonly h: string;
  readonly w: number;
  readonly k?: 1;
  readonly p: readonly number[];
}

export interface CityBuilding {
  readonly i: string;
  readonly h: number;
  readonly f: number;
  readonly c: number;
  readonly r: number;
  readonly e: number;
  readonly o: readonly number[];
  readonly q?: ReadonlyArray<readonly number[]>;
}

export interface CityFence {
  readonly k: "parapet" | "blocks" | "bars";
  readonly p: readonly number[];
}

export const LOT_FIELDS = 8;
export const POLE_FIELDS = 6;
export const TREE_FIELDS = 3;

export interface CityRegion {
  readonly roads: readonly CityLine[];
  readonly paths: readonly CityLine[];
  readonly buildings: readonly CityBuilding[];
  readonly lots: readonly number[];
  readonly poles: readonly number[];
  readonly trees: readonly number[];
  readonly water: ReadonlyArray<readonly number[]>;
  readonly streams: readonly CityLine[];
  readonly rails: ReadonlyArray<readonly number[]>;
  readonly pitches: ReadonlyArray<readonly number[]>;
  readonly playgrounds: readonly number[];
  readonly fences: readonly CityFence[];
}

export interface CityIndex {
  readonly regions: readonly string[];
}
