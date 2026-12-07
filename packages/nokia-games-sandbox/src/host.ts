// The host side of the sandbox (plan 28 D7): one hidden sandboxed iframe, in which every game
// session gets a worker of its own. The page that runs the phone never evaluates a game or the SES
// shim; it posts the worker's script to the frame and talks to the worker over a message port.

import {
  PROTOCOL_VERSION,
  WATCHDOG_MS,
  parseGamePackage,
  remoteGameModule,
  validateManifest,
  type GameManifest,
  type GamePackage,
  type HostMessage,
  type RemoteGameModule,
} from "@hellotimber/nokia-games-sdk";
import { SANDBOX_HTML } from "./sandbox-html";
import { SANDBOX_PROBES, runSelfTest, type SandboxSelfTest } from "./self-test";
import { GAME_WORKER_SOURCE } from "./worker-source";

export interface GameSandboxOptions {
  /** Where the hidden iframe goes (default `document.body`). */
  readonly container?: HTMLElement;
  /** A served copy of `SANDBOX_HTML`, for host pages whose CSP forbids 'unsafe-eval'. */
  readonly src?: string;
  /** How long a playing game may leave a message unanswered (default `WATCHDOG_MS.play`). */
  readonly watchdogMs?: number;
  /** The same for loading a package, at install and at each session's start (default `WATCHDOG_MS.load`). */
  readonly loadWatchdogMs?: number;
}

export interface GameSandbox {
  /**
   * Checks a `nokia-game 1` package (data or JSON text), loads it once in a worker to see that
   * the code declares the package's manifest, and gives a module whose sessions each run in a
   * worker of their own. Rejects for an invalid package, a game that does not load, and a browser
   * that fails the self-test.
   */
  install(pkg: unknown): Promise<RemoteGameModule>;
  /** Probes, once, whether the browser denies the sandbox the network. `install` requires `ok`. */
  selfTest(): Promise<SandboxSelfTest>;
  /** Ends every worker and removes the iframe. Dispose the sessions first: they are not told. */
  dispose(): void;
}

/** A worker in the sandbox document, and how to end it. */
interface SandboxWorker {
  readonly port: MessagePort;
  readonly terminate: () => void;
}

const DISPOSED = "The game sandbox is disposed";

/** Throws unless `reply` says the worker loaded a game with this manifest. */
function checkLoaded(reply: unknown, manifest: GameManifest): void {
  const said: Record<string, unknown> =
    typeof reply === "object" && reply !== null ? { ...reply } : {};
  if (said.v === PROTOCOL_VERSION && said.seq === 0 && said.type === "error") {
    throw new Error(`${manifest.id} did not load: ${String(said.message)}`);
  }
  if (said.v !== PROTOCOL_VERSION || said.seq !== 0 || said.type !== "loaded") {
    throw new Error(`${manifest.id} did not load: the worker sent no reply to load`);
  }
  if (JSON.stringify(validateManifest(said.manifest)) !== JSON.stringify(manifest)) {
    throw new Error(`${manifest.id} did not load: the worker loaded another manifest`);
  }
}

/**
 * Creates the sandbox: a hidden `<iframe sandbox="allow-scripts">` holding `SANDBOX_HTML`, whose
 * policy the workers inherit. Browsers only; nothing is posted to the frame before it has loaded.
 */
export function createGameSandbox(options: GameSandboxOptions = {}): GameSandbox {
  const container = options.container ?? document.body;
  const frame = container.ownerDocument.createElement("iframe");
  // No allow-same-origin: the document's origin is opaque, so it has no storage, no cookies and
  // no way into the host page.
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("aria-hidden", "true");
  frame.hidden = true;
  frame.tabIndex = -1;
  const loaded = new Promise<void>((resolve) => {
    frame.addEventListener("load", () => resolve(), { once: true });
  });
  if (options.src === undefined) frame.srcdoc = SANDBOX_HTML;
  else frame.src = options.src;
  container.append(frame);

  let disposed = false;
  /** What ends each running worker, and what else must stop with the sandbox. */
  const ending = new Set<() => void>();
  let tested: Promise<SandboxSelfTest> | undefined;

  function startWorker(source: string, observePolicy = false): SandboxWorker {
    const target = frame.contentWindow;
    if (disposed || target === null) throw new Error(DISPOSED);
    const channel = new MessageChannel();
    const stop = new MessageChannel();
    // The document's origin is opaque, so no target origin can name it.
    target.postMessage({ source, port: channel.port2, stop: stop.port2, observePolicy }, "*", [
      channel.port2,
      stop.port2,
    ]);
    const terminate = (): void => {
      if (!ending.delete(terminate)) return;
      // The frame owns the worker: only its document can terminate it.
      stop.port1.postMessage(null);
      channel.port1.close();
    };
    ending.add(terminate);
    return { port: channel.port1, terminate };
  }

  function selfTest(): Promise<SandboxSelfTest> {
    tested ??= loaded.then(() =>
      runSelfTest((source) => {
        const worker = startWorker(source, true);
        const reply = new Promise<unknown>((resolve) => {
          worker.port.onmessage = (event) => resolve(event.data);
        });
        return { reply, terminate: worker.terminate };
      }),
    );
    return tested;
  }

  /** Loads the package in a worker of its own and ends that worker. */
  function loadOnce(pkg: GamePackage): Promise<void> {
    const ms = options.loadWatchdogMs ?? WATCHDOG_MS.load;
    const worker = startWorker(GAME_WORKER_SOURCE);
    return new Promise((resolve, reject) => {
      const abort = (): void => finish(new Error(DISPOSED));
      const timer = setTimeout(
        () => finish(new Error(`${pkg.manifest.id} did not load within ${ms} ms`)),
        ms,
      );
      function finish(error?: Error): void {
        clearTimeout(timer);
        ending.delete(abort);
        worker.port.onmessage = null;
        worker.terminate();
        if (error) reject(error);
        else resolve();
      }
      ending.add(abort);
      worker.port.onmessage = (event) => {
        try {
          checkLoaded(event.data, pkg.manifest);
        } catch (error) {
          return finish(error instanceof Error ? error : new Error(String(error)));
        }
        finish();
      };
      const load: HostMessage = { v: PROTOCOL_VERSION, seq: 0, type: "load", package: pkg };
      worker.port.postMessage(load);
    });
  }

  return {
    selfTest,
    async install(pkg) {
      if (disposed) throw new Error(DISPOSED);
      // The parsed package is what every worker gets: a Wasm module crosses as bytes, cloned
      // once per worker, and is never encoded again.
      const parsed = parseGamePackage(pkg);
      const report = await selfTest();
      if (!report.ok) {
        const open = SANDBOX_PROBES.filter((probe) => report.probes[probe] === "allowed");
        throw new Error(
          `This browser does not confine the game sandbox (${open.join(", ")} allowed); user games stay off`,
        );
      }
      await loadOnce(parsed);
      return remoteGameModule(parsed.manifest, () => startWorker(GAME_WORKER_SOURCE), {
        package: parsed,
        watchdogMs: options.watchdogMs,
        loadWatchdogMs: options.loadWatchdogMs,
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const end of ending) end();
      frame.remove();
    },
  };
}
