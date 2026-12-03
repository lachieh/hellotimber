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
}: {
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
    const target = findPassage(anchor);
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
      preview instanceof HTMLElement && preview.classList.contains("fbk-inline-review")
        ? preview
        : target,
      panel.current,
    );
  };

  const unavailable = busy || loading || loadError !== null;
  if (!open && suggestions.length === 0 && loadError === null) return null;

  return (
    <>
      <button
        className="fbk-fab"
        type="button"
        aria-expanded={open}
        aria-controls={open ? "fbk-editorial-review" : undefined}
        ref={button}
        onClick={open ? close : onOpen}
      >
        Review
      </button>
      {open &&
        suggestions.map((suggestion) => (
          <InlineEditorialPreview
            key={suggestion.id}
            suggestion={suggestion}
            replacement={editor?.id === suggestion.id ? editor.replacement : suggestion.after}
          />
        ))}
      {open && (
        <section
          className="fbk-composer fbk-review"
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
          <div className="fbk-review__header">
            <h2 id="fbk-editorial-title">Editorial review</h2>
            <button className="fbk-button" type="button" disabled={busy} onClick={close}>
              Close
            </button>
          </div>
          {loadError !== null && (
            <p className="fbk-composer__error" role="alert">
              {loadError}
            </p>
          )}
          {loading && <p role="status">Loading suggestions…</p>}
          {!loading && suggestions.length === 0 && loadError === null && (
            <p role="status">No pending suggestions.</p>
          )}
          {suggestions.map(({ id, revision, title, reason, before, after, anchor }) => {
            const editing = editor?.id === id;
            const target = { id, revision };
            return (
              <section className="fbk-review__suggestion" key={id}>
                <h3>{title}</h3>
                <p>{reason}</p>
                <p className="fbk-review__label">Original</p>
                <pre className="fbk-review__snippet">
                  <del>{before}</del>
                </pre>
                {editing ? (
                  <label className="fbk-review__label">
                    Proposed MDX
                    <textarea
                      className="fbk-composer__input"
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
                    <p className="fbk-review__label">Proposed</p>
                    {after === "" ? (
                      <p>Delete this passage</p>
                    ) : (
                      <pre className="fbk-review__snippet">
                        <ins>{after}</ins>
                      </pre>
                    )}
                  </>
                )}
                {feedback?.id === id && (
                  <p className="fbk-composer__error" role="alert">
                    {feedback.message}
                  </p>
                )}
                <div className="fbk-composer__actions">
                  {anchor !== undefined && (
                    <button className="fbk-button" type="button" onClick={() => jump(id, anchor)}>
                      Jump to passage
                    </button>
                  )}
                  <span className="fbk-spacer" />
                  <button
                    className="fbk-button"
                    type="button"
                    disabled={unavailable || (editor !== null && !editing)}
                    onClick={() => void submit({ ...target, action: "reject" })}
                  >
                    Reject
                  </button>
                  {editing ? (
                    <>
                      <button
                        className="fbk-button"
                        type="button"
                        disabled={busy}
                        onClick={() => setEditor(null)}
                      >
                        Cancel
                      </button>
                      <button
                        className="fbk-button fbk-button--primary"
                        type="button"
                        disabled={unavailable}
                        onClick={() => void submit(editor)}
                      >
                        Save proposal
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="fbk-button"
                        type="button"
                        disabled={unavailable || editor !== null}
                        onClick={() => {
                          setFeedback(null);
                          setEditor({ ...target, action: "edit", replacement: after });
                          if (anchor !== undefined) jump(id, anchor);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="fbk-button fbk-button--primary"
                        type="button"
                        disabled={unavailable || editor !== null}
                        onClick={() => {
                          if (anchor !== undefined && passage(id, anchor) === undefined) return;
                          void submit({ ...target, action: "approve" });
                        }}
                      >
                        Approve
                      </button>
                    </>
                  )}
                </div>
              </section>
            );
          })}
        </section>
      )}
    </>
  );
}
