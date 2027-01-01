import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { CityGround } from "../src/city/CityGround";
import { CITY_BOUNDS, GROUND_CELL, GROUND_MARGIN, REGION_MARGIN, REGION_SIZE, ROAD_PIECE, SITE_MARGIN } from "../src/city/cityConfig";
import { toBuilding, toRoad } from "../src/city/cityParse";
import { type CityBuilding, type CityFence, type CityLine, FACADES, ROOFS, TREE_FIELDS, TREE_ORDER } from "../src/city/cityTypes";
import { TileBatches } from "../src/city/TileBatches";
import { toBlocks } from "../src/map/buildings/blocks";
import { describeBuilding, hashString, randomFrom } from "../src/map/buildings/buildingStyles";
import { addBuildings, createStreetSideCost } from "../src/map/buildingsBuilder";
import { CollisionWorld } from "../src/map/CollisionWorld";
import { garageRing } from "../src/map/details/garages";
import type { GarageRow, StoneBlock, TrashCorner, TrashStation } from "../src/map/details/layout";
import { type PipePath, planPipes } from "../src/map/details/pipePath";
import type { YardItem } from "../src/map/details/playground";
import { POLE_STEP, ROADSIDE } from "../src/map/details/poles";
import { type Entrance, entranceLane } from "../src/map/entranceLanes";
import { HeightField } from "../src/map/heightField";
import { CHUNK_SIZE, PATH_WIDTHS, ROAD_WIDTHS } from "../src/map/mapConfig";
import { lonLatToScene } from "../src/map/projection";
import { roundRoadCorners } from "../src/map/roadCorners";
import { SiteIndex } from "../src/map/SiteIndex";
import type { HeightGrid, RoadData, ScenePoint } from "../src/types";
import { DotSpace, LineSpace, RingSpace } from "./citySpace";
import { centroid, clipLine, districtPolygon, expandConvex, isInside, signedArea } from "./districtArea";
import { loadCityLayer } from "./fetchCity";
import { loadQuarter51a } from "./quarters/quarter51a";
import type { HouseFix, Shed } from "./quarters/quarterPlan";
import { buildingPolygons, openRing, type OsmElement, type OsmPoint } from "./osmShapes";

type Facade = (typeof FACADES)[number];
type Roof = (typeof ROOFS)[number];

const OUT = new URL("../public/data/city/", import.meta.url);
const HOME_ROADS = expandConvex(districtPolygon, 24);
const HOME_JOINT = expandConvex(districtPolygon, 24.5);
const HOME = expandConvex(districtPolygon, 10);
const CITY_WIDTHS: Readonly<Record<string, number>> = { ...ROAD_WIDTHS, trunk_link: 5, secondary_link: 5, tertiary_link: 5, track: 3 };
const PALETTES = 10;
const LOT_STEP = 23;
const ROAD_VIEW = 80;
const LOT_ROADS = new Set(["living_street", "residential", "unclassified"]);
const TREE_ROADS = new Set(["living_street", "residential", "service", "secondary", "tertiary", "trunk"]);

const toScene = (points: readonly OsmPoint[]): ScenePoint[] => points.map((p) => lonLatToScene([p.lon, p.lat]));
const decimal = (value: number): number => Math.round(value * 10) / 10;
const flat = (points: readonly ScenePoint[]): number[] => points.flatMap(({ x, z }) => [decimal(x), decimal(z)]);
const isHome = (point: ScenePoint): boolean => isInside(point, HOME);

function isClosed(points: readonly OsmPoint[]): boolean {
  const [first, last] = [points[0]!, points.at(-1)!];
  return points.length > 3 && first.lat === last.lat && first.lon === last.lon;
}

function outsideHome(line: readonly ScenePoint[]): ScenePoint[][] {
  const pieces: ScenePoint[][] = [];
  let current: ScenePoint[] = [];
  const cut = (): void => {
    if (current.length > 1) pieces.push(current);
    current = [];
  };
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const inner = clipLine([a, b], HOME_ROADS)[0];
    if (!inner) {
      if (current.length === 0) current.push(a);
      current.push(b);
      continue;
    }
    const [from, to] = [inner[0]!, inner.at(-1)!];
    if (Math.hypot(from.x - a.x, from.z - a.z) > 0.01) {
      if (current.length === 0) current.push(a);
      current.push(from);
    }
    cut();
    if (Math.hypot(to.x - b.x, to.z - b.z) > 0.01) current = [to, b];
  }
  cut();
  return pieces;
}

interface Box {
  readonly ring: ScenePoint[];
  readonly length: number;
  readonly width: number;
  readonly fill: number;
}

function tightBox(ring: readonly ScenePoint[]): Box {
  let best: Box | null = null;
  const area = Math.abs(signedArea(ring));
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const size = Math.hypot(b.x - a.x, b.z - a.z);
    if (size < 1) return;
    const [ux, uz] = [(b.x - a.x) / size, (b.z - a.z) / size];
    const us = ring.map((p) => p.x * ux + p.z * uz);
    const vs = ring.map((p) => -p.x * uz + p.z * ux);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const [w, h] = [u1 - u0, v1 - v0];
    if (best && best.length * best.width <= w * h) return;
    const at = (u: number, v: number): ScenePoint => ({ x: u * ux - v * uz, z: u * uz + v * ux });
    best = {
      ring: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)],
      length: Math.max(w, h), width: Math.min(w, h), fill: area / (w * h),
    };
  });
  return best ?? { ring: [...ring], length: 0, width: 0, fill: 0 };
}

function longestFirst(ring: ScenePoint[]): ScenePoint[] {
  const [a, b, c] = ring as [ScenePoint, ScenePoint, ScenePoint, ScenePoint];
  return Math.hypot(b.x - a.x, b.z - a.z) >= Math.hypot(c.x - b.x, c.z - b.z) ? ring : [...ring.slice(1), a];
}

