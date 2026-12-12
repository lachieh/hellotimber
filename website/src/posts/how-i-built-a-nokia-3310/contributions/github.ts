import { aggregateContributions, isDay, type ContributionDay } from "./data.ts";

function attributes(tag: string): Map<string, string> {
  return new Map(
    [...tag.matchAll(/([\w-]+)\s*=\s*["']([^"']*)["']/g)].map((match) => [match[1], match[2]]),
  );
}

export function parseContributionCalendar(html: string): ContributionDay[] {
  const counts = new Map<string, number>();
  for (const match of html.matchAll(/<tool-tip\b([^>]*)>([\s\S]*?)<\/tool-tip>/g)) {
    const target = attributes(match[1]).get("for");
    const text = match[2].replace(/<[^>]*>/g, "").trim();
    const count = /^(No|[\d,]+) contributions?\b/.exec(text)?.[1];
    if (target && count) counts.set(target, count === "No" ? 0 : Number(count.replaceAll(",", "")));
  }
  const days: ContributionDay[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/<(?:td|rect)\b[^>]*\bdata-date\s*=[^>]*>/g)) {
    const attrs = attributes(match[0]);
    const date = attrs.get("data-date") ?? "";
    const legacy = attrs.get("data-count");
    const count =
      legacy !== undefined && /^\d+$/.test(legacy)
        ? Number(legacy)
        : counts.get(attrs.get("id") ?? "");
    if (
      !isDay(date) ||
      count === undefined ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      seen.has(date)
    ) {
      throw new Error(`Unrecognised GitHub contribution day: ${date}`);
    }
    seen.add(date);
    days.push({ date, count });
  }
  if (days.length === 0) throw new Error("GitHub calendar contains no contribution days");
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchContributionHistory(profileToken?: string) {
  const signal = AbortSignal.timeout(20_000);
  const headers = { "user-agent": "heywood.dev-contribution-figure", accept: "application/json" };
  const profile = await fetch("https://api.github.com/users/lachieh", {
    headers: profileToken ? { ...headers, authorization: `Bearer ${profileToken}` } : headers,
    signal,
  });
  if (!profile.ok) throw new Error(`GitHub profile: ${profile.status}`);
  const user: unknown = await profile.json();
  if (
    typeof user !== "object" ||
    user === null ||
    !("created_at" in user) ||
    typeof user.created_at !== "string" ||
    !Number.isFinite(Date.parse(user.created_at)) ||
    !isDay(user.created_at.slice(0, 10))
  ) {
    throw new Error("GitHub profile has no valid sign-up date");
  }
  const createdAt = user.created_at;
  const fetchedAt = new Date().toISOString();
  const through = fetchedAt.slice(0, 10);
  const years = Array.from(
    { length: Number(through.slice(0, 4)) - Number(createdAt.slice(0, 4)) + 1 },
    (_, index) => Number(createdAt.slice(0, 4)) + index,
  );
  const days: ContributionDay[] = [];
  // Three requests at a time keeps the public endpoint usable during a cold refresh.
  for (let index = 0; index < years.length; index += 3) {
    const batches = await Promise.all(
      years.slice(index, index + 3).map(async (year) => {
        const url = `https://github.com/users/lachieh/contributions?from=${year}-01-01&to=${year}-12-31`;
        const options = {
          signal,
          headers: { "user-agent": headers["user-agent"], accept: "text/html" },
        };
        let response = await fetch(url, options);
        if (response.status >= 500) response = await fetch(url, options);
        if (!response.ok) throw new Error(`GitHub calendar ${year}: ${response.status}`);
        const calendar = parseContributionCalendar(await response.text());
        const dates = new Set(calendar.map((day) => day.date));
        const start =
          `${year}-01-01` > createdAt.slice(0, 10) ? `${year}-01-01` : createdAt.slice(0, 10);
        const end = `${year}-12-31` < through ? `${year}-12-31` : through;
        for (
          const date = new Date(`${start}T00:00:00Z`);
          date.toISOString().slice(0, 10) <= end;
          date.setUTCDate(date.getUTCDate() + 1)
        ) {
          if (!dates.has(date.toISOString().slice(0, 10)))
            throw new Error(`Incomplete GitHub calendar ${year}`);
        }
        return calendar.filter((day) => day.date.startsWith(`${year}-`));
      }),
    );
    days.push(...batches.flat());
  }
  return aggregateContributions({ createdAt, fetchedAt, days });
}
