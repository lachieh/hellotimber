import * as stylex from "@stylexjs/stylex";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { EditorialSuggestion } from "./editorial";

import { devColor, devFont } from "./dev.stylex";

const styles = stylex.create({
  preview: {
    marginTop: "0.75rem",
    marginInline: 0,
    marginBottom: "1.5rem",
    paddingBlock: "0.65rem",
    paddingInline: "0.85rem",
    borderInlineStartWidth: 2,
    borderInlineStartStyle: "solid",
    borderInlineStartColor: devColor.accent,
    backgroundColor: "color-mix(in srgb, currentColor 5%, transparent)",
  },
  label: {
    marginTop: 0,
    marginInline: 0,
    marginBottom: "0.35rem",
    font: `600 0.75rem/1.4 ${devFont.sans}`,
  },
  text: {
    display: "grid",
    gap: "0.45rem",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  removed: {
    color: "color-mix(in srgb, currentColor 82%, transparent)",
    textDecorationLine: "line-through",
    textDecorationColor: "#e2766b",
  },
  added: {
    textDecorationLine: "underline",
    textDecorationColor: "#579c65",
    textUnderlineOffset: "0.16em",
  },
});

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The one visible paragraph or heading inside `within` that starts with `anchor`. */
export function findPassage(anchor: string, within: string): HTMLElement | undefined {
  const prefix = normalize(anchor);
  const matches = [
    ...document.querySelectorAll<HTMLElement>(`:is(${within}) :is(p, h1, h2, h3, h4, h5, h6)`),
  ].filter(
    (element) =>
      element.getClientRects().length > 0 && normalize(element.innerText).startsWith(prefix),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function InlineEditorialPreview({
  suggestion,
  replacement,
  within,
}: {
  readonly suggestion: EditorialSuggestion;
  readonly replacement: string;
  readonly within: string;
}) {
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const { anchor, id, title, before } = suggestion;

  useEffect(() => {
    const target = anchor === undefined ? undefined : findPassage(anchor, within);
    if (target === undefined) {
      setMount(null);
      return;
    }
    const element = document.createElement("div");
    element.className = stylex.props(styles.preview).className ?? "";
    element.setAttribute("data-editorial-preview", "");
    target.after(element);
    setMount(element);
    return () => element.remove();
  }, [anchor, id, within]);

  if (mount === null) return null;
  return createPortal(
    <aside aria-label={title}>
      <p {...stylex.props(styles.label)}>Proposed edit</p>
      <div {...stylex.props(styles.text)}>
        <del {...stylex.props(styles.removed)}>{before}</del>
        {replacement !== "" && <ins {...stylex.props(styles.added)}>{replacement}</ins>}
      </div>
    </aside>,
    mount,
  );
}
