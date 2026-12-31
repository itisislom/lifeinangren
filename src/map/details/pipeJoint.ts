import type { Vec3 } from "../MeshBatch";
import { LOOKS } from "./pipeLooks";
import type { PipeJoint, PipeStop } from "./pipePath";
import type { PipeKind } from "./pipeRoutes";

const CLEARANCE = 0.15;
const RISE_GAP = 0.35;

export function jointCorners(
  kind: PipeKind,
  stop: PipeStop,
  next: PipeStop,
  joint: PipeJoint,
  shift: number,
  ground: number,
): Vec3[] {
  const own = LOOKS[kind];
  const host = LOOKS[joint.kind];
  const length = Math.hypot(stop.x - next.x, stop.z - next.z);
  const dirX = (stop.x - next.x) / length;
  const dirZ = (stop.z - next.z) / length;
  const facing = Math.sign(joint.dirZ * dirX - joint.dirX * dirZ);
  const acrossX = joint.dirZ * facing;
  const acrossZ = -joint.dirX * facing;
  const steep = dirX * acrossX + dirZ * acrossZ;
  const lean = shift * (stop.shiftX * acrossX + stop.shiftZ * acrossZ);
  const side = Math.sign(shift) * (host.spacing / 2);
  const reach = (side - lean) / steep;
  const at = (travel: number, height: number): Vec3 => [
    stop.x + stop.shiftX * shift + dirX * travel,
    ground + height,
    stop.z + stop.shiftZ * shift + dirZ * travel,
  ];
  const level = Math.min(stop.height, next.height);
  const apart = own.radius + host.radius;
  if (Math.abs(level - joint.height) >= apart) return [at(reach, level), at(reach, joint.height)];
  const over = joint.height + apart + CLEARANCE;
  const rise = -(host.spacing / 2 + host.radius + own.radius + RISE_GAP + Math.abs(lean)) / steep;
  return [at(rise, level), at(rise, over), at(reach, over), at(reach, joint.height)];
}
