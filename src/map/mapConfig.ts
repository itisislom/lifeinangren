export const LAT0 = 41.0017391;
export const LON0 = 70.0745129;

export const DISTRICT_NAME = "5/1B mavze";

export const DISTRICT_BOUNDARY: ReadonlyArray<readonly [lon: number, lat: number]> = [
  [70.0692331, 41.0013037],
  [70.0777792, 41.0051442],
  [70.0802403, 41.0022756],
  [70.0714921, 40.9984218],
];

export const METERS_PER_DEG_LON = 84122;
export const METERS_PER_DEG_LAT = 111054;

export const ROAD_MARGIN = 25;
export const TERRAIN_MARGIN = 200;

export const ELEVATION_SOURCE_STEP = 90;
export const ELEVATION_CELL_SIZE = 25;

export const CHUNK_SIZE = 250;

export const AREA_LIFT = 0.07;
export const PATH_LIFT = 0.1;
export const COURT_LIFT = 0.12;
export const ROAD_LIFT = 0.14;
export const MARKING_LIFT = 0.19;
export const ROAD_MAX_SEGMENT = 10;
export const ROAD_MAX_EDGE = 5;
export const LANE_WIDTH = 3.5;
export const ROAD_WIDTHS: Readonly<Record<string, number>> = {
  trunk: 8,
  primary: 14,
  secondary: 8,
  tertiary: 7,
  residential: 5,
  unclassified: 5,
  living_street: 5,
  service: 4,
};
export const PATH_WIDTHS: Readonly<Record<string, number>> = {
  footway: 2,
  path: 1.5,
  steps: 2,
  pedestrian: 4,
};

export const BUILDING_LEVEL_HEIGHT = 3;
export const BUILDING_DEFAULT_HEIGHT = 6;
export const BUILDING_HEIGHTS: Readonly<Record<string, number>> = {
  apartments: 12,
  house: 4,
  garage: 3,
  industrial: 8,
};
