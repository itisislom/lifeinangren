import * as THREE from "three";
import type { ScenePoint } from "../../types";
import type { ChunkedBatches } from "../ChunkedBatches";
import type { CollisionWorld } from "../CollisionWorld";
import { COURT_LIFT } from "../mapConfig";
import type { Vec3 } from "../MeshBatch";
import { addBeam, addPost } from "../shapes";
import type { COURT } from "./layout";

type ElevationFn = (x: number, z: number) => number;
type CourtPlan = typeof COURT;

const CELL = 1.5;
const PIXELS_PER_METER = 24;
const FENCE_HEIGHT = 4.4;
const BASE_HEIGHT = 0.35;
const POST_STEP = 3.2;
const POST = new THREE.Color(0x1f5a55);
const NET = new THREE.Color(0x3a6f69);
const BASE = new THREE.Color(0xb7b3a8);
const WHITE = new THREE.Color(0xd9d9d3);

function paintField(length: number, width: number): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(length * PIXELS_PER_METER);
  canvas.height = Math.round(width * PIXELS_PER_METER);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Браузер не дал нарисовать поле");
  context.scale(PIXELS_PER_METER, PIXELS_PER_METER);
  context.fillStyle = "#3d6b4d";
  context.fillRect(0, 0, length, width);
  for (let i = 0; i < length / 3; i += 2) {
    context.fillStyle = "rgba(255,255,255,0.035)";
    context.fillRect(i * 3, 0, 3, width);
  }
  context.strokeStyle = "#d5d9d2";
  context.lineWidth = 0.11;
  context.strokeRect(1, 1, length - 2, width - 2);
  context.beginPath();
  context.moveTo(length / 2, 1);
  context.lineTo(length / 2, width - 1);
  context.stroke();
  context.beginPath();
  context.arc(length / 2, width / 2, 2.6, 0, Math.PI * 2);
  context.stroke();
  for (const x of [1, length - 7]) context.strokeRect(x, width / 2 - 5, 6, 10);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function courtPoint({ center, angle }: CourtPlan, u: number, v: number): ScenePoint {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: center.x + c * u - s * v, z: center.z + s * u + c * v };
}

export function courtRing(plan: CourtPlan, margin: number): ScenePoint[] {
  const u = plan.length / 2 + margin;
  const v = plan.width / 2 + margin;
  return [courtPoint(plan, -u, -v), courtPoint(plan, u, -v), courtPoint(plan, u, v), courtPoint(plan, -u, v)];
}

export function buildCourtSurface(plan: CourtPlan, getElevationAt: ElevationFn): THREE.Mesh {
  const { length, width } = plan;
  const geometry = new THREE.PlaneGeometry(length, width, Math.ceil(length / CELL), Math.ceil(width / CELL));
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const { x, z } = courtPoint(plan, positions.getX(i), positions.getZ(i));
    positions.setXYZ(i, x, getElevationAt(x, z) + COURT_LIFT, z);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    map: paintField(length, width),
    roughness: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "court";
  mesh.receiveShadow = true;
  return mesh;
}

export function addCourtEquipment(
  chunks: ChunkedBatches,
  plan: CourtPlan,
  solids: CollisionWorld,
  getElevationAt: ElevationFn,
): void {
  const { paint, grille, concrete } = chunks.at(plan.center.x, plan.center.z);
  const at = (u: number, v: number, y: number): Vec3 => {
    const { x, z } = courtPoint(plan, u, v);
    return [x, getElevationAt(x, z) + y, z];
  };
  const halfLength = plan.length / 2 + 0.6;
  const halfWidth = plan.width / 2 + 0.6;
  const corners = [
    [-halfLength, -halfWidth],
    [halfLength, -halfWidth],
    [halfLength, halfWidth],
    [-halfLength, halfWidth],
  ] as const;
  corners.forEach(([ua, va], side) => {
    const [ub, vb] = corners[(side + 1) % 4]!;
    const count = Math.round(Math.hypot(ub - ua, vb - va) / POST_STEP);
    for (let i = 0; i < count; i++) {
      const isGate = side === 2 && i === 3;
      const point = (t: number, y: number): Vec3 => at(ua + ((ub - ua) * t) / count, va + ((vb - va) * t) / count, y);
      const base = point(i, 0);
      addPost(paint, base[0], base[2], base[1] - 0.3, base[1] + FENCE_HEIGHT, 0.055, POST, 5);
      addBeam(paint, point(i, FENCE_HEIGHT), point(i + 1, FENCE_HEIGHT), 0.04, 0.04, POST, false);
      addBeam(paint, point(i, 2.3), point(i + 1, 2.3), 0.04, 0.04, POST, false);
      if (isGate) continue;
      const share = (step: number) => courtPoint(plan, ua + ((ub - ua) * step) / count, va + ((vb - va) * step) / count);
      solids.addWall(share(i), share(i + 1), 0.12);
      addBeam(concrete, point(i, BASE_HEIGHT / 2 - 0.2), point(i + 1, BASE_HEIGHT / 2 - 0.2), 0.24, BASE_HEIGHT + 0.4, BASE);
      grille.polygon(
        [point(i, BASE_HEIGHT), point(i + 1, BASE_HEIGHT), point(i + 1, FENCE_HEIGHT), point(i, FENCE_HEIGHT)],
        [[0, 0], [POST_STEP, 0], [POST_STEP, FENCE_HEIGHT], [0, FENCE_HEIGHT]],
        NET,
      );
    }
  });
  for (const end of [-1, 1]) {
    const line = (plan.length / 2 - 1) * end;
    const back = line + 0.9 * end;
    addBeam(paint, at(line, -1.5, 0), at(line, -1.5, 2.04), 0.09, 0.09, WHITE);
    addBeam(paint, at(line, 1.5, 0), at(line, 1.5, 2.04), 0.09, 0.09, WHITE);
    addBeam(paint, at(line, -1.54, 2), at(line, 1.54, 2), 0.09, 0.09, WHITE);
    grille.polygon(
      [at(back, -1.5, 0), at(back, 1.5, 0), at(line, 1.5, 2), at(line, -1.5, 2)],
      [[0, 0], [3, 0], [3, 2.2], [0, 2.2]],
      WHITE,
    );
    for (const v of [-1.5, 1.5]) solids.addWall(courtPoint(plan, line, v), courtPoint(plan, back, v), 0.05);
    solids.addWall(courtPoint(plan, back, -1.5), courtPoint(plan, back, 1.5), 0.05);
  }
}
