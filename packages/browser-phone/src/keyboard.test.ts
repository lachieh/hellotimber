// @vitest-environment jsdom
import type { KeyEvent, PhoneKey, PhoneSnapshot, ScreenModel } from "@hellotimber/phone-core";
import { describe, expect, it } from "vite-plus/test";
import { attachKeyboard, phoneKeyForKeyboardKey } from "./keyboard";

describe("phoneKeyForKeyboardKey", () => {
  it("maps the documented keys", () => {
    expect(phoneKeyForKeyboardKey("ArrowUp")).toBe("up");
    expect(phoneKeyForKeyboardKey("ArrowDown")).toBe("down");
    expect(phoneKeyForKeyboardKey("Enter")).toBe("navi");
    expect(phoneKeyForKeyboardKey("Backspace")).toBe("c");
    expect(phoneKeyForKeyboardKey("Escape")).toBe("c");
    expect(phoneKeyForKeyboardKey("p")).toBe("power");
    expect(phoneKeyForKeyboardKey("P")).toBe("power");
    expect(phoneKeyForKeyboardKey("*")).toBe("*");
    expect(phoneKeyForKeyboardKey("#")).toBe("#");
    for (const d of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]) {
      expect(phoneKeyForKeyboardKey(d)).toBe(d);
    }
  });

  it("returns null for everything else", () => {
    for (const k of ["a", "F5", "Tab", " ", "ArrowLeft", "Shift", "Dead"]) {
      expect(phoneKeyForKeyboardKey(k)).toBeNull();
    }
  });
});

describe("attachKeyboard", () => {
  function recordingPhone() {
    const sent: KeyEvent[] = [];
    // The runtime input funnel: (key, action) → reconstruct the KeyEvent shape.
    const input = (key: PhoneKey, type: KeyEvent["type"]) => sent.push({ type, key });
    return { sent, input };
  }

  function press(target: EventTarget, type: "keydown" | "keyup", key: string): KeyboardEvent {
    const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  }

  it("sends down/up for handled keys and prevents default", () => {
    const { sent, input } = recordingPhone();
    const detach = attachKeyboard(input);
    const down = press(document, "keydown", "Enter");
    const up = press(document, "keyup", "Enter");
    expect(sent).toEqual([
      { type: "down", key: "navi" },
      { type: "up", key: "navi" },
    ]);
    expect(down.defaultPrevented).toBe(true);
    expect(up.defaultPrevented).toBe(true);
    detach();
  });

  it("ignores unhandled keys and leaves their default alone", () => {
    const { sent, input } = recordingPhone();
    const detach = attachKeyboard(input);
    const ev = press(document, "keydown", "a");
    expect(sent).toEqual([]);
    expect(ev.defaultPrevented).toBe(false);
    detach();
  });

  it("ignores modifier chords (Cmd/Ctrl/Alt)", () => {
    const { sent, input } = recordingPhone();
    const detach = attachKeyboard(input);
    const ev = new KeyboardEvent("keydown", {
      key: "5",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(ev);
    expect(sent).toEqual([]);
    expect(ev.defaultPrevented).toBe(false);
    detach();
  });

  it("ignores keys typed into inputs and textareas", () => {
    const { sent, input } = recordingPhone();
    const detach = attachKeyboard(input);
    const inputEl = document.createElement("input");
    const textarea = document.createElement("textarea");
    document.body.append(inputEl, textarea);
    press(inputEl, "keydown", "Enter");
    press(textarea, "keydown", "5");
    expect(sent).toEqual([]);
    inputEl.remove();
    textarea.remove();
    detach();
  });

  it("leaves Enter on a focused link or button to the page, but still sends other keys", () => {
    const { sent, input } = recordingPhone();
    const detach = attachKeyboard(input);
    const link = document.createElement("a");
    link.href = "https://example.com";
    const button = document.createElement("button");
    document.body.append(link, button);
    const enterOnLink = press(link, "keydown", "Enter");
    const enterOnButton = press(button, "keydown", "Enter");
    press(button, "keydown", "ArrowDown");
    expect(enterOnLink.defaultPrevented).toBe(false);
    expect(enterOnButton.defaultPrevented).toBe(false);
    expect(sent).toEqual([{ key: "down", type: "down" }]);
    link.remove();
    button.remove();
    detach();
  });

  it("uses the current game map, prefers code and releases held inputs on exit", async () => {
    const { sent, input } = recordingPhone();
    let screen: ScreenModel = { kind: "off" };
    let changed = () => {};
    const phone = {
      get screen() {
        return screen;
      },
      subscribe(callback: (snapshot: PhoneSnapshot) => void) {
        changed = () => callback({ screen, path: "standby", poweredOn: true });
        return () => {};
      },
    };
    const detach = attachKeyboard(input, document, phone);
    press(document, "keydown", "ArrowUp");
    press(document, "keyup", "ArrowUp");
    screen = {
      kind: "custom",
      appId: "test",
      frame: { width: 0, height: 0, pixels: new Uint8Array() },
      keyboard: { key: { ArrowUp: "2" }, code: { Numpad8: "2" } },
    };
    changed();
    press(document, "keydown", "ArrowUp");
    const positional = new KeyboardEvent("keydown", {
      key: "8",
      code: "Numpad8",
      cancelable: true,
    });
    document.dispatchEvent(positional);
    expect(positional.defaultPrevented).toBe(true);
    press(document, "keyup", "ArrowUp");
    screen = { kind: "off" };
    changed();
    await Promise.resolve();
    expect(sent).toEqual([
      { type: "down", key: "up" },
      { type: "up", key: "up" },
      { type: "down", key: "2" },
      { type: "up", key: "2" },
    ]);
    detach();
  });

  it("allows game modifiers and leaves Ctrl+R to the browser", () => {
    const { sent, input } = recordingPhone();
    const detach = attachKeyboard(input, document, {
      screen: {
        kind: "custom",
        appId: "test",
        frame: { width: 0, height: 0, pixels: new Uint8Array() },
        keyboard: { key: { Control: "5", ArrowLeft: "4" }, alt: { ArrowLeft: "1" } },
      },
      subscribe: () => () => {},
    });
    const fire = (type: string, key: string, modifiers: KeyboardEventInit) => {
      const event = new KeyboardEvent(type, { key, cancelable: true, ...modifiers });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(fire("keydown", "Control", { ctrlKey: true })).toBe(true);
    expect(fire("keydown", "r", { ctrlKey: true })).toBe(false);
    fire("keydown", "ArrowLeft", { ctrlKey: true });
    fire("keyup", "Control", {});
    fire("keyup", "ArrowLeft", {});
    fire("keydown", "ArrowLeft", { altKey: true });
    fire("keyup", "Alt", {});
    fire("keyup", "ArrowLeft", {});
    expect(sent.map(({ type, key }) => [type, key])).toEqual([
      ["down", "5"],
      ["down", "4"],
      ["up", "5"],
      ["up", "4"],
      ["down", "1"],
      ["up", "1"],
    ]);
    detach();
  });

  it("stops sending after detach", () => {
    const { sent, input } = recordingPhone();
    const detach = attachKeyboard(input);
    detach();
    press(document, "keydown", "Enter");
    expect(sent).toEqual([]);
  });
});
