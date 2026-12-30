import * as THREE from "three";
import { EYE_HEIGHT } from "../player/playerConfig";
import type { FlyInput, ScenePoint } from "../types";
import {
  BOARDING_TIME, createBoardingFrame, DOOR_HINGE, DOOR_LENGTH, DOOR_OPEN, SEAT_X, STAND, writeBoardingFrame, writeRestingHand,
} from "./boarding";
import type { Car } from "./Car";
import type { DoorSide } from "./CarModel";
import { Driver } from "./Driver";
import { HandPose } from "./HandPose";
import { writeFoot } from "./legSteps";
import { SteeringHands, writeWheelGrip } from "./SteeringHands";

const REACH = 2.2;
const WALK_PACE = 2.6;
const SLIDE_TIME = 1.1;
const EXIT_SPEED = 0.5;
const LOOK_BLEND_TIME = 0.4;
const AROUND = { side: 1.45, end: 3 } as const;
const SEAT_EDGE = 0.12;
const VERTICAL = new THREE.Vector3(0, 1, 0);
const DRIVER_X = -SEAT_X;

type Phase = "away" | "walking" | "boarding" | "driving" | "leaving";

export interface RideGround {
  getElevationAt(x: number, z: number): number;
  groundAt(point: ScenePoint, terrain: number): number;
  isBlocked(point: ScenePoint, radius: number): boolean;
}

export interface Look {
  readonly yaw: number;
  readonly pitch: number;
}

