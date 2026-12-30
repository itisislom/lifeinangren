import { street } from "../streetGrid";
import type { Line } from "./layout";

export type PipeKind = "main" | "yard";

export interface PipeRoute {
  readonly kind: PipeKind;
  readonly line: Line;
}

export const PIPE_ROUTES: readonly PipeRoute[] = [
  { kind: "main", line: [street(-227, 81.8), street(-227, 76.9), [-111, 153], [-71, 130], [-20, 99], [57, 54], [112, 22], [150, -1], [209, -38], [259, -68], [247, -87], [261.6, -96.1], [267.4, -86.5]] },
  { kind: "main", line: [[-65.5, -87], [-67, -80], [-76, -74], [-50, -27], [-33, 5], [10.5, 81.2]] },
  { kind: "main", line: [street(-194.3, -73.2), street(-194.3, -66.2), street(-174.6, -66.2), [-160, 70], [-117, 134], [-109, 150]] },
  { kind: "yard", line: [[-170.4, 62], [-166.4, 59.6]] },
  { kind: "yard", line: [[-75, 132.5], street(-134.4, 104.8), street(-134.4, 124), street(-124.3, 124)] },
  { kind: "yard", line: [street(-330.9, -73.3), street(-330.9, -95.7), [-297, 60], [-263, 37], [-221.6, 11.3]] },
  { kind: "yard", line: [[-258.5, 243.5], [-262, 237], [-237, 222], [-195, 203], street(-227.6, 76.9)] },
  { kind: "yard", line: [street(-358.9, -16), street(-366, -12), street(-366, 10.2), street(-372.2, 10.2)] },
  { kind: "yard", line: [street(156.2, -60.5), street(156.2, -71.2), [108, -145], [157, -174], [189.6, -192.4]] },
  { kind: "yard", line: [[189.7, -161.1], [224, -178], [247, -193], [287, -215]] },
  { kind: "yard", line: [[192.6, -217.1], [230, -240], [233, -237], [237, -243], [265.5, -258.5]] },
  { kind: "yard", line: [[258.9, -273.5], [287, -214]] },
  { kind: "yard", line: [[133.9, -65.3], [146, -58], [172, -13]] },
  { kind: "yard", line: [[152.8, -2.8], [179.5, 42.5], street(134.2, 149.1), street(138.3, 149.1)] },
  { kind: "yard", line: [[179.5, 42.5], [152.2, 60.6]] },
  { kind: "yard", line: [[250, -63], [283, -10], [289.4, 1.1]] },
  { kind: "yard", line: [[-14, 40], [-1, 34], street(4.2, 21.7)] },
  { kind: "yard", line: [street(154.2, -139.5), street(154.2, -158.6), street(326, -158.6), [234.8, -241]] },
];
