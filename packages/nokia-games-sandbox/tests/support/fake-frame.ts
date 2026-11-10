import type { MessagePort } from "node:worker_threads";
import { SANDBOX_PROBES, SELF_TEST_WORKER_SOURCE } from "../../src/self-test";
import { startNodeWorker, type NodeWorker } from "./node-worker";

export interface FakeFrameOptions {
  /** What the probe worker replies (default: every probe blocked); `null`: it never replies. */
  readonly probes?: Record<string, string> | null;
  /** Stands in for a game worker (default: a worker thread that runs the source). */
  readonly worker?: (source: string, port: MessagePort) => NodeWorker;
}

/** A worker the fake document started. */
export interface FakeWorker {
  readonly source: string;
  /** The parent asked on the stop port for its end. */
  stopped: boolean;
  /** The thread has ended; for the probe, as soon as it is stopped. */
  readonly exited: Promise<void>;
}

const BLOCKED = Object.fromEntries(SANDBOX_PROBES.map((probe) => [probe, "blocked"]));

/**
 * The DOM `createGameSandbox` touches, without a browser: a container whose document makes one
 * iframe. The frame's window does what the sandbox document's bootstrap does with
 * `{ source, port, stop }`, on worker threads, and answers for the probe worker itself, whose
 * probes need a browser.
 */
export function fakeFrame(options: FakeFrameOptions = {}) {
  const attributes: Record<string, string> = {};
  const listeners: (() => void)[] = [];
  const workers: FakeWorker[] = [];
  const ports: MessagePort[] = [];
  const threads: NodeWorker[] = [];
  const appended: unknown[] = [];
  let loaded = false;
  let made = 0;

  const frame = {
    attributes,
    hidden: false,
    tabIndex: 0,
    srcdoc: undefined as string | undefined,
    src: undefined as string | undefined,
    removed: false,
    setAttribute(name: string, value: string) {
      attributes[name] = value;
    },
    addEventListener(type: string, listener: () => void) {
      if (type === "load") listeners.push(listener);
    },
    remove() {
      frame.removed = true;
    },
    contentWindow: {
      postMessage(
        data: { source: string; port: MessagePort; stop: MessagePort },
        origin: string,
        transfer: unknown[],
      ) {
        if (!loaded) throw new Error("posted to the frame before it loaded");
        if (frame.removed) throw new Error("posted to a frame that is gone");
        if (origin !== "*") throw new Error(`posted to ${origin}`);
        if (transfer.length !== 2 || transfer[0] !== data.port || transfer[1] !== data.stop) {
          throw new Error("the ports were not transferred");
        }
        ports.push(data.port, data.stop);
        let thread: NodeWorker;
        if (data.source === SELF_TEST_WORKER_SOURCE) {
          const probes = options.probes === undefined ? BLOCKED : options.probes;
          if (probes !== null) data.port.postMessage(probes);
          let end!: () => void;
          thread = { exited: new Promise((resolve) => (end = resolve)), terminate: () => end() };
        } else {
          thread = (options.worker ?? startNodeWorker)(data.source, data.port);
        }
        threads.push(thread);
        const worker: FakeWorker = { source: data.source, stopped: false, exited: thread.exited };
        workers.push(worker);
        data.stop.on("message", () => {
          worker.stopped = true;
          thread.terminate();
        });
      },
    },
  };

  const container = {
    ownerDocument: {
      createElement(tag: string) {
        if (tag !== "iframe" || made++ > 0) throw new Error(`made ${tag} number ${made}`);
        return frame;
      },
    },
    append: (node: unknown) => void appended.push(node),
  };

  return {
    container: container as unknown as HTMLElement,
    frame,
    appended,
    workers,
    /** The frame's document has loaded. */
    load: (): void => {
      loaded = true;
      for (const listener of listeners.splice(0)) listener();
    },
    /** Ends what the test left running. */
    close: async (): Promise<void> => {
      for (const thread of threads) thread.terminate();
      for (const port of ports) port.close();
      await Promise.all(workers.map((worker) => worker.exited));
    },
  };
}
