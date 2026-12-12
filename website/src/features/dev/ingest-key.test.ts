import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vite-plus/test";
import { devIngestKey } from "./ingest-key";

it("makes a private key once and returns the same key after a restart", () => {
  const path = join(mkdtempSync(join(tmpdir(), "ingest-key-")), ".data", "dev-ingest-key");
  const key = devIngestKey(path);
  expect(key).toMatch(/^[\w-]{32}$/);
  expect(readFileSync(path, "utf8").trim()).toBe(key);
  expect(statSync(path).mode & 0o777).toBe(0o600);
  expect(devIngestKey(path)).toBe(key);
});
