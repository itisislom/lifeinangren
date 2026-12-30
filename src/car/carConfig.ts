export const GRAVITY = 9.81;

export const CAR = {
  mass: 1500,
  yawInertia: 2550,
  wheelbase: 2.859,
  frontShare: 0.59,
  halfTrack: 0.795,
  centerHeight: 0.55,
  halfLength: 2.45,
  halfWidth: 0.925,
  cornerRadius: 0.22,
  wheelRadius: 0.348,
  wheelInertia: 1.6,
  dragFactor: 0.4,
  rollingResistance: 0.012,
  maxSteer: 0.6,
  steeringRatio: 11.5,
} as const;

export const CENTER_TO_FRONT = CAR.wheelbase * (1 - CAR.frontShare);
export const CENTER_TO_REAR = CAR.wheelbase * CAR.frontShare;
export const CENTER_AHEAD_OF_ORIGIN = CAR.wheelbase / 2 - CENTER_TO_FRONT;

export const TYRE = {
  peakSlipRatio: 0.1,
  peakSlipAngle: 0.15,
  shape: 1.4,
  alongGrip: 1.13,
  loadFalloff: 0.09,
  slowSpeed: 1.5,
} as const;

export const SPRING = {
  frontRate: 31000,
  rearRate: 25000,
  frontDamping: 2900,
  rearDamping: 2500,
  frontRollBar: 21000,
  rearRollBar: 12000,
  sprungMass: 1340,
  pitchInertia: 2300,
  rollInertia: 560,
  tyreEnvelope: 0.16,
} as const;

export const BRAKE = {
  totalTorque: 6100,
  frontShare: 0.66,
  handbrakeTorque: 1900,
  slipLimit: 0.13,
  releaseRate: 32,
  applyRate: 9,
} as const;

export const STABILITY = {
  startAngle: 0.07,
  driftAngle: 0.38,
  span: 0.14,
  foresight: 0.18,
  torque: 2200,
  releasedBy: 0.3,
  regainAngle: 0.04,
} as const;

export const ENGINE = {
  idle: 750,
  limit: 6600,
  torque: [
    [600, 130],
    [1000, 200],
    [1400, 290],
    [1700, 353],
    [4400, 353],
    [5300, 335],
    [6000, 288],
    [6600, 230],
  ],
  brakingBase: 18,
  brakingPerRpm: 0.011,
  boostTime: 0.3,
  stallRpm: 2500,
} as const;

export const GEARBOX = {
  ratios: [4.689, 3.306, 3.012, 2.446, 1.923, 1.446, 1.0, 0.747, 0.617],
  reverse: 2.96,
  reverseSpin: 32,
  final: 2.89,
  efficiency: 0.9,
  shiftTime: 0.24,
  shiftPause: 0.45,
} as const;
