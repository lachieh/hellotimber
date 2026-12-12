// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, expect, it, onTestFinished, vi } from "vite-plus/test";
import { ManualVsGolden } from "./ManualVsGolden";
import { COMPARISONS, goldenPixels } from "./manual-vs-golden";

// One renderer per LCD, in the order the slides mount, so each screen's frames stay apart however
// its capture's load races the other's.
const { renderers } = vi.hoisted(() => ({ renderers: [] as { mock: { calls: unknown[][] } }[] }));

vi.mock("@hellotimber/phone-screen", () => ({
  createScreenRenderer: () => {
    const render = vi.fn();
    renderers.push(render);
    return { canvas: document.createElement("canvas"), render };
  },
}));

// Load the captures while collecting, so a busy worker's cold import can't outlast the test's
// waits; each render then gets them on the next microtask.
const sources = await Promise.all(COMPARISONS.map((screen) => screen.load()));

afterEach(() => {
  vi.restoreAllMocks();
  renderers.length = 0;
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
  COMPARISONS.forEach((screen, i) => vi.spyOn(screen, "load").mockResolvedValue(sources[i]!));
  const figure = render(<ManualVsGolden caption="Screen comparison" />);
  const gallery = within(figure.getByRole("group", { name: "Screen comparisons" }));
  const messages = within(gallery.getByRole("group", { name: "1 of 2: Messages menu" }));
  const standby = within(gallery.getByRole("group", { name: "2 of 2: Standby" }));
  await Promise.all([
    messages.findByRole("img", { name: /Messages menu.*50%/ }),
    standby.findByRole("img", { name: /Standby.*50%/ }),
  ]);
  const slider = figure.getByRole("slider", { name: "Compare screen versions" });
  const frames = () =>
    renderers.map(
      (render) => (render.mock.calls.at(-1)![0] as { frame: { pixels: Uint8Array } }).frame.pixels,
    );
  const captured = COMPARISONS.map((screen, i) => goldenPixels(sources[i]!, screen.golden));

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
