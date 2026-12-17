import * as stylex from "@stylexjs/stylex";
import { useState } from "react";
import { Figure, FigureButton, FigureNote } from "@heywood.dev/ui/figures/Figure";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { page, rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const hours = [1, 2, 3, 4, 5];

// Each weekday lists the one-hour starts a visitor can book in each of four weeks.
const availability = [
  [
    [1, 3, 4],
    [1, 2, 5],
    [2, 3, 4, 5],
    [1, 3],
    [1, 2, 4],
  ],
  [
    [2, 3, 5],
    [2, 3, 5],
    [1, 2, 4],
    [2, 4, 5],
    [1, 3, 5],
  ],
  [
    [1, 2, 4, 5],
    [1, 3],
    [1, 3, 5],
    [1, 2, 5],
    [2, 3, 4],
  ],
  [
    [1, 2, 3],
    [1, 2, 3, 5],
    [2, 3, 4],
    [1, 3, 4],
    [2, 4, 5],
  ],
];

const styles = stylex.create({
  controls: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: rhythm.two,
    marginBottom: rhythm.two,
  },
  table: {
    width: "100%",
    tableLayout: "fixed",
    borderCollapse: "collapse",
    fontSize: page.label,
    fontVariantNumeric: "tabular-nums",
    textAlign: "center",
    marginBottom: rhythm.two,
  },
  heading: {
    fontWeight: 600,
    lineHeight: rhythm.six,
    textAlign: "center",
  },
  time: { textAlign: "left", width: "3rem" },
  row: { borderTopWidth: 1, borderTopStyle: "solid", borderTopColor: color.hairline },
  slots: { display: "flex", justifyContent: "center", gap: "clamp(2px, 0.6vw, 5px)" },
  slot: {
    width: "clamp(7px, 2vw, 12px)",
    height: rhythm.three,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: color.ink2,
    borderRadius: 2,
  },
  open: { backgroundColor: color.ink, borderColor: color.ink },
});

function Calendar() {
  const [compare, setCompare] = useState(false);
  const weeks = compare ? availability : availability.slice(0, 1);
  return (
    <>
      <div {...stylex.props(styles.controls)}>
        <span role="status">{compare ? "Weeks 1 to 4" : "Week 1"}</span>
        <FigureButton onClick={() => setCompare(!compare)}>
          {compare ? "Show one week" : "Compare four weeks"}
        </FigureButton>
      </div>
      <table aria-label="Available appointments" {...stylex.props(styles.table)}>
        <thead>
          <tr>
            <th scope="col" {...stylex.props(styles.heading, styles.time)}>
              Start
            </th>
            {days.map((day) => (
              <th key={day} scope="col" {...stylex.props(styles.heading)}>
                {day.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map((hour) => (
            <tr key={hour} {...stylex.props(styles.row)}>
              <th scope="row" {...stylex.props(styles.heading, styles.time)}>
                {hour} pm
              </th>
              {days.map((day, index) => {
                const slots = weeks.map((week) => week[index]!.includes(hour));
                const label = compare
                  ? `available in ${slots.filter(Boolean).length} of 4 weeks`
                  : slots[0]
                    ? "available"
                    : "unavailable";
                return (
                  <td key={day} aria-label={`${day} at ${hour} pm, ${label}`}>
                    <div aria-hidden="true" {...stylex.props(styles.slots)}>
                      {slots.map((open, week) => (
                        <span key={week} {...stylex.props(styles.slot, open && styles.open)} />
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <FigureNote>
        Each mark is one week, read left to right. Solid marks are available. Outlines are
        unavailable.
      </FigureNote>
    </>
  );
}

export function Availability() {
  return (
    <Figure
      label="Booking calendar"
      caption="A fictional booking page offering one-hour appointments."
    >
      <Calendar />
    </Figure>
  );
}
