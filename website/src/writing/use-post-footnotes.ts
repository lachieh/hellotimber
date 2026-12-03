import { useLayoutEffect, type RefObject } from "react";

const MARGIN_GAP = 24;
const MIN_NOTE_WIDTH = 184;
const MAX_NOTE_WIDTH = 248;
const NOTE_GAP = 16;

export function usePostFootnotes(bodyRef: RefObject<HTMLDivElement | null>, slug: string) {
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const article = body?.closest("article");
    if (!body || !article) return;

    let frame = 0;
    let section: HTMLElement | null = null;
    let notes: { note: HTMLLIElement; marker: HTMLAnchorElement }[] = [];

    const reset = () => {
      section?.removeAttribute("data-margin-notes");
      section?.style.removeProperty("--post-footnote-width");
      for (const { note } of notes) note.style.removeProperty("inset-block-start");
    };

    const measure = () => {
      frame = 0;
      if (!section || notes.length === 0) return;
      const bounds = body.getBoundingClientRect();
      const room = article.getBoundingClientRect().right - bounds.right - MARGIN_GAP;
      if (room < MIN_NOTE_WIDTH) {
        reset();
        return;
      }

      section.style.setProperty("--post-footnote-width", `${Math.min(room, MAX_NOTE_WIDTH)}px`);
      section.setAttribute("data-margin-notes", "");
      let nextTop = 0;
      // Measure all rows before moving any of them so nearby notes can share the margin.
      const positions = notes.map(({ marker, note }) => {
        const top = Math.max(nextTop, marker.getBoundingClientRect().top - bounds.top);
        nextTop = top + note.getBoundingClientRect().height + NOTE_GAP;
        return top;
      });
      notes.forEach(({ note }, index) => {
        note.style.insetBlockStart = `${positions[index]}px`;
      });
    };

    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };
    const sizes = new ResizeObserver(schedule);

    const collect = () => {
      reset();
      sizes.disconnect();
      sizes.observe(body);
      sizes.observe(article);
      section = body.querySelector<HTMLElement>(":scope > [data-footnotes]");
      notes = [];
      if (!section) return;

      const markers = new Map<string, HTMLAnchorElement>();
      for (const marker of body.querySelectorAll<HTMLAnchorElement>("[data-footnote-ref]")) {
        if (section.contains(marker)) continue;
        const target = marker.hash.slice(1);
        if (!markers.has(target)) markers.set(target, marker);
      }

      const items = section.querySelectorAll<HTMLLIElement>(":scope > ol > li[id]");
      for (const note of items) {
        const marker = markers.get(note.id);
        if (!marker) {
          notes = [];
          return;
        }
        notes.push({ note, marker });
        sizes.observe(note);
      }
    };

    const content = new MutationObserver(() => {
      collect();
      schedule();
    });
    content.observe(body, { childList: true });
    collect();
    measure();

    return () => {
      content.disconnect();
      sizes.disconnect();
      cancelAnimationFrame(frame);
      reset();
    };
  }, [bodyRef, slug]);
}
