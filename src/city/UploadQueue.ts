import type * as THREE from "three";

const FRAME_BYTES = 1_500_000;

interface Batch {
  readonly meshes: ReadonlyArray<{ readonly mesh: THREE.Mesh; readonly bytes: number }>;
  readonly onReady: () => void;
  next: number;
  isCancelled: boolean;
}

export interface UploadTicket {
  cancel(): void;
}

export class UploadQueue {
  private readonly batches: Batch[] = [];
  private finishing: Batch[] = [];

  constructor(private readonly scene: THREE.Object3D) {}

  get isEmpty(): boolean {
    return this.batches.length === 0 && this.finishing.length === 0;
  }

  add(meshes: Batch["meshes"], onReady: () => void): UploadTicket {
    const batch: Batch = { meshes, onReady, next: 0, isCancelled: false };
    this.batches.push(batch);
    return { cancel: () => (batch.isCancelled = true) };
  }

  step(): void {
    const ready = this.finishing;
    this.finishing = [];
    for (const { meshes, onReady, isCancelled } of ready) {
      if (isCancelled) continue;
      for (const { mesh } of meshes) {
        mesh.frustumCulled = true;
        mesh.geometry.setDrawRange(0, Infinity);
      }
      onReady();
    }
    let spent = 0;
    while (this.batches.length > 0) {
      const batch = this.batches[0]!;
      if (batch.isCancelled || batch.next === batch.meshes.length) {
        this.batches.shift();
        if (!batch.isCancelled) this.finishing.push(batch);
        continue;
      }
      const { mesh, bytes } = batch.meshes[batch.next]!;
      if (spent > 0 && spent + bytes > FRAME_BYTES) return;
      spent += bytes;
      batch.next++;
      mesh.frustumCulled = false;
      mesh.geometry.setDrawRange(0, 0);
      this.scene.add(mesh);
    }
  }
}
