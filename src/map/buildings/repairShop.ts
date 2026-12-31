import * as THREE from "three";
import type { Vec3 } from "../MeshBatch";
import { addBeam } from "../shapes";
import type { Facade } from "./Facade";
import { type FacadeContext, PLINTH_TOP, repairShopPlace } from "./facadeLayouts";
import { signSpot } from "./signSheet";

const CLEAR = new THREE.Color(1, 1, 1);
const STEP = new THREE.Color(0x857d72);
const NOSE = new THREE.Color(0x6a635a);
const DOOR = new THREE.Color(0x4a3529);
const BOARD = new THREE.Color(0x59402f);
const FRAME = new THREE.Color(0x38291f);
const HANDLE = new THREE.Color(0xa8a49a);
const SLAB = new THREE.Color(0xa7a196);
const RAIL = new THREE.Color(0x2f86b5);
const CASE = new THREE.Color(0x1b1c1f);
const EDGE = new THREE.Color(0xdfe6ec);
const SIGN = signSpot(640, 224, 1000, 270);
const SCREEN = signSpot(1660, 224, 340, 260);
const RISE = 0.165;
const TREAD = 0.3;
const LANDING = 0.45;
const MOST_STEPS = 12;
const HALF_TOP = 0.95;
const SPREAD = 0.03;
const DOOR_HALF = 0.6;
const DOOR_HEIGHT = 2.1;
const LEAF_BOARDS = 5;
const RAIL_HEIGHT = 0.92;
const SIGN_HALF = 0.86;
const SIGN_HEIGHT = 0.46;
const SIGN_SLANT = 0.12;
const SIGN_OUT = 0.07;

function addDoor({ batches: { paint } }: FacadeContext, facade: Facade, middle: number, sill: number): void {
  const top = sill + DOOR_HEIGHT;
  const outer = DOOR_HALF + 0.09;
  facade.box(paint, middle - outer, middle - DOOR_HALF, sill, top + 0.09, 0, 0.11, FRAME);
  facade.box(paint, middle + DOOR_HALF, middle + outer, sill, top + 0.09, 0, 0.11, FRAME);
  facade.box(paint, middle - DOOR_HALF, middle + DOOR_HALF, top, top + 0.09, 0, 0.11, FRAME);
  for (const side of [-1, 1]) {
    const [u0, u1] = side < 0 ? [middle - DOOR_HALF, middle - 0.01] : [middle + 0.01, middle + DOOR_HALF];
    facade.box(paint, u0, u1, sill, top, 0, 0.04, DOOR);
    const board = (u1 - u0) / LEAF_BOARDS;
    for (let i = 0; i < LEAF_BOARDS; i++) {
      facade.box(paint, u0 + i * board + 0.008, u0 + (i + 1) * board - 0.008, sill + 0.03, top - 0.03, 0.04, 0.062, BOARD);
    }
  }
  facade.box(paint, middle + 0.05, middle + 0.09, sill + 0.95, sill + 1.15, 0.06, 0.1, HANDLE);
}

function addSign({ batches: { signs, paint, concrete } }: FacadeContext, facade: Facade, middle: number, bottom: number): void {
  const top = bottom + SIGN_HEIGHT;
  const corner = (u: number, y: number, out: number): Vec3 => facade.point(middle + u, y, out);
  const at = (out: number): readonly [Vec3, Vec3, Vec3, Vec3] => [
    corner(-SIGN_HALF - SIGN_SLANT, bottom, out),
    corner(SIGN_HALF - SIGN_SLANT, bottom, out),
    corner(SIGN_HALF + SIGN_SLANT, top, out),
    corner(-SIGN_HALF + SIGN_SLANT, top, out),
  ];
  const face = at(SIGN_OUT);
  const back = at(0);
  signs.polygon(face, SIGN, CLEAR);
  face.forEach((from, i) => {
    const next = (i + 1) % 4;
    paint.polygon([from, back[i]!, back[next]!, face[next]!], [[0, 0], [0, 1], [1, 1], [1, 0]], EDGE);
  });
  facade.box(concrete, middle - 0.98, middle + 0.98, top + 0.06, top + 0.2, 0, 0.62, SLAB);
}

