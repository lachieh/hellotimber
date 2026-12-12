import { mdxInspector } from "@heywood.dev/dev-feedback/vite";
import {
  parseFrontmatter,
  remarkAlerts,
  remarkHeadingIds,
  splitFrontmatter,
} from "../writing/editorial.ts";

/** Checks an edit from the editorial review the way the site's build reads a post. */
export const inspectEditorialMdx = mdxInspector({
  frontmatter(source, path) {
    const { block } = splitFrontmatter(source);
    parseFrontmatter(block, path);
    return block;
  },
  remarkPlugins: [remarkAlerts, remarkHeadingIds],
});
