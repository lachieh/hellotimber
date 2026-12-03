// What every figure is made of: the catalogue frame and caption around it, the phone's LCD and the
// keys under it. The frame follows the catalogue; the LCD keeps the phone's own green-grey (D16).
import type { PhoneKey } from "@hellotimber/phone-core";
import { boundsOf, SKETCH_KEYS } from "@hellotimber/phone-3d/sketch";
import { createScreenRenderer, type ScreenRenderer } from "@hellotimber/phone-screen";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { phoneKeyForKeyboardKey } from "../../phone/keyboard";
import { keyName } from "./machine";
import type { FigurePhoneHandle } from "./use-figure-phone";

/**
 * On a control whose `disabled` changes once the page runs: Firefox restores that state on reload,
 * before React hydrates, which then finds attributes that don't match the server's HTML.
 * (React's button props omit `autoComplete`, hence a spread.)
 */
export const NO_FORM_RESTORE = { autoComplete: "off" } as const;

/** A numbered figure (the numbers are a CSS counter down the post) with its caption. */
export function Figure({
  kind,
  caption,
  children,
  label,
}: {
  kind: string;
  caption: ReactNode;
  children: ReactNode;
  /** What the figure is, for assistive technology: its caption's first words otherwise. */
  label?: string;
}) {
  return (
    <figure className="fig" data-kind={kind} aria-label={label}>
      <div className="fig-body">{children}</div>
      <figcaption className="fig-caption">{caption}</figcaption>
    </figure>
  );
}

const LOADING_TEXT: Record<FigurePhoneHandle["status"], string> = {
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
  phone: FigurePhoneHandle;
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
      <p className="sr-only" aria-live="polite">
        {phone.status === "ready" ? `Screen: ${phone.text}` : LOADING_TEXT[phone.status]}
      </p>
    </div>
  );
}

const NAV_KEYS: readonly PhoneKey[] = ["navi", "c", "up", "down"];

/** What a key does, for its accessible name. */
const KEY_LABELS: Partial<Record<PhoneKey, string>> = {
  navi: "Navi key, the screen's soft key",
  c: "C key, back or clear",
  up: "Scroll up",
  down: "Scroll down",
};

/** Room around the keys in the viewBox, in the drawing's units (the phone is 10 tall). */
const KEYPAD_MARGIN = 0.05;

/**
 * The phone's keys as the homepage's technical drawing draws them (just the keys, in its line),
 * each under a transparent button: held while the pointer or the key is down, as on the handset,
 * and filled in ink while it's held. `digits` adds the number keys under the NaviKey, C and rocker.
 */
