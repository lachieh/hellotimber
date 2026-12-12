import { allowedHeaders } from "@heywood.dev/telemetry/worker";
import { createRemoteJWKSet, jwtVerify } from "jose";

export interface Env {
  INBOX: DurableObjectNamespace;
  POSTHOG_KEY?: string;
  SITE_ORIGIN: string;
  INBOX_ORIGIN: string;
  ACCESS_TEAM: string;
  ACCESS_AUD: string;
  OWNER_EMAIL: string;
  DEV_OWNER_TOKEN?: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
}

export function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}

export function empty() {
  return new Response(null, { status: 204 });
}

function local(origin: string) {
  const url = new URL(origin);
  return url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
}

let signingKeys: ReturnType<typeof createRemoteJWKSet> | undefined;

async function isOwner(request: Request, env: Env) {
  if (env.DEV_OWNER_TOKEN && local(env.INBOX_ORIGIN) && local(request.url)) {
    return request.headers.get("x-dev-owner") === env.DEV_OWNER_TOKEN;
  }
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token || !env.ACCESS_AUD || !env.OWNER_EMAIL || !env.ACCESS_TEAM) return false;
  const issuer = "https://" + env.ACCESS_TEAM;
  signingKeys ??= createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer));
  try {
    const { payload } = await jwtVerify(token, signingKeys, {
      issuer,
      audience: env.ACCESS_AUD,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "email"],
    });
    return payload.email === env.OWNER_EMAIL;
  } catch {
    return false;
  }
}

export async function serve(request: Request, env: Env) {
  const path = new URL(request.url).pathname;
  if (path === "/healthz" && request.method === "GET") {
    return env.INBOX.getByName("lachlan").fetch(request);
  }
  const visitor = path.startsWith("/api/visitor/");
  if (!visitor && !path.startsWith("/api/admin/")) return error(404, "Unknown path");
  const origin = request.headers.get("origin");
  const needsOrigin = visitor || request.method !== "GET" || request.headers.has("upgrade");
  if (
    (needsOrigin || origin !== null) &&
    origin !== (visitor ? env.SITE_ORIGIN : env.INBOX_ORIGIN)
  ) {
    return error(403, "Invalid origin");
  }
  if (!visitor && !(await isOwner(request, env))) return error(401, "Sign in to your inbox");

  const response =
    request.method === "OPTIONS" && visitor
      ? empty()
      : await env.INBOX.getByName("lachlan").fetch(request);
  if (response.webSocket) return response;
  const result = new Response(response.body, response);
  result.headers.set("cache-control", "no-store");
  if (visitor) {
    result.headers.set("access-control-allow-origin", env.SITE_ORIGIN);
    result.headers.set("access-control-allow-credentials", "true");
    result.headers.set("access-control-allow-methods", "GET, POST");
    result.headers.set("access-control-allow-headers", allowedHeaders);
    result.headers.set("vary", "Origin");
  }
  return result;
}

export async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function visitorSession(request: Request, env: Env) {
  const dev = local(env.INBOX_ORIGIN);
  const name = dev ? "inbox-dev" : "__Host-inbox";
  const existing = request.headers
    .get("cookie")
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(name + "="))
    ?.slice(name.length + 1);
  const token = existing && /^[\da-f]{64}$/.test(existing) ? existing : undefined;
  return {
    token,
    establish() {
      const value = token ?? (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
      const response = empty();
      response.headers.set(
        "set-cookie",
        name +
          "=" +
          value +
          "; HttpOnly; Path=/; SameSite=Strict; Max-Age=31536000" +
          (dev ? "" : "; Secure"),
      );
      return response;
    },
  };
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function jsonObject(request: Request) {
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json" ||
    !request.body
  ) {
    return error(415, "Expected a JSON body");
  }
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for await (const part of request.body) {
    bytes += part.byteLength;
    if (bytes > 8192) return error(413, "Request too large");
    text += decoder.decode(part, { stream: true });
  }
  try {
    const body: unknown = JSON.parse(text + decoder.decode());
    return isObject(body) ? body : error(400, "Expected a JSON object");
  } catch {
    return error(400, "Invalid JSON");
  }
}
