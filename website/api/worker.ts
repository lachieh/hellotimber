import { allowedHeaders, observeRequest, observeJob } from "@heywood.dev/telemetry/worker";
import type { ExecutionContext, DurableObjectState } from "@cloudflare/workers-types";
import { collectLiveStats } from "../src/features/home/live-stats/collect.server";
import { statusIngest } from "../src/features/home/live-stats/ingest.server";
import type { Status } from "../src/features/home/live-stats/status";
import { postSms } from "../src/features/phone/sms-handler";
import { fetchContributionHistory } from "../src/posts/how-i-built-a-nokia-3310/contributions/github";
import type { ContributionHistory } from "../src/posts/how-i-built-a-nokia-3310/contributions/data";

const site = "https://heywood.dev";
const methods = new Map([
  ["/api/stats", "GET"],
  ["/api/contributions", "GET"],
  ["/api/sms", "POST"],
  ["/api/status", "POST"],
  ["/healthz", "GET"],
]);

interface Env {
  PORTFOLIO: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
  STATUS_INGEST_KEY: string;
  POSTHOG_KEY?: string;
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return observeRequest("api", env.POSTHOG_KEY, request, () => serve(request, env), ctx);
  },
};

async function serve(request: Request, env: Env) {
  const path = new URL(request.url).pathname;
  const method = methods.get(path);
  if (!method) return new Response(null, { status: 404 });
  const origin = request.headers.get("origin");
  if (origin && origin !== site) return new Response(null, { status: 403 });
  if (path === "/api/sms" && origin !== site) return new Response(null, { status: 403 });
  const headers = new Headers({ "cache-control": "no-store", vary: "Origin" });
  if (origin) headers.set("access-control-allow-origin", site);
  if (request.method === "OPTIONS") {
    headers.set("access-control-allow-methods", method);
    headers.set("access-control-allow-headers", allowedHeaders);
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== method) return new Response(null, { status: 405, headers });
  if (method === "POST") {
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
      return new Response(null, { status: 415, headers });
    if (!request.body) return new Response(null, { status: 400, headers });
    const reader = request.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 32768) return new Response(null, { status: 413, headers });
      chunks.push(new Uint8Array(value));
    }
    request = new Request(request.url, {
      method,
      headers: request.headers,
      body: new Blob(chunks),
    });
  }
  const result = await env.PORTFOLIO.getByName("site").fetch(request);
  const response = new Response(result.body, result);
  headers.forEach((value, key) => response.headers.set(key, value));
  return response;
}

export class Portfolio {
  private readonly ctx: DurableObjectState;
  private readonly ingest: ReturnType<typeof statusIngest>;
  constructor(
    ctx: DurableObjectState,
    private readonly env: Env,
  ) {
    this.ctx = ctx;
    this.ingest = statusIngest({
      key: env.STATUS_INGEST_KEY,
      store: {
        async update(change) {
          ctx.storage.transactionSync(() => {
            const next = change(ctx.storage.kv.get<Status>("status") ?? null);
            if (next) ctx.storage.kv.put("status", next);
          });
        },
      },
    });
  }

  private async contributions() {
    const storage = this.ctx.storage;
    const history = storage.kv.get<ContributionHistory>("history");
    if ((storage.kv.get<number>("refreshAfter") ?? 0) <= Date.now()) {
      storage.kv.put("refreshAfter", Date.now() + 300_000);
      const refresh = observeJob(
        "api",
        this.env.POSTHOG_KEY,
        "contributions refresh",
        fetchContributionHistory,
        this.ctx,
      ).then((next) => {
        storage.kv.put("history", next);
        storage.kv.put("refreshAfter", Date.now() + 3_600_000);
        return next;
      });
      if (!history) return refresh;
      this.ctx.waitUntil(refresh.catch(() => undefined));
    }
    if (!history) throw new Error("Contributions unavailable");
    return history;
  }

  async fetch(request: Request) {
    const kv = this.ctx.storage.kv;
    switch (new URL(request.url).pathname) {
      case "/healthz":
        kv.get("status");
        return new Response("ok");
      case "/api/status":
        return this.ingest({ request });
      case "/api/sms":
        return postSms({ request });
      case "/api/stats": {
        const stats = await collectLiveStats(
          { read: async () => kv.get<Status>("status") ?? null },
          () => this.contributions(),
        );
        return Response.json(stats);
      }
      case "/api/contributions":
        try {
          return Response.json(await this.contributions());
        } catch {
          return new Response(null, { status: 503 });
        }
      default:
        return new Response(null, { status: 404 });
    }
  }
}
