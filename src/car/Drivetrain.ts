import { ENGINE, GEARBOX } from "./carConfig";

const RPM_PER_RADIAN = 60 / (Math.PI * 2);

function peakTorque(rpm: number): number {
  const points = ENGINE.torque;
  if (rpm <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [fromRpm, from] = points[i - 1]!;
    const [toRpm, to] = points[i]!;
    if (rpm <= toRpm) return from + ((to - from) * (rpm - fromRpm)) / (toRpm - fromRpm);
  }
  return 0;
}

export class Drivetrain {
  gear = 1;
  rpm: number = ENGINE.idle;
  private boost = 0;
  private shiftLeft = 0;
  private sinceShift: number = GEARBOX.shiftPause;

  selectReverse(): void {
    this.gear = -1;
    this.shiftLeft = 0;
  }

  selectDrive(): void {
    this.gear = 1;
    this.shiftLeft = 0;
  }

  wheelTorque(dt: number, wheelSpin: number, pedal: number): number {
    const isTooFastBack = this.gear < 0 && -wheelSpin > GEARBOX.reverseSpin;
    const throttle = isTooFastBack ? 0 : pedal;
    const ratio = this.ratio(this.gear);
    const turbine = Math.max(0, wheelSpin * Math.sign(ratio)) * Math.abs(ratio) * RPM_PER_RADIAN;
    this.shift(dt, turbine, throttle);

    const isLocked = turbine > 1500 && this.gear !== -1;
    const slipping = ENGINE.idle + (ENGINE.stallRpm - ENGINE.idle) * throttle;
    const wanted = isLocked ? turbine : Math.max(turbine, slipping * (1 - Math.min(turbine / 3200, 1) * 0.55), ENGINE.idle);
    this.rpm += (wanted - this.rpm) * (1 - Math.exp(-dt * (isLocked ? 22 : 9)));
    this.rpm = Math.min(Math.max(this.rpm, ENGINE.idle), ENGINE.limit);

    this.boost += (throttle - this.boost) * (1 - Math.exp(-dt / (throttle > this.boost ? ENGINE.boostTime : 0.08)));
    const calm = Math.min(throttle, 0.45);
    const fuelled = turbine >= ENGINE.limit ? 0 : calm + (throttle - calm) * Math.min(1, this.boost / Math.max(throttle, 0.01));
    const converter = isLocked ? 1 : 1 + 0.75 * Math.max(0, 1 - turbine / Math.max(this.rpm, 1));
    const pull = peakTorque(this.rpm) * fuelled * converter;
    const drag = (ENGINE.brakingBase + ENGINE.brakingPerRpm * turbine) * (1 - throttle) * Math.min(1, turbine / 900);
    const connected = this.shiftLeft > 0 ? 0.35 : 1;
    return (pull * GEARBOX.efficiency - drag) * ratio * connected;
  }

  private ratio(gear: number): number {
    if (gear < 0) return -GEARBOX.reverse * GEARBOX.final;
    return GEARBOX.ratios[gear - 1]! * GEARBOX.final;
  }

  private shift(dt: number, turbine: number, throttle: number): void {
    this.shiftLeft = Math.max(0, this.shiftLeft - dt);
    this.sinceShift += dt;
    if (this.gear < 1 || this.shiftLeft > 0 || this.sinceShift < GEARBOX.shiftPause) return;
    const up = 1900 + 4300 * throttle * throttle;
    const down = 1150 + 2700 * throttle * throttle;
    const lower = this.gear > 1 ? (turbine * this.ratio(this.gear - 1)) / this.ratio(this.gear) : Infinity;
    const higher = this.gear < GEARBOX.ratios.length ? (turbine * this.ratio(this.gear + 1)) / this.ratio(this.gear) : 0;
    if (turbine > up && higher > 1050) this.changeTo(this.gear + 1);
    else if (turbine < down && lower < up * 0.9) this.changeTo(this.gear - 1);
  }

  private changeTo(gear: number): void {
    this.gear = gear;
    this.shiftLeft = GEARBOX.shiftTime;
    this.sinceShift = 0;
  }
}
