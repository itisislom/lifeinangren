import type { Bounds, FlyInput } from "../types";
import { FLY_ACCELERATION, FLY_FAST_SPEED, FLY_GROUND_GAP, FLY_MAX_HEIGHT, FLY_SPEED, MAP_EDGE_MARGIN } from "./playerConfig";

export interface FlySpace {
  readonly bounds: Bounds;
  getElevationAt(x: number, z: number): number;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export class FlyController {
  private readonly position: Point = { x: 0, y: 0, z: 0 };
  private readonly previous: Point = { x: 0, y: 0, z: 0 };
  private readonly velocity: Point = { x: 0, y: 0, z: 0 };

  constructor(private readonly space: FlySpace) {}

  get x(): number {
    return this.position.x;
  }

  get z(): number {
    return this.position.z;
  }

  startFrom({ x, y, z }: Readonly<Point>): void {
    for (const point of [this.position, this.previous]) {
      point.x = x;
      point.y = y;
      point.z = z;
    }
    this.velocity.x = this.velocity.y = this.velocity.z = 0;
  }

  step(dt: number, { forward, right, rise, run }: FlyInput, yaw: number, pitch: number): void {
    const { position, previous, velocity } = this;
    previous.x = position.x;
    previous.y = position.y;
    previous.z = position.z;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const level = Math.cos(pitch) * forward;
    const wantedX = right * cos - level * sin;
    const wantedY = Math.sin(pitch) * forward + rise;
    const wantedZ = -right * sin - level * cos;
    const length = Math.hypot(wantedX, wantedY, wantedZ);
    const speed = length < 0.001 ? 0 : (run ? FLY_FAST_SPEED : FLY_SPEED) / length;
    const follow = 1 - Math.exp(-FLY_ACCELERATION * dt);
    velocity.x += (wantedX * speed - velocity.x) * follow;
    velocity.y += (wantedY * speed - velocity.y) * follow;
    velocity.z += (wantedZ * speed - velocity.z) * follow;

    const { minX, maxX, minZ, maxZ } = this.space.bounds;
    position.x = clamp(position.x + velocity.x * dt, minX + MAP_EDGE_MARGIN, maxX - MAP_EDGE_MARGIN);
    position.z = clamp(position.z + velocity.z * dt, minZ + MAP_EDGE_MARGIN, maxZ - MAP_EDGE_MARGIN);
    const ground = this.space.getElevationAt(position.x, position.z);
    position.y = clamp(position.y + velocity.y * dt, ground + FLY_GROUND_GAP, ground + FLY_MAX_HEIGHT);
  }

  writePosition(alpha: number, target: { set(x: number, y: number, z: number): unknown }): void {
    const { position, previous } = this;
    target.set(
      previous.x + (position.x - previous.x) * alpha,
      previous.y + (position.y - previous.y) * alpha,
      previous.z + (position.z - previous.z) * alpha,
    );
  }
}
