// @vitest-environment jsdom
import { fireEvent, within } from "@testing-library/dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { KeyReplay } from "./KeyReplay";
// Collect the firmware module before starting the interaction tests.
import "./figure-phone";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps its caption and the rest of the page when parsing the figure's key sequence fails", () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    act(() =>
      root.render(
        <>
          <p>Before</p>
          <KeyReplay keys="invalid" caption="Recorded presses" />
          <p>After</p>
        </>,
      ),
    );
    const page = within(host);
    expect(page.getByRole("note").textContent).toContain("couldn't be shown");
    expect(page.getByText("Recorded presses")).toBeTruthy();
    expect(page.getByText("Before")).toBeTruthy();
    expect(page.getByText("After")).toBeTruthy();
  } finally {
    act(() => root.unmount());
    errors.mockRestore();
  }
});

vi.mock("@hellotimber/phone-screen", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hellotimber/phone-screen")>()),
  createScreenRenderer: () => ({ canvas: document.createElement("canvas"), render: vi.fn() }),
}));

it.each(["autoplay", "reduced motion", "Step", "Reset", "Play"] as const)(
  "handles the LCD crossing the viewport midpoint with %s",
  async (mode) => {
    const midpoint = vi.fn();
    let cross = (_isIntersecting: boolean) => {};
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 1),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: mode === "reduced motion" })),
    );
    vi.stubGlobal(
      "IntersectionObserver",
      function (
        callback: (entries: { isIntersecting: boolean }[]) => void,
        options?: IntersectionObserverInit,
      ) {
        const notify = (isIntersecting: boolean) => callback([{ isIntersecting }]);
        const inset = -document.documentElement.clientHeight / 2;
        return {
          observe(element: Element) {
            if (options?.rootMargin === `${inset}px 0px`) {
              midpoint(element, options);
              cross = (isIntersecting) => act(() => notify(isIntersecting));
            }
            if (options?.rootMargin === "100% 0px") notify(true);
          },
          disconnect() {},
        };
      },
    );
    const rootHost = document.createElement("div");
    const root = createRoot(rootHost);
    const figure = within(rootHost);
    const button = (name: string) => figure.getByRole<HTMLButtonElement>("button", { name });
    const click = (name: string) => act(() => void fireEvent.click(button(name)));
    const finishLoading = async () => {
      await act(() => vi.dynamicImportSettled());
      expect(button("Play").disabled).toBe(false);
    };

    try {
      act(() => root.render(<KeyReplay keys="4 3 5" caption="Recorded presses" />));
      await finishLoading();
      if (mode === "autoplay") {
        expect(midpoint).toHaveBeenCalledWith(
          figure.getByRole("group", { name: /screen replaying key presses/ }),
          expect.objectContaining({ threshold: 0 }),
        );
        cross(false);
        expect(button("Play")).toBeTruthy();
        cross(true);
        expect(button("Pause")).toBeTruthy();
        act(() => void vi.advanceTimersByTime(0));
        expect(figure.getByText("1 of 3 steps")).toBeTruthy();
        click("Pause");
      } else if (mode === "Step" || mode === "Reset") {
        click("Step");
        expect(figure.getByText("1 of 3 steps")).toBeTruthy();
        if (mode === "Reset") {
          click("Reset");
          await finishLoading();
          expect(figure.getByText("0 of 3 steps")).toBeTruthy();
        }
      } else if (mode === "Play") {
        click("Play");
        click("Pause");
      }

      cross(false);
      cross(true);
      expect(button("Play")).toBeTruthy();
      if (mode === "reduced motion") {
        expect(window.matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
        click("Play");
        expect(button("Pause")).toBeTruthy();
      }
    } finally {
      act(() => root.unmount());
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  },
);
