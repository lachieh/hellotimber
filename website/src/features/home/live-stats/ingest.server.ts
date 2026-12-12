import "@tanstack/react-start/server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { mergePush, parsePush } from "./status";
import { statusStore, type WritableStatusStore } from "./store.server";

const HOUR = 3_600_000;
const REQUEST_LIMIT = 60;

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function statusIngest({
  key,
  store,
  now = Date.now,
}: {
  key: string | undefined;
  store: WritableStatusStore;
  now?: () => number;
}) {
  return async ({ request }: { request: Request }) => {
    if (!key) return Response.json({ error: "Status ingest unavailable" }, { status: 503 });
    const expected = digest(`Bearer ${key}`);
    if (!timingSafeEqual(expected, digest(request.headers.get("Authorization") ?? ""))) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const keyId = expected.toString("hex");
    const push = parsePush(await request.json().catch(() => undefined));
    let retryAfter = 0;
    try {
      await store.update((previous) => {
        const time = now();
        const requests =
          previous?.rate.key === keyId
            ? previous.rate.requests.filter((timestamp) => timestamp > time - HOUR)
            : [];
        if (requests.length >= REQUEST_LIMIT) {
          retryAfter = Math.max(1, Math.ceil((Math.min(...requests) + HOUR - time) / 1000));
          return;
        }
        retryAfter = 0;
        const rate = { key: keyId, requests: [...requests, time] };
        if (!push && previous) return { ...previous, rate };
        return mergePush(previous, push ?? {}, new Date(time).toISOString(), rate);
      });
    } catch {
      return Response.json({ error: "Status store unavailable" }, { status: 503 });
    }
    if (retryAfter) {
      return Response.json(
        { error: "Rate limit exceeded" },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfter) },
        },
      );
    }
    if (!push) return Response.json({ error: "Invalid status payload" }, { status: 400 });
    return new Response(null, { status: 204 });
  };
}

export function postStatus(context: { request: Request }) {
  return statusIngest({ key: process.env.STATUS_INGEST_KEY, store: statusStore() })(context);
}