const [main, extra, elevation, home] = await Promise.all([
  loadCityLayer("main"),
  loadCityLayer("extra"),
  readFile(new URL("./.cache/city-elevation-grid.json", import.meta.url), "utf8").then((t) => JSON.parse(t) as HeightGrid),
  readFile(new URL("../public/data/elevation.json", import.meta.url), "utf8").then((t) => JSON.parse(t) as HeightGrid),
]);

const quarter = await loadQuarter51a();
const isInQuarter = (point: ScenePoint): boolean => isInside(point, quarter.area);

const tagged = (key: string, ...values: string[]): OsmElement[] =>
  extra.filter((e) => e.type === "way" && e.geometry && e.tags?.[key] && (values.length === 0 || values.includes(e.tags[key]!)));
const ringsOf = (key: string, ...values: string[]): ScenePoint[][] =>
  tagged(key, ...values).filter((e) => isClosed(e.geometry!)).map((e) => toScene(e.geometry!).slice(0, -1));

function space(rings: ReadonlyArray<readonly ScenePoint[]>): RingSpace {
  const result = new RingSpace();
  for (const ring of rings) result.add(ring);
  return result;
}

const villages = space(ringsOf("landuse", "residential"));
const works = space(ringsOf("landuse", "industrial", "quarry", "landfill", "military"));
const kindergartens = space(ringsOf("amenity", "kindergarten"));
const schools = space(ringsOf("amenity", "school", "college"));
const water = [...ringsOf("natural", "water"), ...ringsOf("landuse", "basin")];
const waterSpace = space(water);
const woods = [...ringsOf("natural", "wood", "scrub"), ...ringsOf("landuse", "orchard", "forest", "cemetery"), ...ringsOf("leisure", "park")];
const pitches = [...ringsOf("leisure", "pitch"), ...ringsOf("leisure", "track")].filter((ring) => !isHome(centroid(ring)) && !quarter.lawns.some((lawn) => isInside(centroid(ring), lawn)));
const pitchSpace = space(pitches);
const parkings = ringsOf("amenity", "parking").filter((ring) => !isHome(centroid(ring)));
for (const ring of parkings) pitchSpace.add(ring);

const lineSpace = new LineSpace<CityLine>();
const pathSpace = new LineSpace();
const roads: CityLine[] = [];
const paths: CityLine[] = [];
const roadPoints = new Map<CityLine, ScenePoint[]>();

function layWay(id: string, highway: string, width: number, way: readonly ScenePoint[]): void {
  const isRoad = Object.hasOwn(CITY_WIDTHS, highway);
  outsideHome(way).forEach((exact, index) => {
    const points = exact.map(({ x, z }) => ({ x: decimal(x), z: decimal(z) })).filter((p, i, all) => i === 0 || p.x !== all[i - 1]!.x || p.z !== all[i - 1]!.z);
    if (points.length < 2) return;
    const isCut = [points[0]!, points.at(-1)!].some((end) => isInside(end, HOME_JOINT));
    const line = { i: `${id}${index ? `/${index + 1}` : ""}`, h: isCut && highway === "service" ? "joined" : highway, w: width, p: flat(points) };
    (isRoad ? roads : paths).push(line);
    roadPoints.set(line, points);
    lineSpace.add(points, width / 2, isRoad ? line : null);
    if (!isRoad) pathSpace.add(points, width / 2);
  });
}

for (const element of main) {
  const highway = element.tags?.highway;
  if (!highway || element.type !== "way" || (element.geometry?.length ?? 0) < 2) continue;
  const isRoad = Object.hasOwn(CITY_WIDTHS, highway);
  if (!isRoad && !Object.hasOwn(PATH_WIDTHS, highway)) continue;
  const lanes = Number(element.tags?.lanes);
  const width = isRoad ? (lanes > 0 ? lanes * 3.5 : CITY_WIDTHS[highway]!) : PATH_WIDTHS[highway]!;
  layWay(`way/${element.id}`, highway, width, quarter.roads[`way/${element.id}`] ?? toScene(element.geometry!));
}
for (const { id, highway, width, line } of quarter.streets) layWay(id, highway, width, line);
lineSpace.add([...HOME_ROADS, HOME_ROADS[0]!], 0);

const rails = tagged("railway").filter((e) => e.tags!.service !== "yard" || e.id % 2 === 0).flatMap((e) => outsideHome(toScene(e.geometry!)));
const railSpace = new LineSpace();
for (const rail of rails) railSpace.add(rail, 2);
const STREAM_WIDTHS: Readonly<Record<string, number>> = { river: 14, canal: 5, stream: 2.2, ditch: 1.4 };
const streams: CityLine[] = tagged("waterway", "river", "canal", "stream", "ditch").flatMap((e) => {
  const width = Number.parseFloat(e.tags!.width ?? "") || STREAM_WIDTHS[e.tags!.waterway!]!;
  return outsideHome(toScene(e.geometry!)).map((points, i): CityLine => {
    railSpace.add(points, width / 2);
    return { i: `way/${e.id}/${i}`, h: e.tags!.waterway!, w: width, p: flat(points) };
  });
});

const QUARTER_ANGLE = -Math.PI / 6;

function turnedRectangle({ x, z }: ScenePoint, along: number, across: number, angle: number): ScenePoint[] {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => ({
    x: x + (c * u * along - s * v * across) / 2,
    z: z + (s * u * along + c * v * across) / 2,
  }));
}

function quarterRectangle(at: ScenePoint, along: number, across: number): ScenePoint[] {
  return turnedRectangle(at, along, across, QUARTER_ANGLE);
}

function paint(look: HouseFix | undefined): Pick<CityBuilding, "w" | "s"> {
  return { ...(look?.wallColor === undefined ? {} : { w: look.wallColor }), ...(look?.roofColor === undefined ? {} : { s: look.roofColor }) };
}

