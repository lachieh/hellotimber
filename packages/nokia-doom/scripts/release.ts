// The built package as a GitHub release, so a host builds without zig (plan 34 Task 7). The
// package is one wasm32 module whose bytes follow only from the files below and the pins in
// build.ts, so it is built once per change to them: CI publishes it under a tag named by their
// hash, and a host's build downloads the package of the checkout it builds.
//
//   node scripts/release.ts tag     # the release tag of this checkout's inputs (CI)
//   mise exec -- vp run @hellotimber/nokia-doom#fetch
//
// `fetch` leaves a package already in `dist/` alone (a local build wins). A release that is
// missing or fails its checks is left out with a warning and an exit code of 0: the host then
// builds without Doom, as it does with no package.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOOM_MANIFEST, DOOM_PACKAGE_URL } from "../src/index.ts";
import { loadSdk } from "./sdk.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SDK_ROOT = dirname(
  createRequire(import.meta.url).resolve("@hellotimber/nokia-games-sdk/package.json"),
);

/** Where the releases are; `NOKIA_DOOM_RELEASES` points a fork or a test at its own. */
export const RELEASES =
  process.env.NOKIA_DOOM_RELEASES ?? "https://github.com/lachieh/hellotimber/releases/download";

/**
 * What the package's bytes follow from: the build script and its pins, the platform layer, the
 * manifest and splash, and the SDK that checks and encodes the package. The engine and the WAD
 * are pinned by commit and hash in build.ts. Too much here costs a rebuild; too little would
 * serve a stale package, so a directory counts whole.
 */
const INPUTS: readonly (readonly [root: string, path: string])[] = [
  [ROOT, "package.json"],
  [ROOT, "scripts/build.ts"],
  [ROOT, "scripts/sdk.ts"],
  [ROOT, "platform"],
  [ROOT, "src"],
  [SDK_ROOT, "package.json"],
  [SDK_ROOT, "src"],
];

function files(root: string, path: string): string[] {
  const full = join(root, path);
  if (!existsSync(full)) return [];
  if (!statSync(full).isDirectory()) return [full];
  return readdirSync(full, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/** The hash of the inputs, as the 16 hex digits of a tag. */
export function inputKey(): string {
  const hash = createHash("sha256");
  for (const [root, path] of INPUTS) {
    for (const file of files(root, path).sort()) {
      const bytes = readFileSync(file);
      hash.update(`${relative(root, file)}\0${bytes.length}\0`).update(bytes);
    }
  }
  return hash.digest("hex").slice(0, 16);
}

/** The release tag of this checkout's package. */
export function releaseTag(): string {
  return `nokia-doom-${inputKey()}`;
}

/** Why `text` is not the package of this checkout, or undefined when it is. */
export async function packageProblem(text: string): Promise<string | undefined> {
  const sdk = await loadSdk();
  try {
    const { manifest } = sdk.parseGamePackage(text);
    if (JSON.stringify(manifest) !== JSON.stringify(sdk.validateManifest(DOOM_MANIFEST))) {
      return "its manifest is not this checkout's";
    }
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return undefined;
}

async function fetchPackage(): Promise<void> {
  const file = fileURLToPath(DOOM_PACKAGE_URL);
  if (existsSync(file)) {
    console.log(`dist/doom.nokia-game.json is there already; not fetching it`);
    return;
  }
  const url = `${RELEASES}/${releaseTag()}/doom.nokia-game.json`;
  const leaveOut = (why: string): void =>
    console.warn(
      `Doom's package is not fetched (${why}): build it with zig instead ` +
        `(vp run @hellotimber/nokia-doom#build), or a host lists no Doom.`,
    );
  let text: string;
  try {
    const response = await fetch(url);
    if (!response.ok) return leaveOut(`${url}: ${response.status} ${response.statusText}`);
    text = await response.text();
  } catch (error) {
    return leaveOut(`${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const problem = await packageProblem(text);
  if (problem) return leaveOut(`${url}: ${problem}`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`fetched dist/doom.nokia-game.json (${Buffer.byteLength(text)} bytes) from ${url}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = process.argv[2];
  if (command === "tag") console.log(releaseTag());
  else if (command === "fetch") await fetchPackage();
  else throw new Error(`Usage: node scripts/release.ts tag|fetch (got ${command ?? "nothing"})`);
}
