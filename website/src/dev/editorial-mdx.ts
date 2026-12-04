import { mdxInspector } from "@hellotimber/dev-feedback/vite";
import { remarkAlerts } from "../features/writing/build/remark-alerts.ts";
import { remarkHeadingIds } from "../features/writing/build/remark-heading-ids.ts";
import { parseFrontmatter, splitFrontmatter } from "../features/writing/frontmatter.ts";

/** Checks an edit from the editorial review the way the site's build reads a post. */
export const inspectEditorialMdx = mdxInspector({
  frontmatter(source, path) {
    const { block } = splitFrontmatter(source);
    parseFrontmatter(block, path);
    return block;
  },
  remarkPlugins: [remarkAlerts, remarkHeadingIds],
});
