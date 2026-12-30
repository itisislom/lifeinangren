import type * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { Entrance } from "../entranceLanes";
import type { MeshBatch, Uv, Vec3 } from "../MeshBatch";
import type { RoomKind } from "../rooms/roomKinds";
import { type GlassPlace, roomView } from "../rooms/roomView";
import type { WindowBatch } from "../rooms/WindowBatch";

export class Facade {
  readonly length: number;
  private readonly rightX: number;
  private readonly rightZ: number;

  constructor(
    from: ScenePoint,
    private readonly origin: ScenePoint,
    readonly baseY: number,
  ) {
    this.length = Math.hypot(origin.x - from.x, origin.z - from.z);
    this.rightX = (from.x - origin.x) / this.length;
    this.rightZ = (from.z - origin.z) / this.length;
  }

  shifted(out: number): Facade {
    return new Facade(this.ground(this.length, out), this.ground(0, out), this.baseY);
  }

  ground(u: number, out: number): ScenePoint {
    return {
      x: this.origin.x + this.rightX * u - this.rightZ * out,
      z: this.origin.z + this.rightZ * u + this.rightX * out,
    };
  }

  doorway(u: number): Entrance {
    return { door: this.ground(u, 0), out: { x: -this.rightZ, z: this.rightX } };
  }

  footprint(u0: number, u1: number, back: number, front: number): ScenePoint[] {
    return [this.ground(u0, front), this.ground(u1, front), this.ground(u1, back), this.ground(u0, back)];
  }

  point(u: number, y: number, out: number): Vec3 {
    const { x, z } = this.ground(u, out);
    return [x, this.baseY + y, z];
  }

  panel(
    batch: MeshBatch,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    out: number,
    color: THREE.Color,
    uvs: readonly Uv[] = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]],
  ): void {
    batch.polygon(
      [this.point(u0, y0, out), this.point(u1, y0, out), this.point(u1, y1, out), this.point(u0, y1, out)],
      uvs,
      color,
    );
  }

  glass(batch: WindowBatch, place: GlassPlace, out: number, kind: RoomKind, uvs: readonly Uv[]): void {
    const { from, to, bottom, top } = place;
    const corners = [this.point(from, bottom, out), this.point(to, bottom, out), this.point(to, top, out), this.point(from, top, out)];
    batch.glass(corners, uvs, roomView(kind, place, this.point(place.roomFrom, kind.isWhole ? bottom - kind.sill : bottom, 0)));
  }

  sideGlass(batch: WindowBatch, u: number, bottom: number, top: number, back: number, front: number, faces: 1 | -1, kind: RoomKind, uvs: readonly Uv[]): void {
    const [a, b] = faces === 1 ? [front, back] : [back, front];
    const corners = [this.point(u, bottom, a), this.point(u, bottom, b), this.point(u, top, b), this.point(u, top, a)];
    const to = front - back;
    batch.glass(corners, uvs, roomView(kind, { from: 0, to, bottom, top, roomFrom: 0, roomTo: to }, corners[0]!));
  }

  side(batch: MeshBatch, u: number, y0: number, y1: number, back: number, front: number, faces: 1 | -1, color: THREE.Color, uvs?: readonly Uv[]): void {
    const [a, b] = faces === 1 ? [front, back] : [back, front];
    batch.polygon(
      [this.point(u, y0, a), this.point(u, y0, b), this.point(u, y1, b), this.point(u, y1, a)],
      uvs ?? [[a, y0], [b, y0], [b, y1], [a, y1]],
      color,
    );
  }

  shelf(batch: MeshBatch, u0: number, u1: number, y: number, back: number, front: number, faces: 1 | -1, color: THREE.Color): void {
    const [a, b] = faces === 1 ? [front, back] : [back, front];
    batch.polygon(
      [this.point(u0, y, a), this.point(u1, y, a), this.point(u1, y, b), this.point(u0, y, b)],
      [[u0, a], [u1, a], [u1, b], [u0, b]],
      color,
    );
  }

  box(batch: MeshBatch, u0: number, u1: number, y0: number, y1: number, back: number, front: number, color: THREE.Color): void {
    this.panel(batch, u0, u1, y0, y1, front, color);
    this.side(batch, u1, y0, y1, back, front, 1, color);
    this.side(batch, u0, y0, y1, back, front, -1, color);
    this.shelf(batch, u0, u1, y1, back, front, 1, color);
    this.shelf(batch, u0, u1, y0, back, front, -1, color);
  }
}
