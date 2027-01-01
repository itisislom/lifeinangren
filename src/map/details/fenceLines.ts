import { street, streetLine } from "../streetGrid";
import type { Line } from "./layout";

export type FenceKind = "bars" | "parapet" | "garden" | "rails" | "lawn" | "blocks" | "masonry" | "panels" | "sheets" | "pillars";

export interface FenceLine {
  readonly kind: FenceKind;
  readonly color: number;
  readonly wall?: number;
  readonly line: Line;
}

export interface Gate {
  readonly color: number;
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  readonly isForCars?: boolean;
}

const TEAL = 0x2f8074;
const LIGHT_TEAL = 0x4fa39a;
const RUST = 0x6d4338;
const BLOCK = 0xa9a59c;
const CLAY = 0xb79c7c;
const GATE_BLUE = 0x3f8fae;
const GATE_GREEN = 0x3f8a5c;
const LAWN_BLUE = 0x2f86b5;

function besideHouse40(...points: ReadonlyArray<readonly [along: number, out: number]>): Line {
  return points.map(([along, out]) => [-135 + 0.8629 * along - 0.5054 * out, -86.2 - 0.5054 * along - 0.8629 * out] as const);
}

export const FENCES: readonly FenceLine[] = [
  { kind: "bars", color: TEAL, line: [[-128.9, 85.8], [-121, 81]] },
  { kind: "bars", color: TEAL, line: [[-133.1, 86.4], [-138, 78.3], [-141.8, 80.6]] },
  { kind: "bars", color: TEAL, line: [[-114, 77], [-90, 63], [-57, 44]] },
  { kind: "blocks", color: BLOCK, line: [[-57, 44], [-60.62, 35.7]] },
  {
    kind: "masonry",
    color: CLAY,
    line: [[-191.4, -20], [-207.8, -10], [-198, 9], [-189, 26], [-187, 24.3], [-184, 25.2], [-158.2, 69], [-141.5, 92.9], [-140, 92]],
  },
  { kind: "parapet", color: LIGHT_TEAL, line: [[-189, 26], ...streetLine([-176.7, -67.6], [-182.4, -67.6])] },
  { kind: "parapet", color: LIGHT_TEAL, line: streetLine([-185.6, -67.6], [-208.35, -67.6], [-208.35, -73.3]) },
  {
    kind: "parapet",
    color: LIGHT_TEAL,
    line: streetLine([-176.7, -67.6], [-176.6, 18], [-263, 18], [-263, -22], [-226, -22], [-226, -73.3]),
  },
  { kind: "garden", color: 0, line: streetLine([-9.95, 45], [-13.5, 45], [-13.5, -28], [61, -28], [61, 45], [-6.95, 45]) },
  { kind: "garden", color: 0, line: streetLine([61, -28], [76.5, -28]) },
  { kind: "garden", color: 0, line: streetLine([61, 45], [76.5, 45]) },
  { kind: "garden", color: 0, line: streetLine([76.5, 54.7], [76.5, -28], [124.4, -28]) },
  { kind: "garden", color: 0, line: streetLine([127.6, -28], [165.3, -28]) },
  { kind: "lawn", color: LAWN_BLUE, line: besideHouse40([6.8, 2.6], [6.8, 14.3], [0.3, 14.3], [0.3, 0.5]) },
  { kind: "lawn", color: LAWN_BLUE, line: besideHouse40([9.4, 2.6], [9.4, 14.3], [16.3, 14.3], [16.3, 0.5]) },
  { kind: "rails", color: RUST, line: streetLine([165.3, -28], [165.3, 54.7], [76.5, 54.7]) },
];

export const GATES: readonly Gate[] = [
  { color: TEAL, from: [-114, 77], to: [-121, 81], isForCars: true },
  { color: GATE_GREEN, from: street(-185.6, -67.6), to: street(-182.4, -67.6) },
  { color: GATE_BLUE, from: street(-9.95, 45), to: street(-6.95, 45) },
  { color: GATE_BLUE, from: street(124.4, -28), to: street(127.6, -28) },
];
