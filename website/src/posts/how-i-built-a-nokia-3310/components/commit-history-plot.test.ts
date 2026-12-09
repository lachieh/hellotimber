import { expect, it } from "vite-plus/test";
import { contributionPlot } from "./commit-history-plot";

it.each([240, 342, 440, 662])("keeps date labels apart in a %ipx chart", (width) => {
  const months = Array.from({ length: 175 }, (_, index) => {
    const month = new Date(Date.UTC(2012, 4 + index, 1)).toISOString().slice(0, 7);
    return { month, count: 1 };
  });
  const plot = contributionPlot({ months, peak: months[0], total: months.length }, width);
  expect(plot.range).toEqual({ first: "2012", last: "November 2026" });
  if (width >= 342) expect(plot.years.length).toBeGreaterThan(0);

  // Rounded up from the chart's 12px font, in viewBox units.
  const bounds = [
    { left: plot.left, right: plot.left + 30 },
    ...plot.years.map(({ x }) => ({ left: x - 15, right: x + 15 })),
    { left: plot.right - 90, right: plot.right },
  ];
  for (const [index, label] of bounds.slice(1).entries()) {
    expect(label.left).toBeGreaterThanOrEqual(bounds[index].right + 6);
  }
});
