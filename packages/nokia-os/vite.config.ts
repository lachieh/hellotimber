import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Replays that take 1-3 s alone pass vitest's 5 s default when every workspace suite (and
    // other worktrees') share the machine; a hung test still fails, a minute later.
    testTimeout: 60_000,
  },
  run: {
    tasks: {
      // Re-runs every generator whose inputs are committed (scripts/regenerate.ts). Never
      // replayed from the cache: it must write the files, not only print what it wrote.
      regenerate: { command: "node scripts/regenerate.ts", cache: false },
      // Copies built `nokia-game 1` packages into the demo's gitignored `public/games/`, where
      // the dev server serves them for the Games panel's URL field. It writes files: no cache.
      "demo-game": { command: "node scripts/demo-game.ts", cache: false },
    },
  },
});
