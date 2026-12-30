import { CENTER_AHEAD_OF_ORIGIN } from "./carConfig";
import type { CarControls } from "./carControls";
import type { CarPhysics } from "./CarPhysics";

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class CarPose {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  pitch = 0;
  roll = 0;
  wheel = 0;
  readonly steers = [0, 0];
  readonly rolled = [0, 0, 0, 0];
  readonly lifts = [0, 0, 0, 0];

  capture(physics: CarPhysics, controls: CarControls): void {
    const { suspension } = physics;
    this.x = physics.originX;
    this.z = physics.originZ;
    this.y = suspension.height - suspension.pitch * CENTER_AHEAD_OF_ORIGIN;
    this.yaw = physics.yaw;
    this.pitch = suspension.pitch;
    this.roll = suspension.roll;
    this.wheel = controls.wheelAngle;
    for (let i = 0; i < 2; i++) this.steers[i] = physics.steers[i]!;
    for (let i = 0; i < 4; i++) {
      this.rolled[i] = physics.rolled[i]!;
      this.lifts[i] = suspension.wheelLift[i]!;
    }
  }

  copy(from: CarPose): void {
    this.blend(from, from, 1);
  }

  blend(from: CarPose, to: CarPose, t: number): void {
    this.x = mix(from.x, to.x, t);
    this.y = mix(from.y, to.y, t);
    this.z = mix(from.z, to.z, t);
    this.yaw = mix(from.yaw, to.yaw, t);
    this.pitch = mix(from.pitch, to.pitch, t);
    this.roll = mix(from.roll, to.roll, t);
    this.wheel = mix(from.wheel, to.wheel, t);
    for (let i = 0; i < 2; i++) this.steers[i] = mix(from.steers[i]!, to.steers[i]!, t);
    for (let i = 0; i < 4; i++) {
      this.rolled[i] = mix(from.rolled[i]!, to.rolled[i]!, t);
      this.lifts[i] = mix(from.lifts[i]!, to.lifts[i]!, t);
    }
  }
}
