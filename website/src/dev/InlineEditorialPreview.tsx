import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { EditorialSuggestion } from "./editorial";

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function findPassage(anchor: string): HTMLElement | undefined {
  const prefix = normalize(anchor);
  const matches = [
    ...document.querySelectorAll<HTMLElement>("[data-post-article] :is(p, h1, h2, h3, h4, h5, h6)"),
  ].filter(
    (element) =>
      element.getClientRects().length > 0 && normalize(element.innerText).startsWith(prefix),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function InlineEditorialPreview({
  suggestion,
  replacement,
}: {
  readonly suggestion: EditorialSuggestion;
  readonly replacement: string;
}) {
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const { anchor, id, title, before } = suggestion;

  useEffect(() => {
    const target = anchor === undefined ? undefined : findPassage(anchor);
    if (target === undefined) {
      setMount(null);
      return;
    }
    const element = document.createElement("div");
    element.className = "fbk-inline-review";
    target.after(element);
    setMount(element);
    return () => element.remove();
  }, [anchor, id]);

  if (mount === null) return null;
  return createPortal(
    <aside aria-label={title}>
      <p className="fbk-inline-review__label">Proposed edit</p>
      <div className="fbk-inline-review__text">
        <del>{before}</del>
        {replacement !== "" && <ins>{replacement}</ins>}
      </div>
    </aside>,
    mount,
  );
}
