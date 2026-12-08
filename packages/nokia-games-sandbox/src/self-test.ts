/** What the probe worker tries, each of which the sandbox's policy must refuse (plan 28 D7 (5)). */
export const SANDBOX_PROBES = [
  "fetch",
  "WebSocket",
  "importScripts",
  "Worker",
  "XMLHttpRequest",
] as const;
export type SandboxProbe = (typeof SANDBOX_PROBES)[number];
export type SandboxProbeResult = "blocked" | "allowed";

export interface SandboxSelfTest {
  /** True when the browser blocked every probe; the sandbox installs nothing otherwise. */
  readonly ok: boolean;
  readonly probes: Readonly<Record<SandboxProbe, SandboxProbeResult>>;
}

/**
 * The probe: a worker script with no SES, started like a game's worker (`{ port }` from the
 * sandbox document). It tries each way out and posts `{ [probe]: "blocked" | "allowed" }`.
 *
 * `blocked` means the attempt failed and the browser reported an enforced violation for that
 * request, or the scope has no such API. Gecko reports script and worker violations on the
 * owning document, so the bootstrap also forwards those events. A failure without a matching
 * violation (offline, a host that refuses) or an attempt still pending after 2 s is `allowed`.
 */
export const SELF_TEST_WORKER_SOURCE = `addEventListener("message", function (event) {
  var port = event.data && event.data.port;
  if (!port) return;

  function probe(api, directives, url, attempt) {
    if (api !== "function") return Promise.resolve("blocked");
    var redactedUrl = url.startsWith("data:") ? "data" : new URL(url).origin;
    var onViolation;
    var enforced = new Promise(function (resolve) {
      onViolation = function (violation) {
        if (violation && violation.disposition === "enforce" &&
            directives.includes(violation.effectiveDirective) &&
            (violation.blockedURI === url || violation.blockedURI === redactedUrl)) {
          resolve("blocked");
        }
      };
    });
    function onFrameMessage(message) {
      onViolation(message.data && message.data.violation);
    }
    addEventListener("securitypolicyviolation", onViolation);
    addEventListener("message", onFrameMessage);
    // Gecko can hang when the next probe starts in the microtask that follows a CSP event.
    // Start each attempt in a new task so the browser can finish dispatching the previous event.
    var outcome = new Promise(function (resolve) {
      setTimeout(resolve, 0);
    }).then(function () {
      return attempt(url);
    }).then(
      function () { return "allowed"; },
      function () { return enforced; },
    );
    var timer;
    var timeout = new Promise(function (resolve) {
      timer = setTimeout(resolve, 2000, "allowed");
    });
    return Promise.race([outcome, timeout]).finally(function () {
      clearTimeout(timer);
      removeEventListener("securitypolicyviolation", onViolation);
      removeEventListener("message", onFrameMessage);
    });
  }
  var connect = ["connect-src", "default-src"];
  var result = {};
  probe(typeof fetch, connect, "https://example.com/", function (url) {
    return fetch(url, { mode: "no-cors" });
  })
    .then(function (outcome) {
      result.fetch = outcome;
      return probe(typeof WebSocket, connect, "wss://example.com/", function (url) {
        return new Promise(function (resolve, reject) {
          var socket = new WebSocket(url);
          socket.onopen = function () {
            socket.close();
            resolve();
          };
          socket.onerror = reject;
        });
      });
    })
    .then(function (outcome) {
      result.WebSocket = outcome;
      return probe(typeof importScripts, ["script-src", "script-src-elem"], "data:text/javascript,void 0", function (url) {
        importScripts(url);
      });
    })
    .then(function (outcome) {
      result.importScripts = outcome;
      return probe(typeof Worker, ["worker-src"], "data:text/javascript,postMessage(1)", function (url) {
        return new Promise(function (resolve, reject) {
          var worker = new Worker(url);
          worker.onmessage = function () {
            worker.terminate();
            resolve();
          };
          worker.onerror = function (error) {
            error.preventDefault();
            worker.terminate();
            reject(error);
          };
        });
      });
    })
    .then(function (outcome) {
      result.Worker = outcome;
      return probe(typeof XMLHttpRequest, connect, "https://example.org/", function (url) {
        return new Promise(function (resolve, reject) {
          var request = new XMLHttpRequest();
          request.open("GET", url);
          request.onload = resolve;
          request.onerror = reject;
          request.send();
        });
      });
    })
    .then(function (outcome) {
      result.XMLHttpRequest = outcome;
      port.postMessage(result);
    });
});`;

/**
 * The report for the probe worker's reply. The reply crossed a message port, so nothing about it
 * is assumed: a probe it does not say was blocked counts as allowed.
 */
export function selfTestReport(reply: unknown): SandboxSelfTest {
  const said: Record<string, unknown> =
    typeof reply === "object" && reply !== null ? { ...reply } : {};
  const result = (probe: SandboxProbe): SandboxProbeResult =>
    said[probe] === "blocked" ? "blocked" : "allowed";
  const probes: Record<SandboxProbe, SandboxProbeResult> = {
    fetch: result("fetch"),
    WebSocket: result("WebSocket"),
    importScripts: result("importScripts"),
    Worker: result("Worker"),
    XMLHttpRequest: result("XMLHttpRequest"),
  };
  return { ok: SANDBOX_PROBES.every((probe) => probes[probe] === "blocked"), probes };
}

/** A worker the host started in the sandbox document: its first message, and how to end it. */
export interface SelfTestWorker {
  readonly reply: Promise<unknown>;
  terminate(): void;
}

/** Long enough for five attempts to time out in the worker (2 s each) before the host gives up. */
export const SELF_TEST_TIMEOUT_MS = 15_000;

/**
 * Runs the probe. `start` is the host's plumbing: it starts a worker from the given source inside
 * the sandbox document, as it does for a game. Rejects when the worker never replies, which is
 * what a browser that cannot start the worker at all looks like.
 */
export async function runSelfTest(
  start: (source: string) => SelfTestWorker,
  options: { readonly timeoutMs?: number } = {},
): Promise<SandboxSelfTest> {
  const timeoutMs = options.timeoutMs ?? SELF_TEST_TIMEOUT_MS;
  const worker = start(SELF_TEST_WORKER_SOURCE);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`sandbox self-test: no reply within ${timeoutMs} ms`)),
      timeoutMs,
    );
  });
  try {
    return selfTestReport(await Promise.race([worker.reply, timeout]));
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