function addScreen({ batches: { signs, paint } }: FacadeContext, facade: Facade, u: number, y: number): void {
  facade.box(paint, u - 0.25, u + 0.25, y, y + 0.42, 0, 0.24, CASE);
  facade.box(paint, u - 0.2, u + 0.2, y - 0.05, y, 0, 0.18, CASE);
  facade.panel(signs, u - 0.21, u + 0.21, y + 0.05, y + 0.37, 0.245, CLEAR, SCREEN);
}

function addStairs({ batches, solids, getElevationAt }: FacadeContext, facade: Facade, middle: number, sill: number): void {
  const { concrete, paint } = batches;
  const groundAt = (u: number, out: number): number => {
    const { x, z } = facade.ground(u, out);
    return getElevationAt(x, z) - facade.baseY;
  };
  let step = 0;
  let out = 0;
  for (; step < MOST_STEPS; step++) {
    const front = LANDING + step * TREAD;
    const top = sill - step * RISE;
    const ground = Math.min(groundAt(middle - 1, front), groundAt(middle + 1, front));
    if (top <= ground + 0.03) break;
    const half = HALF_TOP + step * SPREAD;
    facade.box(concrete, middle - half, middle + half, ground - 0.4, top - 0.04, step === 0 ? 0 : out, front, STEP);
    facade.box(concrete, middle - half - 0.02, middle + half + 0.02, top - 0.04, top, step === 0 ? 0 : out, front + 0.03, NOSE);
    solids.addPlatform(facade.footprint(middle - half, middle + half, step === 0 ? 0 : out, front), facade.baseY + top);
    out = front;
  }
  for (const side of [-1, 1]) {
    const start = { u: middle + side * (HALF_TOP + 0.06), out: 0.1, y: sill };
    const landing = { ...start, out: LANDING };
    const foot = { u: middle + side * (HALF_TOP + step * SPREAD + 0.06), out: out + 0.12, y: groundAt(middle + side * 1.1, out + 0.12) };
    const place = ({ u, out: far, y }: typeof start, lift: number): Vec3 => facade.point(u, y + lift, far);
    const between = (t: number, lift: number): Vec3 =>
      facade.point(landing.u + (foot.u - landing.u) * t, landing.y + (foot.y - landing.y) * t + lift, landing.out + (foot.out - landing.out) * t);
    addBeam(paint, place(start, -0.3), place(start, RAIL_HEIGHT + 0.03), 0.05, 0.05, RAIL);
    addBeam(paint, place(foot, -0.35), place(foot, RAIL_HEIGHT + 0.03), 0.05, 0.05, RAIL);
    for (const lift of [RAIL_HEIGHT, 0.5, 0.18]) {
      const width = lift === RAIL_HEIGHT ? 0.055 : 0.03;
      addBeam(paint, place(start, lift), place(landing, lift), width, 0.035, RAIL);
      addBeam(paint, place(landing, lift), place(foot, lift), width, 0.035, RAIL);
    }
    const bars = Math.max(2, Math.round((foot.out - landing.out) / 0.4));
    for (let i = 0; i < bars; i++) {
      addBeam(paint, between(i / bars, i === 0 ? -0.1 : 0.18), between(i / bars, RAIL_HEIGHT), 0.028, 0.028, RAIL);
      if (i % 2 === 1) addBeam(paint, between(i / bars, 0.18), between(Math.min(1, (i + 1) / bars), 0.5), 0.022, 0.022, RAIL);
    }
    solids.addWall(facade.ground(start.u, 0), facade.ground(foot.u, foot.out), 0.03);
  }
}

export function addRepairShop(context: FacadeContext, facade: Facade): void {
  const middle = repairShopPlace(context, facade)?.u;
  if (middle === undefined) return;
  const sill = PLINTH_TOP;
  addDoor(context, facade, middle, sill);
  addSign(context, facade, middle, sill + DOOR_HEIGHT + 0.14);
  addScreen(context, facade, middle - 1.36, sill + DOOR_HEIGHT + 0.12);
  addStairs(context, facade, middle, sill);
}
