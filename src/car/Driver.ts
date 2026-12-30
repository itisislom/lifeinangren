import * as THREE from "three";
import { SEATED_EYE } from "./boarding";
import { DriverLeg } from "./DriverLeg";
import { aimHand, HandPose } from "./HandPose";
import { aimLimb, createJoint, type Joint, turnJoint } from "./limbs";

export type ArmSide = -1 | 1;

const GRIP = new THREE.Vector3(0.17702, -0.25874, -0.50219);
const GRIP_THUMB = new THREE.Vector3(-0.11167, 0.87516, -0.30305).normalize();
const GRIP_WRIST = new THREE.Vector3(0.3411, 0.34091, 0.87603).normalize();
const COMFORT = 0.9;
const SHOULDER_TRAVEL = 0.085;
const SHOULDER_EASE = 0.022;
const STRETCH = 0.997;
const UPPER_HELP = new THREE.Vector3(0.62, -1, 0.2);
const VERTICAL = new THREE.Vector3(0, 1, 0);

const FINGERS: ReadonlyArray<readonly [name: string, relax: readonly [number, number, number]]> = [
  ["index", [0.72, 0.62, 0.35]],
  ["middle", [0.68, 0.66, 0.38]],
  ["ring", [0.66, 0.62, 0.36]],
  ["pinky", [0.62, 0.55, 0.32]],
  ["thumb", [0.18, 0.1, 0.1]],
];

interface ArmBones {
  readonly parent: THREE.Matrix4;
  readonly parentTurn: THREE.Quaternion;
  readonly upper: Joint;
  readonly fore: Joint;
  readonly halfTwist: Joint;
  readonly fullTwist: Joint;
  readonly hand: Joint;
  readonly fingers: ReadonlyArray<{ readonly joint: Joint; readonly relax: number }>;
}

const position = new THREE.Vector3();

function mirror(turn: THREE.Quaternion): THREE.Quaternion {
  return turn.set(turn.x, -turn.y, -turn.z, turn.w);
}

export class Driver {
  readonly group = new THREE.Group();
  private readonly legs: Readonly<Record<ArmSide, DriverLeg>>;
  private readonly arms: Readonly<Record<ArmSide, ArmBones>>;
  private readonly shoulderRest = new THREE.Vector3();
  private readonly wristFromGrip = new THREE.Vector3();
  private readonly gripInverse = new THREE.Quaternion();
  private readonly upperInverse = new THREE.Quaternion();
  private readonly foreInverse = new THREE.Quaternion();
  private readonly foreAxis = new THREE.Vector3();
  private readonly restBend = new THREE.Vector3();
  private readonly upperLength: number;
  private readonly foreLength: number;
  private readonly wrist = new THREE.Vector3();
  private readonly shoulder = new THREE.Vector3();
  private readonly elbow = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly bend = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly toBody = new THREE.Quaternion();
  private readonly handTurn = new THREE.Quaternion();
  private readonly upperTurn = new THREE.Quaternion();
  private readonly foreTurn = new THREE.Quaternion();
  private readonly twist = new THREE.Quaternion();
  private readonly delta = new THREE.Quaternion();
  private readonly pose = new HandPose();

  constructor(scene: THREE.Object3D) {
    this.group.add(scene);
    this.group.updateMatrixWorld(true);
    const part = (name: string): THREE.Object3D => {
      const found = scene.getObjectByName(name);
      if (!found) throw new Error(`В модели водителя нет части ${name}`);
      return found;
    };
    this.legs = { [-1]: new DriverLeg(part, "L"), 1: new DriverLeg(part, "R") } as Record<ArmSide, DriverLeg>;
    this.arms = { [-1]: this.findBones(part, "L"), 1: this.findBones(part, "R") } as Record<ArmSide, ArmBones>;

    const elbow = new THREE.Vector3().setFromMatrixPosition(this.arms[1].fore.bone.matrixWorld);
    const wrist = new THREE.Vector3().setFromMatrixPosition(this.arms[1].hand.bone.matrixWorld);
    this.shoulderRest.setFromMatrixPosition(this.arms[1].upper.bone.matrixWorld);
    this.upperLength = elbow.distanceTo(this.shoulderRest);
    this.foreLength = wrist.distanceTo(elbow);
    this.restBend.copy(elbow).sub(this.shoulderRest);
    const span = wrist.clone().sub(this.shoulderRest).normalize();
    this.restBend.addScaledVector(span, -this.restBend.dot(span)).normalize();
    this.foreAxis.subVectors(wrist, elbow).normalize();
    aimLimb(this.upperInverse, elbow.clone().sub(this.shoulderRest).normalize(), this.restBend).invert();
    aimLimb(this.foreInverse, this.foreAxis, this.restBend).invert();
    aimHand(this.gripInverse, GRIP_THUMB, GRIP_WRIST);
    this.gripInverse.invert();
    this.wristFromGrip.subVectors(wrist, GRIP);
    this.prepareMeshes(scene);
  }

  restAnkle(side: ArmSide): THREE.Vector3 {
    return this.legs[side].restAnkle;
  }