function edgeToward(ring: readonly ScenePoint[], yard: ScenePoint): number {
  let best = 0;
  let bestShare = -Infinity;
  const lengths = ring.map((a, i) => Math.hypot(ring[(i + 1) % ring.length]!.x - a.x, ring[(i + 1) % ring.length]!.z - a.z));
  const middle = centroid(ring);
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const share = ((a.x + b.x) / 2 - middle.x) * yard.x + ((a.z + b.z) / 2 - middle.z) * yard.z;
    if (lengths[i]! < Math.min(...lengths) * 0.9 || share <= bestShare) return;
    best = i;
    bestShare = share;
  });
  return best;
}

interface Placed {
  data: CityBuilding;
  readonly ring: readonly ScenePoint[];
  readonly center: ScenePoint;
  readonly facade: Facade;
  readonly yard?: ScenePoint;
}

function classify(tags: Record<string, string>, box: Box, area: number, center: ScenePoint): { facade: Facade; roof: Roof; height: number } {
  const levels = Number.parseFloat(tags["building:levels"] ?? "");
  const kind = tags.building!;
  const isLong = box.width >= 9 && box.width <= 16.5 && box.length >= 26 && box.fill > 0.8;
  if (levels >= 6) return { facade: box.fill > 0.75 ? "tower" : "plain", roof: "flat", height: levels * 3 };
  if (kind === "kindergarten" || kindergartens.covers(center)) return { facade: "kindergarten", roof: "flat", height: 6 };
  if (kind === "school" || kind === "college" || schools.covers(center)) {
    return { facade: "plain", roof: area > 500 ? "hip" : "gable", height: (levels || (area > 350 ? 3 : 1)) * 3 };
  }
  if (["industrial", "warehouse", "garage", "garages", "roof", "shed"].includes(kind) || works.covers(center)) {
    if (area < 120) return { facade: "blank", roof: "gable", height: 3.2 };
    return { facade: "plain", roof: area < 1200 ? "gable" : "flat", height: area > 900 ? 9 : 5 };
  }
  if (kind === "apartments" || levels === 4 || levels === 5 || levels === 3) {
    if (isLong) return { facade: "sections", roof: "flat", height: (levels || 4) * 3 };
    return { facade: "plain", roof: "flat", height: (levels || 4) * 3 };
  }
  if (kind === "house") return { facade: "plain", roof: "gable", height: 3.3 };
  if (levels) return { facade: "plain", roof: area < 400 ? "gable" : "flat", height: levels * 3.2 };
  if (isLong && !villages.covers(center)) return { facade: "sections", roof: "flat", height: 12 };
  if (isLong && tags["addr:housenumber"]) return { facade: "sections", roof: "flat", height: 12 };
  if (area < 45) return { facade: "blank", roof: "gable", height: 2.7 };
  if (area < 260) return { facade: "plain", roof: "gable", height: 3.4 };
  return { facade: "plain", roof: area < 700 ? "gable" : "flat", height: area > 1500 ? 7 : 4.5 };
}

const buildings: Placed[] = [];
const buildingSpace = new RingSpace();
const apartmentSpace = new RingSpace();
const parts = new Set(main.filter((e) => e.type === "relation").flatMap((e) => (e.members ?? []).map((m) => m.ref)));
for (const element of main) {
  const tags = element.tags;
  if (!tags?.building || (element.type === "way" && parts.has(element.id))) continue;
  for (const [index, polygon] of (buildingPolygons(element) ?? []).entries()) {
    const [outer, ...holes] = polygon.map(openRing);
    const center = centroid(outer!);
    const id = `${element.type}/${element.id}${index ? `/${index}` : ""}`;
    if (isInside(center, districtPolygon) || quarter.removed.has(id)) continue;
    const fix = quarter.houses[id];
    const area = Math.abs(signedArea(outer!));
    if (area < 9) continue;
    const box = tightBox(outer!);
    const guess = classify(tags, box, area, center);
    const facade = fix?.facade ?? guess.facade;
    const roof = fix?.roof ?? guess.roof;
    const height = fix?.height ?? guess.height;
    const isPlainBox = box.fill > 0.9 || facade === "sections" || facade === "tower" || (roof !== "flat" && box.fill > 0.72);
    const ring = isPlainBox ? longestFirst(box.ring) : outer!;
    const isPitched = roof !== "flat" && ring.length === 4;
    const own = isPlainBox ? [] : holes;
    buildings.push({
      center, ring, facade, ...(fix?.yard ? { yard: fix.yard } : {}),
      data: {
        i: id, h: decimal(height), f: FACADES.indexOf(facade), c: fix?.palette ?? hashString(id) % PALETTES,
        r: ROOFS.indexOf(isPitched ? roof : roof === "hip" ? "hip" : "flat"), e: -1, ...paint(fix), o: flat(ring), ...(own.length ? { q: own.map(flat) } : {}),
      },
    });
    buildingSpace.add(ring);
    if (facade === "sections" || facade === "tower") apartmentSpace.add(ring);
  }
}

for (const { id, at, size: [along, across], height, facade, roof, yard, ...look } of quarter.buildings) {
  const ring = longestFirst(quarterRectangle(at, along, across));
  buildings.push({
    center: at, ring, facade, ...(yard ? { yard } : {}),
    data: { i: id, h: height, f: FACADES.indexOf(facade), c: hashString(id) % PALETTES, r: ROOFS.indexOf(roof ?? "flat"), e: -1, ...paint(look), o: flat(ring) },
  });
  buildingSpace.add(ring);
}
for (const row of quarter.garages) buildingSpace.add(garageRing(row));
for (const { at, size: [length, depth], angle } of quarter.sheds) buildingSpace.add(turnedRectangle(at, length, depth, angle));
for (const { left, right, depth } of quarter.trashStations) {
  const [dx, dz] = [right.x - left.x, right.z - left.z];
  const width = Math.hypot(dx, dz);
  const back = { x: (dz / width) * -depth, z: (dx / width) * depth };
  buildingSpace.add([left, right, { x: right.x + back.x, z: right.z + back.z }, { x: left.x + back.x, z: left.z + back.z }]);
}
for (const ring of quarter.paved) pitchSpace.add(ring);

