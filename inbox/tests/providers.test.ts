import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { it } from "vite-plus/test";

it("validates Access identities and sends encrypted push notifications in workerd", async () => {
  const dir = await mkdtemp(join(tmpdir(), "inbox-provider-"));
  try {
    const config = JSON.parse(await readFile("wrangler.json", "utf8"));
    const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const publicKey = await crypto.subtle.exportKey("raw", keys.publicKey);
    const privateKey = await crypto.subtle.exportKey("jwk", keys.privateKey);
    config.vars = {
      POSTHOG_KEY: "phc_test",
      SITE_ORIGIN: "https://example.org",
      INBOX_ORIGIN: "https://inbox.example.org",
      ACCESS_TEAM: "test.cloudflareaccess.com",
      ACCESS_AUD: "inbox",
      OWNER_EMAIL: "owner@example.org",
      VAPID_PUBLIC_KEY: Buffer.from(publicKey).toString("base64url"),
      VAPID_PRIVATE_KEY: privateKey.d,
      VAPID_SUBJECT: "mailto:owner@example.org",
    };
    delete config.assets;
    config.main = "test.mjs";
    await build({
      entryPoints: ["tests/providers.mjs"],
      bundle: true,
      format: "esm",
      target: "es2022",
      external: ["cloudflare:*"],
      outfile: join(dir, config.main),
    });
    const path = join(dir, "wrangler.json");
    await writeFile(path, JSON.stringify(config));
    execFileSync(
      "./node_modules/.bin/workerd",
      ["test", path, "-s", "http=127.0.0.1:0", "--data-dir", dir],
      { timeout: 10000 },
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 15000);
