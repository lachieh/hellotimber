import { existsSync, readFileSync } from "node:fs";
import type { Plugin } from "vite-plus";

const ID = "virtual:local-game-packages";

/**
 * `virtual:local-game-packages`: the URLs of the game packages among `files` that exist, each
 * served as a hashed asset (`?url`). These are packages built in this checkout that no package
 * exports, because they are never committed: Doom's holds the shareware WAD (plan 34 D5). The
 * site lists one only when it has been built; a missing file is left out with a warning, so the
 * site builds without it. Only a file that exists is watched: Vite treats a watched file as an
 * import of this module, and one that does not exist fails it. A game built while the dev server
 * runs shows up after a restart.
 */
export function localGamePackages(files: readonly { file: string; build: string }[]): Plugin {
  return {
    name: "heywood.dev:local-game-packages",
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null;
      const present = files.filter(({ file, build }) => {
        if (existsSync(file)) {
          this.addWatchFile(file);
          return true;
        }
        this.warn(`${file} is not built, so the site leaves that game out (${build}).`);
        return false;
      });
      const keyboards = Object.fromEntries(
        present.flatMap(({ file }) => {
          const { manifest } = JSON.parse(readFileSync(file, "utf8"));
          return manifest.keyboard === undefined ? [] : [[manifest.id, manifest.keyboard]];
        }),
      );
      return [
        ...present.map(({ file }, i) => `import url${i} from ${JSON.stringify(`${file}?url`)};`),
        `export const keyboards = ${JSON.stringify(keyboards)};`,
        `export default [${present.map((_, i) => `url${i}`).join(", ")}];`,
      ].join("\n");
    },
  };
}
