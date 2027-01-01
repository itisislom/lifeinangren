import type { FenceKind } from "../../src/map/details/fenceLines";
import type { GarageRow, SHEDS, StoneBlock, TrashCorner, TrashStation } from "../../src/map/details/layout";
import type { PipeRoute } from "../../src/map/details/pipeRoutes";
import type { YardItem } from "../../src/map/details/playground";
import type { ScenePoint } from "../../src/types";
import type { FACADES, ROOFS } from "../../src/city/cityTypes";

export type Shed = (typeof SHEDS)[number];

export interface HouseFix {
  readonly yard?: ScenePoint;
  readonly facade?: (typeof FACADES)[number];
  readonly roof?: (typeof ROOFS)[number];
  readonly roofColor?: number;
  readonly wallColor?: number;
  readonly palette?: number;
  readonly height?: number;
}

export interface ExtraBuilding extends HouseFix {
  readonly id: string;
  readonly at: ScenePoint;
  readonly size: readonly [along: number, across: number];
  readonly height: number;
  readonly facade: (typeof FACADES)[number];
}

export interface QuarterStreet {
  readonly id: string;
  readonly highway: "service" | "path";
  readonly width: number;
  readonly line: readonly ScenePoint[];
}

export interface QuarterPlan {
  readonly area: readonly ScenePoint[];
  readonly houses: Readonly<Record<string, HouseFix>>;
  readonly roads: Readonly<Record<string, readonly ScenePoint[]>>;
  readonly streets: readonly QuarterStreet[];
  readonly removed: ReadonlySet<string>;
  readonly buildings: readonly ExtraBuilding[];
  readonly garages: readonly GarageRow[];
  readonly sheds: readonly Shed[];
  readonly pipes: readonly PipeRoute[];
  readonly footings: readonly StoneBlock[];
  readonly yardItems: readonly YardItem[];
  readonly hedges: ReadonlyArray<readonly ScenePoint[]>;
  readonly lawns: ReadonlyArray<readonly ScenePoint[]>;
  readonly fenceless: ReadonlyArray<readonly ScenePoint[]>;
  readonly paved: ReadonlyArray<readonly ScenePoint[]>;
  readonly fences: ReadonlyArray<{ readonly kind: FenceKind; readonly color: number; readonly wall?: number; readonly line: readonly ScenePoint[] }>;
  readonly playgrounds: readonly ScenePoint[];
  readonly trashStations: readonly TrashStation[];
  readonly trashCorners: readonly TrashCorner[];
  readonly trees: readonly number[];
}
