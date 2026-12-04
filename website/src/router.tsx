import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import type { Experiment } from "./components/ExperimentFrame";
import { RouteError } from "./components/RouteError";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    defaultErrorComponent: RouteError,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
  /** What a route says about itself to the layout above it. */
  interface StaticDataRouteOption {
    /** An experiment's line in the instrument frame (`routes/exp/route.tsx`). */
    experiment?: Experiment;
  }
}
