import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const CACHE_DIR = new URL("./.cache/", import.meta.url);

export async function cachedText(
  prefix: string,
  key: string,
  load: () => Promise<string>,
): Promise<string> {
  const hash = createHash("sha1").update(key).digest("hex").slice(0, 12);
  const file = new URL(`${prefix}-${hash}.json`, CACHE_DIR);
  try {
    const text = await readFile(file, "utf8");
    console.log(`Кеш: scripts/.cache/${prefix}-${hash}.json`);
    return text;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const text = await load();
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, text);
  return text;
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<string> {
  const attempts = 4;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      const body = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${body.slice(0, 200)}`);
      return body;
    } catch (error) {
      if (attempt === attempts) throw error;
      const delay = 3000 * attempt;
      console.warn(`Попытка ${attempt} не удалась (${String(error)}), повтор через ${delay} мс`);
      await sleep(delay);
    }
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
