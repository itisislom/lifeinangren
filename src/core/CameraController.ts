import type * as THREE from "three";

const LOOK_SENSITIVITY = 0.0022;
const MAX_PITCH = (89 * Math.PI) / 180;
const LEFT_BUTTON = 1;

export interface LookLimits {
  readonly yaw: number;
  lowestPitch(yaw: number): number;
}

const FREE_LOOK: LookLimits = { yaw: Infinity, lowestPitch: () => -MAX_PITCH };

export class CameraController {
  private currentPitch = 0;
  private swayPitch = 0;
  private swayRoll = 0;
  private limits = FREE_LOOK;

  constructor(
    private readonly camera: THREE.Camera,
    private readonly canvas: HTMLElement,
    private currentYaw: number,
  ) {
    camera.rotation.order = "YXZ";
    this.applyRotation();
    canvas.addEventListener("click", this.lockPointer);
    document.addEventListener("mousemove", this.onMouseMove);
  }

  get yaw(): number {
    return this.currentYaw;
  }

  get pitch(): number {
    return this.currentPitch;
  }

  lookAt(yaw: number, pitch: number, limits = FREE_LOOK): void {
    this.currentYaw = yaw;
    this.currentPitch = pitch;
    this.limits = limits;
  }

  setSway(pitch: number, roll: number): void {
    this.swayPitch = pitch;
    this.swayRoll = roll;
    this.applyRotation();
  }

  private readonly lockPointer = (): void => {
    if (document.pointerLockElement === this.canvas) return;
    Promise.resolve(this.canvas.requestPointerLock()).catch((error: unknown) => {
      console.warn("Браузер не дал захватить мышь, обзор работает с зажатой левой кнопкой", error);
    });
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    const isLocked = document.pointerLockElement === this.canvas;
    const isDragging = event.target === this.canvas && (event.buttons & LEFT_BUTTON) !== 0;
    if (!isLocked && !isDragging) return;
    this.currentYaw = Math.min(
      Math.max(this.currentYaw - event.movementX * LOOK_SENSITIVITY, -this.limits.yaw),
      this.limits.yaw,
    );
    this.currentPitch = Math.min(
      Math.max(this.currentPitch - event.movementY * LOOK_SENSITIVITY, this.limits.lowestPitch(this.currentYaw)),
      MAX_PITCH,
    );
    this.applyRotation();
  };

  private applyRotation(): void {
    this.camera.rotation.set(this.currentPitch + this.swayPitch, this.currentYaw, this.swayRoll);
  }
}
