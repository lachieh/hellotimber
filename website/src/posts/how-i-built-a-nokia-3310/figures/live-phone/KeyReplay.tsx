import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { font } from "@hellotimber/ui/tokens/font.stylex";
import { page } from "@hellotimber/ui/tokens/rhythm.stylex";
import { Kbd } from "@hellotimber/ui/controls/Kbd";
import { useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import type { FigureFirmware } from "./figure-phone";
import { parseKeys, replay, REPLAY_START, type ReplayAction } from "../state-machine/machine";
import { Figure, FigureButton } from "@hellotimber/ui/figures/Figure";
import { LcdScreen } from "../../../../features/phone/components/Lcd";
import { keyName } from "@hellotimber/browser-phone/keyboard";
import { FigurePhoneProvider, useFigurePhoneContext } from "./use-figure-phone";
import { PhoneFrame, PhoneExplanation } from "../../../../features/phone/components/PhoneFrame";

import { useMidpointAutoplay } from "./use-midpoint-autoplay";

const styles = stylex.create({
  side: { display: "grid", gap: "1rem", alignContent: "start" },
  keys: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.5rem",
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  step: { display: "inline-flex", alignItems: "center", gap: "0.25rem", color: color.ink2 },
  key: {
    minWidth: "2em",
    paddingBlock: "0.125rem",
    paddingInline: "0.375rem",
    borderColor: color.hairline,
    fontFamily: font.sans,
    fontSize: page.label,
    fontWeight: 600,
    lineHeight: 1.35,
    fontKerning: "auto",
    fontVariantNumeric: "normal",
  },
  done: { borderColor: color.ink, color: color.ink },
  current: { backgroundColor: color.ink, color: color.paper },
  hold: { fontSize: "0.75rem" },
  wait: { color: color.ink2, fontSize: page.label, fontStyle: "italic" },
  count: { color: color.ink2, fontSize: page.label, fontVariantNumeric: "tabular-nums" },
  controls: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" },
});

/** The pause between one press's release and the next press, while playing. */
const GAP_MS = 650;

function KeyReplayBody({ keys }: { keys: string }) {
  const steps = useMemo(() => parseKeys(keys), [keys]);
  const phone = useFigurePhoneContext();
  const [state, dispatch] = useReducer(
    (current: typeof REPLAY_START, action: ReplayAction) => replay(current, action, steps.length),
    REPLAY_START,
  );
  const { lcdRef, cancelAutoplay } = useMidpointAutoplay(() => dispatch("play"), steps.length > 0);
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
    cancelAutoplay();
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
    cancelAutoplay();
    dispatch("reset");
    phone.reset();
  };
  const atEnd = state.next >= steps.length;
  return (
    <PhoneExplanation ref={phone.frameRef}>
      <PhoneFrame>
        <LcdScreen
          label="A Nokia 3310 screen replaying key presses"
          interactive={false}
          paneRef={lcdRef}
        />
      </PhoneFrame>
      <div {...stylex.props(styles.side)}>
        <ol {...stylex.props(styles.keys)} aria-label="The key presses">
          {steps.map((p, i) => (
            <li
              key={i}
              {...stylex.props(styles.step)}
              aria-current={i === state.next - 1 ? "step" : undefined}
            >
              {"key" in p ? (
                <>
                  <Kbd
                    style={[
                      styles.key,
                      i < state.next && styles.done,
                      i === state.next - 1 && styles.current,
                    ]}
                  >
                    {keyName(p.key)}
                  </Kbd>
                  {p.holdMs > 500 && <span {...stylex.props(styles.hold)}>held</span>}
                </>
              ) : (
                <span {...stylex.props(styles.wait)}>wait</span>
              )}
            </li>
          ))}
        </ol>
        <p {...stylex.props(styles.count)} aria-live="polite">
          {state.next} of {steps.length} steps
        </p>
        <div {...stylex.props(styles.controls)}>
          <FigureButton
            disabled={!ready}
            onClick={() => {
              cancelAutoplay();
              if (atEnd) reset();
              dispatch(state.playing ? "pause" : "play");
            }}
          >
            {state.playing ? "Pause" : atEnd ? "Play again" : "Play"}
          </FigureButton>
          <FigureButton disabled={!ready || state.playing || atEnd || waiting} onClick={step}>
            Step
          </FigureButton>
          <FigureButton disabled={!ready || state.next === 0} onClick={reset}>
            Reset
          </FigureButton>
        </div>
      </div>
    </PhoneExplanation>
  );
}

/**
 * Plays a recorded key sequence (`keys="navi down down navi"`, `c:long` for a held key, `wait` for
 * a pause long enough for a multi-tap letter to commit) on a live LCD, a step at a time: Play,
 * Pause, Step and Reset.
 */
export function KeyReplay({
  firmware = "home",
  start,
  t9 = false,
  caption,
  style,
  ...props
}: Parameters<typeof KeyReplayBody>[0] & {
  caption: ReactNode;
  style?: StyleXStyles;
  firmware?: FigureFirmware;
  start?: string;
  t9?: boolean;
}) {
  return (
    <Figure caption={caption} style={style}>
      <FigurePhoneProvider firmware={firmware} start={start} t9={t9}>
        <KeyReplayBody {...props} />
      </FigurePhoneProvider>
    </Figure>
  );
}
