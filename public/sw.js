const STORE = "angren-files";
const ACTIVE_LIST = "/active-files.json";

let activeList = null;

async function readActiveList() {
  const store = await caches.open(STORE);
  const saved = await store.match(ACTIVE_LIST);
  return saved ? saved.json() : null;
}

async function isVersion(data, hash) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("").startsWith(hash);
}

async function fetchAndSave(event, store, key, hash) {
  const response = await fetch(key, { cache: "no-store" });
  if (!response.ok) return null;
  const data = await response.arrayBuffer();
  const type = response.headers.get("Content-Type");
  const fresh = new Response(data, { headers: { "Content-Length": String(data.byteLength), ...(type ? { "Content-Type": type } : {}) } });
  if (await isVersion(data, hash)) event.waitUntil(store.put(key, fresh.clone()));
  return fresh;
}

async function answer(event, path) {
  try {
    activeList ??= readActiveList();
    const entry = (await activeList)?.files[path];
    if (entry) {
      const store = await caches.open(STORE);
      const key = `${path}?v=${entry[0]}`;
      const found = (await store.match(key)) ?? (await fetchAndSave(event, store, key, entry[0]));
      if (found) return found;
    }
  } catch (error) {
    activeList = null;
    console.warn("Сохранённый файл не прочитался, беру с сервера", path, error);
  }
  return fetch(event.request);
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("message", (event) => {
  if (event.data !== "files-changed") return;
  activeList = null;
  event.ports[0]?.postMessage("ok");
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname, search } = new URL(request.url);
  const isPage = request.mode === "navigate" && (pathname === "/" || pathname === "/index.html");
  if (request.method !== "GET" || origin !== self.location.origin || (search !== "" && !isPage)) return;
  event.respondWith(answer(event, isPage ? "/" : pathname));
});
