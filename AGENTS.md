<!-- intent-skills:start -->

## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:

- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

# AGENTS.md — Operating Manual for Implementation Agents

This repo is **heywood.dev**: Lachlan Heywood's portfolio website, built around a faithful,
working Nokia 3310 rendered in three.js. The homepage phone runs Lachlan's own firmware (the
stock look and behaviour with his sections as the menu); each top-level item is one route
(`/about`, `/writing`, `/experiments`, `/contact`, `/games`) whose page and LCD read
the same content record. Chat lives under Contact at `/contact/chat`. Games contains Snake
at `/games/snake`, 2048 at `/games/2048`, and Doom at `/games/doom` when its package is available. The strict stock v6.39 firmware runs at
`/experiments/nokia-emulator`.

**Read these before writing any code:**

- `VISION.md` — what we're building and why, the section→route map, architecture, and contracts.
- `docs/plans/README.md` — the plan index. Every implementation task lives in a numbered
  plan file. Work on exactly the task you were assigned; do not start tasks from other plans.
- `docs/specs/integration-notes.md` — verified Vite+/TanStack/R3F patterns (versions,
  configs, gotchas). `docs/specs/nokia-3310.md` — phone behavior ground truth.

## Planning blog posts

For a new post or a change to its story arc, use the local
[blog-story-arc](.agents/skills/blog-story-arc/SKILL.md) skill to outline it with Lachie.

## Environment & toolchain

Tooling is managed by [mise](https://mise.jdx.dev) via `.config/mise.toml` (Node 22 +
the Vite+ CLI). The mise `[env]` block puts `node_modules/.bin` on PATH, so the
workspace-local `vp` binary resolves once dependencies are installed.

```sh
mise install                 # one-time: install node + vite-plus
mise exec -- vp install      # install workspace dependencies
```

If your shell has mise activated, plain `vp <cmd>` works from the repo root.
If not, prefix every command with `mise exec --`. **Never** install tools globally
(no `npm i -g`, no homebrew) — add them to `.config/mise.toml` or as workspace deps.

This is a **Vite+** monorepo (`vp` wraps Vite 8, Vitest 4, tsdown, Oxlint, Oxfmt).
Vite+ docs are local at `node_modules/vite-plus/docs/`. Command reference:

| Command                                                                        | What it does                                                     |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `vp install`                                                                   | pnpm install across the workspace                                |
| `vp run website#dev`                                                           | dev server for the website (port 3000)                           |
| `vp run website#build`                                                         | production build of the website                                  |
| `vp run -r test`                                                               | run tests in every workspace package                             |
| `vp run <pkg>#test`                                                            | run one package's tests (vitest)                                 |
| `vp check --fix`                                                               | format + lint + typecheck (runs on pre-commit via `.vite-hooks`) |
| `vp create vite:library --directory packages/<name> --no-interactive --no-git` | scaffold a new package                                           |

### Dev server

Run the dev server in its own Herdr tab, never a harness background shell, which times out:
`FEEDBACK_THREAD=$T3CODE_THREAD_ID vp run website#dev --host`. `--host` is required because
feedback notes come from the LAN address. When another worktree's stale server holds :3000,
stop it and start this worktree's server on :3000. Do not move to another port. Restart the
server in its tab after a change it does not hot-reload, such as a rebuilt package, and check
the change in a browser before calling it working.

Packages are consumed **from TypeScript source** (`"exports": { ".": "./src/index.ts" }`)
— no build step, and React Fast Refresh works across package boundaries. `vp pack`
exists for future npm publishing only; do not add `build` scripts to packages.

## Workspace layout

