// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createStockPhone } from "@hellotimber/nokia-os";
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
function source(texts: Record<string, string | Promise<string>>): GameSource {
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

/** The real phone's Games level after `games` were added to it. */
function gamesMenu(add: (phone: ReturnType<typeof createStockPhone>) => Promise<void>) {
  const phone = createStockPhone({ carrier: "LACHLAN", boot: "skip" });
  phone.tick(0);
  phone.pressKey("power", 1000);
  return add(phone).then(() => {
    phone.navigate("menu/games");
    const screen = phone.screen;
    if (screen.kind !== "list") throw new Error(`Expected Games, got ${screen.kind}.`);
    return screen.items;
  });
}

afterEach(() => vi.restoreAllMocks());

it("lists 2048 first, and Doom after it only where its package was built", () => {
  expect(SITE_GAME_URLS[0]).toMatch(/2048\.nokia-game.*\.json$/);
  expect(SITE_GAME_URLS.slice(1).every((url) => /doom\.nokia-game.*\.json$/.test(url))).toBe(true);
});

it("adds 2048 from the package the site serves to the running phone", async () => {
  const items = await gamesMenu((phone) =>
    loadSiteGames((game) => phone.addGames([game]), ["/2048"], source({ "/2048": PACKAGE_2048 })),
  );
  expect(items.slice(4)).toEqual(["2048", "Settings"]);
});

it("leaves out a game that does not fetch or that the phone refuses, and a taken id", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const unshowable = JSON.parse(withId("wide")) as { manifest: { name: string } };
  unshowable.manifest.name = "A name far too wide for one row of the LCD";
  const items = await gamesMenu((phone) =>
    loadSiteGames(
      (game) => phone.addGames([game]),
      ["/missing", "/wide", "/a", "/b"],
      source({ "/wide": JSON.stringify(unshowable), "/a": withId("twin"), "/b": withId("twin") }),
    ),
  );
  expect(items.slice(4)).toEqual(["2048", "Settings"]);
  expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
    "Game /missing left out: 404 Not Found",
    expect.stringMatching(/^Game \/wide left out: Game "wide": name /),
    'Game /b left out: Game "twin": its id is given twice.',
  ]);
});

it("adds each game in list order as soon as the games before it are settled", async () => {
  let arrive!: (text: string) => void;
  const big = new Promise<string>((resolve) => (arrive = resolve));
  const added: string[] = [];
  const loading = loadSiteGames(
    (game) => added.push(game.manifest.id),
    ["/small", "/big", "/after"],
    source({ "/small": withId("small"), "/big": big, "/after": withId("after") }),
  );
  await vi.waitFor(() => expect(added).toEqual(["small"]));
  arrive(withId("big"));
  await loading;
  expect(added).toEqual(["small", "big", "after"]);
});
