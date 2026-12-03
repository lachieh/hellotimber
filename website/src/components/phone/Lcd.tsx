// The phone's LCD outside the 3D handset: a live phone's canvas, or raw 84×48 pixels. It keeps the
// phone's own green-grey whatever page it sits on.
import { createScreenRenderer, type ScreenRenderer } from "@hellotimber/phone-screen";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { phoneKeyForKeyboardKey } from "../../phone/keyboard";
import { ScreenMirror } from "./ScreenMirror";
import type { PhoneHandle } from "./phone-handle";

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
  phone,
  label,
  interactive = true,
}: {
  phone: PhoneHandle;
  label: string;
  interactive?: boolean;
}) {
  const onKey = (action: "down" | "up") => (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || event.metaKey || event.ctrlKey || event.altKey) return;
    const key = phoneKeyForKeyboardKey(event.key);
    if (key === null || key === "power") return;
    event.preventDefault();
    if (action === "down" && event.repeat) return;
    phone.input(key, action);
  };
  return (
    <div className="fig-lcd" data-status={phone.status}>
      <div
        className="fig-lcd__pane"
        role="group"
        aria-label={label}
        tabIndex={interactive && phone.status === "ready" ? 0 : -1}
        onKeyDown={onKey("down")}
        onKeyUp={onKey("up")}
      >
        <div className="fig-lcd__screen" ref={phone.screenRef} />
        {phone.status !== "ready" && (
          <p className="fig-lcd__status">{LOADING_TEXT[phone.status]}</p>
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
  label,
  status = null,
}: {
  pixels: Uint8Array | null;
  highlights?: Uint8Array;
  label: string;
  status?: string | null;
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
    renderer.canvas.className = "fig-lcd__canvas";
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
    <div className="fig-lcd">
      <div className="fig-lcd__pane" role="img" aria-label={label}>
        <div className="fig-lcd__screen fig-lcd__screen--pixels" ref={screenRef}>
          {highlightPath !== "" && (
            <svg
              className="fig-lcd__highlights"
              viewBox="0 0 84 48"
              preserveAspectRatio="none"
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              <path d={highlightPath} />
            </svg>
          )}
        </div>
        {status !== null && <p className="fig-lcd__status">{status}</p>}
      </div>
    </div>
  );
}
