# heywood.dev website

The TanStack Start app composes the homepage firmware (`src/features/phone/firmware.ts`), the section
content records (`src/features/*/content.ts`), the canvas renderer and the 3D handset. The phone stage lives
once in `src/routes/_home/route.tsx`; each section's page is server-rendered, crawlable and
screen-reader reachable. The stock firmware runs in the emulator at `/experiments/nokia-emulator`.

Run from the monorepo root with mise Node 22:

```sh
mise exec -- vp install
mise exec -- vp run website#dev
mise exec -- vp check
mise exec -- vp run -r test
mise exec -- vp run website#build
```

For just the site, use `mise exec -- vp run website#test`. See [Tests](../README.md#tests)
for cache diagnostics and how to force a fresh run.

If a host shell hook overrides Node, use the absolute `mise which node` executable for
`node_modules/vite-plus/bin/vp`, with its directory first on PATH and `SHELL=/bin/sh`.
On a busy shared machine, `VITEST_MAX_WORKERS=2` limits test contention without changing tests.

In dev, the feedback dock appends each note to `.feedback/inbox.jsonl` and sends it to a T3 Code
thread with T3 Code's own `t3` (`~/.t3/bin/t3`, or `T3CODE_CLI_PATH`), which matches the running
app, and `t3 thread send` queues it as the thread's next turn. The thread is
`FEEDBACK_THREAD`, or `T3CODE_THREAD_ID` when an agent in T3 Code starts the server; set
`FEEDBACK_THREAD=off` to only write the file:

```sh
FEEDBACK_THREAD=<thread id> mise exec -- vp run website#dev
```

Add `--host` to reach the dev server from a phone on the same network. Without
`STATUS_INGEST_KEY`, the dev server makes a key on first start and keeps it in
`website/.data/dev-ingest-key` (gitignored), so local status pushes keep working across restarts.

## How the code is organized

```
src/
├── app/                 site identity, font declarations and global reset
├── routes/              file routes that compose features
├── features/
│   ├── shell/           catalogue chrome, contents, error pages and router links
│   ├── sections/        section shapes, menu order and date formatting
│   ├── home/            the shared phone layout, spreads and section pages
│   ├── about/           biography, projects and people
│   ├── contact/         contact and chat content
│   ├── games/           game records and keyboard guides
│   ├── experiments/     content, discovery, registry and mount host
│   ├── phone/           firmware, handset, keypad, LCD, URL sync and SMS replies
│   ├── seo/             site metadata, structured data and sitemap paths
│   ├── writing/         content, posts, feed, reading layout and MDX build
│   └── dev/             development-only tools and editorial MDX inspection
└── posts/<slug>/        post.mdx, figures, data, images and models
```

A test sits beside the file it tests (`view.ts`, `view.test.ts`).

### Where to make a change

- **A URL, redirect, loader or HTTP response:** `src/routes/`. The file name is the URL
  ([Start routing](https://tanstack.com/start/latest/docs/framework/react/guide/routing),
  [file naming](https://tanstack.com/router/latest/docs/framework/react/routing/file-naming-conventions)).
  A route file holds no styles and no logic beyond its loader: it composes.
- **Portfolio copy:** the owning feature's `content.ts`.
- **What a route that fails shows:** `src/features/shell/RouteError.tsx`, the router's default error
  component (`src/router.tsx`). A route that needs its own sets `errorComponent`.
- **How a piece of UI looks:** its component. Shared, site-agnostic components live in `@heywood.dev/ui`. Site chrome lives in the shell. Other components live with the feature that uses them.
- **The homepage phone's menu or behaviour:** `src/features/phone/firmware.ts`. In that folder,
  `home-runtime.ts` starts the homepage phone with `@heywood.dev/browser-phone/runtime`.
- **A post:** `src/posts/<slug>/post.mdx`. A figure only that post uses sits beside it and
  the post imports it. Shared StyleX tokens and instrument controls live in
  `@heywood.dev/ui`. Tags a post doesn't import (`<Gallery>`, `<Screenshot>`, `<TLDR>`, links,
  headings) come from `src/features/writing/mdx-components.ts`.
- **A new post:** a new folder under `src/posts/` with a `post.mdx`. Its folder name is its slug.
- **An experiment:** add a marked workspace package from `../experiments/` to this app’s dependencies.
  The registry adds its page and handset entry. See [Experiments](../experiments/README.md).

### Rules

1. **Routes import local modules from features.** A feature may use `app`,
   `features/sections` and `features/shell`. Use the supplying feature’s public modules for other cross-feature imports. The import-boundary test checks both rules.
2. **Reusable UI lives in `@heywood.dev/ui`.** It has no internal dependencies or router.
   React and StyleX are peers. The website and experiments share these controls and tokens.
   `@heywood.dev/seo` also has no internal dependencies. It uses `schema-dts` and TanStack
   head types through a type-only peer. Site policy lives in `features/seo`.
3. **Compose, don't configure.** A component takes children rather than a list of options. Parts
   that share state get it from a provider their root renders (`<CatalogueMain>` tells a
   `<Display>` inside it to align with the row; `<Figure>` catches its body's errors), so callers
   never thread handles or flags through props.
4. **No route factory, no page builder.** Section routes are short
   files that each compose `<SectionPage>`.
5. **A link to a page of the site goes through the router.** `RouteLink` for a route written in
   the code; `PageLink` for a post or experiment a content record names (a `SiteLink` in
   `features/shell/links.ts`, which the phone's menu follows too). `TextLink` is for links off the site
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
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { media, page } from "@heywood.dev/ui/tokens/rhythm.stylex";

const styles = stylex.create({
  label: {
    color: { default: color.ink2, ":hover": color.ink },
    fontSize: { default: page.label, [media.narrow]: "1rem" },
  },
  chosen: { color: color.ink },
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
- **Use the [catalogue grid](DESIGN.md#layout).** The shared UI tokens define the type scale, field widths, baseline steps, palette, margins and gutters. Variables a single feature needs go in a `*.stylex.ts`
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
- **`app/global.css` stays the only stylesheet:** font files, the reset, `::selection`. The build
  appends StyleX's CSS to it in layers above the reset.
- **Tests find elements by role, label or text,** never by class.

## Production

Run `mise exec -- vp run website#build:pages` from the workspace root. This fetches the
Doom package, sets `VITE_API_ORIGIN=https://api.heywood.dev` and renders the public
routes, RSS and sitemap. Upload only `website/.output/public` to Cloudflare Pages.
The homepage loads current readings after hydration. The API and [inbox](../inbox/README.md)
each allow browser requests from `https://heywood.dev`. Test those features there.
A preview domain can verify static rendering but cannot access private conversations.

The [Portfolio workflow](../.github/workflows/portfolio.yml) produces the
`heywood-pages` artifact and publishes the tested API image by commit. Download the artifact from the
verified run on the deployment host. Use a clean directory so the upload includes
only the public files. The Pages deploy token is in the 1Password `Infrastructure` vault,
not `project-heywood.dev`; do not ask for it again.

```sh
gh run download "$RUN_ID" --repo lachieh/heywood.dev --name heywood-pages --dir public
wrangler pages deploy public --project-name=heywood-dev --branch=main --commit-hash="$COMMIT"
```

Use a preview branch before promoting the same artifact to `main`. Vercel is no longer
used (since 2026-12-12), so ignore any Vercel check on a pull request.
The standard `website#build` and local development server still serve their own APIs.

### Homelab API

Run one `ghcr.io/lachieh/heywood.dev-api:<commit>` instance pinned to its tested
digest. Stop the previous instance before attaching its volume. Mount a backed-up
directory at `/data` writable by UID 1000, and a temporary filesystem at `/tmp`.
Use Cloudflare Tunnel to route `api.heywood.dev` to port 8787. Check `/healthz`
before promoting a release. Keep the Worker and object names stable across upgrades.

The SQLite Durable Object holds the status, rate window and contribution cache.
`GET /api/stats` returns public readings. `GET /api/contributions` supplies the
writing figure. `POST /api/sms` handles only Recruiter Rachel and Y2K Support.
These contacts use recorded responses unless the service has an `ANTHROPIC_API_KEY`.
Messages for Lachlan go directly to `inbox.heywood.dev`.

### Homepage live stats

The homelab API requires `STATUS_INGEST_KEY` at startup. The file and Blob options below apply only to the development and Nitro servers.

| Variable                | Purpose                                                                                                                                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STATUS_INGEST_KEY`     | Secret bearer key for Home Assistant. Without it, status pushes return 503.                                                                                                                                          |
| `STATUS_FILE`           | JSON path on a self-hosted server with a single website process. Defaults to `.data/status.json` relative to the server working directory. Mount that directory on persistent storage if the server can be replaced. |
| `BLOB_READ_WRITE_TOKEN` | Read/write token for a **private** Vercel Blob store. When present, the website uses the Blob store instead of the local file.                                                                                       |

Home Assistant sends `POST https://api.heywood.dev/api/status` with `Authorization: Bearer <STATUS_INGEST_KEY>` and
a JSON body. A successful push returns 204. Invalid JSON or fields return 400, invalid auth
returns 401, and the 61st authenticated request in a rolling hour returns 429 with
`Retry-After` in seconds. A disabled or unavailable status store returns 503.

```json
{
  "battery": { "level": 82, "charging": false },
  "place": { "city": "Atlanta", "region": "GA", "country": "US" },
  "sentAt": "2026-12-12T01:30:00Z"
}
```

All three top-level fields are optional. Include both battery fields when sending battery data,
and all three place fields when sending a place. Use a number from 0 to 100, a JSON boolean,
an uppercase two-letter country code and, if supplied, an ISO timestamp with a time zone.
Use the region name returned by Open-Meteo, or a US state abbreviation. The server merges by
receipt time, preserving fields omitted from a push. The public homepage shows only the
approved device readings and city-level place. Send city and region names from your geocoded
location sensor.

For example, configure the Home Assistant request to render this Jinja body, replacing the
entity IDs and adjusting the geocoded location attribute names for your phone:

```jinja
{{ {
  "battery": {
    "level": states("sensor.phone_battery_level") | float,
    "charging": is_state("sensor.phone_battery_state", "Charging")
  },
  "place": {
    "city": state_attr("sensor.phone_geocoded_location", "Locality"),
    "region": state_attr("sensor.phone_geocoded_location", "Administrative Area"),
    "country": state_attr("sensor.phone_geocoded_location", "ISO Country Code")
  },
  "sentAt": utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
} | tojson }}
```

The homepage phone's EEPROM and persona history persist under `heywood.dev.home/…`, the
emulator's under `heywood.dev.exp.nokia-emulator/…`. Only master mute belongs to
`heywood.dev.settings`. Lights is a
session-only output gate and follows the firmware's timeout when enabled.

The plan 32 record (homepage firmware, section routes, emulator) is in
`docs/plans/32-catalogue-homepage-emulator-and-writing.md`.

## PostHog

The [telemetry package](../packages/telemetry/README.md) covers the portfolio,
inbox and both workerd services. PostHog US holds the replay and Web Vitals
settings. Use `service` to filter for `website`, `website-server`, `api`,
`inbox`, `inbox-api` or `inbox-sw`. Replay runs in the two browser apps.
Worker events and logs link back to the session when tracing headers are present.

1Password holds the public ingestion key in
`op://project-heywood.dev/posthog-project-key/credential`. The project service
account reads it through fnox as `POSTHOG_PROJECT_KEY`. After rotation,
sync the GitHub Actions repository variable from a bootstrapped checkout.

```sh
mise exec -- fnox exec -- sh -eu -c 'case "$POSTHOG_PROJECT_KEY" in phc_*) printf %s "$POSTHOG_PROJECT_KEY" | gh variable set POSTHOG_KEY ;; *) exit 1 ;; esac'
```

Rebuild both images and the Pages artifact. Roll out the API and inbox
before the Pages upload so cross-origin requests can send the tracing headers.
The images default to the public build key. An empty runtime `POSTHOG_KEY`
disables server reporting. The separate Nitro server also reads this variable.
The static Pages upload has no server runtime.

Both browser builds read `VITE_POSTHOG_KEY`. Leave it unset for local work.
Never supply a personal PostHog API key to a build or container.
