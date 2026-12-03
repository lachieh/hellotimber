// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { guarded } from "./FigureBoundary";
import { POST_COMPONENTS } from "../writing/mdx-components";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
afterEach(() => host?.remove());

function render(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return host;
}

describe("FigureBoundary", () => {
  it("shows a note in place of a figure that throws, and the rest still renders", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Broken = guarded("Broken", () => {
      throw new Error("boom");
    });
    const page = render(
      <>
        <p>Before</p>
        <Broken />
        <p>After</p>
      </>,
    );
    expect(page.textContent).toContain("Before");
    expect(page.textContent).toContain("couldn't be shown");
    expect(page.textContent).toContain("After");
  });

  it("renders a working figure with its props", () => {
    const Hello = guarded("Hello", ({ name }: { name: string }) => <p>Hello {name}</p>);
    expect(render(<Hello name="Rob" />).textContent).toBe("Hello Rob");
  });

  it("wraps the shared MDX figures but not the prose elements", () => {
    for (const name of ["Gallery", "Screenshot", "TLDR"])
      expect((POST_COMPONENTS[name] as { displayName?: string }).displayName).toBe(
        `Guarded(${name})`,
      );
    for (const name of ["a", "h2", "h3"])
      expect((POST_COMPONENTS[name] as { displayName?: string }).displayName ?? "").not.toMatch(
        /^Guarded/,
      );
  });
});
