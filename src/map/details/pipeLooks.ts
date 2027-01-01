import * as THREE from "three";
import type { PipeKind } from "./pipeRoutes";

export interface PipeLook {
  readonly radius: number;
  readonly spacing: number;
  readonly sides: number;
  readonly colors: readonly THREE.Color[];
}

const SILVER = new THREE.Color(0xc2c3be);
const GAS = new THREE.Color(0xc7993a);

export const LOOKS: Readonly<Record<PipeKind, PipeLook>> = {
  main: { radius: 0.42, spacing: 1.04, sides: 12, colors: [new THREE.Color(0x6f655c), new THREE.Color(0x857b70)] },
  yard: { radius: 0.29, spacing: 0.76, sides: 10, colors: [new THREE.Color(0xb9bdbe), new THREE.Color(0xa9adad)] },
  heat: { radius: 0.24, spacing: 0, sides: 12, colors: [SILVER] },
  gas: { radius: 0.05, spacing: 0, sides: 7, colors: [GAS] },
};
