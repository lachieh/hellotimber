import { createRootRoute } from "@tanstack/react-router";
import { rootHead } from "../features/seo/site";
import { RootDocument } from "../features/shell/RootDocument";
import { RouteNotFound } from "../features/shell/RouteError";

export const Route = createRootRoute({
  head: rootHead,
  shellComponent: RootDocument,
  notFoundComponent: RouteNotFound,
});
