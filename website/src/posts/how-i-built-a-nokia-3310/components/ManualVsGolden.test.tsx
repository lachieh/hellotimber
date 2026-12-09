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
    const view = figure.getByRole("group", { name: "View" });
    const picker = within(view);
    const lcd = figure.getByRole("img");
    const caption = figure.getByText("Screen comparison");
    expect(lcd.compareDocumentPosition(view)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(view.compareDocumentPosition(caption)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(picker.getAllByRole("radio")).toEqual([
      picker.getByRole("radio", { name: "Recreated" }),
      picker.getByRole("radio", { name: "Difference", checked: true }),
      picker.getByRole("radio", { name: "Captured" }),
    ]);
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Difference between the recreated and captured screens",
    );

    await act(async () => fireEvent.click(picker.getByRole("radio", { name: "Recreated" })));
    expect(picker.getByRole("radio", { checked: true })).toBe(
      picker.getByRole("radio", { name: "Recreated" }),
    );
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Messages menu, recreated from screenshots",
    );

    await act(async () => fireEvent.click(picker.getByRole("radio", { name: "Captured" })));
    expect(picker.getByRole("radio", { checked: true })).toBe(
      picker.getByRole("radio", { name: "Captured" }),
    );
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Messages menu, captured from the v6.39 firmware",
    );

    await act(async () => fireEvent.click(figure.getByRole("radio", { name: "Standby" })));
    expect(picker.getByRole("radio", { checked: true })).toBe(
      picker.getByRole("radio", { name: "Captured" }),
    );
    expect(figure.getByRole("img").getAttribute("aria-label")).toBe(
      "Standby, captured from the v6.39 firmware",
    );
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
