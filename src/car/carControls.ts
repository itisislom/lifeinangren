import { CAR, GRAVITY } from "./carConfig";

const WHEEL_LOCK = CAR.maxSteer * CAR.steeringRatio;
const TURN_SPEED = 5.4;
const FAST_TURN_SPEED = 4.2;
const RETURN_SPEED = 5.6;
const SLIDE_TURN_SPEED = 12;
const TURN_PUSH = 40;
const SLIDE_PUSH = 120;
const TURN_SETTLE = 10;
const SLIDE_START = 0.07;
const DRIFT_ANGLE = 0.35;
const COMFORT_GRIP = 0.82;

export interface DriverInput {
  readonly forward: number;
  readonly right: number;
  readonly handbrake: boolean;
}

export interface CarMotion {
  readonly pace: number;
  readonly slideAngle: number;
  readonly isReversing: boolean;
}

function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}

export class CarControls {
  gas = 0;
  brake = 0;
  handbrake = 0;
  wheelAngle = 0;
  wheelSpeed = 0;
  wheelTarget = 0;
  isWheelFree = true;

  get steer(): number {
    return this.wheelAngle / CAR.steeringRatio;
  }

  step(dt: number, { forward, right, handbrake }: DriverInput, { pace, slideAngle, isReversing }: CarMotion): void {
    const pressed = isReversing ? -forward : forward;
    this.gas = approach(this.gas, Math.max(pressed, 0), dt * (pressed > 0 ? 2.2 : 6));
    this.brake = approach(this.brake, Math.max(-pressed, 0), dt * (pressed < 0 ? 7 : 9));
    this.handbrake = approach(this.handbrake, handbrake ? 1 : 0, dt * 8);

    const gripLimit = Math.atan((CAR.wheelbase * COMFORT_GRIP * GRAVITY) / Math.max(pace * pace, 1)) + 0.07;
    const limit = Math.min(WHEEL_LOCK, gripLimit * CAR.steeringRatio);
    const allowed = right * slideAngle > 0 ? DRIFT_ANGLE : SLIDE_START;
    const slide = Math.sign(slideAngle) * Math.max(Math.abs(slideAngle) - allowed, 0) * CAR.steeringRatio;
    const wanted = -right * limit + slide;
    this.isWheelFree = right === 0;
    this.wheelTarget = Math.min(Math.max(wanted, -WHEEL_LOCK), WHEEL_LOCK);
    const usual = this.isWheelFree
      ? RETURN_SPEED * Math.min(pace / 4, 1)
      : TURN_SPEED + (FAST_TURN_SPEED - TURN_SPEED) * Math.min(pace / 25, 1);
    const pull = Math.min(Math.abs(slide) / 2, 1);
    this.turnWheel(dt, usual + (SLIDE_TURN_SPEED - usual) * pull, TURN_PUSH + (SLIDE_PUSH - TURN_PUSH) * pull);
  }

  private turnWheel(dt: number, rate: number, push: number): void {
    const speed = Math.min(Math.max((this.wheelTarget - this.wheelAngle) * TURN_SETTLE, -rate), rate);
    this.wheelSpeed = approach(this.wheelSpeed, speed, push * dt);
    this.wheelAngle = Math.min(Math.max(this.wheelAngle + this.wheelSpeed * dt, -WHEEL_LOCK), WHEEL_LOCK);
  }

  release(dt: number): void {
    this.isWheelFree = true;
    this.wheelTarget = this.wheelAngle;
    this.turnWheel(dt, 0, TURN_PUSH);
    this.gas = approach(this.gas, 0, dt * 6);
    this.brake = approach(this.brake, 0, dt * 6);
    this.handbrake = approach(this.handbrake, 1, dt * 5);
  }
}
