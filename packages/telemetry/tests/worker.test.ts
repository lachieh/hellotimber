import { afterEach, expect, it, vi } from "vite-plus/test";
import { observeJob, observeRequest } from "../src/worker";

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

async function correlation() {
  const sent = await drain();
  const batch = sent.find((r) => r.url.endsWith("/batch/"))!.data.batch;
  const log = sent.find((r) => r.url.includes("/i/v1/logs?"))!.data.resourceLogs[0].scopeLogs[0]
    .logRecords[0];
  const span = sent.find((r) => r.url.includes("/i/v1/traces?"))?.data.resourceSpans[0]
    .scopeSpans[0].spans[0];
  return { batch, log, span };
}

it("continues the browser trace with one server span shared by the log and exception", async () => {
  vi.stubGlobal("fetch", send.mockResolvedValue(new Response()));
  const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
  const parentSpanId = "00f067aa0ba902b7";
  const distinct = crypto.randomUUID();
  const session = crypto.randomUUID();
  const headers = {
    traceparent: `00-${traceId}-${parentSpanId}-01`,
    "x-posthog-distinct-id": distinct,
    "x-posthog-session-id": session,
  };
  const request = new Request("https://api.heywood.dev/api/stats", { headers });
  await observeRequest(
    "api",
    "phc_test",
    request,
    async () => new Response(null, { status: 503 }),
    ctx,
  );
  const { batch, log, span } = await correlation();
  expect(log).toMatchObject({ traceId, spanId: expect.stringMatching(/^[a-f0-9]{16}$/), flags: 1 });
  expect(log.spanId).not.toBe(parentSpanId);
  expect(span).toMatchObject({
    name: "GET /api/stats",
    kind: 2,
    traceId,
    parentSpanId,
    spanId: log.spanId,
    status: { code: 2 },
  });
  for (const record of [span, log]) {
    expect(record.attributes).toContainEqual({ key: "sessionId", value: { stringValue: session } });
    expect(record.attributes).toContainEqual({
      key: "posthogDistinctId",
      value: { stringValue: distinct },
    });
  }
  expect(batch.map((item: { event: string }) => item.event)).toEqual([
    "http request",
    "$exception",
  ]);
  for (const item of batch) {
    expect(item.distinct_id).toBe(distinct);
    expect(item.properties).toMatchObject({
      $trace_id: traceId,
      $span_id: log.spanId,
      $session_id: session,
    });
  }
});

it.each([
  ["x-posthog-session-id", "sessionId", "x-posthog-distinct-id"],
  ["x-posthog-distinct-id", "posthogDistinctId", "x-posthog-session-id"],
])(
  "keeps a valid %s independently and rejects invalid trace context",
  async (header, key, invalid) => {
    vi.stubGlobal("fetch", send.mockResolvedValue(new Response()));
    const id = crypto.randomUUID();
    const headers = {
      [header]: id,
      [invalid]: "private",
      traceparent: "00-00000000000000000000000000000000-00f067aa0ba902b7-01",
    };
    const request = new Request("https://api.heywood.dev/api/stats", { headers });
    await observeRequest("api", "phc_test", request, async () => new Response(), ctx);
    const { log, span, batch } = await correlation();
    expect(log.attributes).toContainEqual({ key, value: { stringValue: id } });
    expect(log.traceId).toMatch(/^(?!0{32})[a-f0-9]{32}$/);
    expect(span.traceId).toBe(log.traceId);
    expect(span.parentSpanId).toBeUndefined();
    expect(JSON.stringify({ log, span, batch })).not.toContain("private");
  },
);

it("starts an independent trace for a background refresh without inventing a user", async () => {
  vi.stubGlobal("fetch", send.mockResolvedValue(new Response()));
  await observeJob("api", "phc_test", "contributions refresh", async () => {}, ctx);
  const { log, span } = await correlation();
  expect(log.traceId).toMatch(/^[a-f0-9]{32}$/);
  expect(span).toMatchObject({ traceId: log.traceId, spanId: log.spanId, kind: 1 });
  expect(JSON.stringify(log)).not.toMatch(/sessionId|posthogDistinctId/);
});

it("keeps unsampled trace context on logs without exporting a span", async () => {
  vi.stubGlobal("fetch", send.mockResolvedValue(new Response()));
  const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
  const headers = { traceparent: `00-${traceId}-00f067aa0ba902b7-00` };
  const request = new Request("https://api.heywood.dev/api/status", { headers });
  await observeRequest("api", "phc_test", request, async () => new Response(), ctx);
  const { log, span } = await correlation();
  expect(log).toMatchObject({ traceId, flags: 0 });
  expect(span).toBeUndefined();
});
