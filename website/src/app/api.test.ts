import { afterEach, expect, it, vi } from "vite-plus/test";
import { start } from "../features/shell/analytics";

vi.mock("../features/shell/analytics", () => ({ start: vi.fn() }));
afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("uses PostHog's patched fetch even on the first Pages request", async () => {
  const { readApi } = await import("./api");
  vi.stubEnv("VITE_API_ORIGIN", "https://api.heywood.dev");
  const initial = vi.fn(async () => Response.json("initial"));
  const instrumented = vi.fn(async () => Response.json("instrumented"));
  vi.stubGlobal("fetch", initial);
  vi.mocked(start).mockImplementationOnce(async () => {
    await Promise.resolve();
    vi.stubGlobal("fetch", instrumented);
    return undefined;
  });
  expect(await readApi("stats")).toBe("instrumented");
  expect(initial).not.toHaveBeenCalled();
});

it("still sends requests when analytics never loads", async () => {
  vi.useFakeTimers();
  const { readApi } = await import("./api");
  vi.stubEnv("VITE_API_ORIGIN", "https://api.heywood.dev");
  vi.mocked(start).mockReturnValueOnce(new Promise(() => {}));
  vi.stubGlobal("fetch", async () => Response.json("ok"));
  const result = readApi("stats");
  await vi.advanceTimersByTimeAsync(1000);
  expect(await result).toBe("ok");
  expect(await readApi("contributions")).toBe("ok");
});
