import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";

const site = "http://127.0.0.1:3000";
const token = crypto.randomUUID();
let inbox: string;
let data: string;
let server: ChildProcess;

async function start() {
  const port = new URL(inbox).port;
  server = spawn(process.execPath, ["scripts/serve.mjs"], {
    env: {
      PATH: process.env.PATH,
      PORT: port,
      DATA_DIR: data,
      SITE_ORIGIN: site,
      INBOX_ORIGIN: inbox,
      DEV_OWNER_TOKEN: token,
    },
    stdio: "inherit",
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error("workerd exited during startup");
    const response = await fetch(inbox + "/healthz").catch(() => undefined);
    if (response?.ok) return;
    await delay(50);
  }
  throw new Error("workerd did not become healthy");
}

async function stop() {
  if (server?.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}

beforeAll(async () => {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  inbox = "http://127.0.0.1:" + address.port;
  listener.close();
  data = await mkdtemp(join(tmpdir(), "inbox-test-"));
  await start();
}, 15000);

afterAll(async () => {
  await stop();
  if (data) await rm(data, { recursive: true, force: true });
});

function request(path: string, headers: Record<string, string>, body?: unknown, method = "POST") {
  return fetch(inbox + "/api/" + path, {
    headers: { "content-type": "application/json", ...headers },
    method: body === undefined ? "GET" : method,
    body: JSON.stringify(body),
  });
}

function visitor(cookie: string, path = "messages", body?: unknown) {
  return request("visitor/" + path, { origin: site, cookie }, body);
}

function admin(path: string, body?: unknown, method?: string) {
  return request("admin/" + path, { origin: inbox, "x-dev-owner": token }, body, method);
}

async function session() {
  const response = await visitor("", "session", {});
  expect(response.status).toBe(204);
  expect(response.headers.get("access-control-allow-origin")).toBe(site);
  expect(response.headers.get("access-control-allow-credentials")).toBe("true");
  const cookie = response.headers.get("set-cookie");
  if (!cookie) throw new Error("Missing session cookie");
  expect(cookie).toContain("HttpOnly");
  return cookie.split(";")[0]!;
}

function message(text: string) {
  return { text, clientId: crypto.randomUUID() };
}

it("isolates visitors and delivers each message once across a server restart", async () => {
  const alice = await session();
  const bob = await session();
  expect(bob).not.toBe(alice);
  const first = message("Alice: Hello");
  const responses = await Promise.all([
    visitor(alice, "messages", first),
    visitor(alice, "messages", first),
  ]);
  const sent = await responses[0].json();
  expect(sent).toMatchObject({ message: { sender: "visitor", text: "Alice: Hello" } });
  expect(await responses[1].json()).toEqual(sent);
  expect((await visitor(alice, "messages", { ...first, text: "different" })).status).toBe(409);
  expect(await (await visitor(bob)).json()).toEqual({ messages: [] });
  const { threads } = await (await admin("threads")).json();
  expect(threads).toMatchObject([{ name: "Alice", lastMessage: first.text, unread: 1 }]);
  const path = "threads/" + threads[0].id;
  const reply = message("Good morning!");
  const posted = await admin(path + "/messages", reply);
  expect(posted.ok).toBe(true);
  await stop();
  await start();
  expect(await (await admin(path + "/messages", reply)).json()).toEqual(await posted.json());
  const renewed = await visitor(alice, "session", {});
  expect(renewed.headers.get("set-cookie")?.split(";")[0] ?? alice).toBe(alice);
  const transcript = await (await visitor(alice)).json();
  expect(transcript).toMatchObject({
    messages: [sent.message, { sender: "owner", text: "Good morning!" }],
  });
  expect(await (await admin(path + "/messages")).json()).toEqual(transcript);
  expect(await (await visitor(bob)).json()).toEqual({ messages: [] });
  expect(
    (await admin(path, { readThrough: sent.message.id, archived: true }, "PATCH")).status,
  ).toBe(204);
  expect(await (await admin("threads")).json()).toMatchObject({
    threads: [{ archived: true, unread: 0 }],
  });
  await visitor(alice, "messages", message("Alice: Hi again"));
  expect((await admin(path, { readThrough: sent.message.id }, "PATCH")).status).toBe(204);
  expect(await (await admin("threads")).json()).toMatchObject({
    threads: [{ archived: false, unread: 1 }],
  });
  expect((await admin(path, { blocked: true }, "PATCH")).status).toBe(204);
  expect((await visitor(alice, "messages", message("Alice: blocked"))).status).toBe(403);
  expect((await admin(path + "/messages", message("Blocked"))).status).toBe(403);
}, 15000);

it("sends live change notices only to the right visitor and owner", async () => {
  const cookie = await session();
  const other = await session();
  const url = inbox.replace("http:", "ws:") + "/api/";
  const watcher = new WebSocket(url + "admin/events", {
    origin: inbox,
    headers: { "x-dev-owner": token },
  });
  const ownSocket = new WebSocket(url + "visitor/events", { origin: site, headers: { cookie } });
  const otherSocket = new WebSocket(url + "visitor/events", {
    origin: site,
    headers: { cookie: other },
  });
  const sockets = [watcher, ownSocket, otherSocket];
  try {
    await Promise.all(sockets.map((socket) => once(socket, "open")));
    let seen = 0;
    otherSocket.on("message", () => seen++);
    const changed = once(watcher, "message");
    const delivered = once(ownSocket, "message");
    await visitor(cookie, "messages", message("Bill: Hello"));
    expect((await changed)[0].toString()).toBe("changed");
    expect((await delivered)[0].toString()).toBe("changed");
    const { threads } = await (await admin("threads")).json();
    const answer = once(ownSocket, "message");
    await admin("threads/" + threads[0].id + "/messages", message("Hello Bill"));
    expect((await answer)[0].toString()).toBe("changed");
    const ownChange = once(otherSocket, "message");
    await visitor(other, "messages", message("C: Hi"));
    expect((await ownChange)[0].toString()).toBe("changed");
    expect(seen).toBe(1);
  } finally {
    await Promise.all(
      sockets.map((socket) => {
        const closed = once(socket, "close");
        socket.close(1000);
        return closed;
      }),
    );
  }
});

it("denies unauthorized reads, cross-origin writes, arbitrary push targets and invalid messages", async () => {
  expect((await request("admin/threads", { origin: inbox })).status).toBe(401);
  expect((await request("admin/threads", { origin: site, "x-dev-owner": token })).status).toBe(403);
  const forbidden = await request("visitor/session", { origin: "https://other.example" }, {});
  expect(forbidden.status).toBe(403);
  expect(forbidden.headers.has("access-control-allow-origin")).toBe(false);
  const preflight = await fetch(inbox + "/api/visitor/messages", {
    method: "OPTIONS",
    headers: {
      origin: site,
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type,x-posthog-session-id",
    },
  });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("access-control-allow-headers")).toContain("x-posthog-session-id");
  expect((await visitor("", "messages", message("No session"))).status).toBe(401);
  const cookie = await session();
  expect((await visitor(cookie, "messages", message(" "))).status).toBe(400);
  expect((await visitor(cookie, "messages", message("x".repeat(460)))).status).toBe(400);
  const keys = { p256dh: "B" + "A".repeat(86), auth: "a".repeat(22) };
  expect((await admin("push", { endpoint: "https://127.0.0.1", keys })).status).toBe(400);
  expect((await admin("push", { endpoint: "https://web.push.apple.com/test", keys })).status).toBe(
    503,
  );
});

it("limits visitor sends per source even when the browser starts a new session", async () => {
  const send = (cookie: string, body: unknown) =>
    request(
      "visitor/messages",
      {
        origin: site,
        cookie,
        "cf-connecting-ip": "192.0.2.53",
      },
      body,
    );
  const cookie = await session();
  const first = message("First");
  expect((await send(cookie, first)).ok).toBe(true);
  for (let index = 1; index < 10; index++) {
    expect((await send(cookie, message("Next"))).ok).toBe(true);
  }
  expect((await send(await session(), message("Over the limit"))).status).toBe(429);
  expect((await send(cookie, first)).ok).toBe(true);
});
