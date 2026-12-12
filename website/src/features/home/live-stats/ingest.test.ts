import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import { statusIngest } from "./ingest.server";
import { fileStatusStore } from "./store.server";

const KEY = "test-only";
const place = { city: "Atlanta", region: "GA", country: "US" };
let dir: string;
let path: string;
let time: number;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "hellotimber-status-"));
  path = join(dir, "status.json");
  time = Date.parse("2026-12-12T01:30:00Z");
});
afterEach(async () => rm(dir, { recursive: true, force: true }));

function setup(key: string | undefined = KEY) {
  const store = fileStatusStore(path);
  const handler = statusIngest({ key, store, now: () => time });
  const send = (body: unknown, authorization = `Bearer ${KEY}`) =>
    handler({
      request: new Request("http://localhost/api/status", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: authorization },
        body: JSON.stringify(body),
      }),
    });
  return { store, send };
}

it("returns 503 when disabled and 401 for incorrect authorization", async () => {
  expect((await setup("").send({})).status).toBe(503);
  const { send, store } = setup();
  expect((await send({}, "Bearer wrong")).status).toBe(401);
  expect((await send({}, KEY)).status).toBe(401);
  expect(await store.read()).toBeNull();
});

it.each([
  null,
  { unexpected: true },
  { battery: { level: 105, charging: false } },
  { battery: { level: 20, charging: "false" } },
  { battery: { level: 20 } },
  { place: { ...place, latitude: 33.749 } },
  { place: { ...place, city: "33.749,-84.388" } },
  { sentAt: "2026-02-30T10:00:00Z" },
  { sentAt: "yesterday" },
])("rejects invalid input %j", async (payload) => {
  const { send, store } = setup();
  expect((await send(payload)).status).toBe(400);
  expect((await store.read())?.place).toBeUndefined();
  expect((await store.read())?.battery).toBeUndefined();
});

it("merges partial pushes and keeps timestamps for untouched fields", async () => {
  const { send } = setup();
  const sentAt = "2026-12-12T01:29:00Z";
  expect((await send({ place, sentAt })).status).toBe(204);
  const initial = new Date(time).toISOString();
  time += 1000;
  const battery = { level: 82, charging: false };
  expect((await send({ battery })).status).toBe(204);
  const updated = new Date(time).toISOString();
  expect(await fileStatusStore(path).read()).toMatchObject({
    place: { value: place, updatedAt: initial },
    battery: { value: battery, updatedAt: updated },
    sentAt,
    receivedAt: updated,
  });
  expect(await readdir(dir)).toEqual(["status.json"]);
});

it("serializes concurrent partial writes and enforces a rolling limit across handler instances", async () => {
  const { send } = setup();
  const statuses = await Promise.all([
    send({ place }),
    send({ battery: { level: 82, charging: false } }),
    ...Array.from({ length: 58 }, () => send({})),
  ]);
  expect(statuses.every(({ status }) => status === 204)).toBe(true);
  const next = setup();
  expect(await next.store.read()).toMatchObject({
    place: { value: place },
    battery: { value: { level: 82 } },
  });
  const limited = await next.send({});
  expect(limited.status).toBe(429);
  expect(limited.headers.get("Retry-After")).toBe("3600");
  time += 3_600_000;
  expect((await next.send({})).status).toBe(204);
});
