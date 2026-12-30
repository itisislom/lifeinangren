import type { ScenePoint } from "../types";
import {
  BRAKE, CAR, CENTER_AHEAD_OF_ORIGIN, CENTER_TO_FRONT, CENTER_TO_REAR, GRAVITY, STABILITY, TYRE,
} from "./carConfig";
import { type Obstacle, resolveHits } from "./carCollision";
import type { CarControls } from "./carControls";
import { Drivetrain } from "./Drivetrain";
import { REST_LOADS, Suspension } from "./Suspension";
import { tyreGrip } from "./tyre";

export interface SurfaceSample {
  readonly height: number;
  readonly grip: number;
  readonly drag: number;
}

export interface CarSurface {
  surfaceAt(x: number, z: number): SurfaceSample;
  obstaclesNear(x: number, z: number, reach: number): readonly Obstacle[];
}

const SUBSTEPS = 8;
const HOLD_SPEED = 0.35;
const GEAR_CHANGE_TIME = 0.25;
const SLIDE_PACE = 3;
const ALONG = [CENTER_TO_FRONT, CENTER_TO_FRONT, -CENTER_TO_REAR, -CENTER_TO_REAR];
const ACROSS = [-CAR.halfTrack, CAR.halfTrack, -CAR.halfTrack, CAR.halfTrack];

export class CarPhysics {
  readonly suspension = new Suspension();
  readonly drivetrain = new Drivetrain();
  readonly spins = [0, 0, 0, 0];
  readonly rolled = [0, 0, 0, 0];
  readonly steers = [0, 0];
  x = 0;
  z = 0;
  yaw = 0;
  velocityX = 0;
  velocityZ = 0;
  yawRate = 0;
  forwardAcceleration = 0;
  sideAcceleration = 0;
  slip = 0;
  lastHit = 0;
  private readonly targets = [0, 0, 0, 0];
  private readonly grips = [1, 1, 1, 1];
  private readonly drags = [0, 0, 0, 0];
  private readonly antiLock = [1, 1, 1, 1];
  private readonly grip = { drive: 0, side: 0, usedSlip: 0 };
  private traction = 1;
  private standTime = 0;
  private isDrifting = false;

  constructor(private readonly surface: CarSurface) {}

  get speed(): number {
    return -this.velocityX * Math.sin(this.yaw) - this.velocityZ * Math.cos(this.yaw);
  }

  get pace(): number {
    return Math.hypot(this.velocityX, this.velocityZ);
  }

  get slideAngle(): number {
    const { speed } = this;
    if (speed < SLIDE_PACE) return 0;
    const right = this.velocityX * Math.cos(this.yaw) - this.velocityZ * Math.sin(this.yaw);
    const growth = -this.yawRate - this.sideAcceleration / this.pace;
    return Math.atan2(-right - CENTER_TO_REAR * this.yawRate, speed) + growth * STABILITY.foresight;
  }

  get originX(): number {
    return this.x + Math.sin(this.yaw) * CENTER_AHEAD_OF_ORIGIN;
  }

  get originZ(): number {
    return this.z + Math.cos(this.yaw) * CENTER_AHEAD_OF_ORIGIN;
  }

  get isReversing(): boolean {
    return this.drivetrain.gear < 0;
  }

  place({ x, z }: ScenePoint, yaw: number): void {
    this.yaw = yaw;
    this.x = x - Math.sin(yaw) * CENTER_AHEAD_OF_ORIGIN;
    this.z = z - Math.cos(yaw) * CENTER_AHEAD_OF_ORIGIN;
    this.velocityX = this.velocityZ = this.yawRate = 0;
    this.spins.fill(0);
    this.readGround();
    this.suspension.settle(this.targets);
  }

  chooseGear(dt: number, forward: number): void {
    this.standTime = this.pace < 0.05 ? this.standTime + dt : 0;
    if (this.standTime < GEAR_CHANGE_TIME) return;
    if (forward < 0 && !this.isReversing) this.drivetrain.selectReverse();
    else if (forward > 0 && this.isReversing) this.drivetrain.selectDrive();
  }

  step(dt: number, controls: CarControls): void {
    this.readGround();
    this.steerWheels(controls.steer);
    const { pace } = this;
    const obstacles = this.surface.obstaclesNear(this.originX, this.originZ, CAR.halfLength + 0.6 + pace * dt);
    const part = dt / SUBSTEPS;
    this.lastHit = 0;
    const { x, z, yaw } = this;
    for (let i = 0; i < SUBSTEPS; i++) {
      this.substep(part, controls);
      if (obstacles.length > 0) this.lastHit = Math.max(this.lastHit, resolveHits(this, obstacles));
    }
    const isHeld = controls.gas < 0.02 && pace < HOLD_SPEED && this.lastHit === 0;
    if (isHeld) {
      this.x = x;
      this.z = z;
      this.yaw = yaw;
      this.velocityX = this.velocityZ = this.yawRate = 0;
      this.spins.fill(0);
    }
  }

  wheelPoint(i: number): ScenePoint {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    return {
      x: this.x - sin * ALONG[i]! + cos * ACROSS[i]!,
      z: this.z - cos * ALONG[i]! - sin * ACROSS[i]!,
    };
  }

  private readGround(): void {
    for (let i = 0; i < 4; i++) {
      const { x, z } = this.wheelPoint(i);
      const { height, grip, drag } = this.surface.surfaceAt(x, z);
      this.targets[i] = height;
      this.grips[i] = grip;
      this.drags[i] = drag;
    }
  }

