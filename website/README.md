# hellotimber website

The TanStack Start app composes the homepage firmware (`src/features/phone/firmware.ts`), the section
content records (`src/content/`), the canvas renderer and the 3D handset. The phone stage lives
once in `src/routes/_home/route.tsx`; each section's page is server-rendered, crawlable and
screen-reader reachable. The stock firmware runs in the emulator at `/experiments/nokia-emulator`.

Run from the monorepo root with mise Node 22:

```sh
mise exec -- vp install
mise exec -- vp run website#dev
mise exec -- vp check
mise exec -- vp run -r --no-cache test
mise exec -- vp run website#build
```

If a host shell hook overrides Node, use the absolute `mise which node` executable for
`node_modules/vite-plus/bin/vp`, with its directory first on PATH and `SHELL=/bin/sh`.
On a busy shared machine, `VITEST_MAX_WORKERS=2` limits test contention without changing tests.

In dev, the feedback dock appends each note to `.feedback/inbox.jsonl` and sends it to a T3 Code
thread with `t3 thread send`, which queues it as the thread's next turn. The thread is
`FEEDBACK_THREAD`, or `T3CODE_THREAD_ID` when an agent in T3 Code starts the server; set
`FEEDBACK_THREAD=off` to only write the file:

```sh
FEEDBACK_THREAD=<thread id> mise exec -- vp run website#dev
```

## How the code is organized

```
src/
├── routes/              one file per URL: its loader, head() and the page, composed from the folders below
│   ├── __root.tsx       the document: <html>, global.css, the not-found page
│   ├── _home/           route.tsx is the layout that keeps the handset mounted while its <Outlet />
│   │                    changes: /, /about, /writing, /experiments, /contact, /contact/chat,
│   │                    /games, /games/snake, /games/2048
│   ├── experiments.$experimentSlug.$.tsx   shared experiment detail route
│   ├── exp.$.tsx        redirects legacy experiment URLs
│   ├── writing/$slug.tsx
│   └── now.tsx, work.tsx, snake.tsx, api/sms.ts, rss[.]xml.ts, sitemap[.]xml.ts
├── features/
│   ├── home/            the portfolio page around the phone: layout, contents, exhibit, section pages
│   ├── experiments/     dependency discovery, registry and mount host
│   ├── phone/           homepage firmware, 3D slot, URL sync and SMS replies
│   └── writing/         the post pipeline: index, frontmatter, feed, reading layout
│       └── build/       the MDX compiler's plugins, run by Vite
├── posts/<slug>/        post.mdx and everything only that post uses: figures, data, images, models
├── dev/                 the dev server's tools: TanStack devtools and @hellotimber/dev-feedback, wired to the site
├── components/          every reusable UI element, styled with StyleX
│   ├── phone/           the LCD and keypad outside the 3D handset
│   └── controls/        controls specific to the website
├── content/             the section records, read by both the LCD and the HTML page
└── global.css           font files and the element reset: the only stylesheet
```

A test sits beside the file it tests (`view.ts`, `view.test.ts`).

### Where to make a change

