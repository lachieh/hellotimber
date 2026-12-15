type Service = "api" | "website-server" | "inbox-api" | "inbox-sw";
type Lifetime = { waitUntil(task: Promise<unknown>): void };
type Incoming = Pick<Request, "url" | "method"> & { headers: { get(name: string): string | null } };
export const allowedHeaders =
  "content-type, traceparent, x-posthog-distinct-id, x-posthog-session-id, x-posthog-window-id";

// These IDs link a request to a replay. They never identify or authenticate an inbox visitor.
function replay(request: Incoming) {
  const distinct = request.headers.get("x-posthog-distinct-id");
  const session = request.headers.get("x-posthog-session-id");
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  return {
    ...(distinct && uuid.test(distinct) && { posthogDistinctId: distinct }),
    ...(session && uuid.test(session) && { sessionId: session }),
  };
}

// Each observation owns its span, including while other requests are awaiting work.
function startSpan(source: Job | Incoming) {
  const job = typeof source === "string";
  const header = job ? null : source.headers.get("traceparent");
  // W3C version 00 reserves all-zero trace and parent IDs.
  const parent = /^00-((?!0{32})[a-f0-9]{32})-((?!0{16})[a-f0-9]{16})-([a-f0-9]{2})$/.exec(
    header ?? "",
  );
  return {
    started: Date.now(),
    kind: job ? 1 : 2, // OTLP INTERNAL or SERVER
    traceId: parent?.[1] ?? crypto.randomUUID().replaceAll("-", ""),
    parentSpanId: parent?.[2],
    spanId: crypto.randomUUID().replaceAll("-", "").slice(0, 16),
    flags: parent ? parseInt(parent[3], 16) & 1 : 1,
  };
}

type Details = {
  posthogDistinctId?: string;
  sessionId?: string;
  service: Service;
  operation: string;
  status: number;
  duration_ms: number;
  request_id: string;
};
type Job =
  | "contributions refresh"
  | "push delivery"
  | "push alarm"
  | "notification displayed"
  | "notification opened";

const actions = new Map([
  ["POST /api/sms", "persona replied"],
  ["POST /api/visitor/messages", "visitor message accepted"],
  ["POST /api/admin/threads/:id/messages", "owner reply accepted"],
  ["POST /api/admin/push", "push subscription saved"],
  ["DELETE /api/admin/push", "push subscription removed"],
]);

const endpoints = new Set([
  "/api/stats",
  "/api/status",
  "/api/sms",
  "/api/contributions",
  "/healthz",
  "/api/visitor/session",
  "/api/visitor/messages",
  "/api/visitor/events",
  "/api/admin/events",
  "/api/admin/threads",
  "/api/admin/push",
  "/api/admin/threads/:id",
  "/api/admin/threads/:id/messages",
]);

function operation(request: Incoming) {
  const path = new URL(request.url).pathname.replace(
    /^\/api\/admin\/threads\/[a-f0-9]{64}(?=\/|$)/,
    "/api/admin/threads/:id",
  );
  const method = ["GET", "POST", "PATCH", "DELETE", "OPTIONS", "HEAD"].includes(request.method)
    ? request.method
    : "OTHER";
  return method + " " + (endpoints.has(path) ? path : "other");
}

function safeErrorType(error: Error) {
  if (error instanceof TypeError) return "TypeError";
  if (error instanceof RangeError) return "RangeError";
  if (error instanceof SyntaxError) return "SyntaxError";
  return "Error";
}

function exception(error: unknown, details: Details) {
  const type = error instanceof Error ? safeErrorType(error) : "HTTPError";
  const frames = [];
  // Keep only JS frame locations. An exception's message may contain a provider response.
  if (error instanceof Error) {
    for (const line of error.stack?.split("\n").slice(1) ?? []) {
      const match = /^\s*at (?:([\w.$]+) \()?([\w./-]+\.m?js):(\d+):(\d+)\)?$/.exec(line);
      if (!match) continue;
      frames.push({
        function: match[1],
        filename: match[2],
        lineno: Number(match[3]),
        colno: Number(match[4]),
        in_app: true,
        platform: "javascript",
      });
    }
  }
  return {
    type,
    value: details.operation + " failed (" + details.status + ")",
    mechanism: { type: "generic", handled: true },
    ...(frames.length && { stacktrace: { type: "raw", frames } }),
  };
}

type Span = ReturnType<typeof startSpan>;

