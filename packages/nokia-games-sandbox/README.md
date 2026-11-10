# @hellotimber/nokia-games-sandbox

Runs user-supplied games for the [game SDK](../nokia-games-sdk) in a browser, where they can
compute and draw and do nothing else. A game is a `nokia-game 1` package: a manifest plus a
script or a Wasm module. The sandbox gives back an ordinary `GameModule`, so a host plays a user
game exactly as it plays a first-party one.

```ts
import { createGameSandbox } from "@hellotimber/nokia-games-sandbox";
import { GAME_DIGITS } from "@hellotimber/nokia-games-sdk";

const sandbox = createGameSandbox();

// Rejects for an invalid package, a game that does not load, or a browser that fails the self-test.
const game = await sandbox.install(await (await fetch("/2048.nokia-game.json")).text());

// A session per play, each in a worker of its own. Calls never wait for the game.
const session = game.start(
  { mode: "", level: 1, choices: {}, seed: 7, topScore: 0, storage: new Uint8Array(0) },
  { game: GAME_DIGITS },
);
session.keyDown("5", 120); // session ms
session.advance(250); // runs the game's wake once it is due
session.frame(); // the newest packed frame that has arrived (504 bytes), or undefined
session.drain(); // sounds, vibration, saves and `over`
session.failure; // "watchdog", "protocol" or the game's own failure, once it has one
session.dispose();

sandbox.dispose(); // after the sessions: ends every worker and removes the iframe
```

`install` takes the package as data or as JSON text. It parses the package once, so a Wasm module
is held and sent to each worker as bytes; a package has no size limit. `createGameSandbox`
options: `container` (where the hidden iframe goes, default `document.body`), `src` (below),
`watchdogMs` (default 1000) and `loadWatchdogMs` (default 5000).

## How a game is confined

Each layer holds if the one above it fails.

| Layer               | What it does                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wasm imports        | A module's import object holds the ABI's `nokia.*` functions and nothing else. An unknown import refuses the package.                                                                                              |
| SES compartment     | The worker calls `lockdown()` and evaluates a script in `new Compartment({ globals: {} })`. It has the language and the SDK object: no `fetch`, `self`, `postMessage`, timers, `Math.random`, clock or `import()`. |
| Worker and watchdog | One dedicated worker per session. The host ends it when a message goes unanswered for `watchdogMs`, or on any reply the protocol does not allow. The phone keeps running on the main thread.                       |
| Iframe and CSP      | Workers are `blob:` workers of a hidden `<iframe sandbox="allow-scripts">`. Its origin is opaque and its policy is `default-src 'none'`, which the workers inherit: the browser refuses them the network.          |
| Host validation     | Every message from a worker is untrusted: frame length, effect kinds and bounds, storage quota, sequence numbers (`remoteGameModule` in the SDK).                                                                  |

The SES shim is only ever evaluated inside those workers. `lockdown()` never runs in the host
page, and the host page needs no `'unsafe-eval'`.

`sandbox.selfTest()` checks the iframe layer in the browser at hand: a probe worker with no SES
tries `fetch`, `WebSocket`, `XMLHttpRequest`, `importScripts` and a nested `Worker`. Unless the
browser blocks all five and reports the policy violation for each, `install` rejects and user
games stay off. The test runs once per sandbox.

### A host page with its own CSP

By default the iframe is a `srcdoc` document, which also inherits the host page's policy. A page
that forbids `'unsafe-eval'` must instead serve `SANDBOX_HTML` as a file and pass its URL as
`src`; the document carries its policy in a `<meta>` element, and `SANDBOX_CSP` is the same
policy for a response header. The page's own `frame-src`/`child-src` must allow that URL.

## What it does not protect against

- **Memory.** Browsers have no heap limit per worker, and neither a script nor a Wasm module is
  capped. A game can exhaust memory; where the browser isolates the sandboxed frame in its own
  process (desktop Chromium) that spares the page, elsewhere the tab can die.
- **CPU.** A stuck game burns a core until the watchdog ends it, and Chromium takes two more
  seconds to stop a worker that is spinning (measured). The session has failed and the phone has
  moved on by then.
- **Side channels.** A game has no clock and no shared memory, but round-trip timing remains.
- **What a game draws.** A game can draw a fake stock screen. Typed keys reach only the game,
  which has no way out, but a user can still be misled.
- **Browser bugs** in sandboxing and CSP inheritance, which the self-test probes at run time, and
  the supply chain of `ses`.

Verified in headless Chromium 152, on a scratch page and in the nokia-os demo: all five probes
blocked, and a game that loops forever ends in the phone's `Game error` note about 1 s after it
started while the page keeps running. Firefox and Safari are not verified; a browser in which a
sandboxed frame cannot start a `blob:` worker, or which does not report the policy violations to
the worker, fails the self-test and refuses user games.

## Other exports

- `GAME_WORKER_SOURCE`: the worker's script (the SES shim, the bundled runtime and a bootstrap).
- `SANDBOX_HTML`, `SANDBOX_CSP`: the iframe's document and policy.
- `runSelfTest`, `selfTestReport`, `SELF_TEST_WORKER_SOURCE`, `SANDBOX_PROBES`: the self-test's
  parts, for a host with its own frame.

## Development

```sh
vp run @hellotimber/nokia-games-sandbox#test       # Node: worker threads stand in for workers
vp run @hellotimber/nokia-games-sandbox#generate   # src/generated/{ses-source,worker-runtime}.ts
```

`src/generated/ses-source.ts` is the text of `ses/dist/ses.umd.min.js`, and
`src/generated/worker-runtime.ts` is `src/worker/main.ts` bundled with the SDK. Regenerate after
changing `src/worker/**`, the SDK, or the `ses` version; tests fail while either file is stale.
The tests run the worker's real script on `node:worker_threads`. The iframe, the CSP and the
self-test's probes need a browser.
