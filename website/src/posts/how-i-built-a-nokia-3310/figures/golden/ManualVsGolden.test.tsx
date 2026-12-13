// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, expect, it, onTestFinished, vi } from "vite-plus/test";
import { ManualVsGolden } from "./ManualVsGolden";
import { COMPARISONS, goldenPixels } from "./manual-vs-golden";

// One renderer per LCD, in the order the slides mount, so each screen's frames stay apart however
// its capture's load races the other's.
const { renderers } = vi.hoisted(() => ({ renderers: [] as { mock: { calls: unknown[][] } }[] }));

vi.mock("@heywood.dev/phone-screen", () => ({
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

it("wipes each gallery slide on its own", async () => {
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
  const slider = messages.getByRole("slider", { name: "Compare versions of the Messages menu" });
  const other = standby.getByRole("slider", { name: "Compare versions of the Standby" });
  const frames = () =>
    renderers.map(
      (render) => (render.mock.calls.at(-1)![0] as { frame: { pixels: Uint8Array } }).frame.pixels,
    );
  const captured = COMPARISONS.map((screen, i) => goldenPixels(sources[i]!, screen.golden));
  const half = COMPARISONS.map((screen, i) =>
    screen.manual.map((pixel, index) => (index % 84 < 42 ? pixel : captured[i]![index]!)),
  );

  expect(frames()).toEqual(half);
  fireEvent.keyDown(slider, { key: "Home" });
  expect(frames()).toEqual([captured[0], half[1]]);
  expect(other.getAttribute("aria-valuenow")).toBe("50");
  fireEvent.keyDown(other, { key: "End" });
  expect(frames()).toEqual([captured[0], COMPARISONS[1]!.manual]);
  expect(within(figure.getByRole("figure")).getByText("Screen comparison")).toBeTruthy();
});

it("drags by the grabber, keeping where it was held", async () => {
  class Observer {
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
  const proto = Element.prototype as unknown as Record<string, unknown>;
  Object.defineProperty(proto, "scrollTo", { configurable: true, value: vi.fn() });
  Object.defineProperty(proto, "setPointerCapture", { configurable: true, value: vi.fn() });
  Object.defineProperty(proto, "hasPointerCapture", { configurable: true, value: () => true });
  onTestFinished(() => {
    for (const name of ["scrollTo", "setPointerCapture", "hasPointerCapture"]) {
      Reflect.deleteProperty(proto, name);
    }
  });
  COMPARISONS.forEach((screen, i) => vi.spyOn(screen, "load").mockResolvedValue(sources[i]!));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ x: 100, y: 0, width: 200, height: 24 }),
  );
  const figure = render(<ManualVsGolden caption="Screen comparison" />);
  const grabber = await figure.findByRole("slider", {
    name: "Compare versions of the Messages menu",
  });
  const other = await figure.findByRole("slider", { name: "Compare versions of the Standby" });

  fireEvent.pointerDown(grabber, { pointerId: 1, clientX: 210 });
  expect(grabber.getAttribute("aria-valuenow")).toBe("50");
  fireEvent.pointerMove(grabber, { pointerId: 1, clientX: 160 });
  expect(grabber.getAttribute("aria-valuenow")).toBe("25");
  fireEvent.pointerMove(grabber, { pointerId: 1, clientX: 900 });
  expect(grabber.getAttribute("aria-valuenow")).toBe("100");
  expect(other.getAttribute("aria-valuenow")).toBe("50");
  fireEvent.keyDown(grabber, { key: "ArrowLeft" });
  expect(grabber.getAttribute("aria-valuenow")).toBe("99");
});

it("offers no wipe for a screen whose capture didn't load", async () => {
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
  vi.spyOn(COMPARISONS[0]!, "load").mockRejectedValue(new Error("offline"));
  vi.spyOn(COMPARISONS[1]!, "load").mockResolvedValue(sources[1]!);
  const figure = render(<ManualVsGolden caption="Screen comparison" />);

  await figure.findByText("Couldn't load the capture.");
  await figure.findByRole("slider", { name: "Compare versions of the Standby" });
  expect(
    figure.queryByRole("slider", { name: "Compare versions of the Messages menu" }),
  ).toBeNull();
  expect(figure.getByRole("img", { name: "Messages menu: recreated" })).toBeTruthy();
});
