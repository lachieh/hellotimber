# @heywood.dev/phone-core

The Nokia 3310 "firmware" as a pure TypeScript state machine. **Zero runtime
dependencies, no DOM, no timers** — time is injected through `tick(nowMs)`, which
makes every behavior (boot animation, long presses, the 3-second
menu-shortcut window) deterministic and unit-testable.

It models: the boot/power sequence, the one-softkey menu system (carousel → lists →
readers), `Menu`+digit shortcuts, app hosting (games draw raw
pixels), key sounds as events, and external `navigate(path)` control for URL sync.

## Usage

```ts
import { createPhone, PhoneMenu } from "@heywood.dev/phone-core";

// Hosts compose their own PhoneMenu; phone-core contains no Nokia portfolio content.
const menu = new PhoneMenu([]);
const phone = createPhone({
  menu,
  carrier: "LACHLAN",
  bootMs: 0,
});

const unsubscribe = phone.subscribe(({ path, screen, poweredOn }) => {
  console.log(path, screen.kind, poweredOn);
});
phone.pressKey("power", 1000);
unsubscribe();
```

## Notes

- `tick(nowMs)` takes an absolute, monotonically increasing timestamp (e.g.
  `performance.now()`); the machine never calls `Date.now()` itself.
- `pressKey(key, holdMs)` is down + up; a `holdMs ≥ 800` advances the internal clock
  and derives a long press (power toggle, hold-C exit/clear, hold-digit numbers).
- `navigate()` to the current path is a strict no-op and emits no `pathchange` —
  safe for router bridges with echo suppression. Unknown paths fall back to
  `standby`. Navigating while off boots the phone and lands on the target.
- `replaceMenu(menu)` swaps in a menu that only gains entries (every current path must
  still resolve, else it throws and nothing changes). The phone stays where it is: a level
  keeps its selected entry, the carousel its slot, a running application its session.
- Menu entries carry explicit slugs and one-based order. Each top-level slot also requires
  a graphic; optional generic metadata remains opaque to phone-core. An order is the entry's
  menu number and any level may skip one (a hidden entry keeps its number): a list model then
  carries `itemOrders` (the shortcut numbers) beside the visible positions, and a carousel slot
  whose number is not its place carries `position` (Menu 14 in slot 13) for the rail.
- Application entries hold reusable `PhoneApplication` definitions directly. Every launch
  creates a fresh `PhoneApplicationSession`; `context.open(application)` hands off to another
  definition on the same path and stack, while `context.exit()` returns to the menu.
- Animation is described by `Timeline`s (`{ frame, durationMs }` steps, optional `loopFrom`).
  They hold no pixels: the kernel resolves _which_ frame is visible and the host's renderer maps
  it to pixels. A top-level `MenuGraphic(id, timeline, { reveals })` exposes
  `screen.iconFrame` on the carousel. The timeline restarts every time the slot is revealed
  (`enter`, `next` ▼, `previous` ▲, `return` from a deeper screen), and `reveals` can play a
  different timeline per reveal. Subscribers get a snapshot only when the visible frame
  changes. `bootTimeline` drives the boot screen the same way and sets the boot length.

  ```ts
  const icon = new Timeline([
    { frame: 0, durationMs: 1100 },
    { frame: 1, durationMs: 194 },
    { frame: 0, durationMs: 1 },
  ]);
  new TopLevelEntry(entry, new MenuGraphic("games", icon));
  ```

- Host policy is configuration, not kernel code: `standbyKeys` (paths or applications for ▲/▼
  in standby), `standbyKeyDelayMs` (default 0: standby stays on screen with `leaving: true` that
  long before a standby key's target opens; a key meanwhile opens the target at once and goes
  to it), `carrier` (default `""`), `shortcutWindowMs` (default 3000), and `menuOpenDelayMs`
  (default 0: standby stays on screen with `leaving: true` before the carousel). The standby
  `clock()` and submenu `detail` readers are re-read on every tick; a changed value emits one
  snapshot. Submenus choose `presentation: "rows" | "pages"`.
- `rowsWindow` (default off) gives rows submenus a stateful circular window of that many rows;
  their list models then carry `windowTop`, the index of the item on the first visible row.
  `rowsWindowTop(previousTop, selected, count, rows, move?)` is the rule, exported so host
  widgets draw their own lists the same way: with `count <= rows` the window is 0; entering a
  level (`previousTop` undefined) puts the selection on the top row; the window then holds while
  the selection stays inside it (indices modulo `count`), ▼ to the item just after the bottom
  row puts it on the bottom row, and any other move outside (▲, a jump) puts it on the top row.
  Pass the key as `move` (`"up"` / `"down"`; omit it for a jump): with `count = rows + 1` the
  item after the bottom row is also the one above the top row. The window survives a child
  opening and closing and is rebuilt when the level is entered again.

  ```ts
  rowsWindowTop(undefined, 0, 10, 3); // 0: entering a ten-item level
  rowsWindowTop(7, 0, 10, 3, "down"); // 8: ▼ from the last item shows items 8, 9, 0
  rowsWindowTop(0, 9, 10, 3, "up"); // 9: ▲ from the first item shows items 9, 0, 1
  rowsWindowTop(0, 3, 4, 3, "up"); // 3: ▲ from the first of four shows items 3, 0, 1
  ```