export function Keypad({ phone, digits = false }: { phone: FigurePhoneHandle; digits?: boolean }) {
  const disabled = phone.status !== "ready";
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  // The key with keyboard focus, drawn in the signal colour: a button's own focus ring would be
  // cut away by the clip-path that shapes it.
  const [focused, setFocused] = useState<string | null>(null);
  const uid = useId();
  const keys = digits ? SKETCH_KEYS : SKETCH_KEYS.filter((key) => NAV_KEYS.includes(key.id));
  const [bx0, by0, bx1, by1] = boundsOf(keys);
  const x = bx0 - KEYPAD_MARGIN;
  const y = by0 - KEYPAD_MARGIN;
  const width = bx1 - bx0 + 2 * KEYPAD_MARGIN;
  const height = by1 - by0 + 2 * KEYPAD_MARGIN;
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;

  const hold = (key: PhoneKey, down: boolean) => {
    phone.input(key, down ? "down" : "up");
    setHeld((now) => {
      const next = new Set(now);
      if (down) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  return (
    <div
      className="fig-sketch-keys"
      role="group"
      aria-label="Phone keys"
      data-disabled={disabled ? "" : undefined}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <svg viewBox={`${x} ${y} ${width} ${height}`} aria-hidden="true">
        <defs>
          {keys.map((key) => (
            <clipPath key={key.id} id={`${uid}-${key.id}`}>
              <polygon points={key.area.map(([px, py]) => `${px},${py}`).join(" ")} />
            </clipPath>
          ))}
        </defs>
        {keys.map((key) => (
          <g
            key={key.id}
            className="fig-sketch-keys__key"
            data-held={held.has(key.id) ? "" : undefined}
            data-focused={focused === key.id ? "" : undefined}
          >
            <path
              className="fig-sketch-keys__fill"
              d={key.outline}
              clipPath={`url(#${uid}-${key.id})`}
            />
            <path
              className="fig-sketch-keys__edge"
              d={key.outline}
              // The rocker's two ends share its outline: each draws its own half of it.
              clipPath={key.id === "up" || key.id === "down" ? `url(#${uid}-${key.id})` : undefined}
            />
            <path className="fig-sketch-keys__print" d={key.print} fillRule="evenodd" />
          </g>
        ))}
      </svg>
      {keys.map((key) => {
        const id = key.id as PhoneKey;
        return (
          <button
            key={key.id}
            type="button"
            className="fig-sketch-keys__button"
            data-key={key.id}
            disabled={disabled}
            {...NO_FORM_RESTORE}
            aria-label={KEY_LABELS[id] ?? `Key ${keyName(id)}`}
            style={{
              left: percent(key.hit[0] - x, width),
              top: percent(key.hit[1] - y, height),
              width: percent(key.hit[2] - key.hit[0], width),
              height: percent(key.hit[3] - key.hit[1], height),
              // Only its own area takes the press: the rocker's ends are cut on a diagonal.
              clipPath: `polygon(${key.area
                .map(
                  ([px, py]) =>
                    `${percent(px - key.hit[0], key.hit[2] - key.hit[0])} ${percent(py - key.hit[1], key.hit[3] - key.hit[1])}`,
                )
                .join(", ")})`,
            }}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible")) setFocused(key.id);
            }}
            onBlur={() => setFocused((now) => (now === key.id ? null : now))}
            onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              hold(id, true);
            }}
            onPointerUp={() => hold(id, false)}
            onPointerCancel={() => hold(id, false)}
            onKeyDown={(event) => {
              if ((event.key === " " || event.key === "Enter") && !event.repeat) {
                event.preventDefault();
                hold(id, true);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                hold(id, false);
              }
            }}
          />
        );
      })}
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

export interface FigureChoice {
  readonly id: string;
  readonly label: string;
  /** A line under the label in Ink 2 (a recording's frames and length, say). */
  readonly detail?: string;
}

/**
 * Which of a few things a figure shows: one choice at a time, set like the index (a rule over
 * each, the chosen one ruled in ink and set heavier), a radio group the arrow keys move through.
 * Choosing the chosen one again calls `onChoose` too, so a figure can retry a failed load.
 */
export function FigureChoices({
  label,
  choices,
  value,
  onChoose,
}: {
  label: string;
  choices: readonly FigureChoice[];
  value: string;
  onChoose: (id: string) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    choices.findIndex((choice) => choice.id === value),
  );
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? choices.length - 1
          : step === 0
            ? null
            : (index + step + choices.length) % choices.length;
    if (to === null) return;
    event.preventDefault();
    onChoose(choices[to]!.id);
    refs.current[to]?.focus();
  };
  return (
    <div className="fig-choices" role="radiogroup" aria-label={label}>
      {choices.map((choice, at) => (
        <button
          key={choice.id}
          ref={(button) => {
            refs.current[at] = button;
          }}
          type="button"
          role="radio"
          className="fig-choices__choice"
          aria-checked={at === index}
          tabIndex={at === index ? 0 : -1}
          onClick={() => onChoose(choice.id)}
          onKeyDown={onKeyDown}
        >
          <span className="fig-choices__label">{choice.label}</span>
          {choice.detail !== undefined && (
            <span className="fig-choices__detail">{choice.detail}</span>
          )}
        </button>
      ))}
    </div>
  );
}
