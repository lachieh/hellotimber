import { build } from "esbuild";
import { copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const [, , directory = "api/dist", testEntry] = process.argv;
await build({
  entryPoints: [testEntry ?? "api/worker.ts"],
  outfile: join(directory, "worker.mjs"),
  bundle: true,
  format: "esm",
  target: "es2022",
  external: ["cloudflare:*", "node:*"],
  conditions: ["workerd", "worker", "browser"],
});

if (!testEntry) {
  await copyFile(createRequire(import.meta.url)("workerd").default, join(directory, "workerd"));
}
