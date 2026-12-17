// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { Availability } from "./Availability";

afterEach(cleanup);

it("reveals a single recurring gap when the reader compares weeks", () => {
  const { getByRole } = render(<Availability />);
  const calendar = within(getByRole("table"));
  const firstWeek = () =>
    calendar.getAllByRole("cell").map((cell) => cell.getAttribute("aria-label"));
  const before = firstWeek();
  expect(calendar.getAllByRole("cell", { name: /unavailable/i }).length).toBeGreaterThan(1);

  fireEvent.click(getByRole("button", { name: "Compare four weeks" }));
  const gaps = calendar.getAllByRole("cell", { name: /0 of 4 weeks/ });
  expect(gaps).toHaveLength(1);
  expect(gaps[0]?.getAttribute("aria-label")).toContain("Tuesday at 4 pm");

  fireEvent.click(getByRole("button", { name: "Show one week" }));
  expect(firstWeek()).toEqual(before);
});
