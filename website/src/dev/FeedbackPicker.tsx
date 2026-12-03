import * as stylex from "@stylexjs/stylex";
import { useLocation } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  FEEDBACK_ENDPOINT,
  pickedElement,
  shortSource,
  type Feedback,
  type PickedElement,
} from "./feedback";
import { EDITORIAL_POST } from "./editorial";
import { EditorialReview } from "./EditorialReview";
import {
  DevActions,
  DevButton,
  DevDockButton,
  DevError,
  DevInput,
  DevPanel,
  DevSpacer,
} from "./DevControls";
import { devColor, devFont } from "./dev.stylex";

const styles = stylex.create({
  root: {
    font: `12px/1.4 ${devFont.sans}`,
    color: devColor.text,
  },
  outline: {
    position: "fixed",
    zIndex: 2147483600,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: devColor.accent,
    borderRadius: 2,
    backgroundColor: "rgba(79, 140, 255, 0.08)",
    pointerEvents: "none",
  },
  rectangle: (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    width,
    height,
  }),
  outlineLabel: {
    position: "absolute",
    bottom: "100%",
    left: -2,
    marginBottom: 2,
    paddingBlock: 2,
    paddingInline: 6,
    borderRadius: 3,
    backgroundColor: devColor.accent,
    color: "#fff",
    font: `11px/1.4 ${devFont.mono}`,
    whiteSpace: "nowrap",
  },
  insideLabel: {
    top: 0,
    bottom: "auto",
    margin: 2,
  },
  status: {
    position: "fixed",
    zIndex: 2147483601,
    top: 12,
    left: "50%",
    translate: "-50% 0",
    paddingBlock: 6,
    paddingInline: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: devColor.line,
    borderRadius: 6,
    backgroundColor: devColor.bg,
    boxShadow: "0 6px 24px rgba(0, 0, 0, 0.3)",
  },
  pageNote: {
    padding: 0,
    borderWidth: 0,
    borderStyle: "none",
    backgroundColor: "transparent",
    color: devColor.accent,
    font: "inherit",
    textDecorationLine: "underline",
    cursor: "pointer",
  },
  composer: (left: number, top: number, width: number) => ({ left, top, width }),
  about: {
    margin: 0,
    overflow: "hidden",
    color: devColor.dim,
    font: `11px/1.4 ${devFont.mono}`,
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  dock: {
    position: "fixed",
    zIndex: 2147483601,
    bottom: 12,
    left: 12,
    display: "flex",
    gap: 6,
  },
});

type Mode =
  | { kind: "idle" }
  | { kind: "picking" }
  | { kind: "reviewing" }
  | { kind: "composing"; element: Element | null; picked: PickedElement | null }
  | { kind: "sent" };

function inPicker(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[data-feedback-picker]") !== null;
}

/** Where the element is now (it may have scrolled since it was picked). */
function useRectOf(element: Element | null): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (element === null) {
      setRect(null);
      return;
    }
    const update = () => setRect(element.getBoundingClientRect());
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [element]);
  return rect;
}

function Outline({ element, label }: { element: Element | null; label?: string }) {
  const rect = useRectOf(element);
  if (rect === null) return null;
  return (
    <div
      {...stylex.props(styles.outline, styles.rectangle(rect.x, rect.y, rect.width, rect.height))}
    >
      {label !== undefined && (
        <span {...stylex.props(styles.outlineLabel, rect.y < 24 && styles.insideLabel)}>
          {label}
        </span>
      )}
    </div>
  );
}

function labelOf(element: Element): string {
  const source = element.closest("[data-tsd-source]")?.getAttribute("data-tsd-source");
  const { width, height } = element.getBoundingClientRect();
  const size = `${Math.round(width)}×${Math.round(height)}`;
  return `${element.tagName.toLowerCase()} · ${source ? shortSource(source) : "no source"} · ${size}`;
}

function Composer({
  mode,
  onCancel,
  onPickAgain,
  onSent,
}: {
  mode: Extract<Mode, { kind: "composing" }>;
  onCancel: () => void;
  onPickAgain: () => void;
  onSent: () => void;
}) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const rect = useRectOf(mode.element);

  const send = async () => {
    if (comment.trim() === "" || sending) return;
    setSending(true);
    setError(null);
    const feedback: Feedback = {
      comment: comment.trim(),
      url: location.href,
      viewport: { width: innerWidth, height: innerHeight },
      element: mode.picked,
    };
    try {
      const response = await fetch(FEEDBACK_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(feedback),
      });
      if (!response.ok) throw new Error((await response.text()) || `HTTP ${response.status}`);
      onSent();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      setSending(false);
    }
  };

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void send();
    }
    if (event.key === "Escape") onCancel();
  };

  // Below the element if it fits, else above it, else centred; always on screen.
  const width = Math.min(360, innerWidth - 16);
  const height = 210;
  const left =
    rect === null
      ? (innerWidth - width) / 2
      : Math.min(Math.max(8, rect.x), innerWidth - width - 8);
  const top =
    rect === null
      ? (innerHeight - height) / 2
      : rect.bottom + 8 + height < innerHeight
        ? rect.bottom + 8
        : rect.top - 8 - height > 0
          ? rect.top - 8 - height
          : innerHeight - height - 8;

  return (
    <DevPanel role="dialog" aria-label="Feedback" style={styles.composer(left, top, width)}>
      <p {...stylex.props(styles.about)}>
        {mode.picked === null
          ? "On this page"
          : `${mode.picked.tag} · ${mode.picked.source === null ? "no source" : shortSource(mode.picked.source)}`}
      </p>
      <DevInput
        autoFocus
        rows={4}
        placeholder="What should change?"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        onKeyDown={onKey}
      />
      {error !== null && <DevError>{error}</DevError>}
      <DevActions>
        <DevButton onClick={onPickAgain}>Pick again</DevButton>
        <DevSpacer />
        <DevButton onClick={onCancel}>Cancel</DevButton>
        <DevButton primary disabled={comment.trim() === "" || sending} onClick={() => void send()}>
          {sending ? "Sending…" : "Send ⌘↵"}
        </DevButton>
      </DevActions>
    </DevPanel>
  );
}

