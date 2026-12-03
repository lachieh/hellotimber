import { Link } from "@tanstack/react-router";
import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { SECTIONS } from "../content/sections";
// The menu also sits in the post pages' running head.
import "./home.css";

/** The sections, the current route's marked: entering a section moves the mark, not highlighting
 *  it on the phone. */
function SectionLinks({ onSelect }: { onSelect?: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <ol>
      {SECTIONS.map((section, index) => (
        <li key={section.id}>
          <Link to={section.route} activeProps={{ "aria-current": "page" }} onClick={onSelect}>
            <span className="cat-num">{index + 1}</span>
            {section.label}
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** The contents as a native disclosure for the running head, shown on narrow screens only. */
export function ContentsMenu() {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  function close() {
    if (!disclosure.current?.open) return;
    summary.current?.focus();
    disclosure.current.open = false;
  }

  function handleKey(event: KeyboardEvent<HTMLDetailsElement>) {
    // These keys belong to the disclosure while focus is inside it.
    if (event.key === "Enter" || event.key === "Escape") event.stopPropagation();
    if (event.type === "keydown" && event.key === "Escape" && event.currentTarget.open) {
      event.preventDefault();
      close();
    }
  }

  function select(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      close();
    }
  }

  return (
    <nav className="cat-head__menu" aria-label="Contents">
      <details
        ref={disclosure}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDownCapture={handleKey}
        onKeyUpCapture={handleKey}
      >
        <summary ref={summary} className="cat-label">
          Contents
        </summary>
        <SectionLinks onSelect={select} />
      </details>
    </nav>
  );
}

/** The index beside the phone on wide screens. */
export function Contents() {
  return (
    <nav className="cat-index" aria-label="Contents">
      <h2 className="cat-label">Contents</h2>
      <SectionLinks />
    </nav>
  );
}
