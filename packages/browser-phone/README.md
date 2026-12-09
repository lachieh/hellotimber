# Browser phone

The site and emulator share browser storage, settings, keyboard input and the phone runtime.
A browser host imports `startPhoneRuntime` from `@hellotimber/browser-phone/runtime`, passes its
stock or custom firmware options, and calls `runtime.stop()` when it leaves. Call `runtime.input`
for key down and key up events and give `runtime.renderer.canvas` to the display.
