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
