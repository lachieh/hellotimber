export interface ContributionDay {
  date: string;
  count: number;
}

export interface ContributionHistory {
  username: "lachieh";
  createdAt: string;
  fetchedAt: string;
  through: string;
  months: { month: string; count: number }[];
}

export function isDay(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

function monthRange(start: string, end: string): string[] {
  const months: string[] = [];
  const date = new Date(`${start.slice(0, 7)}-01T00:00:00Z`);
  while (date.toISOString().slice(0, 7) <= end.slice(0, 7)) {
    months.push(date.toISOString().slice(0, 7));
    date.setUTCMonth(date.getUTCMonth() + 1);
  }
  return months;
}

export function aggregateContributions({
  createdAt,
  fetchedAt,
  days,
}: {
  createdAt: string;
  fetchedAt: string;
  days: ContributionDay[];
}): ContributionHistory {
  const start = createdAt.slice(0, 10);
  const through = fetchedAt.slice(0, 10);
  if (!isDay(start) || !isDay(through) || start > through)
    throw new Error("Invalid contribution range");
  const totals = new Map(monthRange(start, through).map((month) => [month, 0]));
  const seen = new Set<string>();
  for (const { date, count } of days) {
    if (!isDay(date) || !Number.isSafeInteger(count) || count < 0 || seen.has(date)) {
      throw new Error(`Invalid contribution day: ${date}`);
    }
    seen.add(date);
    if (date < start || date > through) continue;
    const month = date.slice(0, 7);
    totals.set(month, (totals.get(month) ?? 0) + count);
  }
  return {
    username: "lachieh",
    createdAt,
    fetchedAt,
    through,
    months: [...totals].map(([month, count]) => ({ month, count })),
  };
}

export function isContributionHistory(value: unknown): value is ContributionHistory {
  if (
    typeof value !== "object" ||
    value === null ||
    !("username" in value) ||
    value.username !== "lachieh" ||
    !("createdAt" in value) ||
    typeof value.createdAt !== "string" ||
    !("fetchedAt" in value) ||
    typeof value.fetchedAt !== "string" ||
    !("through" in value) ||
    typeof value.through !== "string" ||
    !("months" in value) ||
    !Array.isArray(value.months)
  )
    return false;
  const start = value.createdAt.slice(0, 10);
  if (
    !isDay(start) ||
    !isDay(value.through) ||
    start > value.through ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    !Number.isFinite(Date.parse(value.fetchedAt)) ||
    value.fetchedAt.slice(0, 10) !== value.through
  )
    return false;
  const expected = monthRange(start, value.through);
  return (
    value.months.length === expected.length &&
    value.months.every(
      (item: unknown, index) =>
        typeof item === "object" &&
        item !== null &&
        "month" in item &&
        item.month === expected[index] &&
        "count" in item &&
        typeof item.count === "number" &&
        Number.isSafeInteger(item.count) &&
        item.count >= 0,
    )
  );
}
