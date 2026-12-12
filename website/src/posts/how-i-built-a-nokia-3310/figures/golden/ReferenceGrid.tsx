import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { FullWidthViewport } from "@heywood.dev/ui/layout/FullWidthViewport";
import { Figure } from "@heywood.dev/ui/figures/Figure";
import { REFERENCES } from "./references";
import * as stylex from "@stylexjs/stylex";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { TextLink } from "../../../../features/shell/Link";
import { focus } from "@heywood.dev/ui/tokens/focus";

const styles = stylex.create({
  grid: {
    display: "grid",
    gridTemplateRows: "repeat(2, auto)",
    gridAutoFlow: "column",
    gridAutoColumns: "7rem",
    gap: "0.375rem",
    paddingBottom: "0.25rem",
    scrollSnapType: { default: "x proximity", ":is([data-scrolling-bar])": "none" },
  },
  link: {
    display: "block",
    minWidth: 0,
    aspectRatio: "4 / 3",
    scrollSnapAlign: "start",
    outlineOffset: { default: null, ":focus-visible": -2 },
  },
  thumbnail: { display: "block", width: "100%", height: "100%", objectFit: "cover" },
  lightbox: {
    position: "fixed",
    inset: 0,
    width: "fit-content",
    height: "fit-content",
    maxWidth: "calc(100% - 1rem)",
    maxHeight: "calc(100dvh - 1rem)",
    margin: "auto",
    padding: "0.5rem",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: color.hairline,
    backgroundColor: color.paper,
    color: color.ink,
    "::backdrop": { backgroundColor: "rgb(255 255 255 / 55%)", backdropFilter: "blur(8px)" },
  },
  form: { display: "flex", justifyContent: "flex-end", margin: 0, marginBottom: "0.5rem" },
  stage: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    gap: "clamp(0.25rem, 1vw, 0.75rem)",
  },
  button: {
    display: "grid",
    placeItems: "center",
    width: "2.5rem",
    height: "2.5rem",
    padding: 0,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: { default: color.hairline, ":hover": color.ink },
    borderRadius: "0.25rem",
    backgroundColor: color.paper,
    color: color.ink,
    cursor: "pointer",
    outlineOffset: { default: null, ":focus-visible": 2 },
  },
  image: {
    display: "block",
    maxWidth: "100%",
    maxHeight: "calc(100dvh - 6rem)",
    marginInline: "auto",
    objectFit: "contain",
  },
});

export function ReferenceGrid({ caption }: { caption: ReactNode }) {
  return (
    <Figure caption={caption}>
      <ReferenceGridBody />
    </Figure>
  );
}

function ReferenceGridBody() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>();
  const selected = selectedIndex === undefined ? undefined : REFERENCES[selectedIndex];

  function moveSelection(offset: number) {
    setSelectedIndex((index) =>
      index === undefined ? index : (index + offset + REFERENCES.length) % REFERENCES.length,
    );
  }

  return (
    <>
      <FullWidthViewport style={styles.grid} mode="scroll" label="Nokia 3310 reference images">
        {REFERENCES.map((image, index) => (
          <TextLink
            style={styles.link}
            data-post-content
            key={image.src}
            href={image.src}
            title="View larger image"
            onClick={(event) => {
              if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey ||
                !dialog.current?.showModal
              ) {
                return;
              }
              dialog.current.showModal();
              event.preventDefault();
              setSelectedIndex(index);
            }}
          >
            <img
              {...stylex.props(styles.thumbnail)}
              src={image.thumbnail}
              alt={image.alt}
              width={image.width}
              height={image.height}
              loading="lazy"
              decoding="async"
            />
          </TextLink>
        ))}
      </FullWidthViewport>
      <dialog
        ref={dialog}
        {...stylex.props(styles.lightbox)}
        aria-label="Enlarged Nokia 3310 reference"
        onClose={() => setSelectedIndex(undefined)}
      >
        <form method="dialog" {...stylex.props(styles.form)}>
          <button
            {...stylex.props(focus.ring, styles.button)}
            type="submit"
            aria-label="Close lightbox"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </form>
        <div {...stylex.props(styles.stage)}>
          <button
            {...stylex.props(focus.ring, styles.button)}
            type="button"
            aria-label="Previous image"
            onClick={() => moveSelection(-1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div aria-live="polite">
            {selected && (
              <img {...stylex.props(styles.image)} src={selected.src} alt={selected.alt} />
            )}
          </div>
          <button
            {...stylex.props(focus.ring, styles.button)}
            type="button"
            aria-label="Next image"
            onClick={() => moveSelection(1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </dialog>
    </>
  );
}
