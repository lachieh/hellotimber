import { expect, expectTypeOf, it } from "vite-plus/test";
import { createExperimentPaths, createExperimentRoute } from "../src/index";

const metadata = {
  datetime: "2026-12-01" as const,
  title: "Gallery",
  row: "Gallery",
  summary: "Panels",
  description: "Panels",
};

it("infers the router from the declared routes", () => {
  const definition = createExperimentRoute({
    ...metadata,
    routes: ["/", "/wall/$panel"],
    render({ router }) {
      type Match =
        | { route: "/"; params: {} }
        | { route: "/wall/$panel"; params: { panel: string } };
      expectTypeOf(router.match).toEqualTypeOf<Match>();
      expectTypeOf(router.href({ to: "/wall/$panel", params: { panel: "3" } })).toBeString();
      expectTypeOf(router.basePath).toBeString();
      expectTypeOf(
        router.subscribe((match) => expectTypeOf(match).toEqualTypeOf<Match>()),
      ).toEqualTypeOf<() => void>();
      router.navigate({ to: "/wall/$panel", params: { panel: "3" }, replace: true });
      router.navigate({ to: "/" });
      // @ts-expect-error The path requires a panel.
      router.navigate({ to: "/wall/$panel" });
      // @ts-expect-error The path is undeclared.
      router.navigate({ to: "/nope" });
      // @ts-expect-error The root takes no parameters.
      router.navigate({ to: "/", params: {} });
      // @ts-expect-error An extra parameter is invalid even in an inferred object.
      router.navigate({ to: "/wall/$panel", params: { panel: "3", extra: "4" } });
      // @ts-expect-error The path requires a panel.
      router.href({ to: "/wall/$panel" });
      // @ts-expect-error The path is undeclared.
      router.href({ to: "/nope" });
      // @ts-expect-error The root takes no parameters.
      router.href({ to: "/", params: {} });
      // @ts-expect-error The path only takes a panel.
      router.href({ to: "/wall/$panel", params: { panel: "3", extra: "4" } });
    },
  });
  expectTypeOf(definition.datetime).toEqualTypeOf<"2026-12-01">();
  expectTypeOf(definition.routes).toEqualTypeOf<readonly ["/", "/wall/$panel"]>();

  createExperimentRoute({
    ...metadata,
    render({ router }) {
      expectTypeOf(router.match.route).toEqualTypeOf<"/">();
      // @ts-expect-error Only root is declared by default.
      router.href({ to: "/wall" });
    },
  });
});

it("requires an ISO publication date", () => {
  const { datetime: _datetime, ...undated } = metadata;
  // @ts-expect-error The publication date is required.
  createExperimentRoute({ ...undated, render() {} });
  // @ts-expect-error Display labels do not belong in the metadata.
  createExperimentRoute({ ...metadata, datetime: "Dec 2026", render() {} });
});

it("matches only declared subpaths and round-trips encoded params", () => {
  const paths = createExperimentPaths("/experiments/gallery", ["/", "/wall/$panel", "/wall/all"]);
  const href = paths.href("/wall/$panel", { panel: "a/b %é" });
  expect(href).toBe("/experiments/gallery/wall/a%2Fb%20%25%C3%A9");
  expect(paths.match(href)).toEqual({ route: "/wall/$panel", params: { panel: "a/b %é" } });
  expect(paths.match("/experiments/gallery/wall/all")).toEqual({ route: "/wall/all", params: {} });
  expect(paths.match("/experiments/gallery/")).toEqual({ route: "/", params: {} });
  expect(paths.match("/experiments/gallery/wall/all/extra")).toBeUndefined();
  expect(paths.match("/experiments/gallery-other")).toBeUndefined();
  expect(paths.match("/experiments/gallery/wall/%FF")).toBeUndefined();
});
