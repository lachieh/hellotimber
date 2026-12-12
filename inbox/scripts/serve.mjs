import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { PORT = "8787", DATA_DIR = "/data", DEV_OWNER_TOKEN } = process.env;
const local = Boolean(DEV_OWNER_TOKEN);
const bindings = [
  "SITE_ORIGIN",
  "INBOX_ORIGIN",
  "ACCESS_TEAM",
  "ACCESS_AUD",
  "OWNER_EMAIL",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "VAPID_SUBJECT",
];
if (local) bindings.push("DEV_OWNER_TOKEN");
const settings = {};
if (!local && process.env.POSTHOG_KEY) settings.POSTHOG_KEY = process.env.POSTHOG_KEY;
for (const key of bindings) {
  const value = process.env[key];
  if (value) settings[key] = value;
  else if (!local) throw new Error(`Missing ${key}`);
}

const scratch = await mkdtemp(join(tmpdir(), "inbox-"));
try {
  const config = JSON.parse(await readFile("wrangler.json", "utf8"));
  config.vars = settings;
  if (local) {
    const { bundleWorker } = await import("./build.mjs");
    config.main = "worker.mjs";
    delete config.assets;
    await bundleWorker(join(scratch, config.main));
  } else {
    config.main = join(process.cwd(), config.main);
    config.assets.directory = join(process.cwd(), config.assets.directory);
  }
  const file = join(scratch, "wrangler.json");
  await writeFile(file, JSON.stringify(config), { mode: 0o600 });
  const binary = local
    ? createRequire(import.meta.url)("workerd").default
    : "/usr/local/bin/workerd";
  const socket = local ? "127.0.0.1" : "*";
  const child = spawn(
    binary,
    ["serve", "--experimental", file, "--data-dir", DATA_DIR, "-s", `http=${socket}:${PORT}`],
    { stdio: "inherit" },
  );
  function shutdown() {
    child.kill("SIGTERM");
    setTimeout(() => child.kill("SIGKILL"), 4000).unref();
  }
  for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, shutdown);
  process.exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
} finally {
  await rm(scratch, { recursive: true, force: true });
}
