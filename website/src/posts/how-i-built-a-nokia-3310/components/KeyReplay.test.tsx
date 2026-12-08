// @vitest-environment jsdom
import { within } from "@testing-library/dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { KeyReplay } from "./KeyReplay";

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
