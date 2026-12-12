// Builds Doom as a game package (plan 34 D2-D5): fetches the engine and the shareware WAD into
// `.cache/`, verifies them, compiles the engine with our platform layer to a freestanding Wasm
// module and writes `dist/doom.wasm` and `dist/doom.nokia-game.json`.
//
//   mise exec -- vp run @heywood.dev/nokia-doom#build
//
// With the cache present it needs no network and recompiles only what changed. The same inputs
// give the same bytes.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { GameManifest } from "@heywood.dev/nokia-games-sdk";
import {
  DOOM_MANIFEST,
  DOOM_PACKAGE_URL,
  DOOM_SPLASH_URL,
  DOOM_WASM_URL,
  doomSplash,
} from "../src/index.ts";
import { loadSdk } from "./sdk.ts";

const run = promisify(execFile);

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CACHE = join(ROOT, ".cache");
const OBJECTS = join(CACHE, "obj");
const ENGINE_DIRECTORY = join(CACHE, "doomgeneric");
const PATCHES = join(ROOT, "patches");

/** The compiler, as pinned in `.config/mise.toml`: another version would give other bytes. */
export const ZIG_VERSION = "0.15.2";

/** doomgeneric (plan 34 D2). git checks the commit's content as it fetches it. */
export const ENGINE = {
  repository: "https://github.com/ozkl/doomgeneric",
  commit: "e257a09527062bfb986b6e5e0780839b6cbd5b71",
  /** Where the C sources are, inside the repository. */
  sources: "doomgeneric",
} as const;

/** The shareware IWAD, version 1.9 (plan 34 D3). Version 1.8 has the same length. */
export const WAD = {
  file: "doom1.wad",
  bytes: 4_196_020,
  sha256: "1d7d43be501e67d927e415e0b8f3e29c3bf33075e859721816f652a526cac771",
  /** Tried in order; whatever one of them serves counts only if it has the hash above. */
  sources: [
    "https://github.com/Akbar30Bill/DOOM_wads/raw/master/doom1.wad",
    "https://downloads.sourceforge.net/project/x68000-doom/binary/doom1.wad",
  ],
} as const;

/**
 * The engine's translation units: doomgeneric's Makefile list without its X11 front end and
 * without `i_sound` (the sound interface). Our platform layer takes the place of both.
 */
export const ENGINE_UNITS: readonly string[] =
  `dummy am_map doomdef doomstat dstrings d_event d_items d_iwad d_loop d_main d_mode d_net
  f_finale f_wipe g_game hu_lib hu_stuff info i_cdmus i_endoom i_joystick i_scale
  i_system i_timer memio m_argv m_bbox m_cheat m_config m_controls m_fixed m_menu m_misc m_random
  p_ceilng p_doors p_enemy p_floor p_inter p_lights p_map p_maputl p_mobj p_plats p_pspr p_saveg
  p_setup p_sight p_spec p_switch p_telept p_tick p_user r_bsp r_data r_draw r_main r_plane r_segs
  r_sky r_things sha1 sounds statdump st_lib st_stuff s_sound tables v_video wi_stuff w_checksum
  w_file w_main w_wad z_zone w_file_stdc i_input i_video doomgeneric`.split(/\s+/);

