import type { RootRouteOptions } from "@tanstack/react-router";

type RouteHead = Awaited<ReturnType<NonNullable<RootRouteOptions["head"]>>>;

export type HeadMeta = NonNullable<RouteHead["meta"]>;
export type HeadLink = NonNullable<NonNullable<RouteHead["links"]>[number]>;
export type HeadScript = NonNullable<NonNullable<RouteHead["scripts"]>[number]>;

export function titleAndDescription(title: string, description: string): HeadMeta {
  return [{ title }, { name: "description", content: description }];
}
