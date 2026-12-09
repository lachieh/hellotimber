// @vitest-environment jsdom
import { fireEvent, within } from "@testing-library/dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ManualVsGolden } from "./ManualVsGolden";
import { COMPARISONS } from "./manual-vs-golden";

vi.mock("@hellotimber/phone-screen", () => ({
  createScreenRenderer: () => ({ canvas: document.createElement("canvas"), render: vi.fn() }),
}));

it("shows the difference first and switches the single LCD between versions", async () => {
  await Promise.all(COMPARISONS.map((comparison) => comparison.load()));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const figure = within(host);

  try {
    await act(async () => root.render(<ManualVsGolden caption="Screen comparison" />));
    const view = figure.getByRole("slider", { name: "View" });
    expect(view.getAttribute("aria-valuetext")).toBe("Difference");
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Difference between the recreated and captured screens",
    );

    await act(async () => fireEvent.change(view, { target: { value: "0" } }));
    expect(view.getAttribute("aria-valuetext")).toBe("Recreated");
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Messages menu, recreated from screenshots",
    );

    await act(async () => fireEvent.change(view, { target: { value: "2" } }));
    expect(view.getAttribute("aria-valuetext")).toBe("Captured");
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Messages menu, captured from the v6.39 firmware",
    );

    await act(async () => fireEvent.click(figure.getByRole("radio", { name: "Standby" })));
    expect(view.getAttribute("aria-valuetext")).toBe("Captured");
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Standby, captured from the v6.39 firmware",
    );
    expect(figure.getByText("Screen comparison")).toBeTruthy();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
