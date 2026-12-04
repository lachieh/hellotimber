import type { IncomingMessage, ServerResponse } from "node:http";
import type { Logger } from "vite-plus";
import { EDITORIAL_HEADER, isEditorialAction } from "./editorial.ts";
import { EditorialError, type createEditorialReview } from "./editorial-review.ts";

const MAX_BYTES = 100_000;

function isSameOrigin(req: IncomingMessage): boolean {
  if (req.headers[EDITORIAL_HEADER] !== "1") return false;
  const site = req.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin") return false;
  const { host, origin } = req.headers;
  const secure = "encrypted" in req.socket && req.socket.encrypted === true;
  if (host === undefined) return false;
  return origin === undefined
    ? req.method === "GET"
    : origin === `${secure ? "https" : "http"}://${host.toLowerCase()}`;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (!Buffer.isBuffer(chunk)) return null;
    bytes += chunk.length;
    if (bytes > MAX_BYTES) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function editorialMiddleware(
  review: ReturnType<typeof createEditorialReview>,
  logger: Pick<Logger, "error">,
) {
  async function handle(req: IncomingMessage, res: ServerResponse) {
    if (!isSameOrigin(req)) {
      send(res, 403, { error: "Review requires a same-origin request." });
      return;
    }

    if (req.method === "GET") {
      send(res, 200, await review.list());
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      send(res, 405, { error: "That method is unavailable for Review." });
      return;
    }
    if (req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
      send(res, 415, { error: "Review decisions must be JSON." });
      return;
    }

    const body = await readBody(req);
    if (body === null) {
      send(res, 413, { error: "The replacement is too large." });
      return;
    }
    let decision: unknown;
    try {
      decision = JSON.parse(body);
    } catch {
      send(res, 400, { error: "The decision is invalid JSON." });
      return;
    }
    if (!isEditorialAction(decision)) {
      send(res, 400, { error: "The review decision is invalid." });
      return;
    }

    await review.decide(decision);
    send(res, 200, await review.list());
  }

  return (req: IncomingMessage, res: ServerResponse) => {
    void handle(req, res).catch((error: unknown) => {
      if (error instanceof EditorialError) {
        send(res, error.status, { error: error.message });
      } else {
        logger.error(`editorial review: ${String(error)}`);
        if (!res.destroyed)
          send(res, 500, { error: "The dev server could not complete the review." });
      }
    });
  };
}
