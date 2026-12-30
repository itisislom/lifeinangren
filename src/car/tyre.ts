import { TYRE } from "./carConfig";

const STIFFNESS = Math.tan(Math.PI / 2 / TYRE.shape);

export interface TyreGrip {
  drive: number;
  side: number;
  usedSlip: number;
}

export function tyreGrip(
  spinSpeed: number,
  forwardSpeed: number,
  sideSpeed: number,
  load: number,
  nominalLoad: number,
  friction: number,
  out: TyreGrip,
): TyreGrip {
  const reference = Math.max(Math.abs(forwardSpeed), Math.abs(spinSpeed) * 0.7, TYRE.slowSpeed);
  const along = (spinSpeed - forwardSpeed) / reference / TYRE.peakSlipRatio;
  const across = -sideSpeed / reference / TYRE.peakSlipAngle;
  const slip = Math.hypot(along, across);
  const limit = load * friction * (1 - TYRE.loadFalloff * (load / nominalLoad - 1));
  const slope =
    slip < 1e-4 ? TYRE.shape * STIFFNESS : Math.sin(TYRE.shape * Math.atan(STIFFNESS * slip)) / slip;
  out.drive = (limit * TYRE.alongGrip * slope) / TYRE.peakSlipRatio / reference;
  out.side = limit * slope * across;
  out.usedSlip = slip;
  return out;
}
