// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CommitHistory } from "../src/writing/figures/CommitHistory";
import {
  ContributionHistoryContext,
  summarizeContributions,
} from "../src/writing/contributions/context";
import { getContributions } from "../src/writing/contributions/functions";
import { history as fixture } from "./fixtures/contribution-history";
import type { ContributionHistory } from "../src/writing/contributions/data";

vi.mock("../src/writing/contributions/functions", () => ({ getContributions: vi.fn() }));

const snapshot: ContributionHistory = {
  ...fixture,
  fetchedAt: "2012-06-01T12:00:00Z",
  through: "2012-06-01",
  months: [...fixture.months, { month: "2012-06", count: 0 }],
};

const figure = (history: ContributionHistory = snapshot) => (
  <ContributionHistoryContext value={history}>
    <CommitHistory caption="My contributions over time." />
  </ContributionHistoryContext>
);

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  },
);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.mocked(getContributions).mockReset();
});

describe("CommitHistory", () => {
  it("renders the chart, lifetime total and caption from loader data without calling the server function during render", () => {
    const request = vi.spyOn(globalThis, "fetch");
    const html = renderToStaticMarkup(figure());
    expect(request).not.toHaveBeenCalled();
    expect(getContributions).not.toHaveBeenCalled();
    expect(html).toContain('<polyline class="fig-commits__line"');
    expect(html).toContain("Lifetime GitHub contributions: <strong>21</strong>");
    expect(html).toContain("Complete months May 2012 to May 2012");
    expect(html).toContain("My contributions over time.");
    expect(html).toContain("My GitHub contribution calendar");
  });

  it("shows historical totals and stops keyboard navigation at the last completed month", async () => {
    const history = {
      ...snapshot,
      fetchedAt: "2012-07-10T12:00:00Z",
      through: "2012-07-10",
      months: [...fixture.months, { month: "2012-06", count: 34 }, { month: "2012-07", count: 5 }],
    };
    vi.mocked(getContributions).mockRejectedValue(new Error("offline"));
    const { container } = render(figure(history));
    const chart = container.querySelector("svg");
    const hitArea = chart?.querySelector(".fig-commits__hit-area");
    if (chart === null || hitArea == null) throw new Error("Expected an interactive chart");
    vi.spyOn(hitArea, "getBoundingClientRect").mockReturnValue(new DOMRect(48, 14, 184, 134));

    fireEvent.pointerMove(hitArea, { clientX: 136 });
    expect(container.querySelector("output")?.textContent).toBe("May 2012. 20 contributions.");
    expect(chart.querySelector(".fig-commits__guide")?.getAttribute("stroke-width")).toBe("0.5");
    expect(chart.querySelector(".fig-commits__guide")?.getAttribute("x1")).toBe("48");

    fireEvent.pointerLeave(hitArea);
    expect(chart.querySelector(".fig-commits__guide")).toBeNull();

    fireEvent.keyDown(chart, { key: "End" });
    expect(container.querySelector("output")?.textContent).toBe("June 2012. 34 contributions.");
    await waitFor(() => expect(getContributions).toHaveBeenCalledTimes(1));
  });

  it("refreshes monthly totals in place after hydration through the server function", async () => {
    const next = { ...snapshot, months: snapshot.months.map((month) => ({ ...month, count: 0 })) };
    const request = vi.mocked(getContributions).mockResolvedValue(next);
    const view = render(figure());
    await waitFor(() => expect(view.container.querySelector("strong")?.textContent).toBe("0"));
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("uses newer loader data even when an older client refresh finishes", async () => {
    vi.mocked(getContributions).mockResolvedValue(snapshot);
    const view = render(figure());
    const next = {
      ...snapshot,
      fetchedAt: "2012-06-01T13:00:00Z",
      months: snapshot.months.map((month) => ({ ...month, count: 50 })),
    };
    view.rerender(figure(next));
    await waitFor(() => expect(getContributions).toHaveBeenCalledTimes(1));
    expect(view.container.querySelector("strong")?.textContent).toBe("150");
  });

  it("keeps the snapshot if refreshing fails", async () => {
    vi.mocked(getContributions).mockRejectedValue(new TypeError("offline"));
    const view = render(figure());
    const total = snapshot.months
      .reduce((sum, month) => sum + month.count, 0)
      .toLocaleString("en-US");
    await waitFor(() => expect(view.container.querySelector("strong")?.textContent).toBe(total));
  });
});

describe("summarizeContributions", () => {
  it("uses the available complete months and excludes a partial joining month", () => {
    const history: ContributionHistory = {
      ...snapshot,
      fetchedAt: "2012-07-10T12:00:00Z",
      through: "2012-07-10",
      months: [
        { month: "2012-04", count: 100 },
        { month: "2012-05", count: 12 },
        { month: "2012-06", count: 17 },
        { month: "2012-07", count: 10 },
      ],
    };
    expect(summarizeContributions(history)).toEqual({
      months: [
        { month: "2012-05", count: 12 },
        { month: "2012-06", count: 17 },
      ],
      peak: { month: "2012-06", count: 17 },
      total: 139,
    });

    const joinedOnTheFirst = {
      ...history,
      createdAt: "2012-04-01T00:00:00Z",
    };
    expect(summarizeContributions(joinedOnTheFirst)).toEqual({
      months: history.months.slice(0, -1),
      peak: { month: "2012-04", count: 100 },
      total: 139,
    });
  });
});

describe("the month boundary", () => {
  it("includes a month on the first day of the next month", () => {
    expect(summarizeContributions(fixture).months).toEqual([]);
    expect(summarizeContributions(snapshot).months).toEqual([{ month: "2012-05", count: 20 }]);
  });

  it("shows the lifetime total and omits the readout when there are no complete months", () => {
    const html = renderToStaticMarkup(figure(fixture));
    expect(html).toContain("Lifetime GitHub contributions: <strong>21</strong>");
    expect(html).toContain("No complete months yet.");
    expect(html).not.toContain("fig-commits__hit-area");
    expect(html).not.toContain("fig-commits__projection");
  });
});
