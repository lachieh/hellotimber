# 36 — Workspace ownership

Put reusable UI and metadata rendering in standalone packages. Put site content and composition
with their owners. Preserve the rendered pages, the phone's menu and behavior, and published URLs.
Delete the unpublished redirects at `/now`, `/snake` and `/work`.

## Phase 1 — Repository moves and removals

- [ ] Move `resources/` to `docs/reference/3310-photos/` and `docs/todos-assets/` to
      `docs/reference/todos/` with Git. Update references.
- [ ] Remove the legacy `packages/snake` workspace member. The website's Snake II comes from
      `nokia-os/src/widgets/snake.ts`. Update active docs and retain historical plans 04, 05, 06, 23 and 31.
- [ ] Remove the three redirect route files and code used only by them. Generate the route tree
      through the normal Vite build and verify HTTP 404 for each removed URL.

## Phase 2 — Metadata and XML

- [ ] Add `@hellotimber/seo` with source exports and standalone tests. `head.ts` uses TanStack's
      meta, link and script types through a type-only peer/dev dependency. `open-graph.ts` builds
      Open Graph and article tags. `json-ld.ts` serializes `WithContext<T>` from the catalogued
      `schema-dts` dependency. `sitemap.ts` and `feed.ts` render XML from generic entries.
- [ ] Move site policy to `features/seo/{site,sitemap-paths,feed-link}.ts`. Keep the existing
      head builders, person data and URL selection there. Writing adapts post and channel data to
      the generic RSS renderer. Remove the old SEO and home head modules.
- [ ] Capture metadata before the extraction. Compare titles, meta tags, canonical links,
      parsed JSON-LD, RSS and sitemap output after extraction.

## Phase 3 — Shared UI

- [ ] Rename `instrument-ui` to `@hellotimber/ui`. Move the existing controls under
      `src/controls/` and keep `src/mount.tsx`. Update the website and all four experiment manifests
      and imports.
- [ ] Put palette, font, rhythm and focus under `src/tokens/`. Move Choices, SoundSwitch and Kbd
      into controls. Move Figure, Gallery, Callout and Screenshot into figures. Move Prose,
      Reading.stylex, RuledList, SpecSheet, DatedEntries, FullWidthViewport, InkLabel, VisuallyHidden
      and Display into layout. Preserve markup and styles.
- [ ] DatedEntries takes presentation data, composed links and a date formatter. The website
      resolves CMS-style entry links and owns date formatting. TextLink in `src/text-link.tsx` renders
      a styled anchor. The shell supplies routing and the existing external-link target policy.
      Display shares a layout context with CatalogueMain, with the context owned by UI.
- [ ] Keep Catalogue, SiteCatalogue, Contents, RouteError and GridOverlay in the site shell.
      They use site chrome, menu data, router state or the dev overlay. Keep ExperimentFrame with
      the experiment host and phone UI with the phone feature. Keep post UI that depends on
      writing data or anchors with writing. Add standalone UI tests for dropped StyleX shorthands
      and state-dependent font weights. Preserve the website allowlist.

## Phase 4 — Site ownership

- [ ] Put site identity, global CSS and ambient declarations under `app/`. Move the shell
      components, contents styles, link wrappers and URL records to `features/shell/`.
- [ ] Put shared section schema, menu order and date utilities in `features/sections/`. Give
      About, Contact, Chat, Games, Experiments and Writing their own content modules. Keep HTML and
      LCD consumers on the same content record. Put people in About and keyboard guide, Snake II,
      2048 and Doom records in Games.
- [ ] Keep the home composition in Home, Spread, SectionPage, SectionDetails and PhoneExhibit,
      with view state beside them. Put phone keypad, LCD, frame, mirror and handle under
      `features/phone/components/`. Put experiment frame, mount, registry, font links, ambient
      declarations and discovery under Experiments. Keep post page, heading, link, contents, index,
      bodies, frontmatter, MDX bindings, hooks, feed and build code under Writing.
- [ ] Move SiteDevtools and editorial MDX to `features/dev/`. Move the T3 sender and its test
      to `packages/dev-feedback/src/thread.ts`. Preserve FEEDBACK_THREAD and T3CODE_CLI_PATH
      behavior. Read Herdr pane `w3T:p2` after Vite restarts and confirm the feedback-thread log.
      Leave the running server under the user's control.
- [ ] Empty and remove `website/src/components/` and `website/src/content/`. Route files hold
      path, loader, head and component composition.

## Phase 5 — Post figures

- [ ] Group the Nokia post's figures under `figures/{commit-history,golden,model-history,reveal,
state-machine,live-phone}/`. Keep each figure with its logic, styles, tests and assets.
      Rename `commit-history-plot.ts` to `plot.ts`. Keep the shared midpoint autoplay hook with
      live-phone and keep contributions in place. Update the Nokia post's figure imports.

## Phase 6 — Boundaries, docs and browser verification

- [ ] Enforce import ownership with a website test. Routes compose features. Features may
      use app, sections and shell and consume other features through their public entry points.
      Exercise a prohibited import so the test proves it rejects a violation.
- [ ] Document workspace layout and dependencies in AGENTS.md and website/README.md. UI has
      no internal dependencies or router and declares React and StyleX peers. SEO has no internal
      dependencies. Its dependencies are schema-dts and type-only TanStack head types. The website
      may consume both. Experiments use UI. Update filename references in website/DESIGN.md.
- [ ] Verify the homepage, every section and experiment, both Writing posts, Chat, Snake II,
      2048, RSS and sitemap on the running dev server. Compare appearance and metadata with the
      baseline, check the browser console and confirm the three deleted redirects return 404.
      Close the browser tabs opened for this check.

## Verification and commits

Commit this plan and its index row first. Each implementation phase gets one commit after
`mise exec -- vp check --fix` on the changed files, `mise exec -- vp run -r test` and
`mise exec -- vp run website#build` pass. Run formatting until stable. Stop at the last verified
commit if the implementation conflicts with this plan.

Keep the author's four worktree edits and the original lockfile diff backed up in
`/tmp/plan36-author-edits.patch` and `/tmp/plan36-lock-before.patch`. Move the tracked version
of global.css in the index while preserving the working copy. Stage the Nokia MDX import
rewrite from HEAD and apply the same rewrite to the working copy. Verify the remaining diffs
against the backup after both commits. Use explicit staging and inspect the index before each
commit. Leave the author's other tracked and untracked work out of the commits. Use the lockfile
produced by the workspace installer and report whether it reproduces the pre-existing diff.
Keep all commits local.
