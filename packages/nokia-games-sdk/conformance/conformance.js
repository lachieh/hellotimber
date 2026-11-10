// The script's value is this function: a sandbox evaluates the text and calls what it gets.
// oxlint-disable-next-line no-unused-expressions
(function conformance(sdk) {
  "use strict";
  // The conformance game of the game SDK (plan 28, Task 4), as a user script: no imports, and the
  // script's value is this factory. `conformance.wat` is the same game in Wasm, call for call and
  // pixel for pixel, so one replay checks both, in-process and through a sandbox worker.
  //
  // A marker hops to a random column on every beat, and a bar along the top shows the count. It
  // uses every ctx call:
  //
  //   5      adds the step (choice `step`: 1 or 10) and plays `eat`
  //   1      plays three notes        2  vibrates
  //   3      saves the count's low byte
  //   4      tries to save five bytes, one over the quota; refused, it adds 20
  //   6      adds the level           9  adds the top score
  //   7      asks for a wake in 0 ms (the host raises it to its minimum)
  //   8      shows a box while held; its release adds 2
  //   0      pauses: the game sleeps until the next key, which only resumes it
  //   up, down   move the marker 2 px, wrapping
  //   *      ends the game with the count as its score; # ends it without a score
  //
  // The count starts from the first saved byte. The game ends by itself after 6 s (3 s in quick
  // mode) with `crash`, a vibration and the count as its score.

  const first = sdk.createScreen();
  first.fill(40, 22, 4, 4);
  const second = sdk.createScreen();
  second.fill(40, 22, 4, 4);
  second.fill(0, 0, 84, 2);

  const manifest = {
    sdk: 1,
    id: "conformance",
    name: "Conform",
    splash: {
      frames: [sdk.encodeFrame(first), sdk.encodeFrame(second)],
      steps: [
        { frame: 0, ms: 250 },
        { frame: 1, ms: 250 },
      ],
    },
    menu: [
      { kind: "play", slug: "new-game", label: "New game" },
      { kind: "play", slug: "quick", label: "Quick game", mode: "quick" },
      { kind: "level" },
      { kind: "choice", slug: "step", label: "Step", options: ["One", "Ten"], initial: 0 },
      { kind: "top-score" },
      { kind: "instructions", pages: ["5 counts. 0 pauses. * ends the game."] },
    ],
    level: { max: 9, initial: 1 },
    suspend: true,
    storageBytes: 4,
  };

  return {
    manifest,
    create(ctx) {
      const length = ctx.start.mode === "quick" ? 3000 : 6000;
      const step = ctx.start.choices.step === 1 ? 10 : 1;
      const period = 100 + 50 * ctx.start.level;
      let count = ctx.start.storage.length > 0 ? ctx.start.storage[0] : 0;
      let x = 0;
      let y = 24;
      let blink = false;
      let paused = false;
      let held = false;

      return {
        update(nowMs) {
          if (nowMs >= length) {
            ctx.sound("crash");
            ctx.vibrate(200);
            ctx.over(count);
            return null;
          }
          x = ctx.random() % 80;
          blink = !blink;
          return Math.min(period, length - nowMs);
        },
        keyDown(key) {
          if (paused) {
            paused = false;
            return 50;
          }
          switch (key) {
            case "5":
              count += step;
              ctx.sound("eat");
              return undefined;
            case "1":
              ctx.sound({
                notes: [
                  { hz: 523, ms: 80 },
                  { hz: 659, ms: 80 },
                  { hz: 784, ms: 160 },
                ],
              });
              return undefined;
            case "2":
              ctx.vibrate(120);
              return undefined;
            case "3":
              ctx.save(Uint8Array.of(count & 0xff));
              return undefined;
            case "4":
              if (!ctx.save(new Uint8Array(5))) count += 20;
              return undefined;
            case "6":
              count += ctx.start.level;
              return undefined;
            case "7":
              return 0;
            case "8":
              held = true;
              return undefined;
            case "9":
              count += ctx.start.topScore;
              return undefined;
            case "0":
              paused = true;
              return null;
            case "*":
              ctx.over(count);
              return null;
            case "#":
              ctx.over();
              return null;
            case "up":
              y = y >= 2 ? y - 2 : 44;
              return undefined;
            case "down":
              y = y <= 42 ? y + 2 : 0;
              return undefined;
            default:
              return undefined;
          }
        },
        keyUp(key) {
          if (key === "8") {
            held = false;
            count += 2;
          }
          return undefined;
        },
        draw(screen) {
          screen.clear();
          screen.fill(0, 0, Math.min(count, 84), 2);
          screen.fill(x, y, 4, 4);
          if (blink) screen.fill(82, 46, 2, 2);
          if (held) screen.fill(0, 46, 4, 2);
          if (paused) screen.fill(0, 20, 84, 8);
        },
      };
    },
  };
});
