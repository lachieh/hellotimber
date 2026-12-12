// Plan 32 Phase 0: packages reach each other only through package specifiers
// (`@heywood.dev/nokia-kit/...`), never a relative path into a sibling's files. Scans every
// workspace member (`packages/*` and `website`); the kit's own layers are fenced in
// packages/nokia-kit/tests/layers.test.ts.
//
// Plan 28 D1 and plan 34 D1: the phone knows no game. nokia-os's `src/` and `tests/` import
// neither the first-party games nor the sandbox (its demo may, through devDependencies), and
// nothing outside nokia-doom imports or depends on that GPL package: a host gets Doom as package
// data at run time.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

const REPO = path.resolve(import.meta.dirname, "../../..");
const SKIP = new Set(["node_modules", "goldens", "dist", ".output", ".vercel", ".tanstack"]);
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|vi\.mock\(\s*)["'](\.{1,2}\/[^"']*)["']/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mts)$/.test(entry.name)) out.push(p);
  }
  return out;
}

const members = [
  ...fs
    .readdirSync(path.join(REPO, "packages"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(REPO, "packages", entry.name)),
  path.join(REPO, "website"),
].filter((dir) => fs.existsSync(path.join(dir, "package.json")));

/** Every `<file> -> <specifier>` whose relative specifier leaves the file's package. */
function escapes(): string[] {
  const out: string[] = [];
  for (const member of members) {
    for (const file of walk(member)) {
      for (const match of fs.readFileSync(file, "utf8").matchAll(SPEC)) {
        const target = path.resolve(path.dirname(file), match[1]!);
        if (path.relative(member, target).startsWith("..")) {
          out.push(`${path.relative(REPO, file)} -> ${match[1]}`);
        }
      }
    }
  }
  return out.sort();
}

/** A static or dynamic import, a re-export or a mock of a package specifier: its specifier. */
const PACKAGE_SPEC =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|vi\.mock\(\s*)["'](@heywood\.dev\/[^"'/]+)(?:\/[^"']*)?["']/g;

/** Every `<file> -> <package>` under `dirs` that imports one of `packages`. */
function importsOf(dirs: readonly string[], packages?: readonly string[]): string[] {
  const out: string[] = [];
  for (const dir of dirs.filter((each) => fs.existsSync(each))) {
    for (const file of walk(dir)) {
      for (const match of fs.readFileSync(file, "utf8").matchAll(PACKAGE_SPEC)) {
        if (packages === undefined || packages.includes(match[1]!)) {
          out.push(`${path.relative(REPO, file)} -> ${match[1]}`);
        }
      }
    }
  }
  return out.sort();
}

type Manifest = Readonly<Record<string, Readonly<Record<string, string>> | undefined>>;
const manifest = (member: string): Manifest =>
  JSON.parse(fs.readFileSync(path.join(member, "package.json"), "utf8")) as Manifest;
const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "peerDependencies"] as const;

const NOKIA_OS = path.join(REPO, "packages/nokia-os");
const NOKIA_DOOM = path.join(REPO, "packages/nokia-doom");
/** What only nokia-os's demo composes (AGENTS.md, rule 5). */
const DEMO_ONLY = ["@heywood.dev/nokia-games", "@heywood.dev/nokia-games-sandbox"];

describe("package boundaries", () => {
  it("keeps shared UI and SEO independent of workspace packages", () => {
    for (const name of ["ui", "seo"]) {
      const directory = path.join(REPO, "packages", name);
      const dependencies = manifest(directory);
      expect(importsOf([path.join(directory, "src")])).toEqual([]);
      expect(
        DEPENDENCY_FIELDS.flatMap((field) => Object.keys(dependencies[field] ?? {})).filter(
          (dependency) => dependency.startsWith("@heywood.dev/"),
        ),
      ).toEqual([]);
    }
    const ui = manifest(path.join(REPO, "packages/ui"));
    expect(Object.keys(ui.peerDependencies ?? {})).toEqual(
      expect.arrayContaining(["react", "@stylexjs/stylex"]),
    );
    expect(
      DEPENDENCY_FIELDS.flatMap((field) => Object.keys(ui[field] ?? {})).filter((dependency) =>
        dependency.startsWith("@tanstack/"),
      ),
    ).toEqual([]);
  });

  it("keeps the games and the sandbox out of nokia-os's src and tests", () => {
    const dirs = [path.join(NOKIA_OS, "src"), path.join(NOKIA_OS, "tests")];
    expect(importsOf(dirs, [...DEMO_ONLY, "@heywood.dev/nokia-doom"])).toEqual([]);
    // The scan sees an import of the SDK, which nokia-os does depend on: it is not blind.
    expect(importsOf(dirs, ["@heywood.dev/nokia-games-sdk"])).not.toEqual([]);
    const { dependencies = {}, peerDependencies = {} } = manifest(NOKIA_OS);
    for (const name of DEMO_ONLY) {
      expect(dependencies[name], `${name} in dependencies`).toBeUndefined();
      expect(peerDependencies[name], `${name} in peerDependencies`).toBeUndefined();
    }
  });

  it("keeps nokia-doom to itself: no package imports it or depends on it", () => {
    const others = members.filter((member) => member !== NOKIA_DOOM);
    expect(importsOf(others, ["@heywood.dev/nokia-doom"])).toEqual([]);
    const dependents = others.filter((member) =>
      DEPENDENCY_FIELDS.some((field) => manifest(member)[field]?.["@heywood.dev/nokia-doom"]),
    );
    expect(dependents.map((member) => path.relative(REPO, member))).toEqual([]);
  });

  it("finds the workspace packages", () => {
    expect(members.map((dir) => path.relative(REPO, dir))).toEqual(
      expect.arrayContaining(["packages/nokia-kit", "packages/phone-services", "website"]),
    );
  });

  it("imports no sibling package by relative path", () => {
    expect(escapes()).toEqual([]);
  });
});
