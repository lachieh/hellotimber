import "@tanstack/react-start/server-only";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseStatus, type Status } from "./status";

export interface StatusStore {
  read(): Promise<Status | null>;
  write(status: Status): Promise<void>;
}

type Update = (current: Status | null) => Status | undefined;
export interface WritableStatusStore extends StatusStore {
  update(update: Update): Promise<void>;
}

export function fileStatusStore(path: string): WritableStatusStore {
  let pending = Promise.resolve();

  const read = async () => {
    try {
      return parseStatus(JSON.parse(await readFile(path, "utf8")));
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    }
  };
  const write = async (status: Status) => {
    await mkdir(dirname(path), { recursive: true });
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temp, JSON.stringify(status), { mode: 0o600, flag: "wx" });
      await rename(temp, path);
    } finally {
      await rm(temp, { force: true });
    }
  };

  return {
    read,
    write,
    update(change) {
      const result = pending.then(async () => {
        const next = change(await read());
        if (next) await write(next);
      });
      pending = result.catch(() => {});
      return result;
    },
  };
}

const BLOB_PATH = "live-stats/status.json";

export function blobStatusStore(token: string): WritableStatusStore {
  const options = { token, access: "private" } as const;
  const readVersion = async () => {
    const result = await get(BLOB_PATH, { ...options, useCache: false });
    if (!result) return null;
    if (result.statusCode !== 200) throw new Error("Could not read status blob");
    return {
      status: parseStatus(await new Response(result.stream).json()),
      etag: result.blob.etag,
    };
  };
  const writeVersion = async (status: Status, etag?: string) => {
    await put(BLOB_PATH, JSON.stringify(status), {
      ...options,
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: etag !== undefined,
      ifMatch: etag,
    });
  };
  const update = async (change: Update) => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const current = await readVersion();
      const next = change(current?.status ?? null);
      if (!next) return;
      try {
        await writeVersion(next, current?.etag);
        return;
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError) continue;
        // A concurrent first write may create the blob before our create-only put.
        if (!current && (await readVersion())) continue;
        throw error;
      }
    }
    throw new Error("Concurrent status writes did not settle");
  };
  return {
    read: async () => (await readVersion())?.status ?? null,
    write: (status) => update(() => status),
    update,
  };
}

const fileStore = fileStatusStore(resolve(process.env.STATUS_FILE || ".data/status.json"));

export function statusStore(): WritableStatusStore {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return token ? blobStatusStore(token) : fileStore;
}