const TARGET = ["-target", "wasm32-freestanding", "-O2", "-mbulk-memory"];
const COMPILE = [
  ...TARGET,
  "-std=gnu23",
  "-ffunction-sections",
  "-fdata-sections",
  // No debug information: zig cc writes DWARF by default, whose DW_AT_comp_dir is the absolute
  // path of this directory, so two checkouts gave two modules (and 1.2 MB each of sections no
  // host reads). The linker still writes the `name` section, so a trap's stack has names.
  "-g0",
  "-isystem",
  "platform/libc/include",
  "-Iplatform",
  `-I.cache/doomgeneric/${ENGINE.sources}`,
  // The engine's 320×200 palette-indexed frame as it is, with no scaling to a true-colour one.
  "-DCMAP256",
  "-DDOOMGENERIC_RESX=320",
  "-DDOOMGENERIC_RESY=200",
];
/** Upstream's warnings are upstream's; ours are errors. */
const ENGINE_FLAGS = [...COMPILE, "-w"];
const PLATFORM_FLAGS = [...COMPILE, "-Wall", "-Wextra", "-Werror"];
const LINK = [
  ...TARGET,
  "-nostdlib",
  "-Wl,--no-entry",
  "-Wl,--gc-sections",
  // The engine keeps large arrays on the stack; wasm-ld's default is 64 KiB.
  "-Wl,-z,stack-size=1048576",
];

interface Unit {
  /** Relative to the package, as the compiler is given it. */
  readonly source: string;
  readonly object: string;
  readonly flags: readonly string[];
  /** Files the unit reads besides its source and the headers. */
  readonly inputs?: readonly string[];
}

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Whether `bytes` are the WAD of D3; if not, what is wrong with them. */
export function wadProblem(bytes: Uint8Array): string | undefined {
  if (bytes.length !== WAD.bytes) return `it has ${bytes.length} bytes, not ${WAD.bytes}`;
  const hash = sha256(bytes);
  return hash === WAD.sha256 ? undefined : `its SHA-256 is ${hash}, not ${WAD.sha256}`;
}

/** The text of a `nokia-game 1` package holding `wasm`. */
export function packageText(
  manifest: GameManifest,
  wasm: Uint8Array,
  encodeBase64: (bytes: Uint8Array) => string,
): string {
  return `${JSON.stringify({ format: "nokia-game 1", manifest, wasm: encodeBase64(wasm) })}\n`;
}

/**
 * The engine's title picture as packed LCD frames in base64: what the module's `debug_title`
 * export draws, so the splash has the look of the game's own frames.
 */
export function splashFrames(
  wasm: Uint8Array,
  encodeBase64: (bytes: Uint8Array) => string,
): string[] {
  const instance = new WebAssembly.Instance(
    new WebAssembly.Module(wasm as Uint8Array<ArrayBuffer>),
    {
      nokia: { level: () => 3, choice: () => 0, notes() {}, over() {} },
    },
  );
  const exports = instance.exports as unknown as {
    memory: WebAssembly.Memory;
    update(now: number): number;
    debug_title(): number;
  };
  exports.update(0);
  const frame = exports.debug_title();
  return [encodeBase64(new Uint8Array(exports.memory.buffer, frame, 504).slice())];
}

/** The text of `src/splash.generated.ts` for `frames`. */
export function splashModule(frames: readonly string[]): string {
  return [
    "// Generated by `vp run @heywood.dev/nokia-doom#build` from the engine's title picture, through",
    "// the module's own LCD conversion. Do not edit: build again, and commit the file if it changed.",
    "// Each frame is 504 bytes in base64: our 84×48 one-bit rendering, with nothing of the WAD's bytes.",
    "export const SPLASH_FRAMES: readonly string[] = [",
    ...frames.map((frame) => `  "${frame}",`),
    "];",
    "",
  ].join("\n");
}

/** Every unit of the module, in link order. */
export function units(platformFiles: readonly string[]): Unit[] {
  const object = (source: string): string =>
    `.cache/obj/${source.replace(/\.c$/, "").replaceAll("/", "_")}.o`;
  const engine = ENGINE_UNITS.map((name) => {
    const source = `.cache/doomgeneric/${ENGINE.sources}/${name}.c`;
    return { source, object: `.cache/obj/engine_${name}.o`, flags: ENGINE_FLAGS };
  });
  const platform = platformFiles.map((source): Unit => {
    if (source === "platform/libc/wad.c") {
      return {
        source,
        object: object(source),
        flags: [...PLATFORM_FLAGS, "--embed-dir=.cache"],
        inputs: [`.cache/${WAD.file}`],
      };
    }
    // The C library's own loops must not become calls to the functions they implement.
    const flags = source.startsWith("platform/libc/")
      ? [...PLATFORM_FLAGS, "-fno-builtin"]
      : PLATFORM_FLAGS;
    return { source, object: object(source), flags };
  });
  return [...engine, ...platform];
}

