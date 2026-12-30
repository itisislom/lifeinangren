import { CAR, CENTER_TO_FRONT, CENTER_TO_REAR, GRAVITY, SPRING } from "./carConfig";

const FRONT_REST = (CAR.mass * GRAVITY * CAR.frontShare) / 2;
const REAR_REST = (CAR.mass * GRAVITY * (1 - CAR.frontShare)) / 2;

export const REST_LOADS: readonly number[] = [FRONT_REST, FRONT_REST, REAR_REST, REAR_REST];

const ALONG = [CENTER_TO_FRONT, CENTER_TO_FRONT, -CENTER_TO_REAR, -CENTER_TO_REAR];
const ACROSS = [-CAR.halfTrack, CAR.halfTrack, -CAR.halfTrack, CAR.halfTrack];

export class Suspension {
  readonly loads = [...REST_LOADS];
  readonly wheelLift = [0, 0, 0, 0];
  readonly ground = [0, 0, 0, 0];
  height = 0;
  pitch = 0;
  roll = 0;
  private readonly groundSpeed = [0, 0, 0, 0];
  private heightSpeed = 0;
  private pitchSpeed = 0;
  private rollSpeed = 0;

  settle(ground: readonly number[]): void {
    ground.forEach((value, i) => (this.ground[i] = value));
    this.height = (ground[0]! + ground[1]! + ground[2]! + ground[3]!) / 4;
    this.pitch = Math.atan((ground[0]! + ground[1]! - ground[2]! - ground[3]!) / 2 / CAR.wheelbase);
    this.roll = Math.atan((ground[0]! + ground[2]! - ground[1]! - ground[3]!) / 4 / CAR.halfTrack);
    this.heightSpeed = this.pitchSpeed = this.rollSpeed = 0;
    this.groundSpeed.fill(0);
  }

  step(dt: number, target: readonly number[], speed: number, forwardForce: number, sideForce: number): void {
    const follow = 1 - Math.exp((-Math.max(Math.abs(speed), 0.4) * dt) / SPRING.tyreEnvelope);
    let lift = 0;
    let pitchTorque = forwardForce * CAR.centerHeight;
    let rollTorque = -sideForce * CAR.centerHeight;
    const squeeze: number[] = [];
    for (let i = 0; i < 4; i++) {
      const before = this.ground[i]!;
      this.ground[i] = before + (target[i]! - before) * follow;
      this.groundSpeed[i] = (this.ground[i]! - before) / dt;
      squeeze.push(this.ground[i]! - this.height - this.pitch * ALONG[i]! + this.roll * ACROSS[i]!);
    }
    for (let i = 0; i < 4; i++) {
      const isFront = i < 2;
      const other = squeeze[i ^ 1]!;
      const rate = isFront ? SPRING.frontRate : SPRING.rearRate;
      const damping = isFront ? SPRING.frontDamping : SPRING.rearDamping;
      const bar = isFront ? SPRING.frontRollBar : SPRING.rearRollBar;
      const speedOfSqueeze =
        this.groundSpeed[i]! - this.heightSpeed - this.pitchSpeed * ALONG[i]! + this.rollSpeed * ACROSS[i]!;
      const change = rate * squeeze[i]! + damping * speedOfSqueeze + (bar * (squeeze[i]! - other)) / 2;
      const load = Math.max(0, REST_LOADS[i]! + change);
      this.loads[i] = load;
      const extra = load - REST_LOADS[i]!;
      lift += extra;
      pitchTorque += extra * ALONG[i]!;
      rollTorque -= extra * ACROSS[i]!;
      this.wheelLift[i] = Math.min(Math.max(squeeze[i]!, -0.09), 0.09);
    }
    this.heightSpeed += (lift / SPRING.sprungMass) * dt;
    this.pitchSpeed += (pitchTorque / SPRING.pitchInertia) * dt;
    this.rollSpeed += (rollTorque / SPRING.rollInertia) * dt;
    this.height += this.heightSpeed * dt;
    this.pitch += this.pitchSpeed * dt;
    this.roll += this.rollSpeed * dt;
  }
}
