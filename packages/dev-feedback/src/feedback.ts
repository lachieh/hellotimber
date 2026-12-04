// Feedback from the browser in dev: a note on the element it was picked on, posted to the dev
// server, which appends it to `.feedback/inbox.jsonl` at the repo root for an agent to read.

export const FEEDBACK_ENDPOINT = "/__feedback";

/** The element a note is about, as the page had it. */
export interface PickedElement {
  /** `file:line:col` of the JSX that made it (TanStack devtools' `data-tsd-source`). */
  readonly source: string | null;
  /** The sources of the components around it, innermost first. */
  readonly sources: readonly string[];
  readonly selector: string;
  readonly tag: string;
  readonly text: string;
  readonly html: string;
  readonly rect: { x: number; y: number; width: number; height: number };
  /** Where in the element the click landed, 0–1 across and down (a key on the canvas, say). */
  readonly at: { x: number; y: number };
}

export interface Feedback {
  readonly comment: string;
  readonly url: string;
  readonly viewport: { width: number; height: number };
  readonly element: PickedElement | null;
}

const SOURCE = "data-tsd-source";

function selectorOf(element: Element): string {
  const parts: string[] = [];
  for (
    let node: Element | null = element;
    node && node !== document.body;
    node = node.parentElement
  ) {
    if (node.id) {
      parts.unshift(`#${CSS.escape(node.id)}`);
      break;
    }
    const tag = node.tagName;
    const classes = [...node.classList].slice(0, 2).map((name) => `.${CSS.escape(name)}`);
    const siblings = node.parentElement
      ? [...node.parentElement.children].filter((sibling) => sibling.tagName === tag)
      : [];
    const nth = siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(node) + 1})` : "";
    parts.unshift(`${tag.toLowerCase()}${classes.join("")}${nth}`);
  }
  return parts.join(" > ");
}

export function pickedElement(element: Element, clientX: number, clientY: number): PickedElement {
  const sources: string[] = [];
  for (let node: Element | null = element; node && sources.length < 6; node = node.parentElement) {
    const source = node.getAttribute(SOURCE);
    if (source !== null && sources.at(-1) !== source) sources.push(source);
  }
  const rect = element.getBoundingClientRect();
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    source: sources[0] ?? null,
    sources,
    selector: selectorOf(element),
    tag: element.tagName.toLowerCase(),
    text: (element.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 200),
    html: element.outerHTML.replace(/ data-tsd-source="[^"]*"/g, "").slice(0, 1500),
    rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    at: {
      x: round((clientX - rect.x) / Math.max(1, rect.width)),
      y: round((clientY - rect.y) / Math.max(1, rect.height)),
    },
  };
}

/** `src/home/Home.tsx:77:11` → `Home.tsx:77`, for labels. */
export function shortSource(source: string): string {
  const [file = source, line] = source.split(":");
  return `${file.split("/").at(-1)}${line === undefined ? "" : `:${line}`}`;
}
