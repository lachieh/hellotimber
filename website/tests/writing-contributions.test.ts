import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import {
  aggregateContributions,
  isContributionHistory,
} from "../src/writing/contributions/data.ts";
import { parseContributionCalendar } from "../src/writing/contributions/github.ts";

const calendar = readFileSync(new URL("fixtures/contributions.html", import.meta.url), "utf8");

describe("GitHub contributions", () => {
  it("reads exact counts from calendar tooltips and legacy data-count cells, in date order", () => {
    expect(parseContributionCalendar(calendar)).toEqual([
      { date: "2024-01-31", count: 3 },
      { date: "2024-02-01", count: 1234 },
      { date: "2024-02-02", count: 0 },
    ]);
  });

  it("rejects changed or incomplete markup rather than inventing zero contributions", () => {
    expect(() => parseContributionCalendar("<html>Sign in</html>")).toThrow();
    expect(() =>
      parseContributionCalendar('<td data-date="2024-01-01" data-level="3"></td>'),
    ).toThrow();
    expect(() =>
      parseContributionCalendar('<td data-date="2024-02-30" data-count="3"></td>'),
    ).toThrow();
  });

  it("clips at sign-up and today, fills empty months, and includes leap day", () => {
    const history = aggregateContributions({
      createdAt: "2024-01-31T13:20:24Z",
      fetchedAt: "2024-04-01T12:00:00Z",
      days: [
        { date: "2024-01-30", count: 100 },
        { date: "2024-01-31", count: 3 },
        { date: "2024-02-29", count: 4 },
        { date: "2024-04-01", count: 2 },
        { date: "2024-04-02", count: 100 },
      ],
    });
    expect(history).toEqual({
      username: "lachieh",
      createdAt: "2024-01-31T13:20:24Z",
      fetchedAt: "2024-04-01T12:00:00Z",
      through: "2024-04-01",
      months: [
        { month: "2024-01", count: 3 },
        { month: "2024-02", count: 4 },
        { month: "2024-03", count: 0 },
        { month: "2024-04", count: 2 },
      ],
    });
    expect(isContributionHistory(history)).toBe(true);
    expect(isContributionHistory({ ...history, months: [{ month: "2024-01", count: -1 }] })).toBe(
      false,
    );
    expect(isContributionHistory({ ...history, months: [] })).toBe(false);
  });
});
