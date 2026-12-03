import { readFile, writeFile } from "node:fs/promises";
import type { Plugin } from "vite-plus";
import { isContributionHistory } from "./data.ts";
import { fetchContributionHistory } from "./github.ts";

export function contributionSnapshot(): Plugin {
  let refreshed: Promise<void> | undefined;
  const file = new URL("./snapshot.json", import.meta.url);
  return {
    name: "hellotimber:contribution-snapshot",
    apply: "build",
    buildStart() {
      refreshed ??= (async () => {
        try {
          const history = await fetchContributionHistory();
          // Written in place, not renamed over: a dev server watching src/ takes a rename as the
          // file's deletion and serves 404 for it until it restarts.
          await writeFile(file, `${JSON.stringify(history, null, 2)}\n`);
        } catch (error) {
          const cached: unknown = JSON.parse(await readFile(file, "utf8"));
          if (!isContributionHistory(cached))
            throw new Error("No valid GitHub contribution snapshot", { cause: error });
          this.warn(`GitHub unavailable; using contribution snapshot from ${cached.fetchedAt}`);
        }
      })();
      return refreshed;
    },
  };
}
