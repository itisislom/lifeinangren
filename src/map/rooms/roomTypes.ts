import type { Uv, Vec3 } from "../MeshBatch";
import type { RoomFamily } from "./roomKinds";

export interface RoomView {
  readonly spots: readonly Uv[];
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly margin: number;
  readonly picture: number;
  readonly seed: number;
  readonly family: RoomFamily | undefined;
  readonly isWhole: boolean;
}

export interface Pane {
  readonly corners: readonly Vec3[];
  readonly view: RoomView;
}