const source = (x: number, z: number, grid: HeightGrid): number => {
  const u = Math.min(Math.max((x - grid.originX) / grid.cellSize, 1), grid.cols - 3);
  const v = Math.min(Math.max((z - grid.originZ) / grid.cellSize, 1), grid.rows - 3);
  const [col, row] = [Math.floor(u), Math.floor(v)];
  const cubic = (a: number, b: number, c: number, d: number, t: number): number =>
    b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const along = (r: number): number =>
    cubic(...([-1, 0, 1, 2].map((s) => grid.heights[r * grid.cols + col + s]!) as [number, number, number, number]), u - col);
  return cubic(along(row - 1), along(row), along(row + 1), along(row + 2), v - row);
};
let shift = 0;
home.heights.forEach((height, i) => {
  const x = home.originX + (i % home.cols) * home.cellSize;
  const z = home.originZ + Math.floor(i / home.cols) * home.cellSize;
  shift += (source(x, z, elevation) - height) / home.heights.length;
});
const heightAt = (x: number, z: number): number => source(x, z, elevation) - shift;

const originX = CITY_BOUNDS.minX - GROUND_MARGIN;
const originZ = CITY_BOUNDS.minZ - GROUND_MARGIN;
const cols = Math.round((CITY_BOUNDS.maxX + GROUND_MARGIN - originX) / GROUND_CELL) + 1;
const rows = Math.round((CITY_BOUNDS.maxZ + GROUND_MARGIN - originZ) / GROUND_CELL) + 1;
const ground = {
  originX, originZ, cellSize: GROUND_CELL, cols, rows,
  heights: Array.from({ length: cols * rows }, (_, i) => decimal(heightAt(originX + (i % cols) * GROUND_CELL, originZ + Math.floor(i / cols) * GROUND_CELL))),
};
const { getElevationAt } = new CityGround(new HeightField(home), ground);

function roadsNear(ring: readonly ScenePoint[], reach: number): RoadData[] {
  return [...new Set(ring.flatMap((point) => lineSpace.owners(point, reach)))].map(toRoad);
}

const treeSpace = new DotSpace();
const cornerSpace = new RingSpace();
let laneCount = 0;
function edgeOfYard({ ring, edges }: ReturnType<typeof toBlocks>[number], yard: ScenePoint): number {
  if (!edges) return edgeToward(ring, yard);
  const sideOf = (edge: number): number => {
    const [a, b] = [ring[edge]!, ring[(edge + 1) % 4]!];
    return (a.x + b.x) * yard.x + (a.z + b.z) * yard.z;
  };
  return sideOf(0) > sideOf(2) ? 0 : 2;
}

for (const placed of buildings) {
  if (placed.facade === "blank") continue;
  const near = roadsNear(placed.ring, ROAD_VIEW);
  const draft = toBuilding(placed.data);
  const [block] = toBlocks(draft, describeBuilding(draft), getElevationAt, createStreetSideCost(near));
  placed.data = { ...placed.data, e: placed.yard ? edgeOfYard(block!, placed.yard) : block!.entranceEdge };
  const entrances: Entrance[] = [];
  addBuildings(new TileBatches(null), [toBuilding(placed.data)], {
    roads: near, getElevationAt, solids: new CollisionWorld(), onEntrance: (entrance) => entrances.push(entrance),
  });
  for (const [index, entrance] of entrances.entries()) {
    const { door, out } = entrance;
    treeSpace.add({ x: door.x + out.x * 3, z: door.z + out.z * 3 }, 1.8);
    const lane = entranceLane(entrance, near);
    if (!lane) continue;
    laneCount++;
    paths.push({ i: `lane/${placed.data.i}/${index}`, h: "path", w: lane.width, p: flat(lane.points) });
    lineSpace.add(lane.points, lane.width / 2);
    pathSpace.add(lane.points, lane.width / 2);
  }
}

const lots: Array<{ readonly at: ScenePoint; readonly data: readonly number[] }> = [];
const lotSpace = new DotSpace();
let lotSeed = 0;
for (const road of roads) {
  if (!LOT_ROADS.has(road.h)) continue;
  const points = roadPoints.get(road)!;
  for (const side of [1, -1]) {
    let distance = LOT_STEP * 0.6;
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
      const [nx, nz] = [-uz * side, ux * side];
      for (; distance < length; distance += LOT_STEP) {
        const seed = lotSeed++;
        const roll = (k: number): number => randomFrom(seed, k);
        const [long, deep] = [8.5 + roll(0) * 4, 7 + roll(1) * 2.2];
        const front = road.w / 2 + 1.7;
        const setback = 3 + roll(2) * 3.5;
        const out = front + setback + deep / 2;
        const slide = (roll(3) - 0.5) * 5;
        const at = { x: a.x + ux * (distance + slide) + nx * out, z: a.z + uz * (distance + slide) + nz * out };
        if (road.h === "unclassified" && !villages.covers(at)) continue;
        if (roll(4) > 0.9 || isHome(at) || !lotSpace.isFree(at, 7.2, 8) || waterSpace.covers(at) || works.covers(at) || pitchSpace.covers(at)) continue;
        if (apartmentSpace.gap(at, 45) < 45 || schools.covers(at) || kindergartens.covers(at)) continue;
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [0, 0]].map(([s, t]) => ({
          x: at.x + (ux * s! * long) / 2 + (nx * t! * deep) / 2,
          z: at.z + (uz * s! * long) / 2 + (nz * t! * deep) / 2,
        }));
        if (corners.some((p) => lineSpace.gap(p, 6) < 2.2 || buildingSpace.gap(p, 6) < 3 || railSpace.gap(p, 14) < 8)) continue;
        const ground = corners.map((p) => heightAt(p.x, p.z));
        if (Math.max(...ground) - Math.min(...ground) > 2.2) continue;
        lotSpace.add(at, 7.2);
        const angle = Math.atan2(-nz, -nx) - Math.PI / 2;
        lots.push({
          at,
          data: [decimal(at.x), decimal(at.z), Math.round(angle * 1000), Math.round(long * 10), Math.round(deep * 10), seed % 100000, Math.round((setback + deep / 2) * 10), Math.round(slide * 10 * side)],
        });
      }
      distance -= length;
    }
  }
}

