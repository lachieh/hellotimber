import * as stylex from "@stylexjs/stylex";
import { createContext, useContext, useId, type ReactNode } from "react";
import { color, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { focus } from "../focus";
import { VisuallyHidden } from "../VisuallyHidden";

const styles = stylex.create({
  group: {
    borderWidth: 0,
    margin: 0,
    padding: 0,
    minInlineSize: 0,
  },
  legend: { padding: 0 },
  row: {
    display: "flex",
    justifyContent: "center",
    flexWrap: "wrap",
    columnGap: "0.5rem",
  },
  option: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "0.375rem",
    minHeight: "2.75rem",
    paddingInline: "0.5rem",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.hairline,
    color: { default: color.ink2, ":hover": color.ink },
    fontSize: page.label,
    whiteSpace: "nowrap",
    cursor: "pointer",
    "::before": {
      content: '""',
      width: "0.4375rem",
      height: "0.4375rem",
    },
  },
  selected: {
    borderTopColor: color.ink,
    color: color.ink,
    fontWeight: 650,
    "::before": { backgroundColor: color.signal },
  },
  radio: {
    appearance: "none",
    position: "absolute",
    inset: 0,
    margin: 0,
    borderWidth: 0,
    cursor: "inherit",
  },
});

const RadioName = createContext("");

export function RadioPicker({ label, children }: { label: string; children: ReactNode }) {
  const name = useId();
  return (
    <fieldset {...stylex.props(styles.group)}>
      <legend {...stylex.props(styles.legend)}>
        <VisuallyHidden as="span">{label}</VisuallyHidden>
      </legend>
      <div {...stylex.props(styles.row)}>
        <RadioName.Provider value={name}>{children}</RadioName.Provider>
      </div>
    </fieldset>
  );
}

export function RadioOption({
  checked,
  onChoose,
  children,
}: {
  checked: boolean;
  onChoose: () => void;
  children: string;
}) {
  const name = useContext(RadioName);
  return (
    <label {...stylex.props(styles.option, checked && styles.selected)}>
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChoose}
        {...stylex.props(focus.ring, styles.radio)}
      />
      {children}
    </label>
  );
}
