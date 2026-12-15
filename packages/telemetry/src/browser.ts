import type { PostHog, PostHogConfig } from "posthog-js";

type App = "website" | "inbox";
type Action =
  | "phone ready"
  | "chat sent"
  | "reply sent"
  | "thread opened"
  | "thread archived"
  | "thread restored"
  | "thread blocked"
  | "thread unblocked"
  | "alerts enabled"
  | "alerts disabled";

function cleanUrl(url: string) {
  return url.split(/[?#]/, 1)[0]!.replace(/\/threads\/[a-f0-9]{64}/g, "/threads/:id");
}

// PostHog also nests URLs inside initial attribution, session entry and Web Vitals.
function scrub(properties: Record<string, unknown>) {
  for (const [key, value] of Object.entries(properties)) {
    if (typeof value === "string" && /^https?:\/\//.test(value)) properties[key] = cleanUrl(value);
    else if (value && typeof value === "object") scrub(value as Record<string, unknown>);
  }
}

function config(service: App): Partial<PostHogConfig> {
  return {
    api_host: "https://us.i.posthog.com",
    defaults: "2026-08-30",
    capture_pageview: "history_change",
    capture_pageleave: true,
    capture_performance: { web_vitals: true, web_vitals_attribution: false, network_timing: false },
    capture_exceptions: true,
    tracing_headers:
      service === "website"
        ? ["api.heywood.dev", "inbox.heywood.dev", "heywood.dev"]
        : ["inbox.heywood.dev"],
    trace_propagation_targets: service === "website" ? ["https://api.heywood.dev"] : [],
    person_profiles: "never",
    cross_subdomain_cookie: false,
    disable_surveys: true,
    autocapture: false,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    mask_personal_data_properties: true,
    custom_personal_data_properties: ["thread", "token", "code"],
    enable_recording_console_log: false,
    disable_session_recording: false,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: "*",
      blockSelector: "[data-private], #conversation, [aria-live], canvas, iframe, input, textarea",
      recordHeaders: false,
      recordBody: false,
      captureCanvas: { recordCanvas: false },
      maskCapturedNetworkRequestFn: (request) => ({ ...request, name: cleanUrl(request.name) }),
    },
    logs: {
      serviceName: service,
      captureConsoleLogs: false,
      beforeSend: (record) =>
        record.attributes?.service === service
          ? {
              ...record,
              attributes: { service, "url.full": cleanUrl(location.href) },
            }
          : null,
    },
    before_send(event) {
      if (!event || event.event === "$snapshot") return event;
      const properties = event.properties;
      properties.service = service;
      if (event.event === "$exception") {
        // Thrown values can include response text. Keep the error class and source locations.
        for (const exception of properties.$exception_list ?? []) {
          exception.value = exception.type;
        }
        delete properties.$exception_message;
        delete properties.$exception_steps;
      }
      scrub(properties);
      return event;
    },
  };
}

export function browserTelemetry(service: App, key: string | undefined) {
  let client: Promise<PostHog | undefined> | undefined;
  function start() {
    if (!key?.startsWith("phc_") || import.meta.env.DEV || import.meta.env.SSR) return;
    // Install the fetch patch during init, without waiting for a separate CDN script.
    return (client ??= Promise.all([
      import("posthog-js"),
      import("posthog-js/dist/tracing-headers").catch(() => undefined),
    ])
      .then(([{ default: sdk }]) => {
        sdk.init(key, config(service));
        sdk.captureLog({ body: "app started", attributes: { service } });
        return sdk;
      })
      .catch(() => undefined));
  }
  function track(action: Action) {
    void start()
      ?.then((sdk) => {
        sdk?.capture(action);
        sdk?.captureLog({ body: action, attributes: { service } });
      })
      .catch(() => undefined);
  }
  function reportError(error: unknown) {
    void start()
      ?.then((sdk) => {
        sdk?.captureException(error);
        sdk?.captureLog({ body: "application error", level: "error", attributes: { service } });
      })
      .catch(() => undefined);
  }
  return { start, track, reportError };
}
