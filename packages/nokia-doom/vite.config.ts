import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  run: {
    // Never replayed from the task cache: these read and write `.cache/` and `dist/`, which the
    // cache does not see, and `measure` is a timing.
    tasks: {
      build: { command: "node scripts/build.ts", cache: false },
      fetch: { command: "node scripts/release.ts fetch", cache: false },
      frames: { command: "node scripts/frames.ts", cache: false },
      measure: { command: "node scripts/measure.ts", cache: false },
      replay: { command: "node scripts/replay.ts", cache: false },
      review: { command: "node scripts/review.ts", cache: false },
    },
  },
});
