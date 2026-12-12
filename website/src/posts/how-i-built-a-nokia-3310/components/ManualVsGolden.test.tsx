// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, expect, it, onTestFinished, vi } from "vite-plus/test";
import { ManualVsGolden } from "./ManualVsGolden";
import { COMPARISONS, goldenPixels } from "./manual-vs-golden";

const { renderPixels } = vi.hoisted(() => ({ renderPixels: vi.fn() }));

vi.mock("@hellotimber/phone-screen", () => ({
  createScreenRenderer: () => ({ canvas: document.createElement("canvas"), render: renderPixels }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("wipes both gallery slides together", async () => {
  class Observer {
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: vi.fn() });
  onTestFinished(() => {
    Reflect.deleteProperty(Element.prototype, "scrollTo");
  });
  const figure = render(<ManualVsGolden caption="Screen comparison" />);
  const gallery = within(figure.getByRole("group", { name: "Screen comparisons" }));
  const messages = within(gallery.getByRole("group", { name: "1 of 2: Messages menu" }));
  const standby = within(gallery.getByRole("group", { name: "2 of 2: Standby" }));
  await Promise.all([
    messages.findByRole("img", { name: /Messages menu.*50%/ }),
    standby.findByRole("img", { name: /Standby.*50%/ }),
  ]);
  const slider = figure.getByRole("slider", { name: "Compare screen versions" });
  const frames = () => renderPixels.mock.calls.slice(-2).map(([screen]) => screen.frame.pixels);
  const captured = await Promise.all(
    COMPARISONS.map(async (screen) => goldenPixels(await screen.load(), screen.golden)),
  );

  expect(frames()).toEqual(
    COMPARISONS.map((screen, i) =>
      screen.manual.map((pixel, index) => (index % 84 < 42 ? pixel : captured[i]![index]!)),
    ),
  );
  fireEvent.change(slider, { target: { value: "100" } });
  expect(frames()).toEqual(captured);
  fireEvent.change(slider, { target: { value: "0" } });
  expect(frames()).toEqual(COMPARISONS.map((screen) => screen.manual));
  expect(within(figure.getByRole("figure")).getByText("Screen comparison")).toBeTruthy();
});
