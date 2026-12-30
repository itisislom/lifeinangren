import * as THREE from "three";
import { aimLimb, createJoint, type Joint, turnJoint } from "./limbs";

const STRETCH = 0.995;

export class DriverLeg {
  readonly restAnkle = new THREE.Vector3();
  private readonly restHip = new THREE.Vector3();
  private readonly thigh: Joint;
  private readonly shin: Joint;
  private readonly foot: Joint;
  private readonly hipTurn: THREE.Quaternion;
  private readonly thighInverse = new THREE.Quaternion();
  private readonly shinInverse = new THREE.Quaternion();
  private readonly pelvis: THREE.Matrix4;
  private readonly hip = new THREE.Vector3();
  private readonly knee = new THREE.Vector3();
  private readonly pole = new THREE.Vector3();
  private readonly thighLength: number;
  private readonly shinLength: number;
  private readonly axis = new THREE.Vector3();
  private readonly bend = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();

  constructor(part: (name: string) => THREE.Object3D, end: "L" | "R") {
    const [thigh, shin, foot] = ["thigh", "shin", "foot"].map((name) => part(`${name}${end}`)) as [THREE.Object3D, THREE.Object3D, THREE.Object3D];
    this.thigh = createJoint(thigh);
    this.shin = createJoint(shin);
    this.foot = createJoint(foot);
    this.hipTurn = thigh.parent!.getWorldQuaternion(new THREE.Quaternion());
    this.pelvis = thigh.parent!.matrixWorld.clone().invert();
    const { restHip, restAnkle, knee, pole, along } = this;
    restHip.setFromMatrixPosition(thigh.matrixWorld);
    knee.setFromMatrixPosition(shin.matrixWorld);
    restAnkle.setFromMatrixPosition(foot.matrixWorld);
    this.thighLength = knee.distanceTo(restHip);
    this.shinLength = restAnkle.distanceTo(knee);
    const straight = restAnkle.clone().sub(restHip).normalize();
    pole.subVectors(knee, restHip);
    pole.addScaledVector(straight, -pole.dot(straight)).normalize();
    aimLimb(this.thighInverse, along.subVectors(knee, restHip).normalize(), pole).invert();
    aimLimb(this.shinInverse, along.subVectors(restAnkle, knee).normalize(), pole).invert();
    pole.add(straight);
  }

  place(ankle: THREE.Vector3, footTurn: THREE.Quaternion, hipLift: number): void {
    const { hip, knee, axis, bend, along, turn, thighLength, shinLength } = this;
    hip.copy(this.restHip);
    hip.y += hipLift;
    this.thigh.bone.position.copy(hip).applyMatrix4(this.pelvis);
    axis.subVectors(ankle, hip);
    const distance = Math.min(axis.length(), (thighLength + shinLength) * STRETCH);
    axis.normalize();
    const reach = (thighLength ** 2 - shinLength ** 2 + distance ** 2) / (2 * distance);
    const aside = Math.sqrt(Math.max(thighLength ** 2 - reach ** 2, 0));
    bend.copy(this.pole).addScaledVector(axis, -this.pole.dot(axis)).normalize();
    knee.copy(hip).addScaledVector(axis, reach).addScaledVector(bend, aside);
    aimLimb(turn, along.subVectors(knee, hip).normalize(), bend).multiply(this.thighInverse);
    turnJoint(this.thigh, turn, this.hipTurn);
    along.copy(hip).addScaledVector(axis, distance).sub(knee).normalize();
    aimLimb(turn, along, bend).multiply(this.shinInverse);
    turnJoint(this.shin, turn, this.thigh.now);
    turnJoint(this.foot, footTurn, this.shin.now);
  }
}
