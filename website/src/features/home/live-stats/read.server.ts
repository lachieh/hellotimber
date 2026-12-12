import "@tanstack/react-start/server-only";
import { getContributionHistory } from "../../../posts/how-i-built-a-nokia-3310/contributions/server";
import { collectLiveStats } from "./collect.server";
import { statusStore } from "./store.server";

export function readLiveStats() {
  return collectLiveStats(statusStore(), getContributionHistory);
}
