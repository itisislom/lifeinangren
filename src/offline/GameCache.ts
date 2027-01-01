import { type FileEntry, type GameFiles, LIST_PATH, WORKER_PATH } from "./gameFiles";

const STORE = "angren-files";
const ACTIVE_LIST = "/active-files.json";
const LIST_TIMEOUT = 5000;
const WORKER_TIMEOUT = 3000;
const CHECK_EVERY = 10 * 60 * 1000;
const START_STREAMS = 8;
const QUIET_STREAMS = 2;
const ATTEMPTS = 3;
const RETRY_DELAY = 800;

export type Progress = (loaded: number, total: number) => void;
type Wanted = readonly [path: string, entry: FileEntry];

const keyOf = (path: string, [hash]: FileEntry): string => `${path}?v=${hash}`;
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchLatestList(): Promise<GameFiles> {
  const response = await fetch(LIST_PATH, { cache: "no-cache", signal: AbortSignal.timeout(LIST_TIMEOUT) });
  if (!response.ok) throw new Error(`Список файлов игры не загрузился (HTTP ${response.status})`);
  return (await response.json()) as GameFiles;
}

async function hashOf(data: ArrayBuffer, length: number): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, length);
}

async function saveFile(store: Cache, [path, entry]: Wanted): Promise<void> {
  const key = keyOf(path, entry);
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(key, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.arrayBuffer();
      if ((await hashOf(data, entry[0].length)) !== entry[0]) throw new Error("файл не той версии");
      const type = response.headers.get("Content-Type");
      await store.put(key, new Response(data, { headers: { "Content-Length": String(data.byteLength), ...(type ? { "Content-Type": type } : {}) } }));
      return;
    } catch (error) {
      if (attempt === ATTEMPTS) throw new Error(`Файл ${path} не сохранился`, { cause: error });
      await pause(RETRY_DELAY * attempt);
    }
  }
}

async function findMissing(store: Cache, { files }: GameFiles): Promise<Wanted[]> {
  const saved = new Set((await store.keys()).map(({ url }) => url));
  return Object.entries(files).filter(([path, entry]) => !saved.has(new URL(keyOf(path, entry), location.origin).href));
}

async function download(store: Cache, wanted: readonly Wanted[], streams: number, onProgress?: Progress): Promise<void> {
  const total = wanted.reduce((sum, [, [, size]]) => sum + size, 0);
  const queue = [...wanted];
  let loaded = 0;
  onProgress?.(0, total);
  await Promise.all(
    Array.from({ length: streams }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          await saveFile(store, next);
        } catch (error) {
          queue.length = 0;
          throw error;
        }
        loaded += next[1][1];
        onProgress?.(loaded, total);
      }
    }),
  );
}

async function findChanged(store: Cache, current: GameFiles, missing: readonly Wanted[]): Promise<Wanted[]> {
  const savedPaths = new Set((await store.keys()).map(({ url }) => new URL(url).pathname));
  return missing.filter(([path]) => savedPaths.has(path) || !current.files[path]);
}

async function removeOld(store: Cache, { files }: GameFiles): Promise<void> {
  const needed = new Set([ACTIVE_LIST, ...Object.entries(files).map(([path, entry]) => keyOf(path, entry))].map((key) => new URL(key, location.origin).href));
  await Promise.all((await store.keys()).filter(({ url }) => !needed.has(url)).map((request) => store.delete(request)));
}

async function waitForControl(): Promise<void> {
  if (navigator.serviceWorker.controller) return;
  const taken = new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
  await Promise.race([taken, pause(WORKER_TIMEOUT)]);
}

async function switchTo(store: Cache, list: GameFiles): Promise<void> {
  await store.put(ACTIVE_LIST, Response.json(list));
  await waitForControl();
  const { controller } = navigator.serviceWorker;
  if (!controller) return;
  const channel = new MessageChannel();
  const heard = new Promise<void>((resolve) => (channel.port1.onmessage = () => resolve()));
  controller.postMessage("files-changed", [channel.port2]);
  await Promise.race([heard, pause(WORKER_TIMEOUT)]);
}

function isPageStale(current: GameFiles | null, latest: GameFiles): boolean {
  const ownScript = new URL(import.meta.url).pathname;
  return !latest.files[ownScript] || (current !== null && current.files["/"]?.[0] !== latest.files["/"]?.[0]);
}

export class GameCache {
  private constructor(
    private readonly store: Cache,
    private list: GameFiles,
  ) {}

  static async prepare(onProgress: Progress): Promise<GameCache | null> {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator) || !("caches" in window)) return null;
    try {
      await navigator.serviceWorker.register(WORKER_PATH);
      const store = await caches.open(STORE);
      const current = (await (await store.match(ACTIVE_LIST))?.json()) as GameFiles | undefined ?? null;
      const latest = await fetchLatestList().catch((error: unknown) => {
        if (!current) throw error;
        return null;
      });
      if (!latest) return new GameCache(store, current!);
      if (current?.version !== latest.version) {
        const changed = current ? await findChanged(store, current, await findMissing(store, latest)) : [];
        if (changed.length > 0) await download(store, changed, START_STREAMS, onProgress);
        await switchTo(store, latest);
        if (isPageStale(current, latest)) {
          location.reload();
          await new Promise<never>(() => {});
        }
      }
      await removeOld(store, latest);
      return new GameCache(store, latest);
    } catch (error) {
      console.warn("Игра не сохранилась в браузере и пойдёт с сервера", error);
      return null;
    }
  }

  watch(onUpdate: () => void): void {
    let isBusy = false;
    const run = async (task: () => Promise<void>): Promise<void> => {
      if (isBusy) return;
      isBusy = true;
      try {
        await task();
      } catch (error) {
        console.warn("Файлы игры пока не докачались, попробую позже", error);
      } finally {
        isBusy = false;
      }
    };
    const complete = async (list: GameFiles): Promise<void> => download(this.store, await findMissing(this.store, list), QUIET_STREAMS);
    const update = async (): Promise<void> => {
      const latest = await fetchLatestList();
      await complete(latest);
      if (latest.version === this.list.version) return;
      this.list = latest;
      onUpdate();
    };
    void run(() => complete(this.list));
    setInterval(() => {
      if (!document.hidden) void run(update);
    }, CHECK_EVERY);
  }
}
