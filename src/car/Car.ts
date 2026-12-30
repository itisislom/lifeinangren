import type { Pose, ScenePoint } from "../types";
import type { CarAssets } from "./carAssets";
import { CAR } from "./carConfig";
import { CarControls, type DriverInput } from "./carControls";
import { CarModel } from "./CarModel";
import { CarPhysics, type CarSurface } from "./CarPhysics";
import { CarPose } from "./CarPose";
import { ClusterDisplay } from "./ClusterDisplay";

const REST_TIME = 1.5;

export class Car {
  readonly physics: CarPhysics;
  readonly controls = new CarControls();
  readonly model: CarModel;
  readonly shown = new CarPose();
  private readonly display = new ClusterDisplay();
  private readonly before = new CarPose();
  private readonly now = new CarPose();
  private restTime = 0;

  constructor(assets: CarAssets, surface: CarSurface, start: Pose) {
    this.physics = new CarPhysics(surface);
    this.physics.place(start, start.yaw);
    this.model = new CarModel(assets.car, this.display.texture);
    this.display.update(0, { speed: 0, rpm: 0, gear: "P", isOn: false });
    this.now.capture(this.physics, this.controls);
    this.before.copy(this.now);
    this.show(1);
  }

  get isResting(): boolean {
    return this.restTime > REST_TIME;
  }

  step(dt: number, driver: DriverInput | null): void {
    const { physics, controls } = this;
    this.before.copy(this.now);
    if (driver) {
      this.restTime = 0;
      physics.chooseGear(dt, driver.forward);
      controls.step(dt, driver, physics);
    } else {
      controls.release(dt);
      this.restTime = Math.abs(physics.speed) < 0.01 ? this.restTime + dt : 0;
    }
    if (!this.isResting) physics.step(dt, controls);
    this.now.capture(physics, controls);
    const { gear, rpm } = physics.drivetrain;
    this.display.update(dt, {
      speed: physics.speed,
      rpm,
      gear: driver ? (gear < 0 ? "R" : `D${gear}`) : "P",
      isOn: driver !== null,
    });
  }

  show(alpha: number): void {
    this.shown.blend(this.before, this.now, alpha);
    this.model.apply(this.shown);
    this.model.root.updateMatrixWorld(true);
  }

  toLocal({ x, z }: ScenePoint): ScenePoint {
    const { originX, originZ, yaw } = this.physics;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    return { x: (x - originX) * cos - (z - originZ) * sin, z: (x - originX) * sin + (z - originZ) * cos };
  }

  toWorld({ x, z }: ScenePoint): ScenePoint {
    const { originX, originZ, yaw } = this.physics;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    return { x: originX + x * cos + z * sin, z: originZ - x * sin + z * cos };
  }

  distanceTo(point: ScenePoint): number {
    const { x, z } = this.toLocal(point);
    return Math.hypot(Math.max(Math.abs(x) - CAR.halfWidth, 0), Math.max(Math.abs(z) - CAR.halfLength, 0));
  }

  pushOut(point: { x: number; z: number }, radius: number): void {
    if (this.distanceTo(point) >= radius) return;
    const { x, z } = this.toLocal(point);
    const nearX = Math.min(Math.max(x, -CAR.halfWidth), CAR.halfWidth);
    const nearZ = Math.min(Math.max(z, -CAR.halfLength), CAR.halfLength);
    const distance = Math.hypot(x - nearX, z - nearZ);
    let local: ScenePoint;
    if (distance > 0) {
      const share = radius / distance;
      local = { x: nearX + (x - nearX) * share, z: nearZ + (z - nearZ) * share };
    } else if (CAR.halfWidth - Math.abs(x) < CAR.halfLength - Math.abs(z)) {
      local = { x: Math.sign(x || 1) * (CAR.halfWidth + radius), z };
    } else {
      local = { x, z: Math.sign(z || 1) * (CAR.halfLength + radius) };
    }
    Object.assign(point, this.toWorld(local));
  }
}