  private steerWheels(steer: number): void {
    const bend = Math.tan(steer) / CAR.wheelbase;
    this.steers[0] = Math.atan((CAR.wheelbase * bend) / (1 - bend * CAR.halfTrack));
    this.steers[1] = Math.atan((CAR.wheelbase * bend) / (1 + bend * CAR.halfTrack));
  }

  private substep(dt: number, controls: CarControls): void {
    const { suspension, spins } = this;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const forward = -this.velocityX * sin - this.velocityZ * cos;
    const right = this.velocityX * cos - this.velocityZ * sin;
    const drive = (this.drivetrain.wheelTorque(dt, (spins[0]! + spins[1]!) / 2, controls.gas) * this.traction) / 2;
    const steady = this.stabilise(controls.handbrake);
    let forwardForce = 0;
    let rightForce = 0;
    let turn = 0;
    let worstDrive = 0;
    let worstSlip = 0;

    for (let i = 0; i < 4; i++) {
      const a = ALONG[i]!;
      const b = ACROSS[i]!;
      const isFront = i < 2;
      const steer = isFront ? this.steers[i]! : 0;
      const cs = Math.cos(steer);
      const sn = Math.sin(steer);
      const vf = forward + b * this.yawRate;
      const vs = right - a * this.yawRate;
      const along = vf * cs - vs * sn;
      const across = vf * sn + vs * cs;
      const load = suspension.loads[i]!;
      const grip = tyreGrip(spins[i]! * CAR.wheelRadius, along, across, load, REST_LOADS[i]!, this.grips[i]!, this.grip);
      worstSlip = Math.max(worstSlip, grip.usedSlip);

      const share = (isFront ? BRAKE.frontShare : 1 - BRAKE.frontShare) / 2;
      const lock = this.antiLock[i]!;
      const correction = isFront ? Math.max(ACROSS[i]! < 0 ? steady : -steady, 0) : 0;
      const pads = (controls.brake * BRAKE.totalTorque * share + correction) * lock + (isFront ? 0 : controls.handbrake * BRAKE.handbrakeTorque);
      const rolling = (CAR.rollingResistance + this.drags[i]!) * load * CAR.wheelRadius;
      const spin = this.turnWheel(dt, i, isFront ? drive : 0, pads + rolling, along, grip.drive);
      const pull = grip.drive * (spin * CAR.wheelRadius - along);

      const slipRatio = (spin * CAR.wheelRadius - along) / Math.max(Math.abs(along), TYRE.slowSpeed);
      const isLocking = Math.abs(along) > 0.4 && slipRatio * Math.sign(along) < -BRAKE.slipLimit;
      this.antiLock[i] = Math.min(1, Math.max(0.05, lock + (isLocking ? -BRAKE.releaseRate : BRAKE.applyRate) * dt));
      if (isFront) worstDrive = Math.max(worstDrive, slipRatio * Math.sign(drive));

      const ff = pull * cs + grip.side * sn;
      const fs = -pull * sn + grip.side * cs;
      forwardForce += ff;
      rightForce += fs;
      turn += b * ff - a * fs;
    }
    this.slip = worstSlip;
    this.traction = Math.min(1, Math.max(0.12, this.traction + (worstDrive > BRAKE.slipLimit ? -7 : 3) * dt));

    suspension.step(dt, this.targets, Math.hypot(forward, right), forwardForce, rightForce);
    const { ground } = suspension;
    const uphill = (ground[0]! + ground[1]! - ground[2]! - ground[3]!) / 2 / CAR.wheelbase;
    const leaning = (ground[1]! + ground[3]! - ground[0]! - ground[2]!) / 4 / CAR.halfTrack;
    const pace = Math.hypot(forward, right);
    const ahead = (forwardForce - CAR.dragFactor * forward * pace) / CAR.mass - GRAVITY * uphill;
    const aside = (rightForce - CAR.dragFactor * 2.2 * right * pace) / CAR.mass - GRAVITY * leaning;
    this.forwardAcceleration = ahead;
    this.sideAcceleration = aside;
    this.velocityX += (-ahead * sin + aside * cos) * dt;
    this.velocityZ += (-ahead * cos - aside * sin) * dt;
    this.yawRate += (turn / CAR.yawInertia) * dt;
    this.x += this.velocityX * dt;
    this.z += this.velocityZ * dt;
    this.yaw += this.yawRate * dt;
  }

  private stabilise(handbrake: number): number {
    const { slideAngle } = this;
    const size = Math.abs(slideAngle);
    if (handbrake > STABILITY.releasedBy) this.isDrifting = true;
    else if (size < STABILITY.regainAngle) this.isDrifting = false;
    if (handbrake > STABILITY.releasedBy) return 0;
    const share = (size - (this.isDrifting ? STABILITY.driftAngle : STABILITY.startAngle)) / STABILITY.span;
    return Math.sign(slideAngle) * Math.min(Math.max(share, 0), 1) * STABILITY.torque;
  }

  private turnWheel(dt: number, i: number, torque: number, stopping: number, along: number, stiffness: number): number {
    const { wheelRadius: radius, wheelInertia } = CAR;
    const inertia = wheelInertia + dt * radius * radius * stiffness;
    let spin = (this.spins[i]! * wheelInertia + dt * (torque + radius * stiffness * along)) / inertia;
    const stopped = (dt * stopping) / inertia;
    spin = Math.abs(spin) <= stopped ? 0 : spin - Math.sign(spin) * stopped;
    this.spins[i] = spin;
    this.rolled[i]! += spin * dt;
    return spin;
  }
}