function filesUnder(directory: string, extension: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(extension))
    .map((file) => relative(ROOT, join(directory, file)).replaceAll("\\", "/"))
    .sort();
}

async function git(...args: string[]): Promise<string> {
  // Named outright: inside this repository, a bare `git -C` would find ours if the cache's own
  // were missing, and the reset below would then be ours.
  const repository = [
    `--git-dir=${join(ENGINE_DIRECTORY, ".git")}`,
    `--work-tree=${ENGINE_DIRECTORY}`,
  ];
  const { stdout } = await run("git", [...repository, ...args], { cwd: ENGINE_DIRECTORY });
  return stdout.trim();
}

/** The engine at the pinned commit with `patches/` applied, whatever state the cache was in. */
async function fetchEngine(): Promise<void> {
  mkdirSync(ENGINE_DIRECTORY, { recursive: true });
  if (!existsSync(join(ENGINE_DIRECTORY, ".git"))) {
    await run("git", ["init", "--quiet", ENGINE_DIRECTORY]);
  }
  const have = await git("rev-parse", "--verify", "--quiet", `${ENGINE.commit}^{commit}`).catch(
    () => "",
  );
  if (have !== ENGINE.commit) {
    console.log(`fetching ${ENGINE.repository} at ${ENGINE.commit}`);
    await git("fetch", "--quiet", "--depth", "1", ENGINE.repository, ENGINE.commit);
  }
  await git("reset", "--quiet", "--hard", ENGINE.commit);
  await git("clean", "--quiet", "-fdx");
  const patches = existsSync(PATCHES)
    ? readdirSync(PATCHES)
        .filter((file) => file.endsWith(".patch"))
        .sort()
    : [];
  for (const patch of patches) {
    await git("apply", "--whitespace=nowarn", join(PATCHES, patch));
    console.log(`applied patches/${patch}`);
  }
}

