import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { expect, it } from "vite-plus/test";

it("serves the Pages app, persists private status and keeps personal SMS out of the bots", async () => {
  const dir = await mkdtemp(join(tmpdir(), "heywood-api-"));
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  listener.close();
  const host = "127.0.0.1:" + address.port;
  const origin = "https://heywood.dev";
  const key = crypto.randomUUID();
  const headers = { origin, "content-type": "application/json" };
  const request = (path: string, options?: RequestInit) => fetch("http://" + host + path, options);
  const post = (path: string, body: unknown, auth?: string) =>
    request(path, {
      method: "POST",
      headers: { ...headers, ...(auth && { authorization: "Bearer " + auth }) },
      body: JSON.stringify(body),
    });
  let child: ChildProcess | undefined;
  async function start() {
    const binary = createRequire(import.meta.url)("workerd").default;
    child = spawn(
      binary,
      ["serve", join(dir, "wrangler.json"), "--data-dir", dir, "-s", "http=" + host],
      { stdio: "inherit" },
    );
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw new Error("workerd failed to start");
      if ((await request("/healthz").catch(() => undefined))?.ok) return;
      await delay(50);
    }
    throw new Error("workerd never became ready");
  }
  async function stop() {
    if (child?.exitCode === null && child.signalCode === null) {
      const exit = once(child, "exit");
      child.kill();
      await exit;
    }
  }
  try {
    execFileSync(process.execPath, ["api/build.mjs", dir, "api/fixtures.mjs"]);
    const config = JSON.parse(await readFile("api/wrangler.json", "utf8"));
    config.vars = { STATUS_INGEST_KEY: key };
    await writeFile(join(dir, "wrangler.json"), JSON.stringify(config));
    await start();
    expect(
      (await request("/api/stats", { headers: { origin: "https://other.example" } })).status,
    ).toBe(403);
    const preflight = await request("/api/sms", { method: "OPTIONS", headers });
    expect(preflight.status).toBe(204);
    for (const header of ["traceparent", "x-posthog-session-id", "x-posthog-distinct-id"]) {
      expect(preflight.headers.get("access-control-allow-headers")).toContain(header);
    }
    expect(preflight.headers.get("access-control-allow-origin")).toBe(origin);
    expect((await post("/api/sms", { contactId: "lachlan", text: "Hi" })).status).toBe(400);
    expect(
      await (await post("/api/sms", { contactId: "recruiter-rachel", text: "Hi" })).json(),
    ).toMatchObject({ reply: expect.stringContaining("Rachel") });
    const battery = { level: 83, charging: false };
    expect((await post("/api/status", { battery }, "wrong")).status).toBe(401);
    expect((await post("/api/status", { battery }, key)).status).toBe(204);
    await stop();
    await start();
    const stats = await request("/api/stats", { headers });
    expect(stats.headers.get("cache-control")).toBe("no-store");
    const data = await stats.json();
    expect(data).toMatchObject({
      battery: { value: battery },
      song: { value: { artist: "Test" } },
    });
    expect(data).not.toHaveProperty("rate");
    expect((await request("/api/status")).status).toBe(405);
    expect((await request("/api/contributions", { headers })).status).toBe(200);
    expect((await request("/api/admin/threads")).status).toBe(404);
  } finally {
    await stop();
    await rm(dir, { recursive: true, force: true });
  }
}, 20000);