const TOWN_ROADS = new Set(["trunk", "secondary", "tertiary"]);
const LIT = new Set(["trunk", "secondary", "tertiary", "residential", "living_street"]);
const MIN_LIT_LENGTH = 60;

function cutToPieces(line: CityLine): CityLine[] {
  const points = roadPoints.get(line)!;
  const pieces: ScenePoint[][] = [[points[0]!]];
  let left = ROAD_PIECE;
  for (let i = 0; i + 1 < points.length; i++) {
    const b = points[i + 1]!;
    let a = points[i]!;
    let length = Math.hypot(b.x - a.x, b.z - a.z);
    while (length > left + 1) {
      const t = left / length;
      a = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      pieces.at(-1)!.push(a);
      pieces.push([a]);
      length -= left;
      left = ROAD_PIECE;
    }
    pieces.at(-1)!.push(b);
    left -= length;
    if (left < 1 && i + 2 < points.length) {
      pieces.push([b]);
      left = ROAD_PIECE;
    }
  }
  return pieces.map((piece, i) => {
    const middle = piece[Math.floor(piece.length / 2)]!;
    const isKerbed = TOWN_ROADS.has(line.h) || (line.h !== "track" && apartmentSpace.gap(middle, 90) < 90);
    const p = piece.flatMap(({ x, z }) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
    return { ...line, i: `${line.i}#${i}`, ...(isKerbed ? { k: 1 as const } : {}), p };
  });
}

const roadPieces = roads.filter(({ h }) => h !== "track").flatMap(cutToPieces);
paths.push(...roads.filter(({ h }) => h === "track").flatMap(cutToPieces));
const tiles = new Map<string, RoadData[]>();
for (const piece of roadPieces) {
  const road = toRoad(piece);
  const xs = road.points.map((p) => p.x);
  const zs = road.points.map((p) => p.z);
  const cellOf = (value: number): number => Math.floor(value / CHUNK_SIZE);
  for (let col = cellOf(Math.min(...xs) - SITE_MARGIN); col <= cellOf(Math.max(...xs) + SITE_MARGIN); col++) {
    for (let row = cellOf(Math.min(...zs) - SITE_MARGIN); row <= cellOf(Math.max(...zs) + SITE_MARGIN); row++) {
      const key = `${col},${row}`;
      const list = tiles.get(key);
      if (list) list.push(road);
      else tiles.set(key, [road]);
    }
  }
}
for (const list of tiles.values()) {
  for (const { outline } of roundRoadCorners(list, (point, margin) => buildingSpace.gap(point, margin) >= margin)) cornerSpace.add(outline);
}

interface PoleSpot extends ScenePoint {
  readonly angle: number;
}
const poles: Array<{ readonly at: PoleSpot; readonly next: PoleSpot | null }> = [];
for (const road of roads) {
  if (!LIT.has(road.h) && !road.i.startsWith("drawn/51a-yard")) continue;
  const points = roadPoints.get(road)!;
  const total = points.slice(1).reduce((sum, b, i) => sum + Math.hypot(b.x - points[i]!.x, b.z - points[i]!.z), 0);
  if (total < MIN_LIT_LENGTH) continue;
  const row: PoleSpot[] = [];
  let distance = POLE_STEP / 2;
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i]!, points[i + 1]!];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const isTown = TOWN_ROADS.has(road.h) || apartmentSpace.gap(middle, 90) < 90;
    const out = road.w / 2 + (isTown ? ROADSIDE : 0.9);
    for (; distance < length; distance += POLE_STEP) {
      const at = { x: decimal(a.x + ux * distance - uz * out), z: decimal(a.z + uz * distance + ux * out), angle: Math.round(Math.atan2(-ux, uz) * 1000) };
      const isFree = lineSpace.gap(at, 2) >= 0.4 && buildingSpace.gap(at, 2) >= 0.6 && cornerSpace.gap(at, 1) >= 0.4 && railSpace.gap(at, 3) >= 1;
      if (isFree && !isHome(at) && treeSpace.isFree(at, 0.4, 3)) row.push(at);
    }
    distance -= length;
  }
  row.forEach((at, i) => {
    const next = row[i + 1];
    treeSpace.add(at, 0.6);
    poles.push({ at, next: next && Math.hypot(next.x - at.x, next.z - at.z) < POLE_STEP * 1.6 ? next : null });
  });
}

for (const { from, to } of quarter.footings) railSpace.add([from, to], 0.3);
for (const { line } of quarter.pipes) railSpace.add(line.map(([x, z]) => ({ x, z })), 0.5);
const playgrounds: ScenePoint[] = [];
const playSpace = new DotSpace();
for (const { center, facade } of buildings) {
  if ((facade !== "sections" && facade !== "tower") || isInQuarter(center)) continue;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const far = 26 + Math.floor(i / 8) * 9;
    const at = { x: center.x + Math.cos(angle) * far, z: center.z + Math.sin(angle) * far };
    if (isHome(at) || !playSpace.isFree(at, 48, 48) || buildingSpace.gap(at, 20) < 15 || lineSpace.gap(at, 14) < 9 || pitchSpace.covers(at)) continue;
    playSpace.add(at, 48);
    playgrounds.push(at);
    break;
  }
}