```
website/            TanStack Start app — the ONLY place everything is wired together
packages/
  phone-core/       @heywood.dev/phone-core   — pure-TS phone kernel, menu model and Timeline
  phone-screen/     @heywood.dev/phone-screen — LCD framebuffer, bitmap/font toolkit and canvas renderer
  phone-3d/         @heywood.dev/phone-3d     — R3F <Nokia3310/> 3D model (body, keys, screen mesh)
  phone-services/   @heywood.dev/phone-services — shared phone state: SMS, chat, phone book, SIM, telephone, call log, network port
  nokia-kit/        @heywood.dev/nokia-kit    — the modular Nokia OS: ui (widgets, painter, resources, text, sound), system, apps
  nokia-games-sdk/  @heywood.dev/nokia-games-sdk — what games and hosts share: contract, screen, sessions, replays (plan 28)
  nokia-games/      @heywood.dev/nokia-games  — first-party games (2048) and example user packages (plan 28)
  nokia-games-sandbox/ @heywood.dev/nokia-games-sandbox — browser sandbox for user games: iframe, CSP, SES worker, watchdog (plan 28)
  nokia-doom/       @heywood.dev/nokia-doom   — the Doom engine as a Wasm game package; GPL, built with zig, WAD and engine fetched (plan 34)
  nokia-os/         @heywood.dev/nokia-os     — stock v6.39 firmware engine and snapshot (menu, features, tree, goldens, demo)
  dev-feedback/     @heywood.dev/dev-feedback — dev-server feedback picker and editorial review (React, StyleX, a Vite plugin)
  experiments/      @heywood.dev/experiments — experiment metadata, mount contract and typed routes
  browser-phone/    @heywood.dev/browser-phone — browser runtime, settings and phone input shared with the emulator
  ui/                 @heywood.dev/ui — shared React and StyleX components, tokens and mounting
  telemetry/          @heywood.dev/telemetry — browser and Worker telemetry for website and inbox
  seo/                @heywood.dev/seo — route head tags, JSON-LD, RSS and sitemap XML
experiments/
  <slug>/           @heywood.dev/experiment-<slug> — four workspace experiments, discovered from website dependencies
  font-secret-mask/ standalone prototype, excluded from the workspace
tools/
  chimera-band/     Rust: renders a plan of timed events on CHIMERA voices (the Scatman experiments' stems)
docs/plans/         numbered implementation plans (the source of truth for tasks)
```

