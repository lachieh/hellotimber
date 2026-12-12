# hellotimber

Lachlan Heywood's portfolio — a working Nokia 3310 in your browser, built with
three.js / react-three-fiber and TanStack Start. The phone's menus _are_ the site:
every screen is a route, every route is a screen.

- **What & why:** [`VISION.md`](./VISION.md)
- **How to work here (humans and agents):** [`AGENTS.md`](./AGENTS.md)
- **Implementation plans:** [`docs/plans/`](./docs/plans/README.md)

## Quick start

```bash
mise install              # node 22 + the Vite+ CLI (.config/mise.toml)
mise exec -- vp install   # workspace dependencies
mise exec -- vp run dev   # website on http://localhost:3000
```

## Workspace

```
website/      TanStack Start app (composes everything)
packages/     standalone packages: phone-core, phone-screen, phone-3d, snake
```

## Tests

Run `mise exec -- vp run -r test` for the whole workspace or `mise exec -- vp run website#test`
for the site alone. Vite+ replays successful tasks whose inputs are unchanged. Replayed
Vitest output includes the original timings. Use `vp run -rv test` to see which tasks ran
and why, or `vp run -r --no-cache test` to force a fresh run.

The root test task checks imports across the workspace. Keeping it separate lets a website
edit rerun the import checks without invalidating the firmware replays. Packages without a
local Vite config use `--configLoader runner` to avoid reading and writing the same temporary
config bundle, which prevents Vite+ from caching a task.

`vp run ready` runs checks, tests, and builds across the workspace.
