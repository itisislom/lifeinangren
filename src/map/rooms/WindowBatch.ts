import * as THREE from "three";
import { MeshBatch, type Uv, type Vec3 } from "../MeshBatch";
import { type RoomLook, lookIntoRooms } from "./cornerRooms";
import type { Pane, RoomView } from "./roomTypes";

const CLEAR = new THREE.Color(1, 1, 1);
const CORNERS = 4;
const EMPTY: RoomLook = {
  spots: Array.from({ length: CORNERS }, () => [0, 0] as const),
  size: [0, 0, 0],
  picture: 0,
  seed: 0,
  turn: 0,
  pane: [0, 0],
  other: [0, 0, 0, 0],
};

export class WindowBatch extends MeshBatch {
  private readonly panes: Array<Pane | null> = [];

  override polygon(corners: readonly Vec3[], uvs: readonly Uv[], color: THREE.Color): void {
    this.addPane(corners, uvs, color, null);
  }

  glass(corners: readonly Vec3[], uvs: readonly Uv[], view: RoomView): void {
    this.addPane(corners, uvs, CLEAR, { corners, view });
  }

  lookInside(): RoomLook[] {
    const panes = this.panes.filter((pane) => pane !== null);
    const looks = lookIntoRooms(panes);
    let next = 0;
    return this.panes.map((pane) => (pane ? looks[next++]! : EMPTY));
  }

  override toGeometry(): THREE.BufferGeometry {
    const geometry = super.toGeometry();
    const looks = this.lookInside();
    const put = (name: string, size: number, read: (look: RoomLook, corner: number) => readonly number[]): void => {
      const values = looks.flatMap((look) => look.spots.flatMap((_, corner) => read(look, corner)));
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    };
    geometry.deleteAttribute("color");
    put("roomSpot", 4, ({ spots, picture, seed }, corner) => [...spots[corner]!, picture, seed]);
    put("roomSize", 4, ({ size, turn }) => [...size, turn]);
    put("roomPane", 2, ({ pane }) => pane);
    put("roomOther", 4, ({ other }) => other);
    return geometry;
  }

  private addPane(corners: readonly Vec3[], uvs: readonly Uv[], color: THREE.Color, pane: Pane | null): void {
    if (corners.length !== CORNERS) throw new Error("У окна должно быть четыре угла");
    super.polygon(corners, uvs, color);
    this.panes.push(pane);
  }
}