for (const { at } of quarter.yardItems) treeSpace.add(at, 2.6);
for (const at of quarter.playgrounds) {
  playSpace.add(at, 48);
  playgrounds.push(at);
}
const trees: Array<{ readonly at: ScenePoint; readonly kind: number; readonly scale: number }> = [];
let counter = 0;
let treeSeed = 4177;
const random = (): number => randomFrom(treeSeed, counter++);
function startFrom(name: string): void {
  treeSeed = hashString(name);
  counter = 0;
}
const REACH = [2.2, 1.2, 1.2, 0.4];
function plant(at: ScenePoint, kind: number, scale: number, crown = kind === 0 ? 3.1 * scale : 2): void {
  if (isHome(at) || (kind !== 3 && !treeSpace.isFree(at, REACH[kind]!, 3))) return;
  if (cornerSpace.gap(at, 2) < 1.2 || lineSpace.gap(at, 4) < (kind === 3 ? 1.3 * scale : 1.2) || buildingSpace.gap(at, 5) < crown || railSpace.gap(at, 5) < 1.5) return;
  if (!playSpace.isFree(at, -38, 48) || !lotSpace.isFree(at, -1.4, 8) || waterSpace.covers(at) || pitchSpace.covers(at)) return;
  treeSpace.add(at, REACH[kind]!);
  trees.push({ at, kind, scale });
}
function plantAny(at: ScenePoint, broadShare: number): void {
  const [roll, size] = [random(), random()];
  if (isInQuarter(at)) return;
  if (roll < broadShare) plant(at, 0, 0.68 + size * 0.42);
  else if (roll < 0.94) plant(at, 1, 0.75 + size * 0.6);
  else plant(at, 2, 0.7 + size * 0.5);
}
const [minX, maxX, minZ, maxZ] = [CITY_BOUNDS.minX, CITY_BOUNDS.maxX, CITY_BOUNDS.minZ, CITY_BOUNDS.maxZ];
for (const road of roads) {
  if (!TREE_ROADS.has(road.h)) continue;
  startFrom(road.i);
  const points = roadPoints.get(road)!;
  for (const side of [1, -1]) {
    let distance = 4;
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      while (distance < length) {
        const t = distance / length;
        const out = road.w / 2 + 2.9 + random() * 1.7;
        const at = {
          x: a.x + (b.x - a.x) * t + ((a.z - b.z) / length) * side * out,
          z: a.z + (b.z - a.z) * t + ((b.x - a.x) / length) * side * out,
        };
        const isTown = apartmentSpace.gap(at, 110) < 110;
        if (random() < (isTown ? 0.84 : 0.4)) plantAny(at, isTown ? 0.65 : 0.4);
        distance += isTown ? 7.5 + random() * 2.5 : 17 + random() * 14;
      }
      distance -= length;
    }
  }
}
for (const { ring, facade, data } of buildings) {
  if (facade !== "sections" && facade !== "tower") continue;
  startFrom(data.i);
  const box = { minX: Math.min(...ring.map((p) => p.x)) - 55, maxX: Math.max(...ring.map((p) => p.x)) + 55, minZ: Math.min(...ring.map((p) => p.z)) - 55, maxZ: Math.max(...ring.map((p) => p.z)) + 55 };
  for (let x = Math.ceil(box.minX / 9) * 9; x < box.maxX; x += 9) {
    for (let z = Math.ceil(box.minZ / 9) * 9; z < box.maxZ; z += 9) {
      const key = (Math.round(x / 9) * 7919 + Math.round(z / 9) * 104729) >>> 0;
      const at = { x: x + (randomFrom(key, 1) - 0.5) * 8, z: z + (randomFrom(key, 2) - 0.5) * 8 };
      if (!treeSpace.isFree(at, 2.4, 3)) continue;
      if (randomFrom(key, 3) < 0.5) plantAny(at, 0.6);
      else if (!isInQuarter(at) && randomFrom(key, 4) < 0.4) plant(at, 3, 0.8 + randomFrom(key, 5) * 0.8, 0.9);
    }
  }
}
for (const [index, ring] of woods.entries()) {
  startFrom(`wood/${index}`);
  const [x0, x1] = [Math.min(...ring.map((p) => p.x)), Math.max(...ring.map((p) => p.x))];
  const [z0, z1] = [Math.min(...ring.map((p) => p.z)), Math.max(...ring.map((p) => p.z))];
  const step = Math.max(9, Math.sqrt(((x1 - x0) * (z1 - z0)) / 2500));
  for (let x = x0; x < x1; x += step) {
    for (let z = z0; z < z1; z += step) {
      const at = { x: x + (random() - 0.5) * step, z: z + (random() - 0.5) * step };
      if (random() < 0.75 && isInside(at, ring)) plantAny(at, 0.55);
    }
  }
}
for (const { at, data } of lots) {
  startFrom(`lot/${data[5]}`);
  for (let i = 0; i < 2; i++) {
    const [angle, far] = [random() * Math.PI * 2, 8.6 + random() * 5];
    if (random() < 0.75) plant({ x: at.x + Math.cos(angle) * far, z: at.z + Math.sin(angle) * far }, random() < 0.2 ? 0 : 1, 0.55 + random() * 0.45, 1.6);
  }
}
for (const stream of streams) {
  startFrom(stream.i);
  const points = Array.from({ length: stream.p.length / 2 }, (_, i) => ({ x: stream.p[i * 2]!, z: stream.p[i * 2 + 1]! }));
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i]!, points[i + 1]!];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = random() * 20; d < length; d += 14 + random() * 26) {
      const side = random() < 0.5 ? 1 : -1;
      const out = stream.w / 2 + 2 + random() * 6;
      const at = { x: a.x + ((b.x - a.x) * d) / length + ((a.z - b.z) / length) * side * out, z: a.z + ((b.z - a.z) * d) / length + ((b.x - a.x) / length) * side * out };
      if (random() < 0.45) plant(at, 3, 0.9 + random() * 0.9);
      else plantAny(at, 0.5);
    }
  }
}