Inside `website/`, file routes compose features. Each section feature owns the content record read
by the HTML page and the handset. `src/app/` holds site identity and the global stylesheet.
`src/features/shell/` holds catalogue chrome and router-aware links. Reusable StyleX components
live in `packages/ui/`. Posts keep their figures and data with their MDX in `src/posts/`.
Read [website/README.md](website/README.md#how-the-code-is-organized) before changing the website.

Workspace members are declared in `pnpm-workspace.yaml` (`website`, `packages/*`, and `experiments/*` except `font-secret-mask`).
Shared dependency versions live in the `catalog:` section of `pnpm-workspace.yaml` —
use `"catalog:"` specifiers where a catalog entry exists.

## Package boundary rules (non-negotiable)

1. **The phone must not know about the router.** No package under `packages/` may
   depend on anything from `website/`. Phone packages have no routing concepts or
   `@tanstack/*` dependencies. The separate `@heywood.dev/experiments` contract may use
   the framework-agnostic TanStack Router Core. The phone
   is _controlled_ through its own public API (`navigate(path)` / `subscribe(...)`);
   `website/` owns the URL↔phone bridging code.
2. **Allowed internal dependency direction** (type-level or runtime):

   ```
   inbox ──▶ telemetry
   telemetry ──▶ (no internal deps)
   website ──▶ telemetry, nokia-os, nokia-kit, phone-services, phone-core (types/router bridge), phone-screen (renderer), phone-3d,
               nokia-games-sandbox, nokia-games (its built package files only, as URLs), dev-feedback (dev server only),
               experiments, browser-phone, ui, seo, experiment packages (through the registry),
               nokia-doom (its built package file only, by path when built or fetched by its `fetch` task
               from the build script; no import, no dependency)
   nokia-os ──▶ nokia-kit, phone-services, phone-core, phone-screen, nokia-games-sdk
   nokia-kit ──▶ phone-services, phone-core, phone-screen   (runtime: kernel/menu model/Timeline; LCD toolkit)
   phone-services ──▶ (no internal deps)
   phone-screen ──▶ phone-core (type-only imports of ScreenModel — no runtime dep)
   nokia-games ──▶ nokia-games-sdk
   nokia-games-sandbox ──▶ nokia-games-sdk, ses
   nokia-doom ──▶ nokia-games-sdk (devDependency: build script and tests)
   nokia-games-sdk ──▶ (no runtime deps)
   browser-phone ──▶ nokia-kit, nokia-os, phone-core, phone-screen, phone-3d
   experiments, ui, seo, phone-3d, dev-feedback ──▶ (no internal deps)
   experiment packages ──▶ experiments and any package the website may use
   ```

   Anything else is a boundary violation. Packages import each other only by package
   specifier (`@heywood.dev/nokia-kit/ui/resources`), never by a relative path into a sibling
   (`tests/package-boundaries.test.ts`). Inside nokia-kit, `apps/<app>` may
   import its own app, `system` and `ui`; `system` imports `ui`; `ui` imports only `ui`, phone-core
   and phone-screen (`packages/nokia-kit/tests/layers.test.ts`). `phone-3d` receives a ready-made
   `HTMLCanvasElement` for the screen texture and reports key presses via callback —
   it never imports phone-core.

   `ui` has no internal dependencies or router. React and StyleX are peers.
   `seo` has no internal dependencies. It uses `schema-dts` and a type-only TanStack Router peer
   for the framework's route head types. The website may use both packages. Experiment packages
   use `ui` for controls and tokens.

   Within the website, features may import `app`, `features/sections` and `features/shell`.
   Other cross-feature imports use the public modules listed in the boundary test.
   The website's import-boundary test enforces these rules and requires local route imports
   to come from features.

3. **Every package must work standalone**: its tests pass with only the package's
   _declared_ dependencies present (no undeclared siblings), and its README shows usage
   outside this repo.
4. **React/three are peer dependencies** in packages that need them (plus
   devDependencies for local dev/tests). Never put `three` in `dependencies` —
   duplicate three instances break `instanceof` checks at runtime.
5. Site integration code (router bridge, content and experiment registry) lives in
   `website/src/`. Experiments own their app code and imported asset URLs. The writing
   post about Scatman imports the audio produced by the experiment’s render script. A package’s `demo/` may compose siblings through devDependencies; its
   `src/` and `tests/` may not import those demo-only siblings. The nokia-os demo may compose
   nokia-games and nokia-games-sandbox. nokia-kit does not depend on the SDK.

Plan 28 approves `ses` for nokia-games-sandbox and `watr` as a devDependency of the SDK
and nokia-games; use their catalog entries.

nokia-doom is GPL-2.0-or-later and will be released on its own (plan 34). No other package's
`src/` or `tests/` imports it; a host receives Doom as package data at run time. Its engine
source and the shareware WAD are fetched by its build script and never committed. Plan 34
approves zig (through mise) as its compiler.

## Creating a new package

1. `mise exec -- vp create vite:library --directory packages/<name> --no-interactive --no-git`
2. Delete the nested scaffold cruft — the monorepo root already provides it:
   `packages/<name>/pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.vite-hooks/`, `AGENTS.md`, `.gitignore`
3. Rewrite `package.json` to the source-exports shape (plan files show the exact
   content per package):

   ```json
   {
     "name": "@heywood.dev/<name>",
     "version": "0.0.0",
     "private": true,
     "type": "module",
     "exports": { ".": "./src/index.ts", "./package.json": "./package.json" },
     "scripts": { "test": "vp test run" },
     "devDependencies": { "typescript": "catalog:", "vite-plus": "catalog:" }
   }
   ```

   No `build` script, no `main`/`types`, no `files`/`publishConfig`/`author` boilerplate.
   A package read module by module (nokia-kit, phone-services) exports `"./*": "./src/*.ts"`
   instead of `"."`, plus an explicit entry for each directory index it exposes.

4. Give the package its own `tsconfig.json` (the root one has no JSX/DOM libs) — copy
   the template from `docs/specs/integration-notes.md` §1.
5. `mise exec -- vp install` from the repo root to link it into the workspace.

The consuming side declares `"@heywood.dev/<name>": "workspace:*"`.

## Stock firmware goldens (nokia-os)

`packages/nokia-os` is checked pixel-for-pixel against emulator captures of the real
v6.39 firmware. The capture corpus (`nokia-3310/` in the main checkout, called `$REF` in
plan 13) is gitignored and **never committed**; nothing from `$REF/extracted` is ever copied.

- `vp run @heywood.dev/nokia-os#import-captures <REF>` turns captures into committed text-grid
  fixtures under `packages/nokia-os/goldens/` plus one index per plan, `goldens/index/<NN>.json`.
- `vp run @heywood.dev/nokia-os#regenerate` regenerates nokia-kit's `src/ui/resources/generated/` (fonts, icons,
  boot frames, status art, widgets, game modules, sounds) from those goldens; the generators
  find nokia-kit through its workspace link (`scripts/kit-paths.ts`).
- Plans register dedicated modules through `PlanCaptureSet.resources.generatedModules`: each
  `{ file, extract }` owns a TypeScript path relative to nokia-kit's `src/ui/resources/generated/` and a
  deterministic extractor using indexed committed LCD/tick/sound readers. Never add per-plan
  output cases to `extract-resources.ts`; add one export block per module in nokia-kit's `src/ui/resources/index.ts`.
- Never hand-edit `goldens/**` or `packages/nokia-kit/src/**/generated/**`: change the importer, its
  capture-set table or the extractor inputs and regenerate. Tests never read `$REF`.

## Rendered audio (the Scatman experiments)

