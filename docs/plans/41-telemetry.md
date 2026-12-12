# 41. PostHog telemetry

- [x] Share browser and Worker reporting in `@heywood.dev/telemetry`. Use
      `posthog-js` for browser analytics, Web Vitals, masked replay and errors.
      Send Worker events, exceptions and structured logs over HTTP.
- [x] Instrument the portfolio and inbox, the TanStack server, both workerd
      handlers, background refresh, push delivery and the notification service worker.
      Keep message content, thread IDs, credentials and request bodies private.
- [x] Wire the public project key through CI. Verify masking, failure isolation,
      both application test suites, both site builds, inbox build and `vp check --fix`.
