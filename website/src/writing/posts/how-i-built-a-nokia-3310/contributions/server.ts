import "@tanstack/react-start/server-only";
import snapshot from "virtual:contribution-history";
import type { ContributionHistory } from "./data.ts";
import { fetchContributionHistory } from "./github.ts";

const HOUR = 3_600_000;
let cached: ContributionHistory = snapshot;
let retryAt = Date.parse(snapshot.fetchedAt) + HOUR;
let pending: Promise<ContributionHistory> | undefined;

export async function getContributionHistory(): Promise<ContributionHistory> {
  if (Date.now() >= retryAt) {
    pending ??= fetchContributionHistory()
      .then((history) => {
        cached = history;
        retryAt = Date.now() + HOUR;
        return history;
      })
      .catch(() => {
        retryAt = Date.now() + 300_000;
        return cached;
      })
      .finally(() => {
        pending = undefined;
      });
    await pending;
  }
  return cached;
}