- Submenu options beyond `presentation` and `detail` are opt-in: `softkey` (default `Select`)
  labels the level's list; `opening()` picks the child selected whenever the level is entered
  (Select, shortcut, a path ending at the level; undefined or not a child = the first child);
  `intro` is an application run on Select-entry before the list. While the intro runs the path
  is the level's; its `exit()` reveals the list. Paths, per-digit shortcuts and returns from a
  child skip it. `entryIndicatorMs` makes the level's indicator `entering` (its own path with the
  awaiting mark) for that long after Select-entry; the list works meanwhile and any key ends it.

  ```ts
  new SubmenuEntry(slug, order, "Snake II", level, undefined, {
    softkey: "Select",
    opening: () => level.bySlug("new-game"),
    intro: splash, // a PhoneApplication
  });
  ```

- `shown(child)` (opt-in) hides children while it returns false, re-read on every tick: the
  list, ▲/▼, the rows window and shortcuts skip hidden children, a path landing on one shows the
  level, and the level numbers its shown children by position (`8-1-1` is whichever child is
  first now). A selected child that becomes hidden gives way to the first shown one; showing none
  throws. `exit({ select })` can select a child that appeared while the application ran:

  ```ts
  const cont = new ApplicationEntry(slug("continue"), new MenuOrder(1), "Continue", game);
  new SubmenuEntry(slug("snake"), order, "Snake II", new MenuLevel([cont, ...rest]), undefined, {
    shown: (child) => child !== cont || suspended(),
    opening: () => (suspended() ? cont : undefined),
  });
  ```

- `label(child)` (opt-in) is the text a child shows in its level's list and as its own level's
  title (a renamed profile, a Composer slot named by its saved tone), re-read on every tick (one
  snapshot per change); undefined keeps the child's label, and a reader that throws or returns a
  blank string shows the child's label. Slugs and paths do not change. `entry.labelOf(child)`
  gives the level's text for a child (a blank one throws):

  ```ts
  new SubmenuEntry(slug("composer"), order, "Composer", slots, undefined, {
    label: (child) => savedName(child.slug.value), // undefined: "(empty)"
  });
  ```

- `context.exit(options?)`: `exit()` returns to the menu; `exit({ to: "standby" })` leaves the
  menus as C-hold does; `exit({ levels: 2 })` also closes the enclosing level, and
  `exit({ select: "slug" })` selects that child of the level returned to, on the bottom row of a
  rows window (`row: "bottom"`, the default) or on the top row with the window rebuilt at it as on
  entry (`row: "top"`). Invalid `levels`/`select` throw. `exit()` inside `createSession` returns without
  rendering the application. `context.menuIndicator?.()` gives an application its menu numbers
  and the shortcut state, for applications that draw their own indicator.
- `shortcutEntry: { openDelayMs, invalid }` (default off) switches Menu+digit shortcuts from one
  digit per level to menu numbers: digits 0-9 accumulate at each level; a number that prefixes a
  longer one (`1` with 10-12) or is all zeros waits for `shortcutWindowMs`, then resolves; a
  number that selects an entry shows it with `opening: true` on the model (the painter hides the
  soft key) and opens it `openDelayMs` later; a submenu with an `intro` runs it at once; no
  match opens the `invalid` application, whose exit goes to standby. While a digit is awaited
  the indicator carries `typed` (the digits so far, `""` for none).
- `bootGates: [{ atMs, open() }]` (default none) lets applications hold the boot: when the boot
  reaches `atMs` (an integer in `0..bootMs`, gates in ascending order) the kernel calls `open()`
  once per power-on, and an application it returns takes the screen and the keys while the boot
  clock is paused. The path stays `standby`, and `navigate()` records the target for the boot's
  end. `exit()` resumes the boot at `atMs`; `exit({ to: "standby" })` ends it at once. With
  `bootMs: 0` the gates run in order at power-on. A gate whose `open()` or `createSession`
  throws is skipped. A lock screen at power-on:

  ```ts
  const phone = createPhone({
    menu,
    bootMs: 3000,
    bootGates: [{ atMs: 1000, open: () => (locked() ? lockScreen : undefined) }],
  });
  ```

- `standbyIndicators: () => ({ message?, voicemail?, silent?, alarm?, timer?, stopwatch? })`
  (default none) is re-read on
  every tick like `clock()`; the standby model carries `indicators` with the fields that are
  true, and a changed value emits one snapshot.
