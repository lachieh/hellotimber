// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { loadSiteGames, SITE_GAME_URLS, type GameSource } from "./games";

type GameModule = Awaited<ReturnType<GameSource["install"]>>;

const require = createRequire(import.meta.url);
/** 2048's built package, as the site serves it. */
const PACKAGE_2048 = readFileSync(
  require.resolve("@hellotimber/nokia-games/examples/2048.nokia-game.json"),
  "utf8",
);

/** A source whose packages are `texts` by URL, installed as their manifests alone. */
function source(texts: Record<string, string | Promise<never>>): GameSource {
  return {
    async fetchText(url) {
      const text = texts[url];
      if (text === undefined) throw new Error("404 Not Found");
      return text;
    },
    async install(text) {
      const { manifest } = JSON.parse(text) as { manifest: GameModule["manifest"] };
      return { manifest, start: () => ({}) as never };
    },
  };
}

function withId(id: string): string {
  const pkg = JSON.parse(PACKAGE_2048) as { manifest: { id: string } };
  return JSON.stringify({ ...pkg, manifest: { ...pkg.manifest, id } });
}

afterEach(() => vi.restoreAllMocks());

it("installs 2048 from the package the site serves", async () => {
  expect(SITE_GAME_URLS).toHaveLength(1);
  const games = await loadSiteGames(["/2048"], { source: source({ "/2048": PACKAGE_2048 }) });
  expect(games.map((game) => [game.manifest.id, game.manifest.name])).toEqual([["2048", "2048"]]);
});

it("leaves out a game that does not fetch or that the phone cannot show, and a taken id", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const unshowable = JSON.parse(withId("wide")) as { manifest: { name: string } };
  unshowable.manifest.name = "A name far too wide for one row of the LCD";
  const games = await loadSiteGames(["/missing", "/wide", "/a", "/b"], {
    source: source({
      "/wide": JSON.stringify(unshowable),
      "/a": withId("twin"),
      "/b": withId("twin"),
    }),
  });
  expect(games.map((game) => game.manifest.id)).toEqual(["twin"]);
  expect(warn).toHaveBeenCalledTimes(2);
});

it("does not wait for a game longer than it is given", async () => {
  vi.useFakeTimers();
  const loading = loadSiteGames(["/slow", "/2048"], {
    source: source({ "/slow": new Promise<never>(() => {}), "/2048": PACKAGE_2048 }),
    waitMs: 100,
  });
  await vi.advanceTimersByTimeAsync(100);
  expect((await loading).map((game) => game.manifest.id)).toEqual(["2048"]);
  vi.useRealTimers();
});
