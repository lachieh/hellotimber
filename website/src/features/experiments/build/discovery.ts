import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Plugin } from "vite-plus";

const ID = "virtual:experiments";
const PREFIX = "@hellotimber/experiment-";

export function discoverExperiments(manifest: string): Plugin {
  const require = createRequire(manifest);

  return {
    name: "hellotimber:experiments",
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null;
      this.addWatchFile(manifest);
      const { dependencies = {} } = JSON.parse(readFileSync(manifest, "utf8")) as {
        dependencies?: Record<string, string>;
      };
      const packages = Object.keys(dependencies).filter((name) => {
        const packageManifest = `${name}/package.json`;
        let path: string;
        try {
          path = require.resolve(packageManifest);
        } catch {
          if (!name.startsWith(PREFIX)) return false;
          this.error(
            `Cannot read ${packageManifest}. Install the workspace dependencies and export the package manifest.`,
          );
        }
        if (!existsSync(path)) return false;
        const { hellotimber } = JSON.parse(readFileSync(path, "utf8")) as {
          hellotimber?: { experiment?: boolean };
        };
        if (hellotimber?.experiment !== true) return false;
        this.addWatchFile(path);
        return true;
      });

      return [
        'import { registerExperiments } from "/src/features/experiments/registry.ts";',
        ...packages.map((name, index) => `import experiment${index} from ${JSON.stringify(name)};`),
        `export default registerExperiments([${packages.map((name, index) => `[${JSON.stringify(name)}, experiment${index}]`).join(", ")}]);`,
      ].join("\n");
    },
  };
}
