import type { HeightGrid, RoadData, ScenePoint } from "../types";
import type { SolidsCopy } from "../map/CollisionWorld";
import type { TreeName } from "../map/trees/treeKinds";
import type { GeometryData } from "./geometryData";

export type CityLayer =
  | "plaster" | "concrete" | "metal" | "windows" | "paint" | "signs" | "grille" | "plants"
  | "road" | "path" | "marking" | "water" | "farWalls";

export interface LayerData {
  readonly name: CityLayer;
  readonly geometry: GeometryData;
}

export interface TileData {
  readonly layers: readonly LayerData[];
  readonly solids: SolidsCopy;
  readonly shapes: ReadonlyArray<readonly ScenePoint[]>;
  readonly roads: readonly RoadData[];
  readonly paths: readonly RoadData[];
  readonly corners: ReadonlyArray<readonly ScenePoint[]>;
  readonly areas: ReadonlyArray<readonly ScenePoint[]>;
}

export interface FarLayer extends LayerData {
  readonly tiles: ReadonlyArray<{ readonly key: string; readonly start: number; readonly count: number }>;
}

export interface TreeRows {
  readonly name: TreeName;
  readonly matrices: Float32Array;
  readonly colors: Float32Array;
}

export interface RegionData {
  readonly layers: readonly FarLayer[];
  readonly trees: readonly TreeRows[];
}

export interface StartMessage {
  readonly kind: "start";
  readonly base: string;
  readonly home: HeightGrid;
  readonly city: HeightGrid;
}

export interface JobMessage {
  readonly kind: "tile" | "region";
  readonly key: string;
}

export type JobResult =
  | { readonly kind: "tile"; readonly key: string; readonly data: TileData }
  | { readonly kind: "region"; readonly key: string; readonly data: RegionData }
  | { readonly kind: "failed"; readonly job: JobMessage["kind"]; readonly key: string; readonly reason: string };
