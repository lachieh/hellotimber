import { createExperimentPaths, rootRoutes } from "@hellotimber/experiments";
import experiments from "virtual:experiments";

export function experimentPathMatches(slug: string, basePath: string, pathname: string) {
  const definition = experiments.get(slug);
  return (
    definition !== undefined &&
    createExperimentPaths(basePath, definition.routes ?? rootRoutes).match(pathname) !== undefined
  );
}

export { experiments };