/**
 * Dev only: pick an element (or the page) and leave a note on it for the agent working on the
 * site. Alt+Shift+C or the button starts picking; Esc stops.
 */
export default function FeedbackPicker() {
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [reviewTarget, setReviewTarget] = useState<HTMLElement | null>(null);
  const canReview = useLocation({
    select: ({ pathname }) => pathname.replace(/\/$/, "") === EDITORIAL_POST,
  });
  const [hovered, setHovered] = useState<Element | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const startPicking = useCallback(() => {
    setReviewTarget(null);
    setMode({ kind: "picking" });
  }, []);
  const stop = useCallback(() => {
    setMode({ kind: "idle" });
    setHovered(null);
    setReviewTarget(null);
  }, []);

  useEffect(() => {
    if (!canReview && mode.kind === "reviewing") stop();
  }, [canReview, mode.kind, stop]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.code === "KeyC") {
        event.preventDefault();
        if (modeRef.current.kind === "picking") stop();
        else startPicking();
      } else if (event.key === "Escape" && modeRef.current.kind === "picking") {
        stop();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [startPicking, stop]);

  useEffect(() => {
    if (mode.kind !== "picking") return;
    const onMove = (event: PointerEvent) => {
      const target = document.elementFromPoint(event.clientX, event.clientY);
      setHovered(target === null || inPicker(target) ? null : target);
    };
    // Swallow the press so the page under it (a phone key, a link) doesn't act on it.
    const swallow = (event: Event) => {
      if (inPicker(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onClick = (event: MouseEvent) => {
      if (inPicker(event.target)) return;
      swallow(event);
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (target === null || inPicker(target)) return;
      setHovered(null);
      setMode({
        kind: "composing",
        element: target,
        picked: pickedElement(target, event.clientX, event.clientY),
      });
    };
    const pressEvents = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart"] as const;
    document.addEventListener("pointermove", onMove, true);
    for (const type of pressEvents) document.addEventListener(type, swallow, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointermove", onMove, true);
      for (const type of pressEvents) document.removeEventListener(type, swallow, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [mode.kind]);

  useEffect(() => {
    if (mode.kind !== "sent") return;
    const timer = setTimeout(stop, 1800);
    return () => clearTimeout(timer);
  }, [mode.kind, stop]);

  return (
    <div data-feedback-picker {...stylex.props(styles.root)}>
      {mode.kind === "picking" && (
        <>
          <style>{"html, html * { cursor: crosshair !important; }"}</style>
          <Outline element={hovered} label={hovered === null ? undefined : labelOf(hovered)} />
          <div role="status" {...stylex.props(styles.status)}>
            Click an element to leave a note · Esc to stop ·{" "}
            <button
              type="button"
              onClick={() => setMode({ kind: "composing", element: null, picked: null })}
              {...stylex.props(styles.pageNote)}
            >
              note on the page
            </button>
          </div>
        </>
      )}
      {mode.kind === "composing" && (
        <>
          <Outline element={mode.element} />
          <Composer
            mode={mode}
            onCancel={stop}
            onPickAgain={startPicking}
            onSent={() => setMode({ kind: "sent" })}
          />
        </>
      )}
      {mode.kind === "sent" && (
        <div role="status" {...stylex.props(styles.status)}>
          Sent
        </div>
      )}
      {canReview && mode.kind === "reviewing" && <Outline element={reviewTarget} />}
      <div {...stylex.props(styles.dock)}>
        <DevDockButton
          active={mode.kind === "picking"}
          aria-pressed={mode.kind === "picking"}
          title="Leave a note on an element (Alt+Shift+C)"
          onClick={mode.kind === "picking" ? stop : startPicking}
        >
          Note
        </DevDockButton>
        {canReview && (
          <EditorialReview
            open={mode.kind === "reviewing"}
            onOpen={() => setMode({ kind: "reviewing" })}
            onClose={stop}
            onOutline={setReviewTarget}
          />
        )}
      </div>
    </div>
  );
}
