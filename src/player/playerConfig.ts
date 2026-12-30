export const WALK_SPEED = 4;
export const RUN_SPEED = 8;
export const ACCELERATION = 9;
export const EYE_HEIGHT = 1.42;
export const BODY_RADIUS = 0.4;
export const MAX_STEP_UP = 0.45;
export const HEIGHT_FOLLOW = 14;
export const MAP_EDGE_MARGIN = 5;

export const FLY_SPEED = 14;
export const FLY_FAST_SPEED = 45;
export const FLY_ACCELERATION = 10;
export const FLY_GROUND_GAP = 0.4;
export const FLY_MAX_HEIGHT = 400;

export const BOB = {
  baseStep: 0.8,
  stepPerSpeed: 0.19,
  fade: 7,
  walk: { up: 0.03, side: 0.022, roll: 0.0045, pitch: 0.003 },
  run: { up: 0.065, side: 0.045, roll: 0.011, pitch: 0.0075 },
  lean: 0.012,
} as const;
