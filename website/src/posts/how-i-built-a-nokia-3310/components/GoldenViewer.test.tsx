// @vitest-environment jsdom
import { fireEvent, within } from "@testing-library/dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { GoldenViewer } from "./GoldenViewer";
import { GOLDEN_CHOICES } from "./goldens";

vi.mock("@hellotimber/phone-screen", () => ({
  createScreenRenderer: () => ({ canvas: document.createElement("canvas"), render: vi.fn() }),
}));

it.each(["autoplay", "reduced motion", "manual playback"] as const)(
  "handles the LCD crossing the viewport midpoint with %s",
  async (mode) => {
    const choice = GOLDEN_CHOICES[0]!;
    const recording = await choice.load();
    const load = vi.spyOn(choice, "load").mockResolvedValue(recording);
    const observe = vi.fn();
    const disconnect = vi.fn();
    const matchMedia = vi.fn(() => ({ matches: mode === "reduced motion" }));
    let intersect = (_isIntersecting: boolean) => {};
    const observer = vi.fn(function (
      callback: (entries: { isIntersecting: boolean }[]) => void,
      _options: IntersectionObserverInit,
    ) {
      intersect = (isIntersecting) => act(() => callback([{ isIntersecting }]));
      return { observe, disconnect };
    });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("IntersectionObserver", observer);
    vi.stubGlobal("matchMedia", matchMedia);
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 1),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    const host = document.createElement("div");
    const root = createRoot(host);
    const figure = within(host);
    const button = (name: string) => figure.getByRole<HTMLButtonElement>("button", { name });
    const click = (name: string) => act(() => void fireEvent.click(button(name)));

    try {
      await act(async () => {
        root.render(<GoldenViewer caption="Golden recording" />);
      });
      expect(button("Play").disabled).toBe(false);

      if (mode === "autoplay") {
        const inset = -document.documentElement.clientHeight / 2;
        expect(observer).toHaveBeenCalledWith(expect.any(Function), {
          rootMargin: `${inset}px 0px`,
          threshold: 0,
        });
        expect(observe).toHaveBeenCalledWith(figure.getByRole("img", { name: /^The LCD/ }));
        intersect(false);
        expect(button("Play")).toBeTruthy();
        intersect(true);
        expect(disconnect).toHaveBeenCalled();
        click("Pause");
      } else if (mode === "manual playback") {
        click("Play");
        click("Pause");
      }

      intersect(false);
      intersect(true);
      expect(button("Play")).toBeTruthy();
      if (mode === "reduced motion") {
        expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
        click("Play");
        expect(button("Pause")).toBeTruthy();
      }
    } finally {
      act(() => root.unmount());
      load.mockRestore();
      vi.unstubAllGlobals();
    }
  },
);
