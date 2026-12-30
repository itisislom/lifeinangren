import type { Bounds, Pose, ScenePoint, WalkInput } from "../types";
import {
  ACCELERATION, BODY_RADIUS, EYE_HEIGHT, HEIGHT_FOLLOW, MAP_EDGE_MARGIN, MAX_STEP_UP, RUN_SPEED, WALK_SPEED,
} from "./playerConfig";

export interface WalkGround {
  readonly bounds: Bounds;
  getElevationAt(x: number, z: number): number;
  groundAt(point: ScenePoint, terrain: number): number;
  pushOut(point: { x: number; z: number }, radius: number): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export class WalkController {
  private readonly position: { x: number; z: number };
  private readonly previous: { x: number; z: number };
  private readonly wanted = { x: 0, z: 0 };
  private height: number;
  private previousHeight: number;
  private ground: number;
  private velocityX = 0;
  private velocityZ = 0;
  private actualSpeed = 0;
  private actualSideSpeed = 0;

  constructor(
    start: Pose,
    private readonly world: WalkGround,
  ) {
    this.position = { x: start.x, z: start.z };
    this.world.pushOut(this.position, BODY_RADIUS);
    this.previous = { ...this.position };
    this.ground = this.groundAt(this.position);
    this.height = this.previousHeight = this.ground;
  }

  placeAt({ x, z }: ScenePoint): void {
    this.position.x = x;
    this.position.z = z;
    this.world.pushOut(this.position, BODY_RADIUS);
    this.previous.x = this.position.x;
    this.previous.z = this.position.z;
    this.ground = this.groundAt(this.position);
    this.height = this.previousHeight = this.ground;
    this.velocityX = this.velocityZ = 0;
  }

  get speed(): number {
    return this.actualSpeed;
  }

  get sideSpeed(): number {
    return this.actualSideSpeed;
  }

  step(dt: number, { forward, right, run }: WalkInput, yaw: number): void {
    this.previous.x = this.position.x;
    this.previous.z = this.position.z;
    this.previousHeight = this.height;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const length = Math.hypot(forward, right);
    const target = length === 0 ? 0 : (run ? RUN_SPEED : WALK_SPEED) / length;
    const follow = 1 - Math.exp(-ACCELERATION * dt);
    this.velocityX += ((right * cos - forward * sin) * target - this.velocityX) * follow;
    this.velocityZ += (-(right * sin + forward * cos) * target - this.velocityZ) * follow;

    const moveX = this.velocityX * dt;
    const moveZ = this.velocityZ * dt;
    if (!this.tryMove(moveX, moveZ) && !this.tryMove(moveX, 0)) this.tryMove(0, moveZ);

    this.ground = this.groundAt(this.position);
    this.height += (this.ground - this.height) * (1 - Math.exp(-HEIGHT_FOLLOW * dt));
    const realX = (this.position.x - this.previous.x) / dt;
    const realZ = (this.position.z - this.previous.z) / dt;
    this.velocityX = clamp(this.velocityX, Math.min(realX, 0), Math.max(realX, 0));
    this.velocityZ = clamp(this.velocityZ, Math.min(realZ, 0), Math.max(realZ, 0));
    this.actualSpeed = Math.hypot(realX, realZ);
    this.actualSideSpeed = realX * cos - realZ * sin;
  }

  writeEyePosition(alpha: number, target: { set(x: number, y: number, z: number): unknown }): void {
    target.set(
      this.previous.x + (this.position.x - this.previous.x) * alpha,
      this.previousHeight + (this.height - this.previousHeight) * alpha + EYE_HEIGHT,
      this.previous.z + (this.position.z - this.previous.z) * alpha,
    );
  }

  private groundAt(point: ScenePoint): number {
    return this.world.groundAt(point, this.world.getElevationAt(point.x, point.z));
  }

  private tryMove(dx: number, dz: number): boolean {
    const { minX, maxX, minZ, maxZ } = this.world.bounds;
    const { wanted } = this;
    wanted.x = clamp(this.position.x + dx, minX + MAP_EDGE_MARGIN, maxX - MAP_EDGE_MARGIN);
    wanted.z = clamp(this.position.z + dz, minZ + MAP_EDGE_MARGIN, maxZ - MAP_EDGE_MARGIN);
    this.world.pushOut(wanted, BODY_RADIUS);
    if (this.groundAt(wanted) - this.ground > MAX_STEP_UP) return false;
    this.position.x = wanted.x;
    this.position.z = wanted.z;
    return true;
  }
}
