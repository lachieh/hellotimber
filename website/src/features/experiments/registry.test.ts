import { expect, it } from "vite-plus/test";
import { registerExperiments } from "./registry";

const experiment = {
  title: "Gallery",
  row: "Gallery",
  summary: "Panels",
  description: "Panels on the wall",
  datetime: "2026-12-09",
  render() {},
} as const;

it("uses the package suffix unless the definition supplies a slug", () => {
  const registry = registerExperiments([
    ["@heywood.dev/experiment-first", experiment],
    ["@heywood.dev/experiment-second", { ...experiment, slug: "custom" }],
  ]);

  expect([...registry.keys()]).toEqual(["first", "custom"]);
});

it("names both packages in a slug collision", () => {
  expect(() =>
    registerExperiments([
      ["@heywood.dev/experiment-first", experiment],
      ["@heywood.dev/experiment-second", { ...experiment, slug: "first" }],
    ]),
  ).toThrow(
    'Duplicate experiment slug "first" in @heywood.dev/experiment-first and @heywood.dev/experiment-second',
  );
});