for (let i = 0; i < quarter.trees.length; i += TREE_FIELDS) {
  const at = { x: quarter.trees[i]! / 10, z: quarter.trees[i + 1]! / 10 };
  if (quarter.lawns.some((lawn) => isInside(at, lawn))) continue;
  const kind = quarter.trees[i + 2]!;
  const size = randomFrom(5101, i);
  const before = trees.length;
  if (kind === 0) plant(at, 0, 0.72 + size * 0.36);
  if (trees.length === before && kind !== 3) plant(at, 1, 0.7 + size * 0.5, 1.7);
  if (kind === 3) plant(at, 3, 0.9 + size * 0.8, 1);
}
const HEDGE_STEP = 0.8;
for (const line of quarter.hedges) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const count = Math.round(Math.hypot(b.x - a.x, b.z - a.z) / HEDGE_STEP);
    for (let k = 0; k <= count; k++) {
      const at = { x: a.x + ((b.x - a.x) * k) / count, z: a.z + ((b.z - a.z) * k) / count };
      if (lineSpace.gap(at, 3) > 0.9 && buildingSpace.gap(at, 3) > 1) trees.push({ at, kind: 3, scale: 0.8 });
    }
  }
}
const GATE = 2.2;
const FENCE_STEP = 1;

const isRing = (line: readonly ScenePoint[]): boolean => line.length > 3 && line[0]!.x === line.at(-1)!.x && line[0]!.z === line.at(-1)!.z;

function withGates(line: readonly ScenePoint[], needsGate: boolean, isDrawn = false): ScenePoint[][] {
  const spots = line.slice(1).flatMap((b, i) => {
    const a = line[i]!;
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / FENCE_STEP));
    return Array.from({ length: count }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / count, z: a.z + ((b.z - a.z) * k) / count, isCorner: k === 0 }));
  });
  spots.push({ ...line.at(-1)!, isCorner: true });
  const isOpen = spots.map((spot) => (!isDrawn && quarter.fenceless.some((ring) => isInside(spot, ring))) || pathSpace.gap(spot, 3) < 0.6 || lineSpace.gap(spot, 3) < 1);
  if (needsGate && !isOpen.includes(true)) {
    const gaps = spots.map((spot) => lineSpace.gap(spot, 60));
    const nearest = spots[gaps.indexOf(Math.min(...gaps))]!;
    spots.forEach((spot, i) => {
      if (Math.hypot(spot.x - nearest.x, spot.z - nearest.z) < GATE) isOpen[i] = true;
    });
  }
  const pieces: ScenePoint[][] = [];
  let current: ScenePoint[] = [];
  spots.forEach(({ x, z, isCorner }, i) => {
    if (isOpen[i]) {
      if (current.length > 1) pieces.push(current);
      current = [];
      return;
    }
    const isEnd = i + 1 === spots.length || isOpen[i + 1];
    if (current.length === 0 || isCorner || isEnd) current.push({ x, z });
  });
  if (current.length > 1) pieces.push(current);
  return pieces;
}

const fences: CityFence[] = [
  ...[...ringsOf("amenity", "school", "college")].map((ring): [CityFence["k"], ScenePoint[]] => ["bars", [...ring, ring[0]!]]),
  ...[...ringsOf("amenity", "kindergarten")].map((ring): [CityFence["k"], ScenePoint[]] => ["parapet", [...ring, ring[0]!]]),
  ...[...ringsOf("landuse", "industrial")].map((ring): [CityFence["k"], ScenePoint[]] => ["blocks", [...ring, ring[0]!]]),
  ...tagged("barrier", "wall", "fence", "yes").map((e): [CityFence["k"], ScenePoint[]] => [e.tags!.barrier === "wall" ? "blocks" : "bars", toScene(e.geometry!)]),
].filter(([, line]) => !line.some(isHome)).flatMap(([k, line]) => withGates(line, isRing(line)).map((piece): CityFence => ({ k, p: flat(piece) })));
for (const { kind, color, wall, line } of quarter.fences) {
  for (const piece of withGates(line, isRing(line), true)) fences.push({ k: kind, c: color, ...(wall === undefined ? {} : { w: wall }), p: flat(piece) });
}

