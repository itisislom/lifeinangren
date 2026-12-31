import * as THREE from "three";
import type { CityLayer, FarLayer } from "./cityMessages";
import { sizeOf, unpackGeometry } from "./geometryData";

const CASTS: ReadonlySet<CityLayer> = new Set(["farWalls"]);

interface Part {
  readonly mesh: THREE.Mesh;
  readonly bytes: number;
  readonly tiles: FarLayer["tiles"];
}

export class FarRegion {
  readonly parts: readonly Part[];
  private readonly hidden = new Set<string>();

  constructor(layers: readonly FarLayer[], materials: Readonly<Record<CityLayer, THREE.Material>>, name: string) {
    this.parts = layers.map(({ name: layer, geometry, tiles }) => {
      const mesh = new THREE.Mesh(unpackGeometry(geometry), [materials[layer]]);
      mesh.name = `far-${layer}:${name}`;
      mesh.castShadow = CASTS.has(layer);
      mesh.receiveShadow = true;
      return { mesh, bytes: sizeOf(geometry), tiles };
    });
    this.regroup(this.hidden);
  }

  setHidden(key: string, isHidden: boolean): void {
    if (this.hidden.has(key) === isHidden) return;
    if (isHidden) this.hidden.add(key);
    else this.hidden.delete(key);
    this.regroup(this.hidden);
  }

  showWhole(isWhole: boolean): void {
    this.regroup(isWhole ? new Set() : this.hidden);
  }

  dispose(): void {
    for (const { mesh } of this.parts) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }

  private regroup(hidden: ReadonlySet<string>): void {
    for (const { mesh, tiles } of this.parts) {
      const { geometry } = mesh;
      geometry.clearGroups();
      let open: { start: number; count: number } | null = null;
      for (const { key, start, count } of tiles) {
        if (hidden.has(key)) {
          if (open) geometry.addGroup(open.start, open.count, 0);
          open = null;
        } else if (open) open.count += count;
        else open = { start, count };
      }
      if (open) geometry.addGroup(open.start, open.count, 0);
      mesh.visible = geometry.groups.length > 0;
    }
  }
}
