// @vitest-environment jsdom
import { fireEvent, render, within } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { ManualVsGolden } from "./ManualVsGolden";
import { COMPARISONS, goldenPixels } from "./manual-vs-golden";

const { renderPixels } = vi.hoisted(() => ({ renderPixels: vi.fn() }));

vi.mock("@hellotimber/phone-screen", () => ({
  createScreenRenderer: () => ({ canvas: document.createElement("canvas"), render: renderPixels }),
}));

it("wipes both screens together and highlights differences at either end", async () => {
  const figure = render(<ManualVsGolden caption="Screen comparison" />);
  const lcds = await Promise.all([
    figure.findByRole("img", { name: /Messages menu.*50%/ }),
    figure.findByRole("img", { name: /Standby.*50%/ }),
  ]);
  const slider = figure.getByRole("slider", { name: "Compare screen versions" });
  const toggle = figure.getByRole("switch", { name: "Highlight diff" });
  const paths = () => lcds.map((lcd) => lcd.querySelector("svg path")?.getAttribute("d"));
  const frames = () => renderPixels.mock.calls.slice(-2).map(([screen]) => screen.frame.pixels);
  const captured = await Promise.all(
    COMPARISONS.map(async (screen) => goldenPixels(await screen.load(), screen.golden)),
  );

  expect(frames()).toEqual(
    COMPARISONS.map((screen, i) =>
      screen.manual.map((pixel, index) => (index % 84 < 42 ? pixel : captured[i]![index]!)),
    ),
  );
  expect(paths()).toEqual([undefined, undefined]);
  fireEvent.change(slider, { target: { value: "100" } });
  expect(frames()).toEqual(captured);
  fireEvent.click(toggle);
  const highlights = paths();
  expect(highlights.every(Boolean)).toBe(true);
  fireEvent.change(slider, { target: { value: "0" } });
  expect(frames()).toEqual(COMPARISONS.map((screen) => screen.manual));
  expect(paths()).toEqual(highlights);
  fireEvent.click(toggle);
  expect(paths()).toEqual([undefined, undefined]);
  expect(within(figure.getByRole("figure")).getByText("Screen comparison")).toBeTruthy();
});
