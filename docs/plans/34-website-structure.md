# 34 — Website structure and StyleX

Reorganize `website/` so its layout explains itself, and move every stylesheet to StyleX. Public
URLs, server responses, the handset's lifetime and how each page looks all stay the same. The
standalone phone packages under `packages/` are not touched.

The structure, the dependency rules and the StyleX conventions are in
[website/README.md](../../website/README.md#how-the-code-is-organized). Read that section before
any task below; it is the standard the work is reviewed against.

## Phase 1: structure and foundation (done)

- [x] Move files to the structure in the README: `home/phone/` for the homepage's handset (it and
      `phone/` no longer import each other), `experiments/`, `writing/build/` for the MDX
      compiler's plugins, shared UI in `components/`, tests beside what they test.
- [x] A post is a folder: `writing/posts/<slug>/post.mdx` with its figures, data, images and models.
      The post imports its own figures; `writing/mdx-components.ts` holds only what every post gets.
- [x] StyleX in the build, dev server and tests. `tokens.stylex.ts` holds the palettes and type.
      `global.css` is fonts, the reset (Tailwind is removed) and `::selection`.
- [x] First StyleX components: `Catalogue`, `Masthead`, `CatalogueMain`, `Display`, `Standfirst`,
      `SpecSheet`, `Spec`, `TextLink`, `RouteLink`, `Kbd`, `VisuallyHidden`, `focus.ring`.

## Phase 2: convert each area to StyleX

Six areas, converted in parallel, each in its own checkout. An area is done when none of its
elements carries an old class name, its rules are gone from the old stylesheets, and its pages
compare clean against the baseline.

### What "the same" means, and how to check it

`/tmp/ht34/baseline` is a production build from before any StyleX. From the repository root of
your checkout:

```sh
/tmp/ht34/tools/check.sh <your-port> [options] [route ...]
```

It builds the website, serves it, and compares each route with the baseline at 1440×900 and
390×844, element by element: position in its parent, size, and every computed style, including
`::before`, `::after` and `::marker`. Elements are matched by their place in the DOM, so class
names don't matter, and an added, removed or reordered element is reported. It prints `same` or
the differing properties per element and exits non-zero on any difference.

- `--scope "css"` compares only subtrees rooted at matching elements; `--skip "css"` compares a
  matching element but not what's inside it. Selectors must match in both builds, so use tags,
  roles and attributes that exist in both, never class names.
- `--pre "js"` runs a script in the page before measuring: open a panel, click a tab, focus a
  control, set `document.querySelector("details").open = true`.
- `--only desk` or `--only phone` for one viewport; `--max n` for more groups.

The comparison sees only the state the page loads in. Hover, focus, pressed, checked, open,
disabled, `:target` and reduced-motion styles need you to read the old rule and port it exactly,
then check the important ones with `--pre`.

Keep the DOM as it is: same elements, same order, same attributes other than `class` and `data-*`
attributes that existed only for styling. Where a wrapper has to go or come, say so in your report.

### Rules for the conversion

1. Follow the README's StyleX conventions exactly. Start by reading
   `src/components/Catalogue.tsx`, `Display.tsx`, `SpecSheet.tsx`, `Link.tsx` and
   `src/tokens.stylex.ts`: they are the pattern.
2. The old stylesheets sit in `@layer legacy`, under StyleX's layers, so an element's StyleX styles
   always beat an old rule that still matches it. Delete each old rule as you port it. Leave rules
   another area owns alone.
3. An old selector that styles a descendant or a tag (`.post-body h2`, `.cat a`, `.emu-keys kbd`)
   becomes styles on that element itself. If the element is rendered by another component, that
   component gets the styles, or takes them through its `style` prop.
4. Where an old rule you don't own still selects through an element you converted, keep its old
   class on it with `withLegacyClass(stylex.props(...), "old-class")` (`src/legacy-class.ts`) and
   list it in your report. Use this only for that.
5. Shared UI goes in `src/components/`, one family per file, named exports. If two of your
   components repeat the same styled element, it is a component. Don't build a generic `Box`,
   `Stack` or `Text`.
6. Compound components share state through context their root provides, not through props drilled
   by the caller.
7. Code that finds elements by class name (`querySelector(".post-side__content")`) uses a ref, or a
   `data-*` attribute that exists for that behaviour.
