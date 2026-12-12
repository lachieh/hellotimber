import { MessageChannel, Worker, type MessagePort } from "node:worker_threads";
import type { GameConnection, GamePort } from "@heywood.dev/nokia-games-sdk";

/**
 * All a `node:worker_threads` worker lacks to run a sandbox worker script unchanged: the scope's
 * `addEventListener("message")`, which Node spells `parentPort.on`.
 */
const WORKER_SCOPE = `globalThis.addEventListener = function (type, listener) {
  if (type === "message")
    require("node:worker_threads").parentPort.on("message", function (data) {
      listener({ data: data });
    });
};
`;

/** A Node port in the port shape (Node's types leave out its `onmessage`). */
export function gamePort(port: MessagePort): GamePort {
  const adapted: GamePort = {
    postMessage: (message, transfer) => port.postMessage(message, transfer),
    onmessage: null,
  };
  port.on("message", (data: unknown) => adapted.onmessage?.({ data }));
  return adapted;
}

export interface NodeWorker {
  /** The thread has ended, by `terminate` or by itself. */
  readonly exited: Promise<void>;
  terminate(): void;
}

/**
 * What the sandbox document's bootstrap does with `{ source, port }`, on a Node thread: starts a
 * worker from `source` and transfers `port` to it as `{ port }`.
 */
export function startNodeWorker(source: string, port: MessagePort): NodeWorker {
  const worker = new Worker(WORKER_SCOPE + source, { eval: true });
  const exited = new Promise<void>((resolve) => worker.once("exit", () => resolve()));
  // A worker that dies reports it on stderr; the session's own failure is what tests assert.
  worker.on("error", () => {});
  worker.postMessage({ port }, [port]);
  return { exited, terminate: () => void worker.terminate() };
}

const open = new Set<NodeWorker>();

/** Ends every worker `connectNodeWorker` started that is still running. */
export async function closeNodeWorkers(): Promise<void> {
  const workers = [...open];
  for (const worker of workers) worker.terminate();
  await Promise.all(workers.map((worker) => worker.exited));
}

/** A fresh worker running `source`, as `remoteGameModule`'s `connect` wants it. */
export function connectNodeWorker(source: string): GameConnection & NodeWorker {
  const { port1, port2 } = new MessageChannel();
  const worker = startNodeWorker(source, port2);
  open.add(worker);
  void worker.exited.then(() => open.delete(worker));
  return {
    port: gamePort(port1),
    exited: worker.exited,
    terminate() {
      port1.close();
      worker.terminate();
    },
  };
}
