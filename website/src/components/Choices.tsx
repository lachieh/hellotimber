import { useRef, type KeyboardEvent } from "react";

export interface Choice {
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
export function Choices({
  label,
  choices,
  value,
  onChoose,
}: {
  label: string;
  choices: readonly Choice[];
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
