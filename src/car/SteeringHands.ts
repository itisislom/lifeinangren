import * as THREE from "three";
import { aimHand, type HandPose } from "./HandPose";

const RIM_RADIUS = 0.1783;
const REST = 0.12;
const HIGH_GRIP = 1.05;
const LOW_GRIP = -0.4;
const HIGHEST = 1.25;
const LOWEST = -0.75;
const SOON_HIGH = 0.85;
const EARLY_RELEASE = 0.7;
const MOVE_TIME = 0.44;
const FAST_MOVE_TIME = 0.27;
const CALM_SPEED = 2.5;
const FAST_SPEED = 5.4;
const EXPECTED_PACE = 1.6;
const RETARGET_SPEED = 5;
const LIFT = 0.055;
const SPREAD = 0.055;
const LIFT_SHARE = 0.42;
const OPEN_SHARE = 0.24;
const SLIDE_PACE = 6;
const SLIDE_SPEED = 3.2;
const SLIDE_PUSH = 22;
const SLIDE_OPEN = 0.22;
const OPEN_PACE = 28;
const REST_ROLL = 0.35;
const REST_REACH = 0;
const ROLL_SHARE = 0.7;
const MIN_ROLL = -0.75;
const MAX_ROLL = 0.8;

export interface WheelMotion {
  readonly angle: number;
  readonly speed: number;
  readonly remaining: number;
  readonly isFree: boolean;
}

export interface HandState {
  angle: number;
  lift: number;
  open: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function smooth(t: number): number {
  return t * t * t * (t * (6 * t - 15) + 10);
}

class SteeringHand {
  readonly state: HandState = { angle: REST, lift: 0, open: 0 };
  readonly before: HandState = { angle: REST, lift: 0, open: 0 };
  private moved = 1;
  private from = 0;
  private to = REST;
  private start = 0;
  private slide = 0;
  private moveTime = MOVE_TIME;

  constructor(private readonly side: -1 | 1) {}

  get isHolding(): boolean {
    return this.moved >= 1;
  }

  step(dt: number, wheel: WheelMotion, turnedBy: number, other: SteeringHand): void {
    const { state, side } = this;
    Object.assign(this.before, state);
    const speed = side * wheel.speed;
    const turned = side * wheel.angle;
    let open = 0;
    if (this.isHolding) {
      state.angle += side * turnedBy;
      state.lift = 0;
      if (!wheel.isFree) this.slide = 0;
      if (wheel.isFree) open = this.slideHome(dt) * SLIDE_OPEN;
      else if (other.isHolding) this.plan(speed, side * wheel.remaining, turned, other.state.angle);
    }
    if (!this.isHolding) {
      this.moved = Math.min(1, this.moved + dt / this.moveTime);
      this.followTurn(dt, speed);
      const left = 1 - this.moved;
      const leaving = this.from + (turned - this.start);
      const arriving = this.to - speed * this.moveTime * left;
      state.angle = leaving + (arriving - leaving) * smooth(this.moved);
      const nearest = Math.min(this.moved, left);
      state.lift = smooth(Math.min(nearest / LIFT_SHARE, 1));
      open = smooth(Math.min(nearest / OPEN_SHARE, 1));
    }
    state.open += (open - state.open) * (1 - Math.exp(-OPEN_PACE * dt));
  }

  private followTurn(dt: number, speed: number): void {
    if (Math.abs(speed) < 0.3) return;
    const gap = (speed < 0 ? HIGH_GRIP : LOW_GRIP) - this.to;
    this.to += clamp(gap, -RETARGET_SPEED * dt, RETARGET_SPEED * dt);
  }

  private slideHome(dt: number): number {
    const gap = REST - this.state.angle;
    const wanted = clamp(gap * SLIDE_PACE, -SLIDE_SPEED, SLIDE_SPEED);
    this.slide += clamp(wanted - this.slide, -SLIDE_PUSH * dt, SLIDE_PUSH * dt);
    this.state.angle += this.slide * dt;
    return Math.min(Math.abs(this.slide), 1);
  }

  private plan(speed: number, remaining: number, turned: number, otherAngle: number): void {
    const { angle } = this.state;
    const expected = Math.max(Math.abs(speed), Math.min(Math.abs(remaining) * EXPECTED_PACE, FAST_SPEED));
    const haste = clamp((expected - CALM_SPEED) / (FAST_SPEED - CALM_SPEED), 0, 1);
    const moveTime = MOVE_TIME + (FAST_MOVE_TIME - MOVE_TIME) * haste;
    const last = angle + remaining;
    if (speed > 0 && last > HIGHEST && angle > EARLY_RELEASE) this.reach(LOW_GRIP, turned, moveTime);
    else if (speed < 0 && (otherAngle < EARLY_RELEASE || otherAngle - remaining <= HIGHEST) && (last < LOWEST || otherAngle - remaining > HIGHEST)) {
      const otherSoon = otherAngle - speed * moveTime;
      if (otherSoon > SOON_HIGH || angle < LOWEST) this.reach(HIGH_GRIP, turned, moveTime);
    }
  }

  private reach(angle: number, turned: number, moveTime: number): void {
    this.moveTime = moveTime;
    this.from = this.state.angle;
    this.start = turned;
    this.to = angle;
    this.moved = 0;
  }
}

export class SteeringHands {
  private readonly left = new SteeringHand(-1);
  private readonly right = new SteeringHand(1);
  private readonly shown: HandState = { angle: 0, lift: 0, open: 0 };
  private angle = 0;

  step(dt: number, wheel: WheelMotion): void {
    const turnedBy = wheel.angle - this.angle;
    this.angle = wheel.angle;
    const order = wheel.speed > 0 ? [this.left, this.right] : [this.right, this.left];
    order[0]!.step(dt, wheel, turnedBy, order[1]!);
    order[1]!.step(dt, wheel, turnedBy, order[0]!);
  }

  read(side: -1 | 1, alpha: number): HandState {
    const { state, before } = side < 0 ? this.left : this.right;
    const { shown } = this;
    shown.angle = before.angle + (state.angle - before.angle) * alpha;
    shown.lift = before.lift + (state.lift - before.lift) * alpha;
    shown.open = before.open + (state.open - before.open) * alpha;
    return shown;
  }
}

const radial = new THREE.Vector3();
const tangent = new THREE.Vector3();
const toDriver = new THREE.Vector3();
const reach = new THREE.Vector3();
const wrist = new THREE.Vector3();

export function writeWheelGrip(
  out: HandPose,
  { angle, lift, open }: HandState,
  hub: THREE.Vector3,
  tilt: THREE.Quaternion,
  shoulder: THREE.Vector3,
): void {
  radial.set(Math.cos(angle), Math.sin(angle), 0).applyQuaternion(tilt);
  tangent.set(-Math.sin(angle), Math.cos(angle), 0).applyQuaternion(tilt);
  toDriver.set(0, 0, 1).applyQuaternion(tilt);
  out.position.copy(hub).addScaledVector(radial, RIM_RADIUS + lift * SPREAD).addScaledVector(toDriver, lift * LIFT);
  reach.subVectors(shoulder, out.position);
  const wanted = Math.atan2(reach.dot(radial), reach.dot(toDriver));
  const roll = clamp(REST_ROLL + (wanted - REST_REACH) * ROLL_SHARE, MIN_ROLL, MAX_ROLL);
  wrist.copy(toDriver).multiplyScalar(Math.cos(roll)).addScaledVector(radial, Math.sin(roll));
  aimHand(out.rotation, tangent, wrist);
  out.open = open;
}
