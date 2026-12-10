import type { KeyboardMap, KeyEvent, Phone, PhoneKey } from "@hellotimber/phone-core";

/**
 * Physical keyboard → phone key. Arrow keys scroll, Enter is the NaviKey,
 * Backspace/Escape are the C key, digits and the star/hash keys map to
 * themselves, p toggles power. Key SEMANTICS (long-press, multi-tap,
 * shortcuts) live in phone-core.
 */
export function phoneKeyForKeyboardKey(key: string): PhoneKey | null {
  switch (key) {
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    case "Enter":
      return "navi";
    case "Backspace":
    case "Escape":
      return "c";
    case "p":
    case "P":
      return "power";
    case "*":
    case "#":
      return key;
    default:
      return /^[0-9]$/.test(key) ? (key as PhoneKey) : null;
  }
}

function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
}

/** Enter on a focused link or button activates it; the page keeps that key. */
function isActivatedByEnter(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "A" || target.tagName === "BUTTON");
}

function binding(keys: KeyboardMap["key"], name: string): PhoneKey | undefined {
  return keys !== undefined && Object.hasOwn(keys, name) ? keys[name] : undefined;
}

function resolveKey(event: KeyboardEvent, map: KeyboardMap | undefined): PhoneKey | null {
  if (event.metaKey) return null;
  if (event.altKey) return event.ctrlKey ? null : (binding(map?.alt, event.key) ?? null);
  const gameKey = binding(map?.code, event.code) ?? binding(map?.key, event.key);
  if (event.ctrlKey) {
    // Let the player move while firing. Other Ctrl combinations keep their browser behavior.
    return event.key === "Control" ||
      (event.key.startsWith("Arrow") && binding(map?.key, "Control") !== undefined)
      ? (gameKey ?? null)
      : null;
  }
  if (event.shiftKey && event.key !== "Shift") return phoneKeyForKeyboardKey(event.key);
  return gameKey ?? phoneKeyForKeyboardKey(event.key);
}

/** Attach document-level input. A physical key releases the phone key chosen at key-down. */
export function attachKeyboard(
  input: (key: PhoneKey, action: KeyEvent["type"]) => void,
  doc: Document = document,
  phone?: Pick<Phone, "screen" | "subscribe">,
): () => void {
  const currentMap = () => {
    const screen = phone?.screen;
    return screen?.kind === "custom" ? screen.keyboard : undefined;
  };
  let map = currentMap();
  const held = new Map<string, { key: PhoneKey; alt: boolean }>();
  const isHeld = (key: PhoneKey) => [...held.values()].some((press) => press.key === key);
  const release = (id: string) => {
    const press = held.get(id);
    if (press === undefined) return;
    held.delete(id);
    if (!isHeld(press.key)) input(press.key, "up");
  };
  const releaseAll = () => {
    for (const id of held.keys()) release(id);
  };
  const unsubscribe = phone?.subscribe(() => {
    const next = currentMap();
    if (next === map) return;
    map = next;
    // Publishing can occur inside the phone's key-down. Release after it finishes.
    const keys = new Set([...held.values()].map(({ key }) => key));
    held.clear();
    if (keys.size > 0)
      queueMicrotask(() => {
        for (const key of keys) if (!isHeld(key)) input(key, "up");
      });
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (isTextEntryTarget(event.target)) return;
    if (event.key === "Enter" && isActivatedByEnter(event.target)) return;
    const id = event.code || event.key;
    const key = held.get(id)?.key ?? resolveKey(event, map);
    if (key === null) return;
    event.preventDefault();
    if (event.repeat || held.has(id)) return;
    const alreadyHeld = isHeld(key);
    held.set(id, { key, alt: event.altKey });
    if (!alreadyHeld) input(key, "down");
  };
  const onKeyUp = (event: KeyboardEvent) => {
    const id = event.code || event.key;
    if (held.has(id)) {
      event.preventDefault();
      release(id);
    }
    if (event.key === "Alt" && !event.altKey) {
      for (const [id, press] of held) if (press.alt) release(id);
    }
  };
  doc.addEventListener("keydown", onKeyDown);
  doc.addEventListener("keyup", onKeyUp);
  doc.defaultView?.addEventListener("blur", releaseAll);
  return () => {
    doc.removeEventListener("keydown", onKeyDown);
    doc.removeEventListener("keyup", onKeyUp);
    doc.defaultView?.removeEventListener("blur", releaseAll);
    unsubscribe?.();
    releaseAll();
  };
}

/** What a key is called on the phone, for keycaps and labels. */
export function keyName(key: PhoneKey): string {
  switch (key) {
    case "navi":
      return "Navi";
    case "c":
      return "C";
    case "up":
      return "▲";
    case "down":
      return "▼";
    case "power":
      return "Power";
    default:
      return key;
  }
}