`/experiments/scatman` (twelve 3310s) and `/experiments/scatman-chimera` (eight of CHIMERA's own
3D heads) play audio rendered from their scores in `experiments/scatman/src/score/` and
`experiments/scatman-chimera/src/score.ts`. After changing a score, rerun
`mise exec -- vp run @heywood.dev/experiment-scatman#render` or
`mise exec -- vp run @heywood.dev/experiment-scatman-chimera#render`. Both tasks need `cargo`
and `ffmpeg` and write to the experiment's `assets/` directory. Commit the generated assets with
the score. The tests beside each score verify the render matches it. In the twelve-phone version
the page plays the phone's riff live from `score/riff.ts`, which the test checks against the
firmware's Composer program.

`experiments/scatman-chimera/src/chimera/` contains CHIMERA's head renderer and engine facade.
Its README records the upstream commit, local changes and Wasm build. The formatter and linter
skip the vendored source.

## Fidelity standard

"Strict repro" means human-perceivable fidelity, not millisecond-exact timing (Lachlan,
2026-10-15): "If it doesn't change the game on a human perceivable level, it doesn't matter."
Every golden comparison applies one rule, implemented in
`packages/nokia-os/tests/support/golden.ts` (`timingToleranceMs`, `timelineTolerance`,
`periodToleranceMs`, `withoutPartialDraws`):

- **Pixels:** every settled frame is pixel-exact. No pixel tolerance.
- **One-off transitions** (a screen change, a note's start, a light switching, a beep after a
  key): an instant `t` ms after its reference (the trigger; a sound program's onset; the last
  key-down for lights) matches within two display frames (34 ms), growing as 10 % of `t` to
  100 ms from 1 s: `clamp(t / 10, 34, 100)` ms.
- **Long sequences** (tunes, animations): each instant after the sequence's first may also have
  drifted 2 % of the time since that first instant, on top of the one-off tolerance (160 ms more
  8 s into a tune).
- **Partial redraws:** a frame shown for less than 34 ms, in the golden or the recording, is
  neither required nor forbidden, as long as the frames around it match (a quick two-step redraw
  reads as one change).
- **Game rhythm:** a game's tick-to-tick interval (Snake's movement period) matches within
  `max(17, 20 % of the period)` ms, so a speed or rhythm a player would feel still fails.
  Gameplay outcomes (whether a grace window saves the snake, scores, positions) are exact.
- **Sound:** events shorter than 34 ms on either side are optional and merge into neighbours; sustained frequencies and volume registers stay exact, with edge times following the timing rules.
- **Firmware races:** accept bounded alternatives only when two committed real recordings of the same path demonstrate them; otherwise keep the known gap.
- **Recordings of one path:** timing that varies between two recordings of the same
  real-firmware path is imperceptible by definition; the timing rules must cover the variation
  the golden set shows.

Key-to-redraw, key-to-sound and key-to-light latency stay outside the rule (plan 14 D8, plan 16
D8, plan 25 D2). A difference the rule counts is a known gap with its reason, never a widened
per-test tolerance. Plans must not add complexity, known gaps or per-test tolerances to chase
differences the rule calls imperceptible, nor impose arbitrary API limits for them. This
supersedes the tolerance text of earlier plans (±2 ms, `PROBE_TOLERANCE_MS`, game tick and sound
edge tolerances).

## Parallel plan conventions (nokia-os)

Plans 17+ run in parallel git worktrees. Each plan owns its own files below and touches shared
files only through one registration line, so branches merge without conflicts. Paths are under
`packages/nokia-os/` unless they start with `docs/`.

1. **Capture set:** `scripts/capture-sets/<NN>-<slug>.ts` exports a `PlanCaptureSet`
   (`plan: "<NN>"`, `lcd`/`ticks`/`sounds` entries, `notImported`), registered by one
   `export { … } from` line in `scripts/capture-sets/index.ts`. Its goldens are indexed in
   `goldens/index/<NN>.json`, which no other plan's import changes. A golden another plan's set
   lists as `pending:<NN>` stays in that plan's index: flip its status there (tree and sound
   note goldens: delete your group from `PLACEHOLDER_OWNERS` in `scripts/tree-capture-set.ts`,
   grouped by owner plan; the matching feature drops the same `placeholders`).
2. **Acceptance:** `tests/acceptance/<NN>-<slug>.test.ts` calls `acceptancePlan({ plan, scenarios,
knownGaps, timeoutsMs })` once and registers no other tests; it runs the goldens of
   `goldens/index/<NN>.json`. `tests/acceptance/coverage-guard.test.ts` collects every plan file
   and checks them together (one plan file per index file, scenarios and known gaps per plan, tree
   coverage). Adding a plan is adding this file; shared helpers go in `tests/support/`.
