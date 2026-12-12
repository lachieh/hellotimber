import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vite-plus/test";

const sourceDirectory = fileURLToPath(new URL(".", import.meta.url));

const publicFeatureModules = new Set([
  "about/content",
  "about/people",
  "contact/content",
  "contact/chat/content",
  "contact/chat/conversation",
  "contact/chat/ChatMessages",
  "dev/SiteDevtools",
  "experiments/content",
  "games/content",
  "phone/PhoneSlot",
  "phone/components/ScreenMirror",
  "phone/home-runtime",
  "phone/return-visit",
  "phone/routes",
  "seo/site",
  "writing/content",
  "writing/editorial",
  "writing/posts",
]);

function importViolation(source: string, specifier: string): string | undefined {
  const target = specifier.startsWith("@/")
    ? posix.normalize(specifier.slice(2))
    : specifier.startsWith(".")
      ? posix.join(posix.dirname(source), specifier)
      : undefined;
  const [sourceArea, sourceFeature] = source.split("/");
  if (target === undefined) {
    if (sourceArea === "routes" && !/^@tanstack\/react-(router|start)$/.test(specifier)) {
      return "route imports a module outside features or the routing framework";
    }
    return undefined;
  }

  const [targetArea, targetFeature, ...targetPath] = target.split("/");
  if (sourceArea === "routes" && targetArea !== "features") {
    return "route imports a local module outside features";
  }
  if (sourceArea === "features" && targetArea === "routes") {
    return "feature imports a route";
  }
  if (sourceArea !== "features" || targetArea !== "features" || targetFeature === sourceFeature) {
    return undefined;
  }
  if (targetFeature === "sections" || targetFeature === "shell") return undefined;
  const featureModule = [targetFeature, ...targetPath].join("/").replace(/\.tsx?$/, "");
  if (publicFeatureModules.has(featureModule)) return undefined;
  return "feature imports another feature's internal module";
}

describe("website import boundaries", () => {
  it("rejects routes importing app files and features importing sibling internals", () => {
    expect(importViolation("routes/__root.tsx", "@/app/site")).toBeDefined();
    expect(importViolation("features/home/view.ts", "../phone/router-sync")).toBeDefined();
    expect(importViolation("features/home/view.ts", "../phone/routes")).toBeUndefined();
    expect(importViolation("features/home/view.ts", "../sections/section")).toBeUndefined();
  });

  it("keeps local route imports and feature imports within their boundaries", () => {
    const violations = readdirSync(sourceDirectory, { recursive: true, encoding: "utf8" })
      .filter((file) => /^(routes|features)\/.*\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .flatMap((file) => {
        const text = readFileSync(`${sourceDirectory}/${file}`, "utf8");
        return ts.preProcessFile(text).importedFiles.flatMap(({ fileName, pos }) => {
          const problem = importViolation(file, fileName);
          return problem === undefined
            ? []
            : [`${file}:${text.slice(0, pos).split("\n").length} ${fileName}: ${problem}`];
        });
      });
    expect(violations).toEqual([]);
  });
});
