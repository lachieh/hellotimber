import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import type { LinkPreview } from "./build/link-previews";

const SHOW_AFTER_MS = 350;
const HIDE_AFTER_MS = 150;

type PostLinkProps = ComponentProps<"a"> & {
  "data-preview"?: string;
  "data-footnote-ref"?: boolean | "";
  "data-footnote-backref"?: boolean | "";
};

/** An ordinary link, a footnote marker, or an external link with a preview card. */
export function PostLink({ "data-preview": data, ...props }: PostLinkProps) {
  if (props["data-footnote-ref"] !== undefined) return <a {...props} role="doc-noteref" />;
  if (props["data-footnote-backref"] !== undefined) return <a {...props} role="doc-backlink" />;
  if (data === undefined) return <a {...props} />;
  return <LinkWithPreview {...props} preview={JSON.parse(data) as LinkPreview} />;
}

function LinkWithPreview({ preview, ...props }: ComponentProps<"a"> & { preview: LinkPreview }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cardRef = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  const later = (next: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  // Keep the card on screen: shift it left when the link sits near the right edge.
  // (It opens unshifted, so the first measure is where it would sit.)
  useLayoutEffect(() => {
    if (!open || cardRef.current === null) {
      setShift(0);
      return;
    }
    const { right } = cardRef.current.getBoundingClientRect();
    setShift(Math.max(0, right - (document.documentElement.clientWidth - 12)));
  }, [open]);

  return (
    <span
      className="post-link"
      onMouseEnter={() => later(true, SHOW_AFTER_MS)}
      onMouseLeave={() => later(false, HIDE_AFTER_MS)}
      onFocus={() => later(true, 0)}
      onBlur={() => later(false, 0)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <a {...props} />
      {open && (
        <span
          ref={cardRef}
          className="post-link__card"
          aria-hidden="true"
          style={{ translate: `${-shift}px 0` }}
        >
          {preview.image !== undefined && (
            <img className="post-link__image" src={preview.image} alt="" loading="lazy" />
          )}
          <span className="post-link__site">{preview.site}</span>
          <span className="post-link__title">{preview.title}</span>
          {preview.description !== undefined && (
            <span className="post-link__description">{preview.description}</span>
          )}
        </span>
      )}
    </span>
  );
}