- `standbyLine: (shownMs) => string | undefined` (default none) is a second standby line, re-read
  on every tick with the time since standby was last entered (the boot's end, a return from the
  menus or an application, a notice cleared). The standby model (and the standby Menu leaves for
  `menuOpenDelayMs`) carries `line` when it returns a string; a reader that throws shows none. A
  profile name that appears two seconds after standby:

  ```ts
  createPhone({ menu, standbyLine: (shownMs) => (shownMs >= 1900 ? profileName() : undefined) });
  ```

- `standbyPower: application` (default none) opens on the power key's key-down at standby, as a
  standby application (empty stack, path `standby`, `exit()` returns to standby). It receives
  every later key, the release of the press that opened it and the power key's own presses
  included; the power key's long press still powers off. It opens over a standby notice (which
  stays), and when the running application leaves for standby on the power key's down (a note
  shown at standby); in the menus, other applications and the boot the short press does nothing.
  Any application can switch the phone off with `context.powerOff?.()` (reason `power-off`).
- `interruption: () => PhoneApplication | undefined` (default none) is polled on every tick while
  the phone is on, after the tick's timers, except during the boot, a boot gate's application, a
  wake activation or another interruption. An application it returns runs above whatever is
  shown, which is held untouched: standby (with its notice), a menu level (selection, rows
  window, shortcut window) or an application and its session get no keys and no ticks, their
  timers stand still, and the path does not change. `navigate()` meanwhile records its target
  (the last one wins), applied when the interruption ends. `exit()` restores the held mode as it
  was; `exit({ to: "standby" })` deactivates a held application (reason `navigate`), leaves the
  menus and shows standby; `levels`, `select` and `row` throw. `open()` replaces the interruption
  in place and the hold goes on; `menuIndicator()` has no segments. The power long press powers
  off, deactivating the interruption and a held application once each (`power-off`). A poll or
  `createSession` that throws skips that tick's interruption. Keys held when it begins or ends
  are not delivered on release.
- `standbyEntry: { keys, open(key) }` (default none, plan 22) starts a standby application with
  the key that opened it, as the stock firmware's number entry starts with the first digit. At
  standby a listed key's down runs `open(key)` (empty stack, path `standby`, `exit()` back to
  standby, a notice cleared) and forwards that down, and later its up, to it. In menu levels a
  listed key that no open shortcut window takes leaves the menus first; at the menu carousel so
  does a stock window's first key that begins no menu number (`0`, `*`, `#`). An application hands
  a held key over with `context.exit({ to: "standby", key })` (a note that ends on a digit).
  `keys` must not hold `navi`, `c` or `power`:

  ```ts
  createPhone({ menu, standbyEntry: { keys: ["0", "1", "2", "*", "#"], open: () => dialler } });
  ```

- An interrupted application's session may implement `onInterrupted()` (plan 22): it is called
  once when an interruption starts holding it (Snake II suspends its game for a call).
- `wake: () => PhoneApplication | undefined` (default none) is polled on every tick while the
  phone is off. An application it returns switches the phone on without the boot: the path is
  `standby`, the stack empty and the screen the application's. `exit()` switches the phone off
  again (reason `exit`); `exit({ to: "standby" })` runs the normal power-on (the boot and its
  gates), applying a target `navigate()` recorded meanwhile. Keys reach the application except
  the power long press, which powers off (`power-off`). A poll or `createSession` that throws
  leaves the phone off. An alarm clock that wakes the phone:

  ```ts
  const phone = createPhone({
    menu,
    interruption: () => (alarmDue() ? ringing : undefined),
    wake: () => (alarmDue() ? ringing : undefined),
  });
  ```

- `setNotice({ text, softkey, path? | open? })` shows a standby notice; C clears it. Navi goes to
  `path`, or runs the `open` application as a standby application: the stack is empty, the path
  stays `standby`, `menuIndicator()` has no segments and `exit()` returns to standby (`levels`,
  `select` and `row` throw). `navigate()` and power-off deactivate it as any application:

  ```ts
  phone.setNotice({ text: "1 message received", softkey: "Read", open: inbox });
  ```

- A key held when an application exits (or is replaced) keeps its long press but loses its
  release: C held on a screen that leaves at C's down still reaches standby, as the stock
  firmware's menus do, and the level returned to sees no C tap.
- A standby key whose target is an application runs it as the same kind of standby application
  (plan 19: the stock firmware's ▼ opens the phone book's name list, which is no menu node):

  ```ts
  createPhone({ menu, standbyKeys: { up: "menu/call-register/dialled-numbers", down: names } });
  ```

- `Bitmap` convention: one byte per pixel, row-major, `pixels.length === width * height`.
