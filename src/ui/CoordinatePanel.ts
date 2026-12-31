import * as THREE from "three";

type ElevationFn = (x: number, z: number) => number;

const FULL_TURN = 360;

export class CoordinatePanel {
  private readonly box = document.createElement("pre");
  private readonly direction = new THREE.Vector3();
  private readonly position = new THREE.Vector3();

  constructor(
    parent: HTMLElement,
    private readonly getElevationAt: ElevationFn,
  ) {
    this.box.className = "coordinates";
    this.box.hidden = true;
    parent.append(this.box);
  }

  toggle(): void {
    this.box.hidden = !this.box.hidden;
  }

  update(camera: THREE.Camera): void {
    if (this.box.hidden) return;
    camera.getWorldPosition(this.position);
    camera.getWorldDirection(this.direction);
    const { x, y, z } = this.position;
    const heading = THREE.MathUtils.radToDeg(Math.atan2(this.direction.x, -this.direction.z));
    const tilt = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(this.direction.y, -1, 1)));
    const text = [
      `X        ${x.toFixed(1)}`,
      `Z        ${z.toFixed(1)}`,
      `Высота   ${(y - this.getElevationAt(x, z)).toFixed(1)}`,
      `Поворот  ${Math.round(heading + FULL_TURN) % FULL_TURN}°`,
      `Наклон   ${Math.round(tilt)}°`,
    ].join("\n");
    if (this.box.textContent !== text) this.box.textContent = text;
  }
}
