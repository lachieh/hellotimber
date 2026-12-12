// @vitest-environment jsdom
import { fireEvent, within } from "@testing-library/dom";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { Choice, Choices } from "../src/controls/Choices";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let cleanup: () => void;
afterEach(() => cleanup?.());

it("chooses through roving focus, wraps arrows, supports Home and End, and retries a chosen entry", () => {
  const onChoose = vi.fn();
  function Picker() {
    const [value, setValue] = useState("first");
    return (
      <Choices
        label="Recording"
        value={value}
        onChoose={(id) => {
          onChoose(id);
          setValue(id);
        }}
      >
        <Choice id="first" detail="Two frames">
          First
        </Choice>
        <Choice id="second">Second</Choice>
        <Choice id="third">Third</Choice>
      </Choices>
    );
  }
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  cleanup = () => {
    act(() => root.unmount());
    host.remove();
  };
  act(() => root.render(<Picker />));
  const group = within(within(host).getByRole("radiogroup", { name: "Recording" }));
  const [first, second, third] = group.getAllByRole("radio");
  expect(first?.getAttribute("aria-checked")).toBe("true");
  expect(second?.tabIndex).toBe(-1);
  for (const [from, key, to] of [
    [first!, "ArrowLeft", third!],
    [third!, "ArrowRight", first!],
    [first!, "ArrowDown", second!],
    [second!, "End", third!],
    [third!, "Home", first!],
    [first!, "ArrowUp", third!],
  ] as const) {
    act(() => {
      fireEvent.keyDown(from, { key });
    });
    expect(document.activeElement).toBe(to);
    expect(to.getAttribute("aria-checked")).toBe("true");
    expect(to.tabIndex).toBe(0);
    expect(group.getAllByRole("radio").filter((button) => button.tabIndex === 0)).toHaveLength(1);
  }
  onChoose.mockClear();
  act(() => third!.click());
  expect(onChoose).toHaveBeenCalledExactlyOnceWith("third");
});
