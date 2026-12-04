import mdx from "@mdx-js/rollup";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";

interface Attribute {
  type: string;
  name?: string;
  value?: string | null | { type: string; value: string };
}

interface ReviewNode {
  type: string;
  name?: string | null;
  value?: string;
  url?: string;
  identifier?: string;
  attributes?: Attribute[];
  children?: ReviewNode[];
}

/** What an edit may not change: the frontmatter block, and the source's JSX, HTML and unsafe links. */
export interface MdxInspection {
  readonly frontmatter: string;
  readonly protectedSyntax: string;
}

/** Inspects the MDX `source` of the file at `path`; throws when it isn't a valid post. */
export type InspectMdx = (source: string, path: string) => Promise<MdxInspection>;

type RemarkPlugins = NonNullable<NonNullable<Parameters<typeof mdx>[0]>["remarkPlugins"]>;

const safeProtocols = new Set(["http:", "https:", "mailto:", "tel:"]);

function isSafeUrl(url: string): boolean {
  try {
    return safeProtocols.has(new URL(url, "https://editorial.invalid").protocol);
  } catch {
    return false;
  }
}

function unsafeDefinitions(node: ReviewNode, definitions: Set<string>): void {
  if (
    node.type === "definition" &&
    node.identifier !== undefined &&
    node.url !== undefined &&
    !isSafeUrl(node.url)
  ) {
    definitions.add(node.identifier);
  }
  for (const child of node.children ?? []) unsafeDefinitions(child, definitions);
}

function protectedNodes(node: ReviewNode, definitions: Set<string>, into: unknown[]): void {
  const isMdx = node.type.startsWith("mdx");
  if (isMdx || node.type === "html") {
    const attributes = node.attributes?.map(({ type, name, value }) => [
      type,
      name,
      typeof value === "object" && value !== null ? [value.type, value.value] : value,
    ]);
    into.push([node.type, node.name, node.value, attributes]);
  }
  if (node.url !== undefined && !isSafeUrl(node.url)) into.push([node.type, node.url]);
  if (
    (node.type === "linkReference" || node.type === "imageReference") &&
    node.identifier !== undefined &&
    definitions.has(node.identifier)
  ) {
    into.push([node.type, node.identifier]);
  }
  for (const child of node.children ?? []) protectedNodes(child, definitions, into);
  if (isMdx) into.push(["end", node.type]);
}

/**
 * An inspector that parses the complete post without evaluating it. `frontmatter` returns the
 * source's frontmatter block and throws when the site wouldn't accept it; `remarkPlugins` are the
 * site's own, run after the protected syntax is collected.
 */
export function mdxInspector({
  frontmatter,
  remarkPlugins = [],
}: {
  frontmatter: (source: string, path: string) => string;
  remarkPlugins?: RemarkPlugins;
}): InspectMdx {
  return async (source, path) => {
    const block = frontmatter(source, path);
    const nodes: unknown[] = [];
    const compiler = mdx({
      remarkPlugins: [
        remarkFrontmatter,
        remarkGfm,
        () => (tree: ReviewNode) => {
          if (tree.children?.[0]?.type !== "yaml") {
            throw new Error("The post needs a complete frontmatter block.");
          }
          const definitions = new Set<string>();
          unsafeDefinitions(tree, definitions);
          protectedNodes(tree, definitions, nodes);
        },
        ...remarkPlugins,
      ],
    });
    if (!(await compiler.transform(source, path)))
      throw new Error("The post did not compile as MDX.");
    return { frontmatter: block, protectedSyntax: JSON.stringify(nodes) };
  };
}
