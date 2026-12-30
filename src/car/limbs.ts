import * as THREE from "three";

export interface Joint {
  readonly bone: THREE.Object3D;
  readonly rest: THREE.Quaternion;
  readonly restLocal: THREE.Quaternion;
  readonly now: THREE.Quaternion;
}

const basis = new THREE.Matrix4();
const across = new THREE.Vector3();
const flat = new THREE.Vector3();
const inverse = new THREE.Quaternion();

export function createJoint(bone: THREE.Object3D): Joint {
  const rest = bone.getWorldQuaternion(new THREE.Quaternion());
  return { bone, rest, restLocal: bone.quaternion.clone(), now: rest.clone() };
}

export function turnJoint(joint: Joint, turn: THREE.Quaternion, parent: THREE.Quaternion): void {
  joint.now.multiplyQuaternions(turn, joint.rest);
  joint.bone.quaternion.copy(inverse.copy(parent).invert()).multiply(joint.now);
}

export function aimLimb(out: THREE.Quaternion, along: THREE.Vector3, bend: THREE.Vector3): THREE.Quaternion {
  flat.copy(bend).addScaledVector(along, -bend.dot(along)).normalize();
  across.crossVectors(along, flat);
  return out.setFromRotationMatrix(basis.makeBasis(along, flat, across));
}
