import * as THREE from "three";
import { castsShadow } from "../map/ChunkedBatches";
import { CollisionWorld } from "../map/CollisionWorld";
import { type CoverFn, createCover } from "../map/driveSurface";
import { loadJson } from "../map/loadJson";
import { CHUNK_SIZE } from "../map/mapConfig";
import { SiteIndex } from "../map/SiteIndex";
import type { TreeField } from "../map/trees/TreeField";
import { CITY_DATA, REGION_SIZE } from "./cityConfig";
import type { CityGround } from "./CityGround";
import type { CityLayer, JobResult, RegionData, StartMessage, TileData } from "./cityMessages";
import { FarRegion } from "./FarRegion";
import { sizeOf, unpackGeometry } from "./geometryData";
import { awayFrom, boundsOfCell, cellKey } from "./tileKeys";
import { UploadQueue, type UploadTicket } from "./UploadQueue";

const TILE_LOAD = 380;
const TILE_DROP = 520;
const REGION_LOAD = 2150;
const REGION_DROP = 2700;
const REGION_WEIGHT = 0.3;
const REGION_DELAY = 40;
const LOOK_AHEAD = 1.5;
const JOBS_AT_ONCE = 2;
const NEAR_SHADOW = 130;
const LONGEST_STEP = 0.25;

export interface Tile {
  readonly solids: CollisionWorld;
  readonly coverAt: CoverFn;
  readonly shapes: SiteIndex;
}

interface LoadedTile extends Tile {
  readonly meshes: readonly THREE.Mesh[];
  readonly ticket: UploadTicket;
  isReady: boolean;
}

interface LoadedRegion {
  readonly far: FarRegion;
  readonly ticket: UploadTicket;
  isReady: boolean;
}

interface Point {
  readonly x: number;
  readonly z: number;
}

export class CityStreamer {
  private readonly tiles = new Map<string, LoadedTile>();
  private readonly regions = new Map<string, LoadedRegion>();
  private readonly pending = new Set<string>();
  private readonly failed = new Set<string>();
  private readonly uploads: UploadQueue;
  private readonly velocity = { x: 0, z: 0 };
  private last: (Point & { readonly time: number }) | null = null;
  private viewer: Point = { x: 0, z: 0 };
  version = 0;

  private constructor(
    scene: THREE.Object3D,
    private readonly known: ReadonlySet<string>,
    private readonly worker: Worker,
    private readonly materials: Readonly<Record<CityLayer, THREE.Material>>,
    private readonly trees: TreeField,
    private readonly onNearChange: () => void,
  ) {
    this.uploads = new UploadQueue(scene);
    worker.onmessage = ({ data }: MessageEvent<JobResult>) => this.accept(data);
    worker.onerror = ({ message }) => console.error(`Строитель города остановился: ${message}`);
  }

  static async create(
    scene: THREE.Object3D,
    ground: CityGround,
    materials: Readonly<Record<CityLayer, THREE.Material>>,
    trees: TreeField,
    onNearChange: () => void,
  ): Promise<CityStreamer> {
    const { regions } = (await loadJson(`${CITY_DATA}index.json`)) as { regions: readonly string[] };
    const worker = new Worker(new URL("./cityWorker.ts", import.meta.url), { type: "module" });
    const start: StartMessage = {
      kind: "start",
      base: import.meta.env.BASE_URL,
      home: ground.home.grid,
      city: ground.city.grid,
    };
    worker.postMessage(start);
    return new CityStreamer(scene, new Set(regions), worker, materials, trees, onNearChange);
  }

  get isSettled(): boolean {
    return this.pending.size === 0 && this.uploads.isEmpty;
  }

  tileAt(x: number, z: number): Tile | undefined {
    return this.tiles.get(cellKey(x, z, CHUNK_SIZE));
  }

  isEmptyAt(x: number, z: number): boolean {
    return !this.known.has(cellKey(x, z, REGION_SIZE)) || this.failed.has(`t${cellKey(x, z, CHUNK_SIZE)}`);
  }

  isWaitingFar({ x, z }: Point, reach: number): boolean {
    return [...this.known].some((key) => awayFrom(boundsOfCell(key, REGION_SIZE), x, z) < reach && !this.regions.get(key)?.isReady && !this.failed.has(`r${key}`));
  }

  update(viewer: Point, now: number): void {
    this.measurePace(viewer, now);
    this.viewer = { x: viewer.x, z: viewer.z };
    this.dropFar();
    while (this.pending.size < JOBS_AT_ONCE) {
      const job = this.nextJob();
      if (!job) break;
      this.pending.add(job.key);
      this.worker.postMessage({ kind: job.kind, key: job.key.slice(1) });
    }
    this.uploads.step();
  }

  withFarOnly(draw: () => void): void {
    const shown = [...this.tiles.values()].filter(({ isReady }) => isReady);
    for (const { meshes } of shown) for (const mesh of meshes) mesh.visible = false;
    for (const { far } of this.regions.values()) far.showWhole(true);
    draw();
    for (const { meshes } of shown) for (const mesh of meshes) mesh.visible = true;
    for (const { far } of this.regions.values()) far.showWhole(false);
  }

