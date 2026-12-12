import { build } from "esbuild";

export async function bundleWorker(outfile) {
  await build({
    entryPoints: ["src/server/index.ts"],
    outfile,
    bundle: true,
    format: "esm",
    target: "es2022",
    external: ["cloudflare:*"],
    conditions: ["workerd", "worker", "browser"],
  });
}

if (import.meta.main) await bundleWorker("dist/worker.mjs");
