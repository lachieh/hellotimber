// The styling rules a compiler doesn't enforce (README "Styling: StyleX").
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";

const SRC = fileURLToPath(new URL(".", import.meta.url));

const files = readdirSync(SRC, { recursive: true, encoding: "utf8" });
const sources = files
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: readFileSync(`${SRC}/${file}`, "utf8") }));

/** StyleX 0.19 compiles these to nothing and says nothing. */
const DROPPED =
  /^\s*(border|border(Top|Right|Bottom|Left|Block|Inline)|border(Block|Inline)(Start|End)|background|animation|all):/;

describe("styles", () => {
  it("never use a shorthand StyleX silently drops", () => {
    const found = sources
      .filter(({ text }) => text.includes("stylex.create("))
      .flatMap(({ file, text }) =>
        text
          .split("\n")
          .map((line, index) => ({ line, at: `${file}:${index + 1}` }))
          .filter(({ line }) => DROPPED.test(line))
          .map(({ line, at }) => `${at} ${line.trim()}`),
      );
    expect(found).toEqual([]);
  });
});
