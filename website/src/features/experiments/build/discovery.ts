import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Plugin } from "vite-plus";
import { registerExperiments } from "../registry.ts";

const ID = "virtual:experiments";
const PREFIX = "@heywood.dev/experiment-";

function experimentPackages(manifest: string, watch?: (path: string) => void) {
  const require = createRequire(manifest);
  const { dependencies = {} } = JSON.parse(readFileSync(manifest, "utf8")) as {
    dependencies?: Record<string, string>;
  };
  return Object.keys(dependencies).filter((name) => {
    const packageManifest = `${name}/package.json`;
    let path: string;
    try {
      path = require.resolve(packageManifest);
    } catch {
      if (!name.startsWith(PREFIX)) return false;
      throw new Error(
        `Cannot read ${packageManifest}. Install the workspace dependencies and export the package manifest.`,
      );
    }
    if (!existsSync(path)) return false;
    const { "heywood.dev": config } = JSON.parse(readFileSync(path, "utf8")) as {
      "heywood.dev"?: { experiment?: boolean };
    };
    if (config?.experiment !== true) return false;
    watch?.(path);
    return true;
  });
}

export function experimentPages(manifest: string) {
  const require = createRequire(manifest);
  const registry = registerExperiments(
    experimentPackages(manifest).map((name) => [name, require(name).default]),
  );
  return [...registry].flatMap(([slug, experiment]) =>
    (experiment.routes ?? ["/"]).map((route) => {
      if (route.includes("$"))
        throw new Error(`Experiment ${slug} needs concrete Pages paths for ${route}`);
      return `/experiments/${slug}${route === "/" ? "" : route}`;
    }),
  );
}

export function discoverExperiments(manifest: string): Plugin {
  return {
    name: "heywood.dev:experiments",
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null;
      this.addWatchFile(manifest);
      const packages = experimentPackages(manifest, (file) => this.addWatchFile(file));
      return [
        'import { registerExperiments } from "/src/features/experiments/registry.ts";',
        ...packages.map((name, index) => `import experiment${index} from ${JSON.stringify(name)};`),
        `export default registerExperiments([${packages.map((name, index) => `[${JSON.stringify(name)}, experiment${index}]`).join(", ")}]);`,
      ].join("\n");
    },
  };
}
