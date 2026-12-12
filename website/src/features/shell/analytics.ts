import { browserTelemetry } from "@heywood.dev/telemetry/browser";

export const { start, track, reportError } = browserTelemetry(
  "website",
  import.meta.env.VITE_POSTHOG_KEY,
);
