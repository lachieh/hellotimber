import { afterEach, expect, it, vi } from "vite-plus/test";
import { history } from "./fixtures/contribution-history";
import { getContributions } from "./functions";

vi.mock("./server", () => ({ getContributionHistory: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("refreshes the chart from the Pages API without accepting malformed monthly counts", async () => {
  vi.stubEnv("VITE_API_ORIGIN", "https://api.heywood.dev/");
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(history))
    .mockResolvedValueOnce(
      Response.json({ ...history, months: [{ month: "2012-01", count: -1 }] }),
    );
  vi.stubGlobal("fetch", request);
  const { signal } = new AbortController();
  expect(await getContributions({ signal })).toEqual(history);
  expect(request).toHaveBeenCalledWith(
    "https://api.heywood.dev/api/contributions",
    expect.objectContaining({ signal }),
  );
  await expect(getContributions({ signal })).rejects.toThrow("Invalid contribution history");
});
