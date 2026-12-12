import type { Ref } from "react";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { color, page } from "@hellotimber/instrument-ui/tokens.stylex";
// The phone's LCD outside the 3D handset: a live phone's canvas, or raw 84×48 pixels. It keeps the
// phone's own green-grey whatever page it sits on.
import { createScreenRenderer, type ScreenRenderer } from "@hellotimber/phone-screen";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { phoneKeyForKeyboardKey } from "@hellotimber/browser-phone/keyboard";
import { focus } from "../focus";
import { ScreenMirror } from "./ScreenMirror";
import { usePhone, type PhoneHandle } from "./phone-handle";

const styles = stylex.create({
  lcd: { width: "100%" },
  pane: {
    position: "relative",
    width: "calc(100% - 1rem)",
    margin: "0.5rem",
    padding: "4%",
    backgroundColor: "#c7f0d8",
    boxShadow: "inset 0 0 0 1px #43523d, 0 0 0 0.5rem #2b302a",
    outline: { default: null, ":focus-visible": `2px solid ${color.signal}` },
    outlineOffset: { default: null, ":focus-visible": "calc(0.5rem + 3px)" },
  },
  // The 3310's pixels are about 1.2 times as tall as wide, measured from the real screen.
  screen: { width: "100%", aspectRatio: "84 / 57.6" },
  canvas: { display: "block", width: "100%", height: "100%", imageRendering: "pixelated" },
  pixels: { position: "relative" },
  divider: (left: string) => ({
    position: "absolute",
    insetBlock: 0,
    left,
    width: "1px",
    backgroundColor: color.ink,
    outline: `1px solid ${color.paper}`,
    pointerEvents: "none",
    zIndex: 1,
  }),
  highlights: { position: "absolute", inset: 0, width: "100%", height: "100%", fill: "#c0293f" },
  status: {
    position: "absolute",
    inset: 0,
    display: "grid",
    placeItems: "center",
    color: "#43523d",
    fontSize: page.label,
  },
});

/** Class for a canvas created by the phone renderer. */
export const lcdCanvasClassName = stylex.props(styles.canvas).className ?? "";

const LOADING_TEXT: Record<PhoneHandle["status"], string> = {
  waiting: "",
  loading: "Switching on…",
  ready: "",
  failed: "Can't switch on.",
};

/**
 * The LCD: the phone's canvas once it has loaded, a blank pane before (what the server sends).
 * Focus it and the keyboard works the phone as on the homepage: arrows, Enter, Escape, digits.
 */
export function LcdScreen({
  label,
  interactive = true,
  paneRef,
  style,
}: {
  label: string;
  interactive?: boolean;
  paneRef?: Ref<HTMLDivElement>;
  style?: StyleXStyles;
}) {
  const phone = usePhone();
  const onKey = (action: "down" | "up") => (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || event.metaKey || event.ctrlKey || event.altKey) return;
    const key = phoneKeyForKeyboardKey(event.key);
    if (key === null || key === "power") return;
    event.preventDefault();
    if (action === "down" && event.repeat) return;
    phone.input(key, action);
  };
  return (
    <div {...stylex.props(styles.lcd, style)} data-status={phone.status}>
      <div
        {...stylex.props(focus.ring, styles.pane)}
        ref={paneRef}
        role="group"
        aria-label={label}
        tabIndex={interactive && phone.status === "ready" ? 0 : -1}
        onKeyDown={onKey("down")}
        onKeyUp={onKey("up")}
      >
        <div {...stylex.props(styles.screen)} ref={phone.screenRef} />
        {phone.status !== "ready" && (
          <p {...stylex.props(styles.status)}>{LOADING_TEXT[phone.status]}</p>
        )}
      </div>
      <ScreenMirror>
        {phone.status === "ready" ? `Screen: ${phone.text}` : LOADING_TEXT[phone.status]}
      </ScreenMirror>
    </div>
  );
}

/**
 * An LCD showing raw 84×48 pixels (a golden's frame, say): the phone's own canvas renderer, given
 * them as a game's frame. Blank, with `status` over it, until there are pixels.
 */
export function PixelLcd({
  pixels,
  highlights,
  dividerPercent,
  label,
  status = null,
  paneStyle,
  paneRef,
  style,
}: {
  pixels: Uint8Array | null;
  highlights?: Uint8Array;
  dividerPercent?: number;
  label: string;
  status?: string | null;
  paneStyle?: StyleXStyles;
  paneRef?: Ref<HTMLDivElement>;
  style?: StyleXStyles;
}) {
  const screenRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<ScreenRenderer | null>(null);
  useEffect(() => {
    const renderer = createScreenRenderer({
      paint: (fb, screen) => {
        fb.clear();
        if (screen.kind === "custom") fb.blitBitmap(screen.frame, 0, 0);
      },
    });
    renderer.canvas.className = lcdCanvasClassName;
    screenRef.current?.append(renderer.canvas);
    rendererRef.current = renderer;
    return () => {
      renderer.canvas.remove();
      rendererRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (pixels === null) return;
    rendererRef.current?.render({
      kind: "custom",
      appId: "pixels",
      frame: { width: 84, height: 48, pixels },
    });
  }, [pixels]);
  const highlightPath = useMemo(() => {
    if (highlights === undefined) return "";
    let path = "";
    for (const [index, pixel] of highlights.entries()) {
      if (pixel === 1) path += `M${index % 84} ${Math.floor(index / 84)}h1v1h-1Z`;
    }
    return path;
  }, [highlights]);
  return (
    <div {...stylex.props(styles.lcd, style)}>
      <div {...stylex.props(styles.pane, paneStyle)} ref={paneRef} role="img" aria-label={label}>
        <div {...stylex.props(styles.screen, styles.pixels)} ref={screenRef}>
          {dividerPercent !== undefined && (
            <span aria-hidden="true" {...stylex.props(styles.divider(`${dividerPercent}%`))} />
          )}
          {highlightPath !== "" && (
            <svg
              {...stylex.props(styles.highlights)}
              viewBox="0 0 84 48"
              preserveAspectRatio="none"
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              <path d={highlightPath} />
            </svg>
          )}
        </div>
        {status !== null && <p {...stylex.props(styles.status)}>{status}</p>}
      </div>
    </div>
  );
}
