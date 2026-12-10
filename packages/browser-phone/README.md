# Browser phone

The site and emulator share browser storage, settings, keyboard input and the phone runtime.
A browser host imports `startPhoneRuntime` from `@hellotimber/browser-phone/runtime`, passes its
stock or custom firmware options, and calls `runtime.stop()` when it leaves. Call `runtime.input`
for key down and key up events and give `runtime.renderer.canvas` to the display.

## Keyboard input

Pass the phone to `attachKeyboard(input, document, phone)` to use the active game's keyboard map.
The handler observes the phone's screen subscription, so menus and paused games use the regular
phone bindings. It prefers `KeyboardEvent.code` for physical keys (the numpad and Doom's punctuation),
then `KeyboardEvent.key` for named keys. An Alt chord uses the map's explicit `alt` bindings.

Doom fires as soon as Ctrl goes down. Ctrl+arrow lets the player move while firing, and Ctrl+R and
other browser Ctrl shortcuts keep their default behavior, even if firing started first. Alt+Left
and Alt+Right strafe during play and take precedence over browser history shortcuts the page can
cancel. Meta chords keep their default behavior. Shift retains regular phone handling unless the
game binds Shift itself.

A held physical key keeps its original phone binding through key-up. Alternate keys for the same
phone button keep it down until the last alias is released. Changing games, returning to the menu,
blurring the window, or detaching the handler releases held keys.
