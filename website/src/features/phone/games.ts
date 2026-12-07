// The games the homepage phone lists after Snake II (plan 28). Every one is a `nokia-game 1`
// package fetched from a URL and run in the game sandbox, first-party or not: the site knows a
// game only by its package, so a game hosted anywhere (with CORS) is one more URL here. 2048 is
// our own, served from this site as a built file of @hellotimber/nokia-games. Doom (plan 34) is a
// package built in this checkout, served as a file when it has been built (`localGamePackages`).
import type { GameSandbox } from "@hellotimber/nokia-games-sandbox";
import type { StockPhone } from "@hellotimber/nokia-os";
import url2048 from "@hellotimber/nokia-games/examples/2048.nokia-game.json?url";
import localGameUrls from "virtual:local-game-packages";

type GameModule = Parameters<StockPhone["addGames"]>[0][number];

/** The packages the homepage phone installs, in menu order. */
export const SITE_GAME_URLS: readonly string[] = [url2048, ...localGameUrls];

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
 * Installs the games at `urls`, all at once, and hands each to `add` (the running phone's
 * `addGames`) in list order as soon as it and the games before it have loaded or failed: a big
 * package never holds up the phone, only the games listed after it. A package that does not
 * fetch or install, or that `add` refuses (a game the phone cannot show, an id already listed),
 * is left out with a console warning. Resolves when every game is added or left out.
 */
export async function loadSiteGames(
  add: (game: GameModule) => void,
  urls: readonly string[] = SITE_GAME_URLS,
  source: GameSource = browserSource(),
): Promise<void> {
  // Settled at once, so a later package failing while an earlier one loads is not unhandled.
  const loads = urls.map((url) =>
    source
      .fetchText(url)
      .then((text) => source.install(text))
      .then(
        (game) => ({ game }),
        (error: unknown) => ({ error }),
      ),
  );
  for (const [i, load] of loads.entries()) {
    const loaded = await load;
    try {
      if ("error" in loaded) throw loaded.error;
      add(loaded.game);
    } catch (error) {
      console.warn(
        `Game ${urls[i]} left out: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
