import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import { InlineEditorialPreview, findPassage } from "./InlineEditorialPreview";
import {
  EDITORIAL_ENDPOINT,
  EDITORIAL_HEADER,
  isEditorialSuggestion,
  isRecord,
  type EditorialAction,
  type EditorialSuggestion,
} from "./editorial";

import {
  DevActions,
  DevButton,
  DevDockButton,
  DevError,
  DevInput,
  DevPanel,
  DevSpacer,
} from "./DevControls";
import { devColor } from "./dev.stylex";

const styles = stylex.create({
  review: {
    boxSizing: "border-box",
    right: 12,
    bottom: 48,
    width: "min(34rem, calc(100vw - 24px))",
    maxHeight: { default: "min(76dvh, 50rem)", "@media (max-width: 42rem)": "48dvh" },
    overflowY: "auto",
    overscrollBehavior: "contain",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { margin: 0, fontSize: 14 },
  suggestionTitle: { margin: 0, fontSize: 13 },
  paragraph: { margin: 0 },
  suggestion: {
    display: "grid",
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: devColor.line,
  },
  label: { margin: 0, color: devColor.dim },
  snippet: {
    margin: 0,
    padding: 6,
    borderRadius: 4,
    backgroundColor: devColor.input,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  },
  removed: { color: devColor.removed },
  added: { color: devColor.added },
  actions: { flexWrap: "wrap" },
});

async function requestReview(action?: EditorialAction): Promise<EditorialSuggestion[]> {
  const headers = new Headers({ [EDITORIAL_HEADER]: "1" });
  if (action) headers.set("content-type", "application/json");
  const response = await fetch(EDITORIAL_ENDPOINT, {
    headers,
    mode: "same-origin",
    ...(action && { method: "POST", body: JSON.stringify(action) }),
  });
  const result: unknown = await response.json();
  if (response.ok && Array.isArray(result) && result.every(isEditorialSuggestion)) return result;
  if (isRecord(result) && typeof result.error === "string") throw new Error(result.error);
  throw new Error("The dev server returned an invalid review response.");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Review could not be loaded.";
}

function scrollToPassage(passage: HTMLElement, panel: HTMLElement | null) {
  const target = passage.getBoundingClientRect();
  const overlay = panel?.getBoundingClientRect();
  const overlaps = overlay && overlay.left < target.right && overlay.right > target.left;
  const availableHeight = overlaps ? overlay.top : window.innerHeight;
  window.scrollBy({
    top: target.top - Math.max(16, (availableHeight - target.height) / 2),
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
}

export function EditorialReview({
  open,
  onOpen,
  onClose,
  onOutline,
  within,
}: {
  /** A selector for the element whose paragraphs and headings the suggestions are about. */
  readonly within: string;
  readonly open: boolean;
  readonly onOpen: () => void;
  readonly onClose: () => void;
  readonly onOutline: (element: HTMLElement | null) => void;
}) {
  const [suggestions, setSuggestions] = useState<EditorialSuggestion[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Extract<EditorialAction, { action: "edit" }> | null>(null);
  const [feedback, setFeedback] = useState<{ id: string; message: string } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void requestReview().then(
      (items) => {
        if (active) {
          setLoading(false);
          setLoadError(null);
          setSuggestions(items);
        }
      },
      (error: unknown) => {
        if (active) {
          setLoading(false);
          setLoadError(errorMessage(error));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [open]);

  const close = () => {
    if (busy) return;
    onClose();
    button.current?.focus();
  };

  const submit = async (action: EditorialAction) => {
    setBusy(true);
    setFeedback(null);
    try {
      setSuggestions(await requestReview(action));
      setEditor(null);
      onOutline(null);
    } catch (error) {
      setFeedback({ id: action.id, message: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  };

  const passage = (id: string, anchor: string) => {
    const target = findPassage(anchor, within);
    if (target === undefined) {
      onOutline(null);
      setFeedback({
        id,
        message: "Passage conflict. The visible text did not match exactly one passage.",
      });
    }
    return target;
  };

  const jump = (id: string, anchor: string) => {
    const target = passage(id, anchor);
    if (target === undefined) return;
    onOutline(target);
    const preview = target.nextElementSibling;
    scrollToPassage(
      preview instanceof HTMLElement && preview.hasAttribute("data-editorial-preview")
        ? preview
        : target,
      panel.current,
    );
  };

  const unavailable = busy || loading || loadError !== null;
  if (!open && suggestions.length === 0 && loadError === null) return null;

  return (
    <>
      <DevDockButton
        active={open}
        aria-expanded={open}
        aria-controls={open ? "fbk-editorial-review" : undefined}
        ref={button}
        onClick={open ? close : onOpen}
      >
        Review
      </DevDockButton>
      {open &&
        suggestions.map((suggestion) => (
          <InlineEditorialPreview
            key={suggestion.id}
            suggestion={suggestion}
            within={within}
            replacement={editor?.id === suggestion.id ? editor.replacement : suggestion.after}
          />
        ))}
      {open && (
        <DevPanel
          as="section"
          style={styles.review}
          id="fbk-editorial-review"
          role="dialog"
          aria-labelledby="fbk-editorial-title"
          ref={panel}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            close();
          }}
        >
          <div {...stylex.props(styles.header)}>
            <h2 id="fbk-editorial-title" {...stylex.props(styles.title)}>
              Editorial review
            </h2>
            <DevButton disabled={busy} onClick={close}>
              Close
            </DevButton>
          </div>
          {loadError !== null && <DevError role="alert">{loadError}</DevError>}
          {loading && (
            <p role="status" {...stylex.props(styles.paragraph)}>
              Loading suggestions…
            </p>
          )}
          {!loading && suggestions.length === 0 && loadError === null && (
            <p role="status" {...stylex.props(styles.paragraph)}>
              No pending suggestions.
            </p>
          )}
          {suggestions.map(({ id, revision, title, reason, before, after, anchor }) => {
            const editing = editor?.id === id;
            const target = { id, revision };
            return (
              <section key={id} {...stylex.props(styles.suggestion)}>
                <h3 {...stylex.props(styles.suggestionTitle)}>{title}</h3>
                <p {...stylex.props(styles.paragraph)}>{reason}</p>
                <p {...stylex.props(styles.label)}>Original</p>
                <pre {...stylex.props(styles.snippet)}>
                  <del {...stylex.props(styles.removed)}>{before}</del>
                </pre>
                {editing ? (
                  <label {...stylex.props(styles.label)}>
                    Proposed MDX
                    <DevInput
                      autoFocus
                      rows={6}
                      value={editor.replacement}
                      disabled={busy}
                      onChange={(event) =>
                        setEditor({ ...editor, replacement: event.target.value })
                      }
                    />
                  </label>
                ) : (
                  <>
                    <p {...stylex.props(styles.label)}>Proposed</p>
                    {after === "" ? (
                      <p {...stylex.props(styles.paragraph)}>Delete this passage</p>
                    ) : (
                      <pre {...stylex.props(styles.snippet)}>
                        <ins {...stylex.props(styles.added)}>{after}</ins>
                      </pre>
                    )}
                  </>
                )}
                {feedback?.id === id && <DevError role="alert">{feedback.message}</DevError>}
                <DevActions style={styles.actions}>
                  {anchor !== undefined && (
                    <DevButton onClick={() => jump(id, anchor)}>Jump to passage</DevButton>
                  )}
                  <DevSpacer />
                  <DevButton
                    disabled={unavailable || (editor !== null && !editing)}
                    onClick={() => void submit({ ...target, action: "reject" })}
                  >
                    Reject
                  </DevButton>
                  {editing ? (
                    <>
                      <DevButton disabled={busy} onClick={() => setEditor(null)}>
                        Cancel
                      </DevButton>
                      <DevButton primary disabled={unavailable} onClick={() => void submit(editor)}>
                        Save proposal
                      </DevButton>
                    </>
                  ) : (
                    <>
                      <DevButton
                        disabled={unavailable || editor !== null}
                        onClick={() => {
                          setFeedback(null);
                          setEditor({ ...target, action: "edit", replacement: after });
                          if (anchor !== undefined) jump(id, anchor);
                        }}
                      >
                        Edit
                      </DevButton>
                      <DevButton
                        primary
                        disabled={unavailable || editor !== null}
                        onClick={() => {
                          if (anchor !== undefined && passage(id, anchor) === undefined) return;
                          void submit({ ...target, action: "approve" });
                        }}
                      >
                        Approve
                      </DevButton>
                    </>
                  )}
                </DevActions>
              </section>
            );
          })}
        </DevPanel>
      )}
    </>
  );
}
