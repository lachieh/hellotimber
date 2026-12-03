import { useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import type { FigureFirmware } from "./figure-phone";
import { parseKeys, replay, REPLAY_START, type ReplayAction } from "./machine";
import { Figure, NO_FORM_RESTORE } from "../../../components/Figure";
import { LcdScreen } from "../../../components/phone/Lcd";
import { keyName } from "../../../phone/keyboard";
import { useFigurePhone } from "./use-figure-phone";

/** The pause between one press's release and the next press, while playing. */
const GAP_MS = 650;

/**
 * Plays a recorded key sequence (`keys="navi down down navi"`, `c:long` for a held key, `wait` for
 * a pause long enough for a multi-tap letter to commit) on a live LCD, a step at a time: Play,
 * Pause, Step and Reset.
 */
export function KeyReplay({
  firmware = "home",
  start,
  keys,
  t9 = false,
  caption,
}: {
  firmware?: FigureFirmware;
  start?: string;
  keys: string;
  t9?: boolean;
  caption: ReactNode;
}) {
  const steps = useMemo(() => parseKeys(keys), [keys]);
  const phone = useFigurePhone({ firmware, start, t9 });
  const [state, dispatch] = useReducer(
    (current: typeof REPLAY_START, action: ReplayAction) => replay(current, action, steps.length),
    REPLAY_START,
  );
  // Stepping onto a wait lets its time pass before Step can press the next key.
  const [waiting, setWaiting] = useState(false);
  const ready = phone.status === "ready";

  // A step presses the next key and holds it for its time, or waits.
  const take = (i: number) => {
    const next = steps[i]!;
    if ("key" in next) {
      phone.input(next.key, "down");
      window.setTimeout(() => phone.input(next.key, "up"), next.holdMs);
    } else {
      setWaiting(true);
      window.setTimeout(() => setWaiting(false), next.waitMs);
    }
  };
  const step = () => {
    if (state.next >= steps.length) return;
    take(state.next);
    dispatch("step");
  };

  useEffect(() => {
    if (!state.playing || !ready) return;
    const previous = state.next === 0 ? null : steps[state.next - 1]!;
    const after =
      previous === null ? 0 : "key" in previous ? previous.holdMs + GAP_MS : previous.waitMs;
    const timer = window.setTimeout(() => {
      take(state.next);
      dispatch("step");
    }, after);
    return () => window.clearTimeout(timer);
    // `take` reads this render's phone; the timer restarts when the place, play or phone changes.
  }, [state.playing, state.next, ready]);

  const reset = () => {
    dispatch("reset");
    phone.reset();
  };
  const atEnd = state.next >= steps.length;
  return (
    <Figure kind="replay" caption={caption}>
      <div className="fig-replay" ref={phone.frameRef}>
        <div className="fig-phone">
          <LcdScreen
            phone={phone}
            label="A Nokia 3310 screen replaying key presses"
            interactive={false}
          />
        </div>
        <div className="fig-replay__side">
          <ol className="fig-replay__keys" aria-label="The key presses">
            {steps.map((p, i) => (
              <li
                key={i}
                data-done={i < state.next ? "" : undefined}
                aria-current={i === state.next - 1 ? "step" : undefined}
              >
                {"key" in p ? (
                  <>
                    <kbd>{keyName(p.key)}</kbd>
                    {p.holdMs > 500 && <span className="fig-replay__hold">held</span>}
                  </>
                ) : (
                  <span className="fig-replay__wait">wait</span>
                )}
              </li>
            ))}
          </ol>
          <p className="fig-replay__count" aria-live="polite">
            {state.next} of {steps.length} steps
          </p>
          <div className="fig-replay__controls">
            <button
              type="button"
              className="fig-button"
              disabled={!ready}
              {...NO_FORM_RESTORE}
              onClick={() => {
                if (atEnd) reset();
                dispatch(state.playing ? "pause" : "play");
              }}
            >
              {state.playing ? "Pause" : atEnd ? "Play again" : "Play"}
            </button>
            <button
              type="button"
              className="fig-button"
              disabled={!ready || state.playing || atEnd || waiting}
              {...NO_FORM_RESTORE}
              onClick={step}
            >
              Step
            </button>
            <button
              type="button"
              className="fig-button"
              disabled={!ready || state.next === 0}
              {...NO_FORM_RESTORE}
              onClick={reset}
            >
              Reset
            </button>
          </div>
        </div>
      </div>
    </Figure>
  );
}
