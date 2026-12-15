import { afterEach, expect, it, vi } from "vite-plus/test";
import type { PostHogConfig } from "posthog-js";
import { browserTelemetry } from "../src/browser";

const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  captureException: vi.fn(),
  captureLog: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: sdk }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("ignores missing keys and development servers", async () => {
  await browserTelemetry("website", "").start();
  await browserTelemetry("website", "phc_test").start();
  expect(sdk.init).not.toHaveBeenCalled();
});

it("starts once even if a route error arrives before the shell mounts", async () => {
  vi.stubEnv("DEV", false);
  vi.stubEnv("SSR", false);
  const client = browserTelemetry("website", "phc_test");
  const error = new Error("private");
  client.reportError(error);
  await client.start();
  expect(sdk.init).toHaveBeenCalledTimes(1);
  expect(sdk.captureException).toHaveBeenCalledWith(error);
  const options: PostHogConfig = sdk.init.mock.calls[0]![1];
  expect(options).toMatchObject({
    capture_pageview: "history_change",
    capture_exceptions: true,
    tracing_headers: expect.arrayContaining(["api.heywood.dev"]),
    trace_propagation_targets: ["https://api.heywood.dev"],
    capture_performance: { web_vitals: true },
    autocapture: false,
    session_recording: { maskAllInputs: true, recordBody: false, recordHeaders: false },
  });
});

it("keeps conversation data out of replay, events, exceptions and logs", async () => {
  vi.stubEnv("DEV", false);
  vi.stubEnv("SSR", false);
  const client = browserTelemetry("inbox", "phc_test");
  await client.start();
  client.track("reply sent");
  await vi.waitFor(() => expect(sdk.capture).toHaveBeenCalledWith("reply sent"));
  const options = sdk.init.mock.calls[0]![1];
  const url = "https://inbox.example/?thread=private#private";
  expect(options.session_recording.maskCapturedNetworkRequestFn({ name: url }).name).toBe(
    "https://inbox.example/",
  );
  const event = options.before_send({
    event: "$exception",
    properties: {
      $current_url: url,
      $exception_list: [{ type: "Error", value: "private" }],
      $set_once: { $initial_current_url: url },
    },
  });
  expect(event.properties.service).toBe("inbox");
  expect(JSON.stringify(event)).not.toContain("private");
  expect(options.logs.beforeSend({ body: "private" })).toBeNull();
});
