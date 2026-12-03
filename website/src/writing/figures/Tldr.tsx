import { useId, type ReactNode } from "react";

/**
 * A post's TL;DR, the callout GitHub's `> [!NOTE]` alerts also render as (remark-alerts.ts):
 *
 *     <TLDR>
 *
 *     - the gist
 *
 *     </TLDR>
 */
export function Tldr({ children, title = "TL;DR" }: { children: ReactNode; title?: string }) {
  const id = useId();
  return (
    <aside className="post-callout" data-kind="tldr" aria-labelledby={id}>
      <p className="post-callout__title" id={id}>
        {title === "TL;DR" ? <abbr title="Too long; didn't read">TL;DR</abbr> : title}
      </p>
      <div className="post-callout__body">{children}</div>
    </aside>
  );
}
