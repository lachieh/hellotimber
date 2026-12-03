import type { PhoneKey } from "@hellotimber/phone-core";
import { boundsOf, SKETCH_KEYS } from "@hellotimber/phone-3d/sketch";
import { useId, useState, type PointerEvent } from "react";
import { keyName } from "../../phone/keyboard";
import { NO_FORM_RESTORE } from "../Figure";
import type { PhoneHandle } from "./phone-handle";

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
export function Keypad({ phone, digits = false }: { phone: PhoneHandle; digits?: boolean }) {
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
