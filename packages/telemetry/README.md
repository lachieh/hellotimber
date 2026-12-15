# @heywood.dev/telemetry

Browser and Worker adapters for PostHog US. Both work from TypeScript source.
The Worker entry uses Web APIs and bundles independently of the browser SDK.

## Browser

In a Vite app, create one client per app and call `start` on mount. It also
starts on the first action or caught error, even if a child mounts first.

```ts
import { browserTelemetry } from "@heywood.dev/telemetry/browser";

const telemetry = browserTelemetry("inbox", import.meta.env.VITE_POSTHOG_KEY);
void telemetry.start();
telemetry.track("thread opened");
```

Only production browser builds with a project key send data. Events include
page views, page leaves, Web Vitals, named actions and exceptions. The SDK
sends structured application logs. Use the `service` property or log service
name to separate `website` and `inbox`. The SDK persists anonymous IDs per host.

Enable session recording in the PostHog project. Replay masks text and inputs
and excludes canvases, live regions, conversations, frames and elements marked
`data-private`. Mark new private UI at its container. Keep console collection,
network payloads and canvas capture off. Never put user content in an action,
attribute, log body or URL path. Exceptions retain their type and source locations.

## Workers

```ts
import { observeRequest } from "@heywood.dev/telemetry/worker";

export default {
  fetch(request, env, ctx) {
    return observeRequest("api", env.POSTHOG_KEY, request, async () => new Response("ok"), ctx);
  },
};
```

An `http request` event and an OpenTelemetry log share `request_id`, `service`,
`operation`, `status` and `duration_ms`. A successful health check is silent.
The route allowlist replaces thread IDs and collapses unknown paths to
`other`. Successful API writes also emit named action events. These count
accepted requests, including successful retries. Failures that throw and
responses with status 500 or above produce an additional `$exception`.

The website loads the SDK’s tracing extension with PostHog and gives it up to
500 ms on the first API call. The SDK sends `traceparent` to `https://api.heywood.dev`.
Each Worker request continues a valid W3C trace or starts a new one. Jobs start
their own traces. Logs carry the span’s `traceId` and `spanId`, and events and
exceptions carry `$trace_id` and `$span_id`. The Worker sends sampled spans to
PostHog’s OTLP traces endpoint.

The Worker validates the anonymous UUIDs in `x-posthog-session-id` and
`x-posthog-distinct-id` independently. Logs and spans include each available
ID as `sessionId` or `posthogDistinctId`. Background jobs, CORS preflights
and requests without the SDK have no browser IDs. Events without a distinct
ID use the service name. Authentication never depends on these headers.

Use `observeJob` for background work. Pass the workerd context to extend the
request lifetime without blocking the response. The inbox service worker passes
the returned promise to `event.waitUntil`. Delivery is best effort.
