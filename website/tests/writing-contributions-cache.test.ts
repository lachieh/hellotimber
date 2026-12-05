import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CONTRIBUTION_HISTORY_ID, contributionHistory } from "../src/writing/contributions/build";
import type { ContributionHistory } from "../src/writing/contributions/data";
import { fetchContributionHistory } from "../src/writing/contributions/github";

const snapshot: ContributionHistory = {
  username: "lachieh",
  createdAt: "2024-01-31T13:20:24Z",
  fetchedAt: "2024-02-01T12:00:00Z",
  through: "2024-02-01",
  months: [
    { month: "2024-01", count: 3 },
    { month: "2024-02", count: 1 },
  ],
};

vi.mock("../src/writing/contributions/github", () => ({ fetchContributionHistory: vi.fn() }));
vi.mock("virtual:contribution-history", () => ({ default: snapshot }));

afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
  vi.resetModules();
});

describe("contribution caching", () => {
  it("serves the build snapshot without a GitHub request while it is fresh", async () => {
    vi.setSystemTime(new Date(snapshot.fetchedAt));
    const { getContributionHistory } = await import("../src/writing/contributions/server");
    expect(await getContributionHistory()).toEqual(snapshot);
    expect(fetchContributionHistory).not.toHaveBeenCalled();
  });

  it("coalesces refreshes and retains the latest good data on failure, with a retry delay", async () => {
    vi.setSystemTime(new Date(Date.parse(snapshot.fetchedAt) + 3_600_001));
    const fresh = { ...snapshot, fetchedAt: new Date().toISOString() };
    vi.mocked(fetchContributionHistory)
      .mockResolvedValueOnce(fresh)
      .mockRejectedValue(new Error("offline"));
    const { getContributionHistory } = await import("../src/writing/contributions/server");
    const responses = await Promise.all([getContributionHistory(), getContributionHistory()]);
    expect(fetchContributionHistory).toHaveBeenCalledTimes(1);
    expect(responses[0]).toEqual(fresh);
    vi.setSystemTime(new Date(Date.now() + 3_600_001));
    const fallback = await getContributionHistory();
    expect(fallback).toEqual(fresh);
    await getContributionHistory();
    expect(fetchContributionHistory).toHaveBeenCalledTimes(2);
    vi.setSystemTime(new Date(Date.now() + 300_001));
    await getContributionHistory();
    expect(fetchContributionHistory).toHaveBeenCalledTimes(3);
  });

  it("fails the build module while GitHub is unavailable, and retries on the next load", async () => {
    vi.mocked(fetchContributionHistory)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(snapshot);
    const plugin = contributionHistory();
    const resolve = plugin.resolveId;
    const load = plugin.load;
    if (typeof resolve !== "function" || typeof load !== "function")
      throw new Error("Missing plugin hooks");
    const id: unknown = await Reflect.apply(resolve, {}, [CONTRIBUTION_HISTORY_ID]);
    await expect(Reflect.apply(load, {}, [id])).rejects.toThrow("unavailable");
    expect(await Reflect.apply(load, {}, [id])).toBe(`export default ${JSON.stringify(snapshot)};`);
    expect(fetchContributionHistory).toHaveBeenCalledTimes(2);
  });
});
