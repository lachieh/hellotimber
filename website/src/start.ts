import { createMiddleware, createStart } from "@tanstack/react-start";
import { observeRequest } from "@heywood.dev/telemetry/worker";

const telemetry = createMiddleware().server(({ request, next }) => {
  if (import.meta.env.DEV || !process.env.POSTHOG_KEY) return next();
  return observeRequest("website-server", process.env.POSTHOG_KEY, request, async () => next());
});

export const startInstance = createStart(() => ({ requestMiddleware: [telemetry] }));
