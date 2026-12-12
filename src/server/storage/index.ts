import "server-only";
import path from "node:path";
import { env } from "../env";
import { LocalFileStorage } from "./local";

// Where file bytes live (ADR-033). Only services call this; pages and routes
// go through a service that has already checked the file belongs to the user.
export interface FileStorage {
  put(key: string, bytes: Buffer): Promise<void>;
  /** The bytes, or null when nothing is stored under this key. */
  get(key: string): Promise<Buffer | null>;
  /** Removes the bytes. Does nothing when the key is already gone. */
  delete(key: string): Promise<void>;
}

let cached: FileStorage | undefined;

export function fileStorage(): FileStorage {
  if (!cached) {
    const e = env();
    // Only the local driver exists so far; an S3-compatible one comes with hosting (roadmap 6.7).
    cached = new LocalFileStorage(e.FILE_STORAGE_DIR ?? path.join(process.cwd(), ".data", "files"));
  }
  return cached;
}
