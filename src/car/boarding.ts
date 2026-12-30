import * as THREE from "three";
import { aimHand, HandPose } from "./HandPose";
import { type Key, smoothTrack } from "./keyTrack";

export const SEAT_X = 0.385;
export const SEATED_EYE = { height: 1.2, back: -0.055 } as const;
export const STAND = { out: 1.05, back: 0.44 } as const;
export const BOARDING_TIME = 4.3;
export const DOOR_HINGE = { out: 0.868 - SEAT_X, back: -0.843 } as const;
export const DOOR_LENGTH = 1.16;
export const DOOR_OPEN = 1.02;

const EYE_OUT: readonly Key[] = [[0, STAND.out], [0.5, 0.98], [1.35, 1.12], [1.75, 0.86], [2.2, 0.5], [2.6, 0.17], [3, 0], [3.3, 0.09], [3.75, 0.02], [4.1, 0]];
const EYE_BACK: readonly Key[] = [[0, STAND.back], [0.5, 0.4], [1.35, 0.52], [1.75, 0.28], [2.2, 0.14], [2.6, 0.1], [3, SEATED_EYE.back], [4.1, SEATED_EYE.back]];
const EYE_DROP: readonly Key[] = [[0, 0], [0.5, 0.1], [1.35, 0.03], [1.75, 0.16], [2.2, 1.08], [2.6, 1.3], [3, 1], [3.3, 1.04], [3.75, 1], [4.1, 1]];
const YAW: readonly Key[] = [[0, 1], [0.6, 0.95], [1.35, 0.72], [1.8, 0.95], [2.25, 0.7], [2.65, 0.1], [3.05, -0.62], [3.5, -0.55], [4.05, 0]];
const PITCH: readonly Key[] = [[0, -0.55], [0.6, -0.62], [1.35, -0.42], [1.8, -0.5], [2.25, -0.32], [2.65, -0.18], [3.05, -0.36], [3.5, -0.26], [4.05, -0.05]];
const BODY_YAW: readonly Key[] = [[0, 1.15], [1.8, 1.15], [2.25, 0.8], [2.7, 0.08], [3, 0], [3.2, -0.12], [3.8, 0]];
const DOOR: readonly Key[] = [[0.62, 0], [1.45, DOOR_OPEN], [3.15, DOOR_OPEN], [3.72, 0]];
const OUTER_HAND: readonly Key[] = [[0.05, 0], [0.52, 1], [1.3, 1], [1.62, 0]];
const INNER_HAND: readonly Key[] = [[2.55, 0], [3.1, 1], [3.74, 1], [4.12, 0]];
const LEAD_TO_WHEEL: readonly Key[] = [[3.74, 0], [4.18, 1]];
const OTHER_TO_WHEEL: readonly Key[] = [[2.95, 0], [3.55, 1]];

const OUTER_HANDLE = new THREE.Vector3(0.925 - SEAT_X, 0.885, 0.085);
const INNER_HANDLE = new THREE.Vector3(0.787 - SEAT_X, 0.864, -0.385);
const FORWARD = new THREE.Vector3(0, 0, -1);
const VERTICAL = new THREE.Vector3(0, 1, 0);

export interface BoardingFrame {
  readonly eye: THREE.Vector3;
  yaw: number;
  pitch: number;
  bodyYaw: number;
  door: number;
  seated: number;
  leadToWheel: number;
  otherToWheel: number;
  readonly lead: HandPose;
}

export function createBoardingFrame(): BoardingFrame {
  return {
    eye: new THREE.Vector3(), yaw: 0, pitch: 0, bodyYaw: 0, door: 0, seated: 0, leadToWheel: 0, otherToWheel: 0, lead: new HandPose(),
  };
}

const outerHand = new HandPose();
const innerHand = new HandPose();
const thumb = new THREE.Vector3();
const wrist = new THREE.Vector3();
const swing = new THREE.Quaternion();

function holdDoor(out: HandPose, handle: THREE.Vector3, wristOut: number, wristUp: number, door: number): void {
  swing.setFromAxisAngle(VERTICAL, door);
  out.position.set(handle.x - DOOR_HINGE.out, 0, handle.z - DOOR_HINGE.back).applyQuaternion(swing);
  out.position.x += DOOR_HINGE.out;
  out.position.y += handle.y;
  out.position.z += DOOR_HINGE.back;
  thumb.copy(FORWARD).applyQuaternion(swing);
  wrist.set(wristOut, wristUp, 0).normalize().applyQuaternion(swing);
  aimHand(out.rotation, thumb, wrist);
}

export function writeRestingHand(out: HandPose, eye: THREE.Vector3, bodyYaw: number): void {
  swing.setFromAxisAngle(VERTICAL, bodyYaw);
  out.position.set(0.27, -0.72, -0.05).applyQuaternion(swing).add(eye);
  thumb.set(0, 0.41, -0.912).applyQuaternion(swing);
  wrist.set(0, 0.912, 0.41).applyQuaternion(swing);
  aimHand(out.rotation, thumb, wrist);
  out.open = 0.25;
}

export function writeBoardingFrame(time: number, standHeight: number, out: BoardingFrame): void {
  const drop = smoothTrack(EYE_DROP, time);
  out.eye.set(smoothTrack(EYE_OUT, time), standHeight + (SEATED_EYE.height - standHeight) * drop, smoothTrack(EYE_BACK, time));
  out.yaw = smoothTrack(YAW, time);
  out.pitch = smoothTrack(PITCH, time);
  out.bodyYaw = smoothTrack(BODY_YAW, time);
  out.door = smoothTrack(DOOR, time);
  out.seated = Math.min(Math.max((time - 1.75) / 1.1, 0), 1);
  out.leadToWheel = smoothTrack(LEAD_TO_WHEEL, time);
  out.otherToWheel = smoothTrack(OTHER_TO_WHEEL, time);

  writeRestingHand(out.lead, out.eye, out.bodyYaw);
  const outer = smoothTrack(OUTER_HAND, time);
  const inner = smoothTrack(INNER_HAND, time);
  if (outer > 0) {
    holdDoor(outerHand, OUTER_HANDLE, 1, -0.15, out.door);
    outerHand.open = Math.min(1, (1 - outer) * 3) * 0.6;
    out.lead.blend(outerHand, outer);
  } else if (inner > 0) {
    holdDoor(innerHand, INNER_HANDLE, -1, 0.35, out.door);
    innerHand.open = Math.min(1, (1 - inner) * 3) * 0.6;
    out.lead.blend(innerHand, inner);
  }
}
