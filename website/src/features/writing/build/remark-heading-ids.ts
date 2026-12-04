// Ids on a post's `##` and `###` headings, so its contents column can link to them: the heading's
// text as a slug (frontmatter.ts `headingSlug`), the same ids `postHeadings` lists.
import { uniqueIds } from "../frontmatter";

interface Node {
  type: string;
  depth?: number;
  value?: string;
  children?: Node[];
  data?: { hProperties?: Record<string, unknown> };
}

const textOf = (node: Node): string => node.value ?? (node.children ?? []).map(textOf).join("");

export function remarkHeadingIds() {
  return (tree: Node) => {
    const id = uniqueIds();
    const visit = (node: Node) => {
      if (node.type === "heading" && (node.depth === 2 || node.depth === 3)) {
        node.data = {
          ...node.data,
          hProperties: { ...node.data?.hProperties, id: id(textOf(node).trim()) },
        };
      }
      for (const child of node.children ?? []) visit(child);
    };
    visit(tree);
  };
}
