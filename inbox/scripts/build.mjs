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

if (import.meta.main) {
  await bundleWorker("dist/worker.mjs");
  await build({
    entryPoints: ["sw.js"],
    outfile: "dist/client/sw.js",
    bundle: true,
    format: "esm",
    target: "es2022",
    define: {
      "import.meta.env.DEV": "false",
      "import.meta.env.VITE_POSTHOG_KEY": JSON.stringify(process.env.VITE_POSTHOG_KEY ?? ""),
    },
  });
}
