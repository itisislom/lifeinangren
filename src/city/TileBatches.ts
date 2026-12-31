import { ChunkedBatches, createSiteBatches, type SiteBatches } from "../map/ChunkedBatches";
import { chunkKey } from "../map/chunkKey";
import { MeshBatch } from "../map/MeshBatch";
import { WindowBatch } from "../map/rooms/WindowBatch";

class NoBatch extends MeshBatch {
  override polygon(): void {}
  override band(): void {}
}

class NoWindows extends WindowBatch {
  override polygon(): void {}
  override band(): void {}
  override glass(): void {}
}

const nothing = new NoBatch();
export const NOWHERE: SiteBatches = {
  plaster: nothing,
  concrete: nothing,
  metal: nothing,
  windows: new NoWindows(),
  paint: nothing,
  signs: nothing,
  grille: nothing,
  plants: nothing,
};

export class TileBatches extends ChunkedBatches {
  readonly own = createSiteBatches();

  constructor(private readonly key: string | null) {
    super();
  }

  override at(x: number, z: number): SiteBatches {
    return chunkKey({ x, z }) === this.key ? this.own : NOWHERE;
  }
}
