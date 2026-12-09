# 35 — Experiments as packages

Every experiment becomes its own workspace package with one default export built by
`createExperimentRoute`. Any experiment package the website lists as a dependency appears at
`/experiments/<slug>`, on the /experiments page and in the phone's Experiments list, with no hand
list. Lachlan approved this design on 2026-12-09, including a typed sub-route router.

## Shape

```
packages/experiments/      @hellotimber/experiments — the contract: types, createExperimentRoute,
                           the sub-route matcher. Uses TanStack Router Core as a peer.
experiments/<slug>/        @hellotimber/experiment-<slug> — one experiment, a workspace member.
experiments/font-secret-mask/  stays a standalone prototype outside the workspace.
website/                   discovers experiment dependencies, routes and lists them.
```

`pnpm-workspace.yaml` adds `experiments/*` and `!experiments/font-secret-mask` (check pnpm honours
the exclusion; `vp install`, `vp check` and `vp run -r test` must still not touch the prototype).

## The contract (`@hellotimber/experiments`)

```ts
export default createExperimentRoute({
  title: "Scatman", // page heading
  row: "Scatman", // LCD list label (fits the 3310 list)
  datetime: "2026-12-01",
  summary: "…",
  description: "…", // entry text; description also feeds <meta>
  layout: "full-bleed", // or "page" (default): inside the site chrome
  routes: ["/", "/wall/$panel"] as const, // optional; default ["/"]
  async render({ element, signal, router }) {
    const { mount } = await import("./app"); // heavy code loads only when opened
    return mount(element, router); // cleanup function, or nothing
  },
});
```

- `createExperimentRoute<const T extends ExperimentDefinition>(def: T): T` returns its input with
  literal types kept. `slug` defaults to the package name without `@hellotimber/experiment-`; an
  explicit `slug` overrides it.
- `render(context)` runs on the client only. `context.element` is the experiment's to own;
  `context.signal` aborts when the page unmounts; the returned cleanup (sync or async) runs then
  too.
- `datetime` is the required publication date (`YYYY-MM-DD`). The website formats it for display.
- Only add options an existing experiment needs.

### The typed router

`context.router` is typed from the definition's `routes`. Patterns use `$name` segments (and an
optional trailing `$` splat, only if an experiment needs one). With `routes: ["/", "/wall/$panel"]`:

```ts
router.match;   // { route: "/"; params: {} } | { route: "/wall/$panel"; params: { panel: string } }
router.navigate({ to: "/wall/$panel", params: { panel: "3" } });
router.navigate({ to: "/" });                         // params not allowed when none exist
router.navigate({ to: "/wall/$panel" });              // type error: params.panel missing
router.navigate({ to: "/nope" });                     // type error: not a declared route
router.href({ to: "/wall/$panel", params: { panel: "3" } }); // "/experiments/scatman/wall/3"
router.subscribe((match) => { … });                   // same union as match; returns unsubscribe
router.basePath;                                      // "/experiments/scatman"
```

`navigate` takes `replace?: boolean`. Params are URL-encoded on the way out and decoded on the way
in. TanStack Router Core supplies path matching, interpolation and parameter inference. The website
adapts its history to the experiment router. The matcher has unit tests and the types have type tests (`expectTypeOf`) for each line above, including the errors
(`// @ts-expect-error`).

## Website

- A Vite plugin (beside `features/phone/build/local-games.ts`, same style) reads
  `website/package.json`, keeps dependencies whose `package.json` has
  `"hellotimber": { "experiment": true }`, and serves `virtual:experiments`: each default export
  imported, keyed by slug. Duplicate slugs fail with a message naming both packages. Only existing
  files are watched.
- `content/experiments.ts` derives the page entries and the LCD list from the registry. No hand
  list remains.
- Route `/experiments/$experimentSlug/$`: unknown slug → `notFound()`; a sub-path no declared
  route matches → `notFound()`; head/meta from the metadata; the mount host gives `render` its
  element, signal and a router implemented on TanStack's history (back/forward update `match` and
  notify subscribers). Navigating to another experiment unmounts the first.
- `/exp/*` redirects to `/experiments/*`; the old routes and their `content/links.ts` entries go.

## Migration

Move all four: `nokia-emulator`, `hellotimber-website-2017` (slug kept so old links redirect
one-to-one), `scatman`, `scatman-chimera`, each with its tests, assets and scripts. Scatman's audio
render tasks become tasks of their experiment package (update AGENTS.md "Rendered audio"); the
freshness tests keep passing; the vendored `chimera/` keeps its formatter and linter exclusions and
its README. Serve audio and assets from the package (imported asset URLs), not `website/public`.
If one cannot move cleanly, leave it working where it is and report why.

## Docs

AGENTS.md (layout; boundary rules: `experiments` has no internal deps, an experiment package may
depend on `experiments` and any package the website may, the website depends on experiment
packages through the registry only), VISION.md's section→route map, `website/README.md`,
`experiments/README.md` (workspace experiments and standalone prototypes), and a README in
`packages/experiments` showing a new experiment in a few steps.

## Done when

- `vp check`, `vp run -r test` (website may need `--maxWorkers 2`) and `vp run website#build` pass.
- In a browser on the dev server: /experiments lists all four; each opens and cleans up when left;
  a declared sub-route works with back/forward and an undeclared one 404s; an `/exp/*` link
  redirects; the phone's Experiments list shows all four and opens them.