8. Don't edit `tokens.stylex.ts`, `global.css` (except where your task says), `package.json`, the
   lockfile, `routeTree.gen.ts`, or a component in `src/components/` that another area or Phase 1
   wrote. If one of them needs changing, say what and why in your report.
9. Behaviour, copy, markup semantics and accessibility attributes don't change. Tests assert
   behaviour through roles, labels and text; fix a test that asserted a class name to do that.
10. Comments say why something is the way it is. Carry over the ones in the old CSS that still
    apply, beside the style they explain. Don't narrate the migration in code.

### Verification for every area

```sh
mise exec -- vp install
mise exec -- vp check --fix           # repeat until it changes nothing
mise exec -- vp run website#test
/tmp/ht34/tools/check.sh <port> <your routes>
```

Then commit on your branch (`refactor(website): …`, no AI attribution, `git commit --no-verify`
after the checks pass) and report: the branch and commit, what you built, each difference the
comparison still shows and why, every `withLegacyClass` you left, and anything you had to leave
undone.

### Areas

Three old rule sets were removed or narrowed before the areas began, so every checkout shows what
they did and each area ports its share:

- `catalogue.css` no longer styles every `a`, `kbd` and focus ring under `.cat`, or zeroes margins
  and list styles there. Links become `<TextLink>` or `<RouteLink>`, keycaps `<Kbd>`, and every
  link, button and `<summary>` on a catalogue page takes `focus.ring` (`components/focus.ts`). A
  focus ring never shows in the comparison: check each interactive element by hand.
- With the `.cat` margin reset gone, an old declaration it used to override now applies (a
  `margin` on a `p`, say). The baseline is the truth: port the computed result, not the old rule.
- The prose rules in `writing.css` (`.post-body strong`, `pre`, `code`, `table`, `blockquote`,
  `li::marker`, `h2`, `h3`) no longer reach inside a `<figure>`. A figure styles its own.

- [x] **Home** (port 4321). `src/home/**`, `src/routes/_home.tsx`, `src/routes/_home/**`,
      `home.css`, and the `.phone-*` rules in `global.css`. Routes `/`, `/about`, `/work`,
      `/writing`, `/experiments`, `/contact`, `/chat`, `/snake`.
- [x] **Reading layout and prose** (port 4322). `src/writing/*.tsx`, `use-post-*.ts`,
      `mdx-components.ts`, `build/remark-alerts.ts`, `build/mdx-plugins.ts`,
      `components/Callout.tsx`; in `writing.css`, everything before "Figures" except the
      full-width viewport rules, plus the post rules under "Narrow screens". Route
      `/writing/how-i-built-a-nokia-3310`, compared with `--skip figure`.
- [x] **Figure kit and the LCD figures** (port 4323). `components/Figure.tsx`,
      `FigureBoundary.tsx`, `Choices.tsx`, `components/phone/**`; in the post's folder `LiveLcd`,
      `KeyReplay`, `StateMachine`, `GoldenViewer`, `ManualVsGolden` and their modules; their rules
      in `writing.css`. Same route, compared with `--scope` on those figures.
- [x] **Galleries and the post's other figures** (port 4324). `components/Gallery.tsx`,
      `Screenshot.tsx`, `FullWidthViewport.tsx`; in the post's folder `CommitHistory`,
      `ReferenceGrid`, `ModelHistory`, `ModelStage`, `RevealScrubber`, `RevealStage`,
      `contributions/` and their modules; `commit-history.css`, `reference-grid.css` and their
      rules in `writing.css`; `src/routes/writing/$slug.tsx`. Same route, `--scope` on those figures.
- [x] **Experiments** (port 4325). `src/experiments/**`, `components/ExperimentFrame.tsx`,
      `components/controls/**`, `experiment-frame.css`, `emulator.css`, `website-2017.css`,
      `src/routes/exp/**`. Routes `/exp/nokia-emulator`, `/exp/hellotimber-website-2017`.
- [x] **Dev tools** (port 4326). `src/dev/**`, `feedback.css`. These exist only on the dev server,
      so they are checked there by hand and by screenshot.

## Phase 3: integrate (done)

- [x] Merge the six areas. Delete `catalogue.css`, `writing.css`, the legacy block in `global.css`,
      `legacy-class.ts` and `Figure`'s `kind` prop. `global.css` is the only stylesheet.
