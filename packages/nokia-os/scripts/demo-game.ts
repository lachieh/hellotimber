// Copies `nokia-game 1` packages into `demo/public/games/`, which the demo's dev server serves
// as `/games/<file>`: the Games panel installs them by that URL. The directory is gitignored (a
// package is a built file, and may hold data that is not ours to commit). nokia-os knows no
// game: the files are whatever paths it is given.
//
//   vp run @hellotimber/nokia-os#demo-game packages/nokia-doom/dist/doom.nokia-game.json
//
// A path is taken from the repository root, or from the directory the script runs in.
import fs from "node:fs";
import path from "node:path";

const PACKAGE = path.resolve(import.meta.dirname, "..");
const REPO = path.resolve(PACKAGE, "../..");
const TARGET = path.join(PACKAGE, "demo/public/games");

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Usage: vp run @hellotimber/nokia-os#demo-game <package.nokia-game.json>…");
  process.exit(1);
}

fs.mkdirSync(TARGET, { recursive: true });
for (const file of files) {
  const source = [path.resolve(REPO, file), path.resolve(file)].find((each) => fs.existsSync(each));
  if (source === undefined) {
    console.error(`${file}: no such file (build the package first)`);
    process.exit(1);
  }
  const text = fs.readFileSync(source, "utf8");
  // The panel checks the package when it installs it; this only refuses another kind of file.
  const data = JSON.parse(text) as {
    format?: unknown;
    manifest?: { id?: unknown; name?: unknown };
  };
  if (data.format !== "nokia-game 1" || typeof data.manifest?.id !== "string") {
    console.error(`${file}: not a nokia-game 1 package`);
    process.exit(1);
  }
  const name = path.basename(source);
  fs.writeFileSync(path.join(TARGET, name), text);
  console.log(
    `${String(data.manifest.name)} (${data.manifest.id}), ${text.length} bytes: install it from /games/${name}`,
  );
}