3. **Firmware:** behaviour lives in `src/firmware/features/<slug>.ts`, one `StockFeature` per menu
   area or behaviour (`screens` by tree node number, `leads`, `optionLists`, `placeholders`,
   `sameAs`, `widgets` tables, `settings` tables, `records`; see `features/feature.ts`). Extend
   the feature of the area you implement (replace its placeholders with `screens`); a new feature
   is a new file plus one `export { … } from` line in `features/index.ts`. `src/firmware/stock.ts`
   composes them and throws on a node bound twice. Keep `src/firmware/generated/stock-tree.ts` as
   generated.
4. **Generated resources:** a plan registers its `resources.generatedModules` in its capture
   set (the existing one-line capture-index export discovers it). Each `{ file, extract }` owns
   a unique path under nokia-kit's `src/ui/resources/generated/`; the extractor receives `golden`, `ticks` and
   `sound` readers of indexed committed fixtures, including pending resource evidence. Multiple
   outputs use multiple declarations. Keep one export block per module in nokia-kit's `src/ui/resources/index.ts`.
   Never hand-edit generated files or add plan-specific output cases to shared extraction.
   Shared generated resources remain outputs of every contributing plan's goldens. On a merge conflict there, take either side, merge the inputs, then run
   `mise exec -- vp run @heywood.dev/nokia-os#regenerate` (deterministic; the resources test fails
   while a file differs from what it writes). Conflicts in `goldens/index/<NN>.json` only arise
   within one plan: rerun `import-captures`.
5. **Specs:** firmware facts go in `docs/specs/stock/<area>.md` (foundation, menu-depth,
   storage-and-settings, sound, snake-ii, …); `docs/specs/nokia-3310.md` §10 is an index with one
   row per file.
6. **Demo:** a feature's demo controls are a `DemoPanel` in `demo/panels/<slug>.ts` plus one
   `export { … } from` line in `demo/panels/index.ts`; `demo/main.ts` stays the shell.
7. **Commits:** run `mise exec -- vp check --fix` (repeat `vp fmt` until stable), then
   `git commit --no-verify` with only your files staged (other agents may share the worktree:
   prefer `git commit -- <paths>`). Never `git stash`. Never stage `TODOS.md`.

## Testing conventions

- Import test APIs from **`vite-plus/test`**, never `vitest` (the
  `prefer-vite-plus-imports` lint rule rewrites it anyway):
  `import { describe, it, expect } from "vite-plus/test"`.
- `vp test` is a single run; `vp test watch` to watch. Test config (environment,
  include globs) goes in the package's `vite.config.ts` `test` block — never a
  `vitest.config.ts`.
- Default env is `node` — correct for phone-core/phone-screen logic. jsdom is for
  website component tests. Never mount an R3F `<Canvas>` in jsdom (no WebGL there).
- Package tests live in the package's `tests/`. Website tests sit beside the file they test
  (`src/features/home/view.ts`, `src/features/home/view.test.ts`) and find elements by role, label or text, never
  by class name.

## Working agreement

- **Follow your plan file exactly.** Each task in `docs/plans/` lists files, code, and
  verification commands. If the plan conflicts with reality (API drift, missing file),
  stop and report the discrepancy instead of improvising a workaround.
- **TDD.** Write the failing test first when the plan provides one. Pure-logic packages
  (phone-core, phone-screen) must keep high coverage — they are the cheapest
  things in this repo to test and the most expensive to debug visually.
- **Verify before claiming done**: `mise exec -- vp check --fix` and the plan's test
  command must pass. For website tasks, `mise exec -- vp run website#build` must pass.
- **Commit per completed task**, message format: `feat(phone-core): <what>` /
  `fix(website): <what>` / `docs: <what>`. The pre-commit hook runs `vp check --fix`.
- **No interaction state may change a font weight** (current, selected, hover, focus, active): it
  shifts the text. Use colour or a marker. `website/README.md` ("Styling: StyleX") has the rule
  and `website/src/styles.test.ts` enforces it.
- **Authenticity is a requirement, not a vibe.** Behavior of the phone (menu order,
  key handling, timings, pixel layout) follows the authenticity spec referenced by
  `VISION.md`. When in doubt, do what a real Nokia 3310 does.
- Do not add dependencies beyond what the plan specifies without flagging it.
- Do not edit `website/src/routeTree.gen.ts` (generated) or `pnpm-lock.yaml` by hand.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
