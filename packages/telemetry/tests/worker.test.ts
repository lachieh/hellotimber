import { afterEach, expect, it, vi } from "vite-plus/test";
import { observeRequest } from "../src/worker";

const send = vi.fn<(url: string, options: { body: string }) => Promise<Response>>();
afterEach(() => {
  vi.unstubAllGlobals();
  send.mockReset();
});
const request = new Request(
  "https://inbox.example/api/admin/threads/" + "a".repeat(64) + "/messages?thread=private",
  {
    method: "POST",
    headers: { authorization: "Bearer private" },
    body: "private",
  },
);
const tasks: Promise<unknown>[] = [];
const ctx = {
  waitUntil(task: Promise<unknown>) {
    tasks.push(task);
  },
};
async function drain() {
  await Promise.all(tasks.splice(0));
  return send.mock.calls.map(([url, options]) => ({
    url,
    data: JSON.parse(options.body),
  }));
}

it("correlates safe route metrics and OTLP logs without reading the body or replacing the response", async () => {
  vi.stubGlobal("fetch", send.mockResolvedValue(new Response()));
  const response = new Response("private");
  expect(
    await observeRequest("inbox-api", "phc_test", request, () => Promise.resolve(response), ctx),
  ).toBe(response);
  expect(request.bodyUsed).toBe(false);
  const sent = await drain();
  const event = sent.find((r) => r.url.endsWith("/batch/"))?.data.batch[0];
  expect(event.properties).toMatchObject({
    service: "inbox-api",
    operation: "POST /api/admin/threads/:id/messages",
    status: 200,
    duration_ms: expect.any(Number),
  });
  expect(sent.find((r) => r.url.endsWith("/batch/"))?.data.batch[1].event).toBe(
    "owner reply accepted",
  );
  const logs = sent.find((r) => r.url.includes("/i/v1/logs"))?.data.resourceLogs;
  expect(JSON.stringify(logs)).toContain(event.properties.request_id);
  expect(JSON.stringify(sent)).not.toMatch(/private|aaaaaaaa/);
});
it("preserves failures and reports a sanitized exception even when ingestion fails", async () => {
  vi.stubGlobal("fetch", send.mockRejectedValue(new Error("offline")));
  const error = new TypeError("private");
  await expect(
    observeRequest(
      "api",
      "phc_test",
      new Request("https://example/private"),
      async () => {
        throw error;
      },
      ctx,
    ),
  ).rejects.toBe(error);
  const sent = await drain();
  expect(JSON.stringify(sent)).toContain("$exception_list");
  expect(JSON.stringify(sent)).toContain("TypeError");
  expect(JSON.stringify(sent)).not.toContain("private");
});
it("reports returned server failures, leaves 4xx alone and skips unconfigured requests and healthy probes", async () => {
  vi.stubGlobal("fetch", send.mockResolvedValue(new Response()));
  for (const status of [401, 503]) {
    await observeRequest(
      "api",
      "phc_test",
      request,
      async () => new Response(null, { status }),
      ctx,
    );
    const sent = await drain();
    expect(JSON.stringify(sent).includes("$exception_list")).toBe(status === 503);
  }
  send.mockClear();
  for (const [key, path] of [
    ["", "/api/stats"],
    ["phc_test", "/healthz"],
  ]) {
    await observeRequest(
      "api",
      key,
      new Request("https://example" + path),
      async () => new Response(),
      ctx,
    );
  }
  expect(await drain()).toEqual([]);
});

it("links Worker events and logs to replay using only valid anonymous IDs", async () => {
  vi.stubGlobal("fetch", send.mockResolvedValue(new Response()));
  const id = crypto.randomUUID();
  const session = crypto.randomUUID();
  const headers = {
    "x-posthog-distinct-id": id,
    "x-posthog-session-id": session,
    "x-posthog-window-id": "private",
  };
  const upgrade = { status: 101, webSocket: {} };
  expect(
    await observeRequest(
      "inbox-api",
      "phc_test",
      new Request("https://inbox.example/api/admin/events", { headers }),
      async () => upgrade,
      ctx,
    ),
  ).toBe(upgrade);
  const sent = await drain();
  const event = sent.find((r) => r.url.endsWith("/batch/"))?.data.batch[0];
  expect(event.distinct_id).toBe(id);
  expect(event.properties.$session_id).toBe(session);
  expect(JSON.stringify(sent.find((r) => r.url.includes("/i/v1/logs")))).toContain(session);
  expect(JSON.stringify(sent)).not.toContain("private");
});
