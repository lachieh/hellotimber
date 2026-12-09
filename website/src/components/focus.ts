import * as stylex from "@stylexjs/stylex";
import { color } from "@hellotimber/instrument-ui/tokens.stylex";

/**
 * The keyboard focus ring every link, button and summary on a catalogue page wears: the signal
 * colour, clear of the control. Apply `focus.ring` first, so the control's own styles can move it.
 */
export const focus = stylex.create({
  ring: {
    outlineStyle: { default: null, ":focus-visible": "solid" },
    outlineWidth: { default: null, ":focus-visible": 2 },
    outlineColor: { default: null, ":focus-visible": color.signal },
    outlineOffset: { default: null, ":focus-visible": 3 },
  },
});
