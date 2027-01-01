import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { Plugin } from "vite";
import { type FileEntry, type GameFiles, LIST_PATH, WORKER_PATH } from "../src/offline/gameFiles";

const SERVICE_FILES = new Set([LIST_PATH, WORKER_PATH, "/wrangler.json", "/.assetsignore", "/_headers", "/_redirects"]);
const HASH_LENGTH = 16;

const shortHash = (data: string | Buffer): string => createHash("sha256").update(data).digest("hex").slice(0, HASH_LENGTH);

async function listFiles(dir: string): Promise<GameFiles> {
  const found = await readdir(dir, { recursive: true, withFileTypes: true });
  const paths = found
    .filter((entry) => entry.isFile())
    .map((entry) => `/${relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/")}`)
    .filter((path) => !SERVICE_FILES.has(path))
    .sort();
  const files: Record<string, FileEntry> = {};
  for (const path of paths) {
    const data = await readFile(join(dir, path));
    files[path === "/index.html" ? "/" : path] = [shortHash(data), data.length];
  }
  return { version: shortHash(JSON.stringify(files)), files };
}

export function gameFiles(): Plugin {
  return {
    name: "game-files",
    apply: "build",
    writeBundle: {
      order: "post",
      sequential: true,
      async handler({ dir }) {
        if (!dir) throw new Error("Папка сборки не задана, список файлов игры не создан");
        const list = await listFiles(dir);
        if (!list.files["/"]) throw new Error(`В папке ${dir} нет index.html, список файлов игры не создан`);
        await writeFile(join(dir, LIST_PATH), JSON.stringify(list));
      },
    },
  };
}