function otlp(details: Details, span: Span) {
  const failed = details.status >= 500;
  const warn = details.status >= 400;
  const resource = {
    attributes: [{ key: "service.name", value: { stringValue: details.service } }],
  };
  const scope = { name: "heywood.dev" };
  const attributes = Object.entries(details).map(([key, value]) => ({
    key,
    value: typeof value === "number" ? { intValue: String(value) } : { stringValue: value },
  }));
  const { started, kind, parentSpanId, ...context } = span;
  const endTimeUnixNano = String(started + details.duration_ms) + "000000";
  const record = {
    ...context,
    timeUnixNano: endTimeUnixNano,
    severityNumber: failed ? 17 : warn ? 13 : 9,
    severityText: failed ? "ERROR" : warn ? "WARN" : "INFO",
    body: { stringValue: details.operation },
    attributes,
  };
  const completedSpan = {
    ...context,
    parentSpanId,
    kind,
    name: details.operation,
    startTimeUnixNano: String(started) + "000000",
    endTimeUnixNano,
    attributes,
    status: { code: failed ? 2 : 0 },
  };
  return {
    resourceLogs: [{ resource, scopeLogs: [{ scope, logRecords: [record] }] }],
    resourceSpans: [{ resource, scopeSpans: [{ scope, spans: [completedSpan] }] }],
  };
}

async function post(path: string, body: unknown) {
  const response = await fetch("https://us.i.posthog.com" + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) console.warn("PostHog rejected telemetry", response.status);
}

async function send(key: string, span: Span, details: Details, event: string, error?: unknown) {
  const { posthogDistinctId, sessionId, ...fields } = details;
  const properties = {
    ...fields,
    $session_id: sessionId,
    $trace_id: span.traceId,
    $span_id: span.spanId,
    $process_person_profile: false,
    $geoip_disable: true,
    $lib: "heywood-worker",
  };
  const distinct_id = posthogDistinctId ?? details.service;
  const batch: { event: string; distinct_id: string; properties: Record<string, unknown> }[] = [
    { event, distinct_id, properties },
  ];
  const action = actions.get(details.operation);
  if (action && details.status >= 200 && details.status < 300)
    batch.push({ event: action, distinct_id, properties });
  if (details.status >= 500) {
    const problem = exception(error, details);
    batch.push({
      event: "$exception",
      distinct_id,
      properties: {
        ...properties,
        $exception_list: [problem],
        $exception_type: problem.type,
        $exception_message: problem.value,
      },
    });
  }
  const { resourceLogs, resourceSpans } = otlp(details, span);
  await Promise.allSettled([
    post("/batch/", { api_key: key, batch }),
    post("/i/v1/logs?token=" + encodeURIComponent(key), { resourceLogs }),
    span.flags && post("/i/v1/traces?token=" + encodeURIComponent(key), { resourceSpans }),
  ]);
}

async function observe<T>(
  service: Service,
  key: string | undefined,
  source: Job | Incoming,
  work: () => Promise<T>,
  status: (result: T) => number,
  ctx?: Lifetime,
): Promise<T> {
  if (!key?.startsWith("phc_")) return work();
  const span = startSpan(source);
  const job = typeof source === "string";
  const name = job ? source : operation(source);
  let code = 500;
  let failure: unknown;
  try {
    const result = await work();
    code = status(result);
    return result;
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    if (name !== "GET /healthz" || code >= 400) {
      const delivery = send(
        key,
        span,
        {
          service,
          ...(!job && replay(source)),
          operation: name,
          status: code,
          duration_ms: Date.now() - span.started,
          request_id: crypto.randomUUID(),
        },
        job ? source : "http request",
        failure,
      ).catch(() => undefined);
      if (ctx) ctx.waitUntil(delivery);
      // A service worker keeps this whole promise alive with event.waitUntil.
      else if (service === "inbox-sw") await delivery;
    }
  }
}

export function observeRequest<T extends { status: number } | { response: { status: number } }>(
  service: Service,
  key: string | undefined,
  request: Incoming,
  work: () => Promise<T>,
  ctx?: Lifetime,
) {
  return observe(
    service,
    key,
    request,
    work,
    (result) => ("response" in result ? result.response.status : result.status),
    ctx,
  );
}

export function observeJob<T>(
  service: Service,
  key: string | undefined,
  job: Job,
  work: () => Promise<T>,
  ctx?: Lifetime,
) {
  return observe(service, key, job, work, () => 200, ctx);
}
