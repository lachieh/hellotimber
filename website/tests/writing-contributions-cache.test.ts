import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { contributionSnapshot } from "../src/writing/contributions/build";
import snapshot from "../src/writing/contributions/snapshot.ts";
import { fetchContributionHistory } from "../src/writing/contributions/github";

vi.mock("../src/writing/contributions/github", () => ({ fetchContributionHistory: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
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

  it("lets an offline build use the last snapshot", async () => {
    vi.mocked(fetchContributionHistory).mockRejectedValue(new Error("offline"));
    const plugin = contributionSnapshot();
    const warning = vi.fn();
    const hook = plugin.buildStart;
    if (typeof hook !== "function") throw new Error("Missing build hook");
    await Reflect.apply(hook, { warn: warning }, []);
    expect(warning).toHaveBeenCalledWith(expect.stringContaining(snapshot.fetchedAt));
  });
});