interface Draft {
  roads: CityLine[]; paths: CityLine[]; buildings: CityBuilding[]; lots: number[]; poles: number[]; trees: number[]; water: number[][];
  streams: CityLine[]; rails: number[][]; pitches: number[][]; playgrounds: number[]; fences: CityFence[];
  garages?: GarageRow[]; sheds?: Shed[]; pipes?: PipePath[]; footings?: StoneBlock[]; yardItems?: YardItem[]; trashStations?: TrashStation[]; trashCorners?: TrashCorner[];
}
const regions = new Map<string, Draft>();
function regionAt(col: number, row: number): Draft {
  const key = `${col},${row}`;
  let region = regions.get(key);
  if (!region) {
    region = { roads: [], paths: [], buildings: [], lots: [], poles: [], trees: [], water: [], streams: [], rails: [], pitches: [], playgrounds: [], fences: [] };
    regions.set(key, region);
  }
  return region;
}
const cell = (value: number): number => Math.floor(value / REGION_SIZE);
const inCity = (col: number, row: number): boolean => col >= cell(minX) && col <= cell(maxX) && row >= cell(minZ) && row <= cell(maxZ);
function touch(coords: readonly number[], margin: number, act: (region: Draft) => void): void {
  const found = new Set<string>();
  for (let i = 0; i < coords.length; i += 2) {
    const [x, z] = [coords[i]!, coords[i + 1]!];
    const [nextX, nextZ] = [coords[i + 2] ?? x, coords[i + 3] ?? z];
    for (let col = cell(Math.min(x, nextX) - margin); col <= cell(Math.max(x, nextX) + margin); col++) {
      for (let row = cell(Math.min(z, nextZ) - margin); row <= cell(Math.max(z, nextZ) + margin); row++) {
        if (inCity(col, row)) found.add(`${col},${row}`);
      }
    }
  }
  for (const key of found) act(regionAt(...(key.split(",").map(Number) as [number, number])));
}
for (const road of roadPieces) touch(road.p, REGION_MARGIN, (r) => r.roads.push(road));
for (const path of paths) touch(path.p, REGION_MARGIN, (r) => r.paths.push(path));
for (const { data } of buildings) touch(data.o, REGION_MARGIN, (r) => r.buildings.push(data));
for (const { at, data } of lots) if (inCity(cell(at.x), cell(at.z))) regionAt(cell(at.x), cell(at.z)).lots.push(...data);
for (const { at, next } of poles) {
  if (!inCity(cell(at.x), cell(at.z))) continue;
  regionAt(cell(at.x), cell(at.z)).poles.push(at.x, at.z, at.angle, ...(next ? [next.x, next.z, next.angle] : [0, 0, 0]));
}
for (const { at, kind, scale } of trees) {
  const [col, row] = [cell(at.x), cell(at.z)];
  if (inCity(col, row)) regionAt(col, row).trees.push(Math.round((at.x - col * REGION_SIZE) * 10), Math.round((at.z - row * REGION_SIZE) * 10), kind * 1000 + Math.round(scale * 100));
}
for (const ring of water) touch(flat(ring), 5, (r) => r.water.push(flat(ring)));
for (const stream of streams) touch(stream.p, 10, (r) => r.streams.push(stream));
for (const rail of rails) touch(flat(rail), 10, (r) => r.rails.push(flat(rail)));
for (const ring of [...pitches, ...parkings]) touch(flat(ring), 5, (r) => r.pitches.push(flat(ring)));
for (const at of playgrounds) if (inCity(cell(at.x), cell(at.z))) regionAt(cell(at.x), cell(at.z)).playgrounds.push(decimal(at.x), decimal(at.z));
for (const fence of fences) touch(fence.p, 5, (r) => r.fences.push(fence));
const ends = (...line: readonly ScenePoint[]): number[] => line.flatMap(({ x, z }) => [x, z]);
for (const row of quarter.garages) touch([...row.from, ...row.to], REGION_MARGIN, (r) => (r.garages ??= []).push(row));
for (const shed of quarter.sheds) touch(ends(shed.at), REGION_MARGIN, (r) => (r.sheds ??= []).push(shed));
for (const footing of quarter.footings) touch(ends(footing.from, footing.to), REGION_MARGIN, (r) => (r.footings ??= []).push(footing));
for (const item of quarter.yardItems) touch(ends(item.at), REGION_MARGIN, (r) => (r.yardItems ??= []).push(item));
for (const station of quarter.trashStations) touch(ends(station.left, station.right), REGION_MARGIN, (r) => (r.trashStations ??= []).push(station));
for (const corner of quarter.trashCorners) touch(ends(corner.from, corner.to), REGION_MARGIN, (r) => (r.trashCorners ??= []).push(corner));
for (const ring of quarter.paved) touch(flat(ring), 5, (r) => r.pitches.push(flat(ring)));
const quarterSite = new SiteIndex(
  roadPieces.map(toRoad).filter(({ points }) => points.some(isInQuarter)),
  paths.map(toRoad).filter(({ points }) => points.some(isInQuarter)),
  buildings.filter(({ center }) => isInQuarter(center)).map(({ data }) => toBuilding(data)),
);
for (const pipe of planPipes(quarter.pipes, quarterSite)) touch(ends(...pipe.stops), REGION_MARGIN, (r) => (r.pipes ??= []).push(pipe));

const isPartial = process.argv.includes("quarters");
const quarterKeys = new Set<string>();
for (const { x, z } of quarter.area) quarterKeys.add(`${cell(x)},${cell(z)}`);
if (!isPartial) await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
let bytes = 0;
let widest = 0;
for (const [key, region] of regions) {
  if (isPartial && !quarterKeys.has(key)) continue;
  const json = JSON.stringify(region);
  bytes += json.length;
  widest = Math.max(widest, json.length);
  await writeFile(new URL(`${key.replace(",", "_")}.json`, OUT), json);
}
if (!isPartial) {
  await writeFile(new URL("ground.json", OUT), JSON.stringify(ground));
  await writeFile(new URL("index.json", OUT), JSON.stringify({ regions: [...regions.keys()] }));
}
const count = (facade: Facade): number => buildings.filter((b) => b.facade === facade).length;
console.log(`Дороги ${roads.length}, дорожки ${paths.length}, рельсы ${rails.length}, ручьи и каналы ${streams.length}, вода ${water.length}`);
console.log(`Здания ${buildings.length}: ${FACADES.map((f) => `${f} ${count(f)}`).join(", ")}`);
console.log(`Частные дома ${lots.length}, деревья ${trees.length} (${TREE_ORDER.map((n, k) => `${n} ${trees.filter((t) => t.kind === k).length}`).join(", ")}), площадки ${playgrounds.length}, заборы ${fences.length}, столбы ${poles.length}, дорожки к подъездам ${laneCount}`);
console.log(`Кусков ${regions.size}, всего ${(bytes / 1e6).toFixed(1)} МБ, самый большой ${(widest / 1024).toFixed(0)} КБ, сдвиг высоты ${shift.toFixed(1)} м`);
