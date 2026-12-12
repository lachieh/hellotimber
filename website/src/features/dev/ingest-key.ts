import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * The dev server's status ingest key: read from `path`, or made and saved there on first use, so
 * a local Home Assistant or curl keeps working across restarts and reboots.
 */
export function devIngestKey(path: string): string {
  try {
    const saved = readFileSync(path, "utf8").trim();
    if (saved) return saved;
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
  const key = randomBytes(24).toString("base64url");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${key}\n`, { mode: 0o600 });
  return key;
}
