import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import type { LinkPreview } from "./build/link-previews";
import * as stylex from "@stylexjs/stylex";
import { color, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { TextLink } from "../../components/Link";

const styles = stylex.create({
  footnote: {
    color: { default: color.ink, ":hover": color.signal, ":target": color.signal },
    textDecorationLine: "none",
  },
  backref: { fontWeight: 600 },
  reference: {
    display: "inline-flex",
    fontWeight: "normal",
    alignItems: "center",
    justifyContent: "center",
    minInlineSize: "1.2em",
    marginInline: "0.15em",
    paddingBlock: "0.08em",
    paddingInline: "0.24em",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: color.hairline,
    borderRadius: "0.2em",
    lineHeight: 1,
    fontVariantNumeric: "tabular-nums",
    scrollMarginBlock: "1.5rem",
  },
  link: { position: "relative" },
  card: (shift: number) => ({
    position: "absolute",
    zIndex: 20,
    top: "calc(100% + 0.375rem)",
    left: 0,
    display: "grid",
    gap: "0.25rem",
    width: "min(20rem, calc(100vw - 2rem))",
    paddingTop: 0,
    paddingInline: 0,
    paddingBottom: "0.75rem",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.ink,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.hairline,
    backgroundColor: color.paper,
    boxShadow: `0 12px 32px -12px color-mix(in oklch, ${color.ink} 35%, transparent)`,
    fontSize: page.label,
    lineHeight: 1.4,
    textWrap: "pretty",
    pointerEvents: "none",
    translate: `${-shift}px 0`,
  }),
  image: {
    width: "100%",
    aspectRatio: 1.91,
    marginBottom: "0.25rem",
    objectFit: "cover",
    backgroundColor: color.hairline,
  },
  copy: { paddingBlock: 0, paddingInline: "0.75rem" },
  first: { paddingTop: "0.625rem" },
  site: { color: color.ink2 },
  title: { fontSize: "0.9375rem", fontWeight: 600, color: color.ink },
  description: {
    display: "-webkit-box",
    overflow: "hidden",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 3,
    color: color.ink2,
  },
});

const SHOW_AFTER_MS = 350;
const HIDE_AFTER_MS = 150;

type PostLinkProps = Omit<ComponentProps<"a">, "className" | "style"> & {
  "data-preview"?: string;
  "data-footnote-ref"?: boolean | "";
  "data-footnote-backref"?: boolean | "";
};

/** An ordinary link, a footnote marker, or an external link with a preview card. */
export function PostLink({ "data-preview": data, ...props }: PostLinkProps) {
  if (props["data-footnote-ref"] !== undefined)
    return <TextLink {...props} role="doc-noteref" style={[styles.footnote, styles.reference]} />;
  if (props["data-footnote-backref"] !== undefined)
    return <TextLink {...props} role="doc-backlink" style={[styles.footnote, styles.backref]} />;
  if (data === undefined) return <TextLink {...props} />;
  return <LinkWithPreview {...props} preview={JSON.parse(data) as LinkPreview} />;
}

function LinkWithPreview({
  preview,
  ...props
}: Omit<ComponentProps<"a">, "className" | "style"> & { preview: LinkPreview }) {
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
      {...stylex.props(styles.link)}
      onMouseEnter={() => later(true, SHOW_AFTER_MS)}
      onMouseLeave={() => later(false, HIDE_AFTER_MS)}
      onFocus={() => later(true, 0)}
      onBlur={() => later(false, 0)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <TextLink {...props} />
      {open && (
        <span ref={cardRef} {...stylex.props(styles.card(shift))} aria-hidden="true">
          {preview.image !== undefined && (
            <img {...stylex.props(styles.image)} src={preview.image} alt="" loading="lazy" />
          )}
          <span
            {...stylex.props(styles.copy, styles.site, preview.image === undefined && styles.first)}
          >
            {preview.site}
          </span>
          <span {...stylex.props(styles.copy, styles.title)}>{preview.title}</span>
          {preview.description !== undefined && (
            <span {...stylex.props(styles.copy, styles.description)}>{preview.description}</span>
          )}
        </span>
      )}
    </span>
  );
}
