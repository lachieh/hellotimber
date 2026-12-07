// The games the homepage phone lists after Snake II (plan 28). Every one is a `nokia-game 1`
// package fetched from a URL and run in the game sandbox, first-party or not: the site knows a
// game only by its package, so a game hosted anywhere (with CORS) is one more URL here. 2048 is
// our own, served from this site as a built file of @hellotimber/nokia-games.
import type { GameSandbox } from "@hellotimber/nokia-games-sandbox";
import { validateStockGame, type StockPhoneConfig } from "@hellotimber/nokia-os";
import url2048 from "@hellotimber/nokia-games/examples/2048.nokia-game.json?url";

type GameModule = NonNullable<StockPhoneConfig["games"]>[number];

/** The packages the homepage phone installs, in menu order. */
export const SITE_GAME_URLS: readonly string[] = [url2048];

/** How long the phone waits for its games before it starts without the ones still loading. */
export const SITE_GAMES_WAIT_MS = 4000;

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
 * The games at `urls` the phone can show, in order. A package that does not fetch, install or
 * pass the phone's checks is left out, as is a second game with an id already taken, and so is
 * any game not ready within `waitMs`: the phone never waits longer for a game, nor fails for one.
 */
export async function loadSiteGames(
  urls: readonly string[] = SITE_GAME_URLS,
  { source = browserSource(), waitMs = SITE_GAMES_WAIT_MS } = {},
): Promise<GameModule[]> {
  const loads = urls.map(async (url) => {
    try {
      const module = await source.install(await source.fetchText(url));
      const problems = validateStockGame(module.manifest);
      if (problems.length > 0) throw new Error(problems.join(" "));
      return module;
    } catch (error) {
      console.warn(
        `Game ${url} left out: ${error instanceof Error ? error.message : String(error)}`,
      );
      return undefined;
    }
  });
  let timer: number | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = window.setTimeout(resolve, waitMs);
  });
  const loaded = await Promise.all(loads.map((load) => Promise.race([load, late])));
  window.clearTimeout(timer);
  const ids = new Set<string>();
  return loaded.filter((module): module is GameModule => {
    if (module === undefined || ids.has(module.manifest.id)) return false;
    ids.add(module.manifest.id);
    return true;
  });
}
