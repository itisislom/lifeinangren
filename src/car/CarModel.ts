import * as THREE from "three";
import type { CarPose } from "./CarPose";

const WHEELS = ["fl", "fr", "rl", "rr"] as const;
const GLASS_OPACITY = 0.14;
const COLUMN_REACH = 0.04;
const AXIS = new THREE.Vector3(0, 0, 1);

export type DoorSide = -1 | 1;

export class CarModel {
  readonly root = new THREE.Group();
  readonly solidMeshes: THREE.Mesh[] = [];
  readonly steeringPosition: THREE.Vector3;
  readonly steeringTilt: THREE.Quaternion;
  private readonly wheels: ReadonlyArray<{ wheel: THREE.Object3D; hub: THREE.Object3D; height: number }>;
  private readonly steering: THREE.Object3D;
  private readonly doors: ReadonlyMap<DoorSide, THREE.Object3D>;
  private readonly turn = new THREE.Quaternion();

  constructor(scene: THREE.Object3D, clusterTexture: THREE.Texture) {
    this.root.rotation.order = "YXZ";
    this.root.add(scene);
    const part = (name: string): THREE.Object3D => {
      const found = scene.getObjectByName(name);
      if (!found) throw new Error(`В модели машины нет части ${name}`);
      return found;
    };
    this.wheels = WHEELS.map((name) => {
      const wheel = part(`wheel_${name}`);
      wheel.rotation.order = "YXZ";
      return { wheel, hub: part(`hub_${name}`), height: wheel.position.y };
    });
    this.steering = part("steering");
    this.steeringTilt = this.steering.quaternion.clone();
    this.steering.position.addScaledVector(AXIS.clone().applyQuaternion(this.steeringTilt), COLUMN_REACH);
    this.steeringPosition = this.steering.position.clone();
    this.doors = new Map([[-1, part("door_fl")], [1, part("door_fr")]]);
    this.prepareMeshes(scene, part("cluster"), clusterTexture);
  }

  apply(pose: CarPose): void {
    const { root, steering } = this;
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(pose.pitch, pose.yaw, -pose.roll);
    this.wheels.forEach(({ wheel, hub, height }, i) => {
      const steer = pose.steers[i] ?? 0;
      wheel.rotation.set(-pose.rolled[i]!, steer, 0);
      hub.rotation.set(0, steer, 0);
      wheel.position.y = hub.position.y = height + pose.lifts[i]!;
    });
    steering.quaternion.copy(this.steeringTilt).multiply(this.turn.setFromAxisAngle(AXIS, pose.wheel));
  }

  openDoor(side: DoorSide, angle: number): void {
    this.doors.get(side)!.rotation.y = side * angle;
  }

  private prepareMeshes(scene: THREE.Object3D, cluster: THREE.Object3D, clusterTexture: THREE.Texture): void {
    const display = new THREE.MeshBasicMaterial({ map: clusterTexture });
    cluster.traverse((object) => {
      if (object instanceof THREE.Mesh) object.material = display;
    });
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.Material;
      object.receiveShadow = true;
      if (material.transparent) {
        material.depthWrite = false;
        if (material.name.includes("glasstinted")) material.opacity = GLASS_OPACITY;
      }
      else this.solidMeshes.push(object);
    });
  }
}