async function fetchWad(): Promise<void> {
  const file = join(CACHE, WAD.file);
  if (existsSync(file)) {
    const problem = wadProblem(readFileSync(file));
    if (problem === undefined) return;
    console.log(`.cache/${WAD.file} is not the shareware 1.9 WAD (${problem}); fetching it again`);
  }
  const failures: string[] = [];
  for (const source of WAD.sources) {
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const problem = wadProblem(bytes);
      if (problem !== undefined) throw new Error(problem);
      writeFileSync(`${file}.part`, bytes);
      renameSync(`${file}.part`, file);
      console.log(`fetched ${WAD.file} from ${source}`);
      return;
    } catch (error) {
      failures.push(`${source}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(
    `No source gave the shareware 1.9 ${WAD.file}:\n  ${failures.join("\n  ")}\n` +
      `Put the file (SHA-256 ${WAD.sha256}) at ${file} and run the build again.`,
  );
}

async function checkZig(): Promise<void> {
  const version = await run("zig", ["version"]).then(
    (result) => result.stdout.trim(),
    () => undefined,
  );
  if (version !== ZIG_VERSION) {
    throw new Error(
      `The build needs zig ${ZIG_VERSION} and found ${version ?? "none"}. ` +
        "Run it through mise: mise exec -- vp run @heywood.dev/nokia-doom#build",
    );
  }
}

async function zig(args: readonly string[]): Promise<void> {
  // zig keeps its own caches; inside ours, the build writes nothing outside the package.
  const env = {
    ...process.env,
    ZIG_GLOBAL_CACHE_DIR: join(CACHE, "zig"),
    ZIG_LOCAL_CACHE_DIR: join(CACHE, "zig"),
  };
  try {
    await run("zig", ["cc", ...args], { cwd: ROOT, env, maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    const output = (error as { stderr?: string }).stderr ?? String(error);
    throw new Error(`zig cc ${args.join(" ")}\n${output}`, { cause: error });
  }
}

/** Compiles the units whose inputs changed since their object was made. Returns how many. */
async function compile(all: readonly Unit[]): Promise<number> {
  mkdirSync(OBJECTS, { recursive: true });
  // Any header may reach any unit, so one changed header recompiles everything.
  const headers = [
    ...filesUnder(join(ENGINE_DIRECTORY, ENGINE.sources), ".h"),
    ...filesUnder(join(ROOT, "platform"), ".h"),
  ];
  const shared = sha256(
    headers.map((file) => `${file} ${sha256(readFileSync(join(ROOT, file)))}`).join("\n"),
  );
  const stale = all.flatMap((unit) => {
    const inputs = [unit.source, ...(unit.inputs ?? [])].map((file) =>
      sha256(readFileSync(join(ROOT, file))),
    );
    const key = sha256([ZIG_VERSION, shared, unit.flags.join(" "), ...inputs].join("\n"));
    const keyFile = join(ROOT, `${unit.object}.key`);
    const fresh =
      existsSync(join(ROOT, unit.object)) &&
      existsSync(keyFile) &&
      readFileSync(keyFile, "utf8") === key;
    return fresh ? [] : [{ unit, key, keyFile }];
  });
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let job = stale[next++]; job !== undefined; job = stale[next++]) {
      await zig([...job.unit.flags, "-c", job.unit.source, "-o", job.unit.object]);
      writeFileSync(job.keyFile, job.key);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, worker));
  return stale.length;
}

async function build(): Promise<void> {
  const started = performance.now();
  await checkZig();
  mkdirSync(CACHE, { recursive: true });
  await Promise.all([fetchEngine(), fetchWad()]);

  const all = units(filesUnder(join(ROOT, "platform"), ".c"));
  const compiled = await compile(all);
  const linked = ".cache/obj/doom.wasm";
  await zig([...LINK, ...all.map((unit) => unit.object), "-o", linked]);
  const wasm = new Uint8Array(readFileSync(join(ROOT, linked)));

  // The splash follows the module's LCD conversion. It is committed (the manifest is tested
  // without a build), so a build after the conversion changed leaves a file to commit.
  const sdk = await loadSdk();
  const frames = splashFrames(wasm, sdk.encodeBase64);
  const splashFile = fileURLToPath(DOOM_SPLASH_URL);
  const splashText = splashModule(frames);
  const splashChanged = !existsSync(splashFile) || readFileSync(splashFile, "utf8") !== splashText;
  if (splashChanged) writeFileSync(splashFile, splashText);
  const manifest = { ...DOOM_MANIFEST, splash: doomSplash(frames) };

  // The SDK's own checks: the ABI's imports and exports, the manifest, the package.
  sdk.wasmGame(manifest, wasm);
  const text = packageText(sdk.validateManifest(manifest), wasm, sdk.encodeBase64);
  sdk.parseGamePackage(text);

  const wasmFile = fileURLToPath(DOOM_WASM_URL);
  const packageFile = fileURLToPath(DOOM_PACKAGE_URL);
  mkdirSync(resolve(wasmFile, ".."), { recursive: true });
  writeFileSync(wasmFile, wasm);
  writeFileSync(packageFile, text);

  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`compiled ${compiled} of ${all.length} units in ${seconds} s`);
  console.log(`dist/${basename(wasmFile)}: ${wasm.length} bytes, SHA-256 ${sha256(wasm)}`);
  console.log(`dist/${basename(packageFile)}: ${Buffer.byteLength(text)} bytes`);
  if (splashChanged) console.log("src/splash.generated.ts changed: commit it");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await build();
}