  private measurePace({ x, z }: Point, now: number): void {
    const { last, velocity } = this;
    const dt = last ? (now - last.time) / 1000 : 0;
    if (last && dt > 0 && dt < LONGEST_STEP) {
      const share = Math.min(dt * 2, 1);
      velocity.x += ((x - last.x) / dt - velocity.x) * share;
      velocity.z += ((z - last.z) / dt - velocity.z) * share;
    }
    this.last = { x, z, time: now };
  }

  private nextJob(): { readonly kind: "tile" | "region"; readonly key: string } | null {
    const { x, z } = this.viewer;
    const ahead = { x: x + this.velocity.x * LOOK_AHEAD, z: z + this.velocity.z * LOOK_AHEAD };
    let best: { readonly kind: "tile" | "region"; readonly key: string } | null = null;
    let bestCost = Infinity;
    const consider = (kind: "tile" | "region", cell: string, size: number, reach: number): void => {
      const key = `${kind[0]}${cell}`;
      if (this.pending.has(key) || this.failed.has(key) || (kind === "tile" ? this.tiles : this.regions).has(cell)) return;
      const bounds = boundsOfCell(cell, size);
      const away = awayFrom(bounds, x, z);
      if (away > reach) return;
      const cost = (away + awayFrom(bounds, ahead.x, ahead.z)) / 2;
      const weighted = kind === "tile" ? cost : cost * REGION_WEIGHT + REGION_DELAY;
      if (weighted >= bestCost) return;
      best = { kind, key };
      bestCost = weighted;
    };
    this.around(REGION_SIZE, REGION_LOAD, (cell) => {
      if (this.known.has(cell)) consider("region", cell, REGION_SIZE, REGION_LOAD);
    });
    this.around(CHUNK_SIZE, TILE_LOAD, (cell) => {
      const { minX, minZ } = boundsOfCell(cell, CHUNK_SIZE);
      if (this.known.has(cellKey(minX + 1, minZ + 1, REGION_SIZE))) consider("tile", cell, CHUNK_SIZE, TILE_LOAD);
    });
    return best;
  }

  private around(size: number, reach: number, visit: (key: string) => void): void {
    const { x, z } = this.viewer;
    for (let col = Math.floor((x - reach) / size); col <= Math.floor((x + reach) / size); col++) {
      for (let row = Math.floor((z - reach) / size); row <= Math.floor((z + reach) / size); row++) visit(`${col},${row}`);
    }
  }

  private accept(result: JobResult): void {
    if (result.kind === "failed") {
      const job = `${result.job[0]}${result.key}`;
      this.pending.delete(job);
      this.failed.add(job);
      console.error(`Кусок города ${result.key} не собрался: ${result.reason}`);
      return;
    }
    this.pending.delete(`${result.kind[0]}${result.key}`);
    if (result.kind === "tile") this.addTile(result.key, result.data);
    else this.addRegion(result.key, result.data);
  }

  private addTile(key: string, { layers, solids, shapes, ...cover }: TileData): void {
    const parts = layers.map(({ name, geometry }) => {
      const mesh = new THREE.Mesh(unpackGeometry(geometry), this.materials[name]);
      mesh.name = `city-${name}:${key}`;
      mesh.castShadow = castsShadow(name);
      mesh.receiveShadow = true;
      return { mesh, bytes: sizeOf(geometry) };
    });
    const site = new SiteIndex([], [], []);
    for (const ring of shapes) site.addShape(ring);
    const tile: LoadedTile = {
      solids: CollisionWorld.restore(solids),
      coverAt: createCover(cover),
      shapes: site,
      meshes: parts.map(({ mesh }) => mesh),
      isReady: false,
      ticket: this.uploads.add(parts, () => {
        tile.isReady = true;
        this.regionOf(key)?.far.setHidden(key, true);
        if (awayFrom(boundsOfCell(key, CHUNK_SIZE), this.viewer.x, this.viewer.z) < NEAR_SHADOW) this.onNearChange();
      }),
    };
    this.tiles.set(key, tile);
  }

  private addRegion(key: string, { layers, trees }: RegionData): void {
    const far = new FarRegion(layers, this.materials, key);
    const region: LoadedRegion = {
      far,
      isReady: false,
      ticket: this.uploads.add(far.parts, () => {
        region.isReady = true;
        this.version++;
      }),
    };
    this.regions.set(key, region);
    for (const [tileKey, { isReady }] of this.tiles) if (isReady && this.regionOf(tileKey) === region) far.setHidden(tileKey, true);
    this.trees.addPatch(key, trees);
  }

  private regionOf(tileKey: string): LoadedRegion | undefined {
    const { minX, minZ } = boundsOfCell(tileKey, CHUNK_SIZE);
    return this.regions.get(cellKey(minX + 1, minZ + 1, REGION_SIZE));
  }

  private dropFar(): void {
    const { x, z } = this.viewer;
    for (const [key, { meshes, ticket }] of this.tiles) {
      if (awayFrom(boundsOfCell(key, CHUNK_SIZE), x, z) < TILE_DROP) continue;
      ticket.cancel();
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      this.tiles.delete(key);
      this.regionOf(key)?.far.setHidden(key, false);
    }
    for (const [key, { far, ticket }] of this.regions) {
      if (awayFrom(boundsOfCell(key, REGION_SIZE), x, z) < REGION_DROP) continue;
      ticket.cancel();
      far.dispose();
      this.regions.delete(key);
      this.trees.removePatch(key);
    }
  }
}
