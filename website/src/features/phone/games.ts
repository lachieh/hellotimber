// The games the homepage phone lists after Snake II (plan 28). Every one is a `nokia-game 1`
// package fetched from a URL and run in the game sandbox, first-party or not: the site knows a
// game only by its package, so a game hosted anywhere (with CORS) is one more URL here. The Games
// section's packaged entries (2048, a built file of @hellotimber/nokia-games) come first. Doom
// (plan 34) is a package built in this checkout, served as a file when it has been built
// (`localGamePackages`).
import type { GameSandbox } from "@hellotimber/nokia-games-sandbox";
import type { StockPhone } from "@hellotimber/nokia-os";
import localGameUrls from "virtual:local-game-packages";
import { GAMES } from "../../content/games";
import type { PackagedGameSection } from "../../content/section";

type GameModule = Parameters<StockPhone["addGames"]>[0][number];

/**
 * A package the phone installs. A Games section entry also names the game its package must hold,
 * so its page and the phone's menu agree; a local package has no page.
 */
export type SitePackage = Pick<PackagedGameSection, "packageUrl"> &
  Partial<Pick<PackagedGameSection, "id" | "label">>;

const [, ...packagedGames] = GAMES.entries;

/** The packages the homepage phone installs, in menu order. */
export const SITE_PACKAGES: readonly SitePackage[] = [
  ...packagedGames,
  ...localGameUrls.map((packageUrl) => ({ packageUrl })),
];

/** What installing a package takes: fetching it, and the sandbox that runs it. */
export interface GameSource {
  fetchText(url: string): Promise<string>;
  install(text: string): Promise<GameModule>;
}

function browserSource(): GameSource {
  // The sandbox carries the SES shim and the worker's script: its own chunk, fetched beside the
  // packages.
  let sandbox: Promise<GameSandbox> | undefined;
  return {
    async fetchText(url) {
      // The package is data: no cookies go to its host, and its code never runs in this page.
      const response = await fetch(url, { credentials: "omit" });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return response.text();
    },
    async install(text) {
      sandbox ??= import("@hellotimber/nokia-games-sandbox").then((m) => m.createGameSandbox());
      return (await sandbox).install(text);
    },
  };
}

/**
 * Installs the games in `packages`, all at once, and hands each to `add` (the running phone's
 * `addGames`) in list order as soon as it and the games before it have loaded or failed: a big
 * package never holds up the phone, only the games listed after it. A package that does not
 * fetch or install, that holds a different game than its section entry names, or that `add` refuses (a game the phone cannot show, an id already listed),
 * is left out with a console warning. Resolves when every game is added or left out.
 */
export async function loadSiteGames(
  add: (game: GameModule) => void,
  packages: readonly SitePackage[] = SITE_PACKAGES,
  source: GameSource = browserSource(),
): Promise<void> {
  // Settled at once, so a later package failing while an earlier one loads is not unhandled.
  const loads = packages.map(({ packageUrl }) =>
    source
      .fetchText(packageUrl)
      .then((text) => source.install(text))
      .then(
        (game) => ({ game }),
        (error: unknown) => ({ error }),
      ),
  );
  for (const [i, load] of loads.entries()) {
    const { id, label, packageUrl } = packages[i]!;
    const loaded = await load;
    try {
      if ("error" in loaded) throw loaded.error;
      const { manifest } = loaded.game;
      if (
        (id !== undefined && manifest.id !== id) ||
        (label !== undefined && manifest.name !== label)
      ) {
        throw new Error(`Expected game "${id}" with label "${label}".`);
      }
      add(loaded.game);
    } catch (error) {
      console.warn(
        `Game ${packageUrl} left out: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
