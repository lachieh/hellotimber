import { fileURLToPath } from "node:url";
import { expect, it } from "vite-plus/test";
import { experimentPages } from "../../experiments/build/discovery";
import { experiments } from "../../experiments/route";
import { SITEMAP_PATHS } from "../sitemap-paths";
import { staticPages } from "./pages";

const manifest = fileURLToPath(new URL("../../../../package.json", import.meta.url));
const config = staticPages(experimentPages(manifest));

it("crawls the catalogue, including all published posts and available games", () => {
  for (const path of SITEMAP_PATHS) {
    expect(config.prerender.filter({ path }), path).toBe(true);
  }
  for (const path of [
    "/assets/photo.webp",
    "/about#work",
    "/about?test",
    "/api/sms",
    "//example.org",
  ]) {
    expect(config.prerender.filter({ path }), path).toBe(false);
  }
});

it("seeds both feeds and every declared experiment page, including unlinked subpages", () => {
  const paths = config.pages.map(({ path }) => path);
  expect(paths).toContain("/");
  expect(paths).toContain("/rss.xml");
  expect(paths).toContain("/sitemap.xml");
  expect(paths).toContain("/experiments/hellotimber-website-2017/canvas");
  for (const [slug, experiment] of experiments) {
    for (const route of experiment.routes ?? ["/"]) {
      expect(paths).toContain(`/experiments/${slug}${route === "/" ? "" : route}`);
    }
  }
  for (const page of config.pages) expect(config.prerender.filter(page), page.path).toBe(true);
});
