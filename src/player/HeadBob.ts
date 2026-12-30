import { BOB, RUN_SPEED, WALK_SPEED } from "./playerConfig";

export interface HeadSway {
  up: number;
  side: number;
  roll: number;
  pitch: number;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class HeadBob {
  private phase = 0;
  private strength = 0;
  private effort = 0;
  private lean = 0;
  private readonly now: HeadSway = { up: 0, side: 0, roll: 0, pitch: 0 };
  private readonly before: HeadSway = { up: 0, side: 0, roll: 0, pitch: 0 };

  step(dt: number, speed: number, sideSpeed: number): void {
    Object.assign(this.before, this.now);
    const follow = 1 - Math.exp(-BOB.fade * dt);
    this.phase += (speed * dt * Math.PI) / (BOB.baseStep + BOB.stepPerSpeed * speed);
    if (this.phase > Math.PI * 2) this.phase -= Math.PI * 2;
    this.strength += (Math.min(speed / WALK_SPEED, 1) - this.strength) * follow;
    this.effort += (Math.min(Math.max((speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0), 1) - this.effort) * follow;
    this.lean += (sideSpeed / WALK_SPEED - this.lean) * follow;

    const { walk, run } = BOB;
    const swing = Math.sin(this.phase);
    const drop = Math.abs(Math.sin(this.phase)) * 2 - 1;
    const stamp = Math.cos(this.phase * 2 + 0.6);
    this.now.up = drop * mix(walk.up, run.up, this.effort) * this.strength;
    this.now.side = swing * mix(walk.side, run.side, this.effort) * this.strength;
    this.now.roll = -swing * mix(walk.roll, run.roll, this.effort) * this.strength - this.lean * BOB.lean;
    this.now.pitch = stamp * mix(walk.pitch, run.pitch, this.effort) * this.strength;
  }

  read(alpha: number, target: HeadSway): void {
    target.up = mix(this.before.up, this.now.up, alpha);
    target.side = mix(this.before.side, this.now.side, alpha);
    target.roll = mix(this.before.roll, this.now.roll, alpha);
    target.pitch = mix(this.before.pitch, this.now.pitch, alpha);
  }
}
