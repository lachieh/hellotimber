// Where the pointer is, for heads that turn a little towards it.

let x = 0;
let y = 0;
let seen = false;
let listening = false;

function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("pointermove", (event) => {
    // A finger is not a pointer to look at: it is only there while it presses.
    seen = event.pointerType !== "touch";
    [x, y] = [event.clientX, event.clientY];
  });
  document.addEventListener("pointerleave", () => {
    seen = false;
  });
}

/**
 * Which way the pointer lies from the middle of `element`: -1..1 across (right is positive) and
 * -1..1 up (up is positive), reaching 1 half the window's width away. Nowhere (0, 0) until a
 * mouse has moved, and once it has left the page.
 */
export function pointerOver(element: Element): { readonly x: number; readonly y: number } {
  listen();
  if (!seen) return { x: 0, y: 0 };
  const box = element.getBoundingClientRect();
  const reach = Math.max(1, window.innerWidth / 2);
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    x: clamp((x - (box.left + box.width / 2)) / reach),
    y: clamp((box.top + box.height / 2 - y) / reach),
  };
}
