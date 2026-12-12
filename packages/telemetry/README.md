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

The SDK adds tracing headers for first-party API requests after initialization.
Valid anonymous PostHog IDs connect logs and events to the browser session.
Requests without those headers and background jobs use the service name.
Authentication never depends on these IDs.

Use `observeJob` for background work. Pass the workerd context to extend the
request lifetime without blocking the response. The inbox service worker passes
the returned promise to `event.waitUntil`. Delivery is best effort.
