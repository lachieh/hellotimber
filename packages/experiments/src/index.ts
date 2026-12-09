import {
  BaseRootRoute,
  BaseRoute,
  RouterCore,
  createNonReactiveMutableStore,
  createNonReactiveReadonlyStore,
  getRouteSegments,
  interpolatePath,
  type ResolveParams,
} from "@tanstack/router-core";

export const rootRoutes = ["/"] as const;

type Params<Path extends string> = { [Key in keyof ResolveParams<Path>]: ResolveParams<Path>[Key] };

export type ExperimentMatch<Path extends string> = Path extends string
  ? { route: Path; params: Params<Path> }
  : never;

type Destination<Path extends string> = Path extends string
  ? { to: Path } & (keyof Params<Path> extends never
      ? { params?: never }
      : {} extends Params<Path>
        ? { params?: Params<Path> }
        : { params: Params<Path> })
  : never;

type ExactDestination<Input extends { to: string }> = Input extends { params: infer Values }
  ? Exclude<keyof Values, keyof Params<Input["to"]>> extends never
    ? unknown
    : never
  : unknown;

export interface ExperimentRouter<Path extends string> {
  readonly basePath: string;
  readonly match: ExperimentMatch<Path>;
  href<const Input extends Destination<Path>>(destination: Input & ExactDestination<Input>): string;
  navigate<const Input extends Destination<Path> & { replace?: boolean }>(
    destination: Input & ExactDestination<Input>,
  ): void;
  subscribe(this: void, listener: (match: ExperimentMatch<Path>) => void): () => void;
}

export interface ExperimentMetadata {
  slug?: string;
  title: string;
  row: string;
  /** Publication date in ISO format (YYYY-MM-DD). */
  datetime: `${number}-${number}-${number}`;
  summary: string;
  description: string;
  layout?: "page" | "full-bleed";
  subtitle?: string;
  writeUp?: { slug: string; label: string };
}

type Cleanup = () => void;
export interface ExperimentContext<Path extends string> {
  element: HTMLElement;
  signal: AbortSignal;
  router: ExperimentRouter<Path>;
}

export interface ExperimentDefinition<Routes extends readonly string[]> extends ExperimentMetadata {
  routes?: Routes;
  render(context: ExperimentContext<Routes[number]>): Cleanup | void | Promise<Cleanup | void>;
}

export function createExperimentRoute<
  const Routes extends readonly string[] = typeof rootRoutes,
  const Definition extends ExperimentDefinition<Routes> = ExperimentDefinition<Routes>,
>(definition: Definition & ExperimentDefinition<Routes>): Definition {
  return definition;
}

export function createExperimentPaths<const Routes extends readonly string[]>(
  basePath: string,
  routes: Routes,
) {
  const root = new BaseRootRoute();
  const routeTree = root.addChildren(
    routes.map((path) => new BaseRoute({ path, getParentRoute: () => root })),
  );
  const core = new RouterCore({ routeTree, basepath: basePath, isServer: true }, () => ({
    createMutableStore: createNonReactiveMutableStore,
    createReadonlyStore: createNonReactiveReadonlyStore,
    batch: (callback) => callback(),
  }));
  const patterns = new Set<string>(routes);

  return {
    basePath,
    match(pathname: string): ExperimentMatch<Routes[number]> | undefined {
      if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) return;
      try {
        const [, params, route] = core.getMatchedRoutes(pathname.slice(basePath.length) || "/");
        if (route && patterns.has(route.fullPath) && !("**" in params)) {
          // TanStack's untyped match is backed by the same declared patterns as the public union.
          return { route: route.fullPath, params: { ...params } } as ExperimentMatch<
            Routes[number]
          >;
        }
      } catch (error) {
        if (!(error instanceof URIError)) throw error;
      }
    },
    href(to: Routes[number], params: Record<string, unknown> = {}): string {
      const route = core.routesByPath[to];
      if (!route) throw new Error(`Undeclared experiment route: ${to}`);
      const segments = getRouteSegments(route);
      return to === "/"
        ? basePath
        : basePath + (segments ? interpolatePath(to, segments, params) : to);
    },
  };
}
