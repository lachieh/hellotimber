import type { Plugin } from "vite-plus";
import type { ContributionHistory } from "./data.ts";
import { fetchContributionHistory } from "./github.ts";

export const CONTRIBUTION_HISTORY_ID = "virtual:contribution-history";
const RESOLVED_ID = `\0${CONTRIBUTION_HISTORY_ID}`;

/**
 * `virtual:contribution-history`: the GitHub contribution history, fetched once per build or dev
 * server. It is never written to disk. A failed fetch fails the module, and the next load retries.
 */
export function contributionHistory(): Plugin {
  let history: Promise<ContributionHistory> | undefined;
  return {
    name: "hellotimber:contribution-history",
    resolveId(id) {
      return id === CONTRIBUTION_HISTORY_ID ? RESOLVED_ID : null;
    },
    async load(id) {
      if (id !== RESOLVED_ID) return null;
      history ??= fetchContributionHistory(process.env.PROFILE_GITHUB_TOKEN).catch(
        (error: unknown) => {
          history = undefined;
          throw new Error("GitHub contribution history is unavailable", { cause: error });
        },
      );
      return `export default ${JSON.stringify(await history)};`;
    },
  };
}
