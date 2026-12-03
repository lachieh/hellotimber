import { Link2 } from "lucide-react";
import type { ComponentProps } from "react";

/** The heading's text, for the anchor's accessible name. */
function textOf(node: ComponentProps<"h2">["children"]): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node !== null && typeof node === "object" && "props" in node) {
    return textOf((node.props as { children?: ComponentProps<"h2">["children"] }).children);
  }
  return "";
}

/**
 * A post's `##` or `###` with a link to itself (its id comes from remark-heading-ids): a link
 * mark after its text, shown on hover, on keyboard focus and while the heading is the page's
 * target, so a section can be linked to.
 */
function heading(Tag: "h2" | "h3") {
  return function PostHeading({ id, children, ...props }: ComponentProps<"h2">) {
    if (id === undefined) return <Tag {...props}>{children}</Tag>;
    return (
      <Tag id={id} className="post-heading" {...props}>
        {children}
        <a
          className="post-heading__anchor"
          href={`#${id}`}
          aria-label={`Link to this section: ${textOf(children)}`}
        >
          <Link2 size={16} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </Tag>
    );
  };
}

export const PostH2 = heading("h2");
export const PostH3 = heading("h3");