- [x] Compare every route against the baseline at both widths. Nine catalogue routes and the post
      compare `same`. Three differ, all understood: - `/exp/nokia-emulator` and `/exp/hellotimber-website-2017`: `scrollbar-width` and a
      zero-duration `transition-property` on icon paths and the 3D stage's internals. The old
      `.exp *` and `.emu *` rules reached them; they can neither scroll nor animate. - the not-found page: its link is underlined now (see Decisions).
- [x] `mise exec -- vp check --fix`, `mise exec -- vp run website#test` (204 tests),
      `mise exec -- vp run website#build`.
- [x] `AGENTS.md`, `VISION.md`, `website/PRODUCT.md` and `website/DESIGN.md` name the new paths.

Not compared, because nothing renders them or the tool can't see them: `StateMachine` (in no post),
hover and focus states beyond the ones each area checked by script, and what the WebGL canvases
draw.

## Phase 4: features, posts and layout routes (done)

Paths in the phases above are the ones in use at the time; these moves came after.

- [x] `src/features/phone/` merges `src/phone/` and `src/home/phone/`. The homepage's runtime is
      `home-runtime.ts` beside the shared `runtime.ts`. `src/features/writing/` is the post
      pipeline, and posts are `src/posts/<slug>/`.
- [x] The keyboard map is `components/phone/keyboard.ts`, beside the keypad and LCD that use it,
      and `highlightedSection` is in `features/phone/routes.ts`, so components don't import a
      feature and the phone doesn't import the homepage.
- [x] `routes/exp/route.tsx` is a layout route: it renders the instrument frame and declares the
      experiment fonts once, and each experiment's title is its route's `staticData`. `/exp` still
      answers 404. The home layout is `routes/_home/route.tsx`; `/now` redirects from
      `routes/now.tsx`, outside the layout it never rendered.

- [x] `home/` and `experiments/` are in `src/features/` too.
- [x] The feedback picker and editorial review are the package `@heywood.dev/dev-feedback`
      (`packages/dev-feedback/`), with no router and nothing of the site in it. `website/src/dev/`
      keeps the wiring: which page is under review, and the site's frontmatter and remark plugins
      for the check an edit has to pass.
- [x] The router has a default error component, `components/RouteError.tsx`. It takes the colours
      of where it lands, so it reads in the homepage's column, in the instrument frame and alone.

- [x] Changes from a review against TanStack's own agent skills (`pnpm exec intent list`): links
      to posts and experiments go through the router, typed (`SiteLink`, `PageLink`); the phone
      bridge states what it needs of the router (`RouterPort`) and the registered router has to
      fit it; the emulator route is `ssr: false` with a `pendingComponent`; preloaded loader data
      keeps the router's default freshness; the home layout reads the rendered match; the devtools
      packages are dev dependencies. Not taken: turning off `verbatimModuleSyntax`, which the
      Start skill advises without saying why, and no leak was found in the build.

## Decisions

- **Tailwind is removed.** Only its reset was in use. `global.css` carries the same reset in
  `@layer reset`.
- **`@tanstack/react-start` is pinned to 1.169.5** in the catalog. 1.170.0 needs a newer Vitest
  than the pinned vite-plus-test 0.1.24 and `vp test` fails at startup. Unpin both together.
- **Browser targets** are declared in `website/package.json` (`browserslist`), matching Vite's
  defaults. Without them StyleX's CSS pass rewrites `oklch()` colours as `lab()`.
- **A post's images and models are imported from its folder,** not served from `public/`. Their
  URLs are now hashed build assets.
- **A post owns its data.** The post route no longer loads GitHub contributions for every post.
  `CommitHistory` renders from the build-time snapshot and refreshes in the browser, so the HTML
  a crawler gets carries the snapshot's numbers, not ones up to an hour old.
- **`<Figure>` catches its body's errors.** A figure component composes `<Figure>` around a body
  component that owns the hooks, so no registry has to wrap figures in boundaries.
- **The not-found page's link is underlined.** The old reset removed its underline by accident.

Framework references: [Start routing](https://tanstack.com/start/latest/docs/framework/react/guide/routing),
[Router file naming](https://tanstack.com/router/latest/docs/framework/react/routing/file-naming-conventions),
[Thinking in StyleX](https://stylexjs.com/docs/learn/thinking-in-stylex). The project's
pinned-version notes are [Integration Notes §3](../specs/integration-notes.md#3-tanstack-start--client-only-3d).
