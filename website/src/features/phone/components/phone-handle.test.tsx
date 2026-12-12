// @vitest-environment jsdom
import { fireEvent, within } from "@testing-library/dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { Keypad } from "./Keypad";
import { LcdScreen } from "./Lcd";
import { PhoneContext, type PhoneHandle } from "./phone-handle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let cleanup: () => void;
afterEach(() => cleanup?.());

it("shares one phone between the LCD keyboard, live region and keypad", () => {
  const input = vi.fn();
  const phone: PhoneHandle = { screenRef: vi.fn(), status: "ready", text: "Menu", input };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  cleanup = () => {
    act(() => root.unmount());
    host.remove();
  };
  act(() =>
    root.render(
      <PhoneContext value={phone}>
        <LcdScreen label="Live phone" />
        <Keypad />
      </PhoneContext>,
    ),
  );
  const page = within(host);
  const lcd = page.getByRole("group", { name: "Live phone" });
  expect(lcd.tabIndex).toBe(0);
  expect(page.getByRole("status").textContent).toBe("Screen: Menu");
  act(() => {
    fireEvent.keyDown(lcd, { key: "ArrowDown" });
    fireEvent.keyDown(lcd, { key: "ArrowDown", repeat: true });
    fireEvent.keyUp(lcd, { key: "ArrowDown" });
  });
  expect(input.mock.calls).toEqual([
    ["down", "down"],
    ["down", "up"],
  ]);
  input.mockClear();
  const navi = page.getByRole("button", { name: "Navi key, the screen's soft key" });
  act(() => {
    fireEvent.keyDown(navi, { key: "Enter" });
    fireEvent.keyUp(navi, { key: "Enter" });
  });
  expect(input.mock.calls).toEqual([
    ["navi", "down"],
    ["navi", "up"],
  ]);
  act(() =>
    root.render(
      <PhoneContext value={{ ...phone, status: "loading" }}>
        <LcdScreen label="Live phone" />
        <Keypad />
      </PhoneContext>,
    ),
  );
  expect(page.getByRole("status").textContent).toBe("Switching on…");
  expect(page.getByRole("group", { name: "Live phone" }).tabIndex).toBe(-1);
  expect(page.getAllByRole("button").every((button) => button.hasAttribute("disabled"))).toBe(true);
});
