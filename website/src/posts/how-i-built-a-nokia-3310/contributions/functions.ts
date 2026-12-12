import { createServerFn } from "@tanstack/react-start";
import { apiOrigin, readApi } from "../../../app/api";
import { type ContributionHistory, isDay } from "./data";
import { getContributionHistory } from "./server";

const localHistory = createServerFn({ method: "GET" }).handler(() => getContributionHistory());

function isHistory(data: unknown): data is ContributionHistory {
  return (
    typeof data === "object" &&
    data !== null &&
    "username" in data &&
    data.username === "lachieh" &&
    "createdAt" in data &&
    typeof data.createdAt === "string" &&
    Number.isFinite(Date.parse(data.createdAt)) &&
    "fetchedAt" in data &&
    typeof data.fetchedAt === "string" &&
    Number.isFinite(Date.parse(data.fetchedAt)) &&
    "through" in data &&
    typeof data.through === "string" &&
    isDay(data.through) &&
    "months" in data &&
    Array.isArray(data.months) &&
    data.months.length > 0 &&
    data.months.every(
      (entry: unknown) =>
        typeof entry === "object" &&
        entry !== null &&
        "month" in entry &&
        typeof entry.month === "string" &&
        isDay(`${entry.month}-01`) &&
        "count" in entry &&
        typeof entry.count === "number" &&
        Number.isSafeInteger(entry.count) &&
        entry.count >= 0,
    )
  );
}

export async function getContributions(options: {
  signal: AbortSignal;
}): Promise<ContributionHistory> {
  if (!apiOrigin()) return localHistory(options);
  const history = await readApi("contributions", options.signal);
  if (!isHistory(history)) throw new Error("Invalid contribution history");
  return history;
}
