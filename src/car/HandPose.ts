import * as THREE from "three";

export class HandPose {
  readonly position = new THREE.Vector3();
  readonly rotation = new THREE.Quaternion();
  open = 0;

  copy({ position, rotation, open }: HandPose): this {
    this.position.copy(position);
    this.rotation.copy(rotation);
    this.open = open;
    return this;
  }

  blend(to: HandPose, t: number): this {
    this.position.lerp(to.position, t);
    this.rotation.slerp(to.rotation, t);
    this.open += (to.open - this.open) * t;
    return this;
  }
}

const basis = new THREE.Matrix4();
const across = new THREE.Vector3();

export function aimHand(target: THREE.Quaternion, thumb: THREE.Vector3, wrist: THREE.Vector3): void {
  across.crossVectors(thumb, wrist).normalize();
  target.setFromRotationMatrix(basis.makeBasis(across, thumb, wrist));
}
