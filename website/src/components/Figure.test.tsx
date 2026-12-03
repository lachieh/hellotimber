// @vitest-environment jsdom
import { within } from "@testing-library/dom";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { Figure } from "./Figure";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
afterEach(() => host?.remove());

function render(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return within(host);
}

let healthy = false;
function Body() {
  if (!healthy) throw new Error("boom");
  return <p>The exhibit</p>;
}

describe("Figure", () => {
  it("shows a note in place of a body that throws, under its caption, and the rest still renders", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    healthy = false;
    const page = render(
      <>
        <p>Before</p>
        <Figure kind="test" caption="A caption">
          <Body />
        </Figure>
        <p>After</p>
      </>,
    );
    expect(page.getByText("Before")).toBeTruthy();
    expect(page.getByRole("note").textContent).toContain("couldn't be shown");
    expect(page.getByText("A caption")).toBeTruthy();
    expect(page.getByText("After")).toBeTruthy();
  });

  it("tries the body again on request", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    healthy = false;
    const page = render(
      <Figure kind="test" caption="A caption">
        <Body />
      </Figure>,
    );
    healthy = true;
    act(() => page.getByRole("button", { name: "Try again" }).click());
    expect(page.getByText("The exhibit")).toBeTruthy();
    expect(page.queryByRole("note")).toBeNull();
  });
});
