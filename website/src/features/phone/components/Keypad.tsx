import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { ease, media } from "@hellotimber/ui/tokens/rhythm.stylex";
import { PhoneLayoutContext } from "./PhoneFrame";
import type { PhoneKey } from "@hellotimber/phone-core";
import { boundsOf, SKETCH_KEYS } from "@hellotimber/phone-3d/sketch";
import { use, useId, useState, type PointerEvent } from "react";
import { keyName } from "@hellotimber/browser-phone/keyboard";
import { NO_FORM_RESTORE } from "@hellotimber/ui/figures/Figure";
import { focus } from "@hellotimber/ui/tokens/focus";
import { usePhone } from "./phone-handle";

const styles = stylex.create({
  keys: (aspectRatio: string) => ({
    position: "relative",
    justifySelf: "center",
    width: "min(100%, 15rem)",
    marginTop: "0.25rem",
    aspectRatio,
  }),
  side: {
    width: { default: "100%", "@media (max-width: 40rem)": "min(100%, 15rem)" },
    marginTop: 0,
  },
  drawing: { display: "block", width: "100%", height: "100%", overflow: "visible" },
  disabled: { opacity: 0.45 },
  fill: {
    fill: "transparent",
    transitionProperty: { default: "fill", [media.reducedMotion]: "none" },
    transitionDuration: { default: "100ms", [media.reducedMotion]: "0s" },
    transitionTimingFunction: { default: ease.out, [media.reducedMotion]: "ease" },
  },
  held: { fill: color.ink },
  edge: {
    fill: "none",
    stroke: color.ink,
    strokeWidth: "1.25px",
    vectorEffect: "non-scaling-stroke",
  },
  focused: { stroke: color.signal, strokeWidth: "2.5px" },
  print: {
    fill: color.ink,
    transitionProperty: { default: "fill", [media.reducedMotion]: "none" },
    transitionDuration: { default: "100ms", [media.reducedMotion]: "0s" },
    transitionTimingFunction: { default: ease.out, [media.reducedMotion]: "ease" },
  },
  heldPrint: { fill: color.paper },
  button: (left: string, top: string, width: string, height: string, clipPath: string) => ({
    position: "absolute",
    padding: 0,
    borderWidth: 0,
    borderStyle: "none",
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    cursor: { default: "pointer", ":disabled": "default" },
    touchAction: "manipulation",
    userSelect: "none",
    left,
    top,
    width,
    height,
    clipPath,
  }),
});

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
export function Keypad({ digits = false, style }: { digits?: boolean; style?: StyleXStyles }) {
  const phone = usePhone();
  const sideBySide = use(PhoneLayoutContext);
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
      role="group"
      aria-label="Phone keys"
      {...stylex.props(styles.keys(`${width} / ${height}`), sideBySide && styles.side, style)}
    >
      <svg
        {...stylex.props(styles.drawing, disabled && styles.disabled)}
        viewBox={`${x} ${y} ${width} ${height}`}
        aria-hidden="true"
      >
        <defs>
          {keys.map((key) => (
            <clipPath key={key.id} id={`${uid}-${key.id}`}>
              <polygon points={key.area.map(([px, py]) => `${px},${py}`).join(" ")} />
            </clipPath>
          ))}
        </defs>
        {keys.map((key) => (
          <g key={key.id}>
            <path
              {...stylex.props(styles.fill, held.has(key.id) && styles.held)}
              d={key.outline}
              clipPath={`url(#${uid}-${key.id})`}
            />
            <path
              {...stylex.props(styles.edge, focused === key.id && styles.focused)}
              d={key.outline}
              // The rocker's two ends share its outline: each draws its own half of it.
              clipPath={key.id === "up" || key.id === "down" ? `url(#${uid}-${key.id})` : undefined}
            />
            <path
              {...stylex.props(styles.print, held.has(key.id) && styles.heldPrint)}
              d={key.print}
              fillRule="evenodd"
            />
          </g>
        ))}
      </svg>
      {keys.map((key) => {
        const id = key.id as PhoneKey;
        return (
          <button
            key={key.id}
            type="button"
            data-key={key.id}
            disabled={disabled}
            {...NO_FORM_RESTORE}
            aria-label={KEY_LABELS[id] ?? `Key ${keyName(id)}`}
            {...stylex.props(
              focus.ring,
              styles.button(
                percent(key.hit[0] - x, width),
                percent(key.hit[1] - y, height),
                percent(key.hit[2] - key.hit[0], width),
                percent(key.hit[3] - key.hit[1], height),
                // Only its own area takes the press: the rocker's ends are cut on a diagonal.
                `polygon(${key.area.map(([px, py]) => `${percent(px - key.hit[0], key.hit[2] - key.hit[0])} ${percent(py - key.hit[1], key.hit[3] - key.hit[1])}`).join(", ")})`,
              ),
            )}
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
