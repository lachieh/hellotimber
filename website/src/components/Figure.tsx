import type { ReactNode } from "react";
import { FigureBoundary } from "./FigureBoundary";

/**
 * On a control whose `disabled` changes once the page runs: Firefox restores that state on reload,
 * before React hydrates, which then finds attributes that don't match the server's HTML.
 * (React's button props omit `autoComplete`, hence a spread.)
 */
export const NO_FORM_RESTORE = { autoComplete: "off" } as const;

/**
 * A numbered figure (the numbers are a CSS counter down the post) with its caption. What it holds
 * sits in its own error boundary: a body that fails shows a note in its place, under the same
 * caption, and the rest of the post still renders. So a figure component only composes `<Figure>`
 * around a body component that owns the hooks.
 */
export function Figure({
  kind,
  caption,
  children,
  label,
}: {
  kind: string;
  caption: ReactNode;
  children: ReactNode;
  /** What the figure is, for assistive technology: its caption's first words otherwise. */
  label?: string;
}) {
  return (
    <figure className="fig" data-kind={kind} aria-label={label}>
      <div className="fig-body">
        <FigureBoundary name={kind}>{children}</FigureBoundary>
      </div>
      <figcaption className="fig-caption">{caption}</figcaption>
    </figure>
  );
}