  placeLeg(side: ArmSide, ankle: THREE.Vector3, footYaw: number, perch: number): void {
    const { position, rotation } = this.group;
    this.toBody.setFromAxisAngle(VERTICAL, -rotation.y);
    this.wrist.copy(ankle).sub(position).applyQuaternion(this.toBody);
    this.legs[side].place(this.wrist, this.handTurn.setFromAxisAngle(VERTICAL, footYaw - rotation.y), Math.max(SEATED_EYE.height + perch - position.y, 0));
  }

  writeShoulder(out: THREE.Vector3, eye: THREE.Vector3, turn: number): void {
    out.copy(this.shoulderRest).applyAxisAngle(VERTICAL, turn).add(eye);
  }

  placeArm(side: ArmSide, target: HandPose, eye: THREE.Vector3, turn: number): void {
    const { pose, wrist, shoulder, elbow, axis, bend, along, handTurn, upperTurn, foreTurn, twist } = this;
    this.toBody.setFromAxisAngle(VERTICAL, -turn);
    pose.position.copy(target.position).sub(eye).applyQuaternion(this.toBody);
    pose.rotation.copy(this.toBody).multiply(target.rotation);
    handTurn.copy(pose.rotation).multiply(this.gripInverse);
    wrist.copy(this.wristFromGrip).applyQuaternion(handTurn).add(pose.position);

    const longest = this.upperLength + this.foreLength;
    axis.subVectors(wrist, this.shoulderRest);
    const need = SHOULDER_EASE * Math.log(1 + Math.exp((axis.length() - longest * COMFORT) / SHOULDER_EASE));
    shoulder.copy(this.shoulderRest).addScaledVector(axis.normalize(), SHOULDER_TRAVEL * (1 - Math.exp(-need / SHOULDER_TRAVEL)));
    axis.subVectors(wrist, shoulder);
    const distance = Math.min(axis.length(), longest * STRETCH);
    axis.normalize();
    const reach = (this.upperLength ** 2 - this.foreLength ** 2 + distance ** 2) / (2 * distance);
    const aside = Math.sqrt(Math.max(this.upperLength ** 2 - reach ** 2, 0));
    bend.copy(UPPER_HELP).addScaledVector(axis, -UPPER_HELP.dot(axis)).normalize();
    elbow.copy(shoulder).addScaledVector(axis, reach).addScaledVector(bend, aside);
    wrist.copy(shoulder).addScaledVector(axis, distance);

    aimLimb(upperTurn, along.subVectors(elbow, shoulder).normalize(), bend).multiply(this.upperInverse);
    aimLimb(foreTurn, along.subVectors(wrist, elbow).normalize(), bend).multiply(this.foreInverse);
    twist.copy(foreTurn).invert().multiply(handTurn);
    const { foreAxis } = this;
    const turned = 2 * Math.atan2(twist.x * foreAxis.x + twist.y * foreAxis.y + twist.z * foreAxis.z, twist.w);
    const twisted = Math.atan2(Math.sin(turned), Math.cos(turned));

    const arm = this.arms[side];
    position.copy(shoulder);
    position.x *= side;
    arm.upper.bone.position.copy(position.applyMatrix4(arm.parent));
    this.turnArm(arm.upper, side, upperTurn, arm.parentTurn);
    this.turnArm(arm.fore, side, foreTurn, arm.upper.now);
    this.turnArm(arm.halfTwist, side, twist.setFromAxisAngle(foreAxis, twisted / 2).premultiply(foreTurn), arm.fore.now);
    this.turnArm(arm.fullTwist, side, twist.setFromAxisAngle(foreAxis, twisted).premultiply(foreTurn), arm.fore.now);
    this.turnArm(arm.hand, side, handTurn, arm.fore.now);
    for (const { joint, relax } of arm.fingers) {
      const half = (-relax * target.open) / 2;
      joint.bone.quaternion.copy(joint.restLocal).multiply(this.delta.set(Math.sin(half), 0, 0, Math.cos(half)));
    }
  }

  private turnArm(joint: Joint, side: ArmSide, turn: THREE.Quaternion, parent: THREE.Quaternion): void {
    this.delta.copy(turn);
    turnJoint(joint, side < 0 ? mirror(this.delta) : this.delta, parent);
  }

  private findBones(part: (name: string) => THREE.Object3D, end: "L" | "R"): ArmBones {
    const joint = (name: string): Joint => createJoint(part(`${name}${end}`));
    const clavicle = part(`clavicle${end}`);
    return {
      parent: clavicle.matrixWorld.clone().invert(),
      parentTurn: clavicle.getWorldQuaternion(new THREE.Quaternion()),
      upper: joint("upperarm"),
      fore: joint("forearm"),
      halfTwist: joint("twist1"),
      fullTwist: joint("twist2"),
      hand: joint("hand"),
      fingers: FINGERS.flatMap(([name, relax]) => relax.map((share, i) => ({ joint: joint(`${name}${i + 1}`), relax: share }))),
    };
  }

  private prepareMeshes(scene: THREE.Object3D): void {
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.frustumCulled = false;
      object.receiveShadow = true;
      const material = object.material as THREE.MeshStandardMaterial;
      if (material.map) material.map.anisotropy = 8;
      if (material.normalMap) material.normalMap.anisotropy = 8;
    });
  }
}
