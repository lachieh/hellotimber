import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { FullWidthViewport } from "../../../components/FullWidthViewport";
import { Figure } from "../../../components/Figure";
import { REFERENCES } from "./references";
import "./reference-grid.css";

export function ReferenceGrid({ caption }: { caption: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>();
  const selected = selectedIndex === undefined ? undefined : REFERENCES[selectedIndex];

  function moveSelection(offset: number) {
    setSelectedIndex((index) =>
      index === undefined ? index : (index + offset + REFERENCES.length) % REFERENCES.length,
    );
  }

  return (
    <Figure kind="reference-grid" caption={caption}>
      <FullWidthViewport
        className="fig-reference-grid"
        mode="scroll"
        label="Nokia 3310 reference images"
      >
        {REFERENCES.map((image, index) => (
          <a
            className="fig-reference-grid__link"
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
              src={image.thumbnail}
              alt={image.alt}
              width={image.width}
              height={image.height}
              loading="lazy"
              decoding="async"
            />
          </a>
        ))}
      </FullWidthViewport>
      <dialog
        ref={dialog}
        className="fig-reference-lightbox"
        aria-label="Enlarged Nokia 3310 reference"
        onClose={() => setSelectedIndex(undefined)}
      >
        <form method="dialog">
          <button type="submit" aria-label="Close lightbox">
            <X size={18} aria-hidden="true" />
          </button>
        </form>
        <div className="fig-reference-lightbox__stage">
          <button type="button" aria-label="Previous image" onClick={() => moveSelection(-1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div className="fig-reference-lightbox__image" aria-live="polite">
            {selected && <img src={selected.src} alt={selected.alt} />}
          </div>
          <button type="button" aria-label="Next image" onClick={() => moveSelection(1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </dialog>
    </Figure>
  );
}
