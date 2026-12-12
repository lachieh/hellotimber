import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { mergePush } from "./status";
import { blobStatusStore } from "./store.server";

vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/blob")>()),
  get: vi.fn(),
  put: vi.fn(),
}));

const path = "live-stats/status.json";
const at = "2026-12-12T01:30:00Z";
const rate = { key: "test", requests: [] };
const place = { city: "Atlanta", region: "GA", country: "US" };
const status = mergePush(null, { place }, at, rate);

function version(value: typeof status, etag: string): NonNullable<Awaited<ReturnType<typeof get>>> {
  const response = new Response(JSON.stringify(value));
  if (!response.body) throw new Error("Missing Blob fixture body");
  return {
    statusCode: 200,
    stream: response.body,
    headers: response.headers,
    blob: {
      pathname: path,
      contentType: "application/json",
      contentDisposition: "inline",
      cacheControl: "private",
      etag,
      size: JSON.stringify(value).length,
      uploadedAt: new Date(at),
      url: "https://example.com/status.json",
      downloadUrl: "https://example.com/status.json?download=1",
    },
  };
}

beforeEach(() => vi.resetAllMocks());

it("reads missing and existing private blobs and creates a fixed pathname", async () => {
  const store = blobStatusStore("test-token");
  vi.mocked(get)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(version(status, "v1"));
  expect(await store.read()).toBeNull();
  await store.write(status);
  expect(put).toHaveBeenCalledWith(
    path,
    JSON.stringify(status),
    expect.objectContaining({
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
    }),
  );
  expect(await store.read()).toEqual(status);
  expect(get).toHaveBeenCalledWith(path, {
    access: "private",
    token: "test-token",
    useCache: false,
  });
});

it("reapplies a merge against a newer version after a concurrent write", async () => {
  const store = blobStatusStore("test-token");
  const battery = { level: 82, charging: false };
  vi.mocked(get)
    .mockResolvedValueOnce(version(status, "v1"))
    .mockResolvedValueOnce(version(mergePush(status, { battery }, at, rate), "v2"));
  vi.mocked(put).mockRejectedValueOnce(new BlobPreconditionFailedError());
  const newPlace = { city: "Chicago", region: "IL", country: "US" };
  await store.update((previous) => mergePush(previous, { place: newPlace }, at, rate));
  expect(put).toHaveBeenLastCalledWith(
    path,
    expect.any(String),
    expect.objectContaining({ ifMatch: "v2" }),
  );
  const payload = vi.mocked(put).mock.calls.at(-1)?.[1];
  if (typeof payload !== "string") throw new Error("Expected a JSON upload");
  expect(JSON.parse(payload)).toMatchObject({
    battery: { value: battery },
    place: { value: newPlace },
  });
});
