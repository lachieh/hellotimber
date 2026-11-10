// The Wasm ABI v1 (plan 28 "Wasm ABI v1", D7 L1): a Wasm module as a game definition. The module
// reaches the host only through the `nokia.*` imports listed here, and its memory is the host's.

import type {
  GameContext,
  GameDefinition,
  GameInstance,
  GameKey,
  GameManifest,
  GameWake,
} from "./contract";
import { PACKED_FRAME_BYTES } from "./limits";
import { validateManifest } from "./manifest";
import { unpackFrame } from "./screen";

const NAMESPACE = "nokia";
/** D19: the host's memory, in 64 KiB pages. A Wasm game cannot allocate past 1 MiB. */
const MEMORY_PAGES = { initial: 1, maximum: 16 } as const;
const FUNCTION_IMPORTS: readonly string[] = [
  "random",
  "level",
  "mode",
  "choice",
  "top_score",
  "load",
  "save",
  "sound",
  "notes",
  "vibrate",
  "over",
];
const EXPORTS = ["update", "key_down", "key_up", "draw"] as const;
const KEY_CODES: Readonly<Record<GameKey, number>> = {
  "0": 0,
  "1": 1,
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "*": 10,
  "#": 11,
  up: 12,
  down: 13,
};
/** What the timed exports return besides a delay. */
const SLEEP = -1;
const KEEP = -2;
const MEMORY_SECTION = 5;

function refuse(reason: string): never {
  throw new Error(`Invalid game module: ${reason}`);
}

/** Whether the binary has a memory section: a memory the host's cap would not cover. */
function definesMemory(bytes: Uint8Array): boolean {
  let at = 8; // past the magic and the version
  while (at < bytes.length) {
    const id = bytes[at++]!;
    let size = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at++]!;
      size += (byte & 0x7f) * 2 ** shift;
      if (byte < 0x80) break;
    }
    if (id === MEMORY_SECTION) return true;
    at += size;
  }
  return false;
}

function compile(bytes: Uint8Array): WebAssembly.Module {
  let module: WebAssembly.Module;
  try {
    module = new WebAssembly.Module(bytes as Uint8Array<ArrayBuffer>);
  } catch (error) {
    refuse(error instanceof Error ? error.message : String(error));
  }
  let importsMemory = false;
  for (const entry of WebAssembly.Module.imports(module)) {
    const name = `${entry.module}.${entry.name}`;
    const kind =
      entry.module !== NAMESPACE
        ? undefined
        : entry.name === "memory"
          ? "memory"
          : FUNCTION_IMPORTS.includes(entry.name)
            ? "function"
            : undefined;
    if (kind === undefined) refuse(`unknown import ${name}`);
    if (entry.kind !== kind) refuse(`import ${name} is a ${entry.kind}, not a ${kind}`);
    importsMemory ||= kind === "memory";
  }
  if (!importsMemory) refuse(`it does not import ${NAMESPACE}.memory`);
  if (definesMemory(bytes)) {
    refuse(`it defines a memory of its own; ${NAMESPACE}.memory is the only one a game has`);
  }
  const exported = WebAssembly.Module.exports(module);
  for (const name of EXPORTS) {
    if (!exported.some((entry) => entry.name === name && entry.kind === "function")) {
      refuse(`it does not export the function ${name}`);
    }
  }
  return module;
}

