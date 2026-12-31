import type * as THREE from "three";
import { chunkKey } from "./chunkKey";
import type { MapMaterials } from "./materials";
import { MeshBatch } from "./MeshBatch";
import { WindowBatch } from "./rooms/WindowBatch";

export const LAYER_NAMES = ["plaster", "concrete", "metal", "windows", "paint", "signs", "grille", "plants"] as const;
const CASTS_SHADOW: ReadonlySet<string> = new Set(["plaster", "concrete", "metal", "paint", "plants"]);

type PlainName = Exclude<(typeof LAYER_NAMES)[number], "windows">;

export type SiteBatches = Readonly<Record<PlainName, MeshBatch>> & { readonly windows: WindowBatch };

export function createSiteBatches(): SiteBatches {
  return {
    plaster: new MeshBatch(),
    concrete: new MeshBatch(),
    metal: new MeshBatch(),
    windows: new WindowBatch(),
    paint: new MeshBatch(),
    signs: new MeshBatch(),
    grille: new MeshBatch(),
    plants: new MeshBatch(),
  };
}

export function castsShadow(name: string): boolean {
  return CASTS_SHADOW.has(name);
}

export class ChunkedBatches {
  private readonly chunks = new Map<string, SiteBatches>();

  at(x: number, z: number): SiteBatches {
    const key = chunkKey({ x, z });
    let batches = this.chunks.get(key);
    if (!batches) this.chunks.set(key, (batches = createSiteBatches()));
    return batches;
  }

  build(materials: MapMaterials): THREE.Mesh[] {
    return [...this.chunks].flatMap(([key, batches]) =>
      LAYER_NAMES.flatMap((name) => {
        const mesh = batches[name].build(materials[name], `${name}:${key}`);
        if (!mesh) return [];
        mesh.castShadow = castsShadow(name);
        mesh.receiveShadow = true;
        return [mesh];
      }),
    );
  }
}
