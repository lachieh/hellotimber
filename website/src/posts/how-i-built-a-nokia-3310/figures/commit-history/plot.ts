import type { summarizeContributions } from "../../contributions/history";

export const contributionNumber = new Intl.NumberFormat("en-US");
const monthName = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const monthLabel = (month: string) => monthName.format(new Date(`${month}-01T00:00:00Z`));

export const PLOT_HEIGHT = 174;
const LABEL_FONT_SIZE = 12;

const LABEL_GAP = 6;
const YEAR_LABEL_WIDTH = 4 * LABEL_FONT_SIZE * 0.625;

// Allow a full em per month-name letter, half an em for the space, and tabular digits.
const monthLabelWidth = (label: string) =>
  (label.length - 5) * LABEL_FONT_SIZE + LABEL_FONT_SIZE / 2 + YEAR_LABEL_WIDTH;

export function contributionPlot(
  { months, peak, total }: ReturnType<typeof summarizeContributions>,
  width: number,
) {
  const left = 48;
  const right = width - 8;
  const top = 14;
  const bottom = 148;
  const ceiling = Math.max(100, Math.ceil((peak?.count ?? 0) / 500) * 500);
  const y = (count: number) => bottom - (count / ceiling) * (bottom - top);
  const points = months.map((month, index) => ({
    ...month,
    x: left + (index / Math.max(1, months.length - 1)) * (right - left),
    y: y(month.count),
  }));
  const first = points[0];
  const tip = points.at(-1);

  const range =
    first === undefined || tip === undefined
      ? undefined
      : { first: first.month.slice(0, 4), last: monthLabel(tip.month) };

  const years = [];
  if (range !== undefined) {
    const yearStep = width < 450 ? 5 : 3;
    const lastLabelLeft = right - monthLabelWidth(range.last);
    let previousLabelRight = left + YEAR_LABEL_WIDTH;
    for (const point of points) {
      if (!point.month.endsWith("-01") || Number(point.month.slice(0, 4)) % yearStep !== 0) {
        continue;
      }
      const labelLeft = point.x - YEAR_LABEL_WIDTH / 2;
      const labelRight = point.x + YEAR_LABEL_WIDTH / 2;
      if (labelLeft >= previousLabelRight + LABEL_GAP && labelRight <= lastLabelLeft - LABEL_GAP) {
        years.push(point);
        previousLabelRight = labelRight;
      }
    }
  }
  const summary = [
    `${contributionNumber.format(total)} GitHub contributions.`,
    first === undefined || tip === undefined || peak === undefined
      ? "No complete months yet."
      : `Complete months ${monthLabel(first.month)} to ${monthLabel(tip.month)}. Peak month ${monthLabel(peak.month)}, ${contributionNumber.format(peak.count)} contributions.`,
  ].join(" ");

  return {
    left,
    right,
    top,
    bottom,
    points,
    tip,
    range,
    summary,
    years,
    ticks: [0, ceiling / 2, ceiling].map((count) => ({ count, y: y(count) })),
    line: points.map(({ x, y }) => `${x},${y}`).join(" "),
  };
}
