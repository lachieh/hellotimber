// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createStockPhone } from "@hellotimber/nokia-os";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { GAME_2048 } from "../../content/2048";
import { loadSiteGames, SITE_PACKAGES, type GameSource } from "./games";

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

/** Packages at `urls` that name no game, as a locally built package does. */
const at = (...urls: string[]) => urls.map((packageUrl) => ({ packageUrl }));

it("lists the Games section's 2048 first, and Doom after it only where its package was built", () => {
  const [first, ...local] = SITE_PACKAGES;
  expect(first).toMatchObject({ id: "2048", label: "2048" });
  expect(first?.packageUrl).toMatch(/2048\.nokia-game.*\.json$/);
  expect(
    local.every(
      ({ id, packageUrl }) => id === undefined && /doom\.nokia-game.*\.json$/.test(packageUrl),
    ),
  ).toBe(true);
});

it("adds 2048 from the package the site serves to the running phone", async () => {
  const items = await gamesMenu((phone) =>
    loadSiteGames((game) => phone.addGames([game]), at("/2048"), source({ "/2048": PACKAGE_2048 })),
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
      at("/missing", "/wide", "/a", "/b"),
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
    at("/small", "/big", "/after"),
    source({ "/small": withId("small"), "/big": big, "/after": withId("after") }),
  );
  await vi.waitFor(() => expect(added).toEqual(["small"]));
  arrive(withId("big"));
  await loading;
  expect(added).toEqual(["small", "big", "after"]);
});

it("leaves out a section entry's package that holds a different game", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const entry = (packageUrl: string) => ({ ...GAME_2048, packageUrl });
  const wrongName = JSON.parse(PACKAGE_2048) as { manifest: { name: string } };
  wrongName.manifest.name = "Other";
  const items = await gamesMenu((phone) =>
    loadSiteGames(
      (game) => phone.addGames([game]),
      [entry("/wrong-id"), entry("/wrong-name"), entry("/2048")],
      source({
        "/wrong-id": withId("other"),
        "/wrong-name": JSON.stringify(wrongName),
        "/2048": PACKAGE_2048,
      }),
    ),
  );
  expect(items.slice(4)).toEqual(["2048", "Settings"]);
  expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
    'Game /wrong-id left out: Expected game "2048" with label "2048".',
    'Game /wrong-name left out: Expected game "2048" with label "2048".',
  ]);
});