function ease(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return clamped * clamped * (3 - 2 * clamped);
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export class CarRide {
  private phase: Phase = "away";
  private side: DoorSide = -1;
  private time = 0;
  private timeBefore = 0;
  private standHeight = EYE_HEIGHT;
  private path: ScenePoint[] = [];
  private pathLength = 0;
  private startHeight = 0;
  private startLook: Look = { yaw: 0, pitch: 0 };
  private readonly frame = createBoardingFrame();
  private readonly hands = new SteeringHands();
  private readonly driver: Driver;
  private readonly grip = new HandPose();
  private readonly pose = new HandPose();
  private readonly shoulder = new THREE.Vector3();
  private readonly hub = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly ankle = new THREE.Vector3();
  private readonly level = new THREE.Quaternion();
  private readonly tilted = new THREE.Quaternion();
  private readonly look = new THREE.Quaternion();
  private readonly euler = new THREE.Euler(0, 0, 0, "YXZ");

  constructor(
    readonly car: Car,
    driverScene: THREE.Object3D,
    private readonly ground: RideGround,
    private readonly onSeated: (look: Look) => void,
    private readonly onLeft: (spot: ScenePoint, look: Look) => void,
  ) {
    this.driver = new Driver(driverScene);
    this.driver.group.visible = false;
    car.model.root.add(this.driver.group);
  }

  get isActive(): boolean {
    return this.phase !== "away";
  }

  get isDriving(): boolean {
    return this.phase === "driving";
  }

  toggle(eye: THREE.Vector3, look: Look): void {
    if (this.phase === "driving") this.leave(look);
    else if (this.phase === "away" && this.car.distanceTo(eye) < REACH) this.approach(eye, look);
  }

  step(dt: number, input: FlyInput): void {
    this.timeBefore = this.time;
    const { car } = this;
    car.step(dt, this.isDriving ? { forward: input.forward, right: input.right, handbrake: input.rise > 0 } : null);
    if (this.phase === "away") return;
    const { wheelAngle, wheelSpeed, wheelTarget, isWheelFree } = car.controls;
    this.hands.step(dt, { angle: wheelAngle, speed: wheelSpeed, remaining: wheelTarget - wheelAngle, isFree: isWheelFree });
    if (this.phase === "walking") {
      this.time += dt;
      if (this.time >= this.pathLength / WALK_PACE) this.begin("boarding", 0);
    } else if (this.phase === "boarding") {
      this.time += dt;
      if (this.time >= this.boardingTime) {
        this.phase = "driving";
        this.onSeated({ yaw: 0, pitch: this.frame.pitch });
      }
    } else if (this.phase === "leaving") {
      this.time -= dt;
      if (this.time <= 0) this.finishLeaving();
    }
  }

  render(alpha: number, camera: THREE.Camera, driverLook: Look): void {
    const { model } = this.car;
    this.car.show(alpha);
    if (this.phase === "away") return;
    const time = this.timeBefore + (this.time - this.timeBefore) * alpha;
    if (this.phase === "walking") {
      this.renderWalk(time, camera);
      return;
    }
    const isDriving = this.phase === "driving";
    const seat = this.writeSeat(isDriving ? this.boardingTime : time);
    const { frame } = this;
    model.openDoor(this.side, frame.door);
    this.eye.set(seat.eyeX, frame.eye.y - seat.duck, frame.eye.z);
    this.placeDriver(alpha, seat.bodyX, seat.toWheel, isDriving ? this.boardingTime : time);

    let yaw = this.side * frame.yaw;
    let pitch = frame.pitch;
    if (isDriving) ({ yaw, pitch } = driverLook);
    else if (this.phase === "leaving") {
      const t = ease((this.boardingTime - time) / LOOK_BLEND_TIME);
      yaw = this.startLook.yaw + (yaw - this.startLook.yaw) * t;
      pitch = this.startLook.pitch + (pitch - this.startLook.pitch) * t;
    }
    this.eye.set(seat.eyeX, frame.eye.y - seat.duck, frame.eye.z);
    this.writeCamera(camera, yaw, pitch, isDriving ? 1 : ease(frame.seated));
    model.root.updateMatrixWorld(true);
  }

  private get boardingTime(): number {
    return this.side < 0 ? BOARDING_TIME : BOARDING_TIME + SLIDE_TIME;
  }

  private writeSeat(time: number): { eyeX: number; bodyX: number; duck: number; toWheel: number } {
    writeBoardingFrame(Math.min(time, BOARDING_TIME), this.standHeight, this.frame);
    if (this.side < 0) return { eyeX: DRIVER_X - this.frame.eye.x, bodyX: DRIVER_X, duck: 0, toWheel: -1 };
    const slide = ease((time - BOARDING_TIME) / (SLIDE_TIME * 0.8));
    const bodyX = SEAT_X + (DRIVER_X - SEAT_X) * slide;
    const toWheel = ease((time - BOARDING_TIME - SLIDE_TIME * 0.55) / (SLIDE_TIME * 0.45));
    return { eyeX: bodyX + this.frame.eye.x, bodyX, duck: 0.1 * Math.sin(Math.PI * slide), toWheel };
  }

  private placeDriver(alpha: number, bodyX: number, toWheel: number, time: number): void {
    const { frame, side, driver } = this;
    const { steeringPosition, steeringTilt } = this.car.model;
    driver.group.visible = true;
    driver.group.position.copy(this.eye);
    driver.group.rotation.y = side * frame.bodyYaw;
    const step = {
      side,
      from: side * SEAT_X,
      to: DRIVER_X,
      slide: side < 0 ? 0 : (time - BOARDING_TIME) / SLIDE_TIME,
      ground: this.standHeight - EYE_HEIGHT,
    };
    const perch = SEAT_EDGE * ease((Math.abs(this.eye.x - bodyX) - SEAT_EDGE) / SEAT_X);
    for (const leg of [-1, 1] as const) {
      const yaw = writeFoot(this.ankle, leg === side ? "outer" : "inner", time, step, driver.restAnkle(leg));
      driver.placeLeg(leg, this.ankle, yaw, perch);
    }
    const eyeOut = this.eye.x - bodyX;
    for (const armSide of [-1, 1] as const) {
      const isLead = armSide === side;
      const wheelShare = toWheel >= 0 ? toWheel : isLead ? frame.leadToWheel : frame.otherToWheel;
      const turn = isLead ? frame.bodyYaw : -frame.bodyYaw;
      this.eye.x = armSide * eyeOut;
      driver.writeShoulder(this.shoulder, this.eye, turn);
      this.hub.set(armSide * (steeringPosition.x - bodyX), steeringPosition.y, steeringPosition.z);
      writeWheelGrip(this.grip, this.hands.read(armSide, alpha), this.hub, steeringTilt, this.shoulder);
      if (isLead) this.pose.copy(frame.lead);
      else writeRestingHand(this.pose, this.eye, turn);
      this.pose.blend(this.grip, wheelShare);
      driver.placeArm(armSide, this.pose, this.eye, turn);
    }
  }

  private approach(eye: THREE.Vector3, look: Look): void {
    const side = this.freeSide();
    if (!side) return;
    this.side = side;
    const { car } = this;
    const from = car.toLocal(eye);
    const stand = { x: side * (SEAT_X + STAND.out), z: STAND.back };
    this.path = [from, ...this.wayAround(from, side), stand];
    this.pathLength = this.measure(this.path);
    this.startHeight = eye.y - car.shown.y;
    this.startLook = { yaw: wrap(look.yaw - car.physics.yaw), pitch: look.pitch };
    this.standHeight = this.eyeHeightAt(stand);
    this.begin("walking", 0);
  }

  private leave(look: Look): void {
    if (Math.abs(this.car.physics.speed) > EXIT_SPEED) return;
    const side = this.freeSide();
    if (!side) return;
    this.side = side;
    this.startLook = { yaw: wrap(look.yaw), pitch: look.pitch };
    this.standHeight = this.eyeHeightAt({ x: side * (SEAT_X + STAND.out), z: STAND.back });
    this.begin("leaving", this.boardingTime);
  }

  private finishLeaving(): void {
    this.phase = "away";
    for (const side of [-1, 1] as const) this.car.model.openDoor(side, 0);
    this.driver.group.visible = false;
    writeBoardingFrame(0, this.standHeight, this.frame);
    const spot = this.car.toWorld({ x: this.side * (SEAT_X + STAND.out), z: STAND.back });
    this.onLeft(spot, { yaw: this.car.physics.yaw + this.side * this.frame.yaw, pitch: this.frame.pitch });
  }

  private begin(phase: Phase, time: number): void {
    this.phase = phase;
    this.time = this.timeBefore = time;
  }

  private freeSide(): DoorSide | null {
    return ([-1, 1] as const).find((side) => this.isDoorFree(side)) ?? null;
  }

  private isDoorFree(side: DoorSide): boolean {
    const isFree = (out: number, z: number, radius: number): boolean =>
      !this.ground.isBlocked(this.car.toWorld({ x: side * (SEAT_X + out), z }), radius);
    if (!isFree(STAND.out, STAND.back, 0.3)) return false;
    return [0.3, 0.6, 0.85, 1].every((share) => {
      const angle = DOOR_OPEN * share;
      return [0.6, 1].every((part) => {
        const length = DOOR_LENGTH * part;
        return isFree(DOOR_HINGE.out + Math.sin(angle) * length, DOOR_HINGE.back + Math.cos(angle) * length, 0.06);
      });
    });
  }

  private wayAround(from: ScenePoint, side: DoorSide): ScenePoint[] {
    if (from.x * side > 0.9) return [];
    const isBeside = from.x * side < -0.9;
    const routes = [-1, 1].map((end) => {
      const corner = { x: side * AROUND.side, z: end * AROUND.end };
      return isBeside ? [{ x: -side * AROUND.side, z: end * AROUND.end }, corner] : [corner];
    });
    const cost = (route: ScenePoint[]): number =>
      this.measure([from, ...route, { x: side * AROUND.side, z: STAND.back }]) +
      route.filter((point) => this.ground.isBlocked(this.car.toWorld(point), 0.35)).length * 50;
    return routes.sort((a, b) => cost(a) - cost(b))[0]!;
  }

  private measure(points: readonly ScenePoint[]): number {
    return points.reduce((sum, point, i) => (i === 0 ? 0 : sum + Math.hypot(point.x - points[i - 1]!.x, point.z - points[i - 1]!.z)), 0);
  }

  private eyeHeightAt(local: ScenePoint): number {
    const point = this.car.toWorld(local);
    return this.ground.groundAt(point, this.ground.getElevationAt(point.x, point.z)) + EYE_HEIGHT - this.car.shown.y;
  }

  private renderWalk(time: number, camera: THREE.Camera): void {
    const share = ease(this.pathLength === 0 ? 1 : (time * WALK_PACE) / this.pathLength);
    let left = share * this.pathLength;
    let i = 1;
    let length = 0;
    for (; i < this.path.length; i++) {
      const a = this.path[i - 1]!;
      const b = this.path[i]!;
      length = Math.hypot(b.x - a.x, b.z - a.z);
      if (left <= length || i === this.path.length - 1) break;
      left -= length;
    }
    const a = this.path[i - 1]!;
    const b = this.path[i]!;
    const t = length === 0 ? 1 : Math.min(left / length, 1);
    writeBoardingFrame(0, this.standHeight, this.frame);
    this.eye.set(a.x + (b.x - a.x) * t, this.startHeight + (this.standHeight - this.startHeight) * share, a.z + (b.z - a.z) * t);
    const { yaw, pitch } = this.startLook;
    const target = yaw + wrap(this.side * this.frame.yaw - yaw);
    this.writeCamera(camera, yaw + (target - yaw) * share, pitch + (this.frame.pitch - pitch) * share, 0);
  }

  private writeCamera(camera: THREE.Camera, yaw: number, pitch: number, inside: number): void {
    const { root } = this.car.model;
    this.look.setFromEuler(this.euler.set(pitch, yaw, 0));
    this.level.setFromAxisAngle(VERTICAL, this.car.shown.yaw);
    this.tilted.copy(this.level).slerp(root.quaternion, inside);
    camera.position.copy(this.eye).applyQuaternion(this.tilted).add(root.position);
    camera.quaternion.copy(this.tilted).multiply(this.look);
  }
}
