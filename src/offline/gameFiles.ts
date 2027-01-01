export type FileEntry = readonly [hash: string, size: number];

export interface GameFiles {
  readonly version: string;
  readonly files: Readonly<Record<string, FileEntry>>;
}

export const LIST_PATH = "/files.json";
export const WORKER_PATH = "/sw.js";