- **A URL, redirect, loader or HTTP response:** `src/routes/`. The file name is the URL
  ([Start routing](https://tanstack.com/start/latest/docs/framework/react/guide/routing),
  [file naming](https://tanstack.com/router/latest/docs/framework/react/routing/file-naming-conventions)).
  A route file holds no styles and no logic beyond its loader: it composes.
- **Portfolio copy:** the section's record in `src/content/`.
- **What a route that fails shows:** `src/components/RouteError.tsx`, the router's default error
  component (`src/router.tsx`). A route that needs its own sets `errorComponent`.
- **How a piece of UI looks:** its component. Shared ones are in `src/components/`; one a single
  feature uses is in that feature's folder.
- **The homepage phone's menu or behaviour:** `src/features/phone/firmware.ts`. In that folder,
  `home-runtime.ts` starts the homepage phone with `@hellotimber/browser-phone/runtime`.
- **A post:** `src/posts/<slug>/post.mdx`. A figure only that post uses sits beside it and
  the post imports it. Shared StyleX tokens and instrument controls live in
  `@hellotimber/instrument-ui`. Tags a post doesn't import (`<Gallery>`, `<Screenshot>`, `<TLDR>`, links,
  headings) come from `src/features/writing/mdx-components.ts`.
- **A new post:** a new folder under `src/posts/` with a `post.mdx`. Its folder name is its slug.
- **An experiment:** add a marked workspace package from `../experiments/` to this app’s dependencies.
  The registry adds its page and handset entry. See [Experiments](../experiments/README.md).

### Rules

1. **Imports point one way:** `routes, dev → features, posts → components → content, tokens`.
   Nothing imports from `routes/`. Among the features, `home/`, the experiment host and a post may
   import `phone/`; nothing else crosses from one feature to another. Three imports
   go the other way, all to reach the posts: `features/writing/posts.ts` and `bodies.ts` find
   every `posts/*/post.mdx` by glob, `content/writing.ts` builds the Writing section's record
   from that index, and `seo.ts` reads it for post metadata and the sitemap.
2. **UI that two features use lives in `components/`.** One component family per file, named
   exports, no index files. Import from the file.
3. **Compose, don't configure.** A component takes children rather than a list of options. Parts
   that share state get it from a provider their root renders (`<CatalogueMain>` tells a
   `<Display>` inside it to align with the row; `<Figure>` catches its body's errors), so callers
   never thread handles or flags through props.
4. **No route factory, no page builder.** Section routes are short
   files that each compose `<SectionPage>`.
5. **A link to a page of the site goes through the router.** `RouteLink` for a route written in
   the code; `PageLink` for a post or experiment a content record names (a `SiteLink` in
   `content/links.ts`, which the phone's menu follows too). `TextLink` is for links off the site
   and to files. A route that is renamed then fails the typecheck wherever it is linked.
6. **What pages under one path share is a layout route:** a `route.tsx` in their folder that
   renders the shared frame around `<Outlet />` and declares the shared `head()`. A page tells its
   layout about itself with `staticData`, typed in
   `src/router.tsx`.

### Styling: StyleX

Every element is styled by its own StyleX classes, written beside its markup
([Thinking in StyleX](https://stylexjs.com/docs/learn/thinking-in-stylex)).

```tsx
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { color, media, page } from "../tokens.stylex";

const styles = stylex.create({
  label: {
    color: { default: color.ink2, ":hover": color.ink },
    fontSize: { default: page.label, [media.narrow]: "1rem" },
  },
  chosen: { fontWeight: 650 },
});

export function Label({
  chosen,
  style,
  children,
}: {
  chosen: boolean;
  style?: StyleXStyles;
  children: ReactNode;
}) {
  return <span {...stylex.props(styles.label, chosen && styles.chosen, style)}>{children}</span>;
}
```

- **Styles sit in the component's file**, in one `stylex.create` above the components. Names say
  what the element is or which state it's in (`row`, `chosen`), not what it looks like.
- **An element's styles come from its own classes.** No selector reaches a child, a sibling or a
  tag (`.list li`, `.figure button`). To style by context, in this order: pass a prop; read a
  context the compound root provides; or, where the state exists only in CSS (a parent's hover, an
  open `<details>`), `stylex.when.ancestor(":hover", marker)` with a marker from
  `stylex.defineMarker()` that the parent applies.
- **State is a condition in JavaScript** (`checked && styles.on`), not an attribute selector.
  Pseudo-classes and media queries are conditions inside the property's value.
- **No state changes a font weight.** Bold text is wider, so a current, chosen, hovered or focused
  item that gets heavier moves its own text and its neighbours'. Mark state with colour or a
  marker instead. `src/styles.test.ts` fails on a weight under a pseudo-class or in a namespace
  applied by a condition; a weight that marks what an element is, never its state, goes in its
  `WEIGHT_VARIANTS`.
- **Use the [catalogue grid](DESIGN.md#layout).** The website tokens define the type scale, field widths and baseline steps. Shared palette, margins and gutters come from Instrument UI. Variables a single feature needs go in a `*.stylex.ts`
  beside it (`defineVars` and `defineConsts` must be named exports of such a file). No
  `var(--name)` strings for tokens.
- **A component that callers place takes `style?: StyleXStyles`,** applied last. Never `className`.
- **Breakpoints are `media.narrow` and `media.wide`** (one column under 900px). In one value,
  later media conditions override earlier ones, so list them in the order CSS would.
- **Write longhands** (`paddingBlock`, `borderBottomWidth`, `backgroundImage`). A longhand always
  beats a shorthand whatever the order. `border` and its sides (`borderTop`, `borderInline`…),
  `background`, `animation` and `all` compile to nothing, silently; `src/styles.test.ts` fails
  on them.
- **A value that changes every frame** is a dynamic style (`bar: (width: string) => ({ width })`)
  or a custom property the script sets, never a rebuilt class.
- **Markup this code doesn't write** (a canvas a renderer creates, a package's component that takes
  `className`) gets `stylex.props(styles.x).className`.
- **Animations** are `stylex.keyframes`, with a `media.reducedMotion` condition where they move.
- **`global.css` stays the only stylesheet:** font files, the reset, `::selection`. The build
  appends StyleX's CSS to it in layers above the reset.
- **Tests find elements by role, label or text,** never by class.

## Deployment readiness

No deployment is performed by the plans. After approval to merge and deploy:

1. Content and profile/project URLs are sourced from Lachlan's public GitHub profile and history or supplied directly by him. There is no public email or CV yet.
2. Set `ANTHROPIC_API_KEY` in the Vercel project for live persona replies. Without it, SMS and
   Chat use the recorded canned responses. A live-model reply still needs an environment check.
3. Set `BUILD_HASH` to the deployed revision when building, for a stable per-build IMEI.
   Doom needs no step: the `build` script first downloads its package from the GitHub release
   CI published for the checkout's Doom inputs (`nokia-doom#fetch`), so Vercel's build needs no
   zig. This assumes the project builds with the `build` script (`vp run website#build`, or the
   package manager's `build`), not a bare `vp build`. Without the release the build warns and
   the site lists Snake II and 2048 only (plan 34 Task 7).
4. Build from `main` using the existing Nitro/Vercel integration (`website/vite.config.ts`);
   do not add a `vercel.json`. Verify the project's environment settings before release.
5. Smoke-test standby, each section route, a Contact link, Contact → Chat, both games in Games, a deep link
   and mobile after deployment.

The homepage phone's EEPROM and persona history persist under `hellotimber.home/…`, the
emulator's under `hellotimber.exp.nokia-emulator/…`. Only master mute belongs to
`hellotimber.settings`. Lights is a
session-only output gate and follows the firmware's timeout when enabled.

The plan 32 record (homepage firmware, section routes, emulator) is in
`docs/plans/32-catalogue-homepage-emulator-and-writing.md`.