function instantiate(
  module: WebAssembly.Module,
  manifest: GameManifest,
  ctx: GameContext,
): GameInstance {
  const memory = new WebAssembly.Memory(MEMORY_PAGES);
  const plays = manifest.menu.filter((item) => item.kind === "play");
  const choices = manifest.menu.filter((item) => item.kind === "choice");

  /** `length` bytes of memory at `pointer` (both u32). A range outside memory fails the session. */
  const bytesAt = (name: string, pointer: number, length: number): Uint8Array => {
    const start = pointer >>> 0;
    const size = memory.buffer.byteLength;
    if (start + length > size) {
      throw new RangeError(
        `${name}: ${length} bytes at ${start} are outside the ${size} bytes of memory`,
      );
    }
    // Growing memory replaces its buffer, so a view is made for each use.
    return new Uint8Array(memory.buffer, start, length);
  };

  const imports = {
    memory,
    random: () => ctx.random(),
    level: () => ctx.start.level,
    mode: () => plays.findIndex((item) => (item.mode ?? "") === ctx.start.mode),
    choice(index: number) {
      const item = choices[index];
      return item === undefined ? -1 : (ctx.start.choices[item.slug] ?? item.initial);
    },
    top_score: () => ctx.start.topScore,
    load(pointer: number, max: number) {
      const saved = ctx.start.storage;
      const copied = Math.min(saved.length, max >>> 0);
      bytesAt("load", pointer, copied).set(saved.subarray(0, copied));
      return saved.length;
    },
    save: (pointer: number, length: number) =>
      ctx.save(bytesAt("save", pointer, length >>> 0).slice()) ? 1 : 0,
    // A number that is not a sound goes to ctx.sound as it is, which fails the session.
    sound: (id: number) => ctx.sound(id === 0 ? "eat" : id === 1 ? "crash" : (id as never)),
    notes(pointer: number, count: number) {
      const pairs = count >>> 0;
      const source = bytesAt("notes", pointer, pairs * 8);
      const view = new DataView(source.buffer, source.byteOffset, source.byteLength);
      ctx.sound({
        notes: Array.from({ length: pairs }, (_, i) => ({
          hz: view.getUint32(i * 8, true),
          ms: view.getUint32(i * 8 + 4, true),
        })),
      });
    },
    vibrate: (ms: number) => ctx.vibrate(ms),
    over: (score: number) => (score === -1 ? ctx.over() : ctx.over(score)),
  };

  const instance = new WebAssembly.Instance(module, { [NAMESPACE]: imports });
  const exports = instance.exports as Record<
    (typeof EXPORTS)[number],
    (...args: number[]) => unknown
  >;

  function i32(name: string, value: unknown): number {
    if (typeof value !== "number") throw new TypeError(`${name} returned no i32`);
    return value;
  }

  return {
    // A negative value that is not a sentinel goes back as it is: a malformed wake.
    update(nowMs): GameWake {
      const value = i32("update", exports.update(nowMs));
      return value === SLEEP ? null : value;
    },
    keyDown(key, nowMs) {
      const value = i32("key_down", exports.key_down(KEY_CODES[key], nowMs));
      return value === SLEEP ? null : value === KEEP ? undefined : value;
    },
    keyUp(key, nowMs) {
      const value = i32("key_up", exports.key_up(KEY_CODES[key], nowMs));
      return value === SLEEP ? null : value === KEEP ? undefined : value;
    },
    draw(screen) {
      const pointer = i32("draw", exports.draw());
      if (pointer === -1) return;
      screen.pixels.set(unpackFrame(bytesAt("draw", pointer, PACKED_FRAME_BYTES)));
    },
  };
}

/**
 * A Wasm module (ABI v1) as a game definition. Throws `Invalid game module: …` unless the bytes
 * compile, every import is one of the ABI's `nokia.*` (the host memory among them), the module
 * has no memory of its own, and it exports `update`, `key_down`, `key_up` and `draw`. Each
 * session is a new instance with a new memory of 1 page that can grow to 16. A trap, a pointer
 * outside memory or a value the ABI does not define fails the session. Compiles synchronously:
 * browsers run Wasm games only in the sandbox worker.
 */
export function wasmGame(manifest: GameManifest, bytes: Uint8Array): GameDefinition {
  const checked = validateManifest(manifest);
  const module = compile(bytes);
  return Object.freeze({
    manifest: checked,
    create: (ctx: GameContext) => instantiate(module, checked, ctx),
  });
}
