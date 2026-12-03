import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ContributionHistory } from "./data";
import { getContributions } from "./functions";

export const ContributionHistoryContext = createContext<ContributionHistory | null>(null);

export function summarizeContributions({ months, createdAt, through }: ContributionHistory) {
  const joined = createdAt.slice(0, 10);
  // The snapshot includes activity through its UTC date, which is still in progress.
  const inProgressMonth = through.slice(0, 7);
  const complete: ContributionHistory["months"] = [];
  let peak: ContributionHistory["months"][number] | undefined;
  let total = 0;

  for (const entry of months) {
    total += entry.count;
    if (`${entry.month}-01` < joined || entry.month >= inProgressMonth) continue;
    complete.push(entry);
    if (peak === undefined || entry.count > peak.count) peak = entry;
  }

  return { months: complete, peak, total };
}

export function useContributionHistory() {
  const initial = useContext(ContributionHistoryContext);
  if (initial === null) throw new Error("CommitHistory needs the post route’s contribution data");

  const [refreshed, setRefreshed] = useState<ContributionHistory | null>(null);
  const history =
    refreshed !== null && refreshed.fetchedAt >= initial.fetchedAt ? refreshed : initial;

  useEffect(() => {
    const controller = new AbortController();
    void getContributions({ signal: controller.signal })
      .then((next) => {
        if (!controller.signal.aborted) setRefreshed(next);
      })
      .catch(() => {
        /* The server-rendered snapshot remains available offline. */
      });
    return () => controller.abort();
  }, []);

  return useMemo(() => summarizeContributions(history), [history]);
}
