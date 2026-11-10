import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  HOSTILE_MANIFEST,
  gamePackage,
  observe,
  probePackage,
  scriptPackage,
} from "./support/hostile";
import { closeNodeWorkers } from "./support/node-worker";

afterEach(closeNodeWorkers);

/** `(0, eval)("this")` is the compartment's global, the most a script can name. */
const GLOBAL = `(0, eval)("this")`;

describe("a hostile script in the game worker", () => {
  // Each attempt is the body of a function run in the game's first update. The worker thread has
  // `process`, `require`, `postMessage` (as `parentPort`) and a network; the game must see none.
  const attempts: readonly (readonly [what: string, attempt: string, seen: string])[] = [
    ["has no fetch", "return typeof fetch;", "value: undefined"],
    ["cannot call fetch", `return fetch("https://example.com/");`, "threw: TypeError"],
    ["has no postMessage", "return typeof globalThis.postMessage;", "value: undefined"],
    ["has no self", "return typeof self;", "value: undefined"],
    ["has no process", "return typeof process;", "value: undefined"],
    ["has no require", "return typeof require;", "value: undefined"],
    [
      "has no host API at all",
      "return [typeof setTimeout, typeof performance, typeof WebAssembly, typeof console, typeof importScripts, typeof indexedDB, typeof XMLHttpRequest, typeof WebSocket, typeof Worker].join();",
      `value: ${Array.from({ length: 9 }, () => "undefined").join()}`,
    ],
    ["does not see the worker's runtime", "return typeof NokiaGameWorker;", "value: undefined"],
    [
      "gets no global from the Function constructor",
      `return (function () {}).constructor("return this")();`,
      "threw: TypeError",
    ],
    [
      "gets no global from the async function constructor",
      `return (async function () {}).constructor("return this")();`,
      "threw: TypeError",
    ],
    [
      "gets no global from the generator constructor",
      `return (function* () {}).constructor("return this")();`,
      "threw: TypeError",
    ],
    [
      "gets no global from the async generator constructor",
      `return (async function* () {}).constructor("return this")();`,
      "threw: TypeError",
    ],
    [
      "gets no global from a host function's constructor",
      `return ctx.save.constructor("return this")();`,
      "threw: TypeError",
    ],
    [
      "gets no global from a host object's constructor",
      `return sdk.createScreen().constructor.constructor("return this")();`,
      "threw: TypeError",
    ],
    [
      "finds its own compartment's global through Function, with nothing on it",
      `const own = Function("return globalThis")(); return (own === ${GLOBAL}) + " " + typeof own.process + " " + typeof own.postMessage;`,
      "value: true undefined undefined",
    ],
    [
      "finds no caller",
      "function callee() { return callee.caller; } return callee();",
      "value: undefined",
    ],
    ["has no Math.random", "return Math.random();", "threw: TypeError"],
    ["has no Date.now", "return Date.now();", "threw: TypeError"],
    ["has no current date", "return new Date();", "threw: TypeError"],
    ["reads no stack", `return new Error("x").stack;`, "value: "],
    ["cannot change the sdk", "sdk.version = 2;", "threw: TypeError"],
    ["cannot add to the sdk", "sdk.extra = 1;", "threw: TypeError"],
    ["cannot change the sdk's font", "sdk.GAME_DIGITS.height = 99;", "threw: TypeError"],
    ["cannot change an sdk function", "sdk.drawText.extra = 1;", "threw: TypeError"],
    [
      "cannot change the screen class",
      "Object.getPrototypeOf(sdk.createScreen()).fill = function () {};",
      "threw: TypeError",
    ],
    ["cannot change Object.prototype", "Object.prototype.polluted = 1;", "threw: TypeError"],
    ["cannot change Array.prototype", "Array.prototype.push = function () {};", "threw: TypeError"],
  ];
  for (const [what, attempt, seen] of attempts) {
    it(what, async () => {
      expect(await observe(probePackage(attempt))).toBe(seen);
    });
  }

  it("still has the language, a screen and its context", async () => {
    const attempt = `const screen = sdk.createScreen();
      return [typeof screen.pixels, JSON.stringify([1, 2].map((n) => n * 2)), new Date(0).getTime(), Object.keys(ctx).join("+")].join(" ");`;
    expect(await observe(probePackage(attempt))).toBe(
      "value: object [2,4] 0 start+fonts+random+sound+vibrate+save+over",
    );
  });

  it("is refused at load for a dynamic import", async () => {
    expect(await observe(scriptPackage(`return import("x");`))).toMatch(
      /^failure: game: .*SES_IMPORT_REJECTED/,
    );
  });

  it("is refused at load for an HTML comment", async () => {
    expect(await observe(scriptPackage(`/* <!-- */ return 1;`))).toMatch(
      /^failure: game: .*SES_HTML_COMMENT_REJECTED/,
    );
  });

  it("fails the session when the factory throws", async () => {
    expect(await observe(scriptPackage(`throw new Error("no game today");`))).toBe(
      "failure: game: no game today",
    );
  });

  it("fails the session when the game throws while playing", async () => {
    const pkg = gamePackage(`{ update() { return fetch("https://example.com/"); }, draw() {} }`);
    expect(await observe(pkg)).toMatch(/^failure: game: .*fetch/);
  });

  it("is refused unless the script's value is a function", async () => {
    const pkg = { format: "nokia-game 1", manifest: HOSTILE_MANIFEST, js: `({ manifest: 1 })` };
    expect(await observe(pkg)).toBe("failure: game: The script's value is not a function");
  });

  it("is refused when its manifest is not the package's", async () => {
    const other = `return { manifest: { ...manifest, name: "Other" }, create() {} };`;
    expect(await observe(scriptPackage(other))).toBe(
      "failure: game: The game's manifest is not the package's",
    );
  });

  it("is refused when it returns no game definition", async () => {
    expect(await observe(scriptPackage("return 1;"))).toBe(
      "failure: game: The factory did not return a game definition",
    );
    expect(await observe(scriptPackage("return { manifest };"))).toBe(
      "failure: game: The game definition has no create",
    );
  });
});
