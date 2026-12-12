// Plan 28 Task 7: extra games in the Games menu. The fonts guard, `validateStockGame`, the
// `sdk-games` record, the Games level with extra games (numbers, paths, splash, Continue) and the
// stock screens their menu items open, compared with the goldens of the stock widgets they reuse.
import {
  ApplicationEntry,
  createPhone,
  SubmenuEntry,
  type MenuEntry,
  type MenuIndicator,
  type Phone,
  type PhoneMenu,
} from "@heywood.dev/phone-core";
import {
  encodeBase64,
  GAME_DIGITS,
  PACKED_FRAME_BYTES,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  unpackFrame,
  type GameManifest,
  type GameModule,
} from "@heywood.dev/nokia-games-sdk";
import { VISIBLE_ROWS } from "@heywood.dev/nokia-kit/ui/display/list-rows";
import { GAME_FRAME_BYTES } from "@heywood.dev/nokia-kit/ui/display/widgets/game-frame";
import { SNAKE_SPRITES, STOCK_FONT_DATA } from "@heywood.dev/nokia-kit/ui/resources";
import type { Widget } from "@heywood.dev/nokia-kit/ui/widgets/flow";
import { describe, expect, it } from "vite-plus/test";
import { createMemoryStorage, StockEeprom, type StockStorage } from "../src/firmware/eeprom";
import { createStockGames } from "../src/firmware/features/games";
import { STOCK_TREE } from "../src/firmware/generated/stock-tree";
import { createStockMenu, firmwareMenu, stockServices } from "../src/firmware/menu";
import { STOCK_RECORDS } from "../src/firmware/records";
import { STOCK_GAME_FONTS } from "../src/games/sdk/fonts";
import type { SdkShell } from "../src/games/sdk/menu";
import { SDK_GAMES_RECORD, SdkGameStore } from "../src/games/sdk/record";
import { stockGameProblems } from "../src/games/sdk/validate";
import { stockMenu, validateStockGame } from "../src/index";
import {
  applicationRig,
  expectFlowTimeline,
  recordFlow,
  type FlowRig,
} from "./support/flow-rig.ts";
import { expectLcd } from "./support/golden.ts";
import { goldenImage, loadGolden } from "./support/goldens.ts";
import { fixtureGame, PLAIN_MANIFEST, PROBE_MANIFEST } from "./support/sdk-fixture.ts";

const KEY = "nokia-os/sdk-games";

/** A widget standing in for a game: the shell's screens are Task 8's. */
function stub(label: string): Widget {
  return {
    render: () => ({ kind: "placeholder", label }),
    onKey(key, flow) {
      if (key === "c") flow.back();
    },
  };
}

interface MenuRig {
  readonly menu: PhoneMenu;
  readonly store: SdkGameStore;
  readonly storage: StockStorage;
  /** The ids of the games that are suspended now. */
  readonly suspended: Set<string>;
  /** What the shell was asked to open, in order. */
  readonly opened: string[];
}

/** The stock menu with `modules` as extra games, over a virgin EEPROM and a shell that records. */
function menuRig(modules: readonly GameModule[], storage = createMemoryStorage()): MenuRig {
  const eeprom = new StockEeprom(storage);
  const services = stockServices({}, undefined, createStockGames(), undefined, undefined, eeprom);
  const store = new SdkGameStore(eeprom);
  const suspended = new Set<string>();
  const opened: string[] = [];
  const open = (what: string): Widget => {
    opened.push(what);
    return stub(what);
  };
  const shell: SdkShell = {
    store,
    suspended: (id) => suspended.has(id),
    play: (module, mode) => open(`play ${module.manifest.id} "${mode}"`),
    resume: (module) => open(`resume ${module.manifest.id}`),
  };
  const menu = firmwareMenu(services, undefined, { modules, shell });
  return { menu, store, storage, suspended, opened };
}

function submenu(entry: MenuEntry | undefined): SubmenuEntry {
  if (!(entry instanceof SubmenuEntry)) throw new Error(`${entry?.slug.value} is not a submenu`);
  return entry;
}

const gamesLevel = (menu: PhoneMenu): SubmenuEntry =>
  submenu(menu.entries.find((slot) => slot.entry.slug.value === "games")?.entry);

const numbered = (level: SubmenuEntry): string[] =>
  level.children.entries.map((entry) => `${entry.order.value} ${entry.slug.value}`);

/** A phone over `menu`, switched on and at standby, with the stock rows window. */
function phoneOf(menu: PhoneMenu): { phone: Phone; advance: (ms: number) => void } {
  const phone = createPhone({ menu, bootMs: 0, rowsWindow: VISIBLE_ROWS });
  let now = 0;
  phone.tick(now);
  phone.pressKey("power", 1000);
  now = 1000;
  return {
    phone,
    advance: (ms) => {
      for (let i = 0; i < ms; i++) phone.tick(++now);
    },
  };
}

function list(phone: Phone) {
  const screen = phone.screen;
  if (screen.kind !== "list") throw new Error(`Expected a list, got ${screen.kind}.`);
  return screen;
}

/** The flow a game's menu item opens, on a 1 ms clock. */
function itemRig(rig: MenuRig, id: string, slug: string, indicator?: MenuIndicator): FlowRig {
  const entry = submenu(gamesLevel(rig.menu).children.bySlug(id)).children.bySlug(slug);
  if (!(entry instanceof ApplicationEntry)) throw new Error(`No item ${id}/${slug}.`);
  return applicationRig(entry.application, indicator);
}

describe("the frame size (D19)", () => {
  it("is one number in the SDK and in the kit's game-frame widget, which may not import it", () => {
    expect(GAME_FRAME_BYTES).toBe(PACKED_FRAME_BYTES);
    expect(PACKED_FRAME_BYTES).toBe((SCREEN_WIDTH * SCREEN_HEIGHT) / 8);
  });
});

describe("GAME_DIGITS (D12)", () => {
  it("equals Snake II's HUD digits, the goldens' numerals", () => {
    for (let digit = 0; digit <= 9; digit++) {
      const rows = GAME_DIGITS.glyphs[String(digit)]!;
      const sprite = SNAKE_SPRITES[`digit/${digit}` as keyof typeof SNAKE_SPRITES];
      expect(sprite.width, `digit ${digit}`).toBe(rows[0]!.length);
      expect(sprite.height, `digit ${digit}`).toBe(GAME_DIGITS.height);
      const pixels = rows.flatMap((row) => Array.from(row, (ch) => (ch === "#" ? 1 : 0)));
      expect(Array.from(sprite.pixels), `digit ${digit}`).toEqual(pixels);
    }
  });

  it("reaches games with the four stock faces as glyph rows", () => {
    expect(STOCK_GAME_FONTS.game).toBe(GAME_DIGITS);
    expect(STOCK_GAME_FONTS.small).toBe(STOCK_FONT_DATA.small);
    expect(STOCK_GAME_FONTS.large).toBe(STOCK_FONT_DATA.large);
    expect(STOCK_GAME_FONTS.digits).toBe(STOCK_FONT_DATA.digits);
    expect(STOCK_GAME_FONTS.thin).toBe(STOCK_FONT_DATA.thin);
  });
});

describe("validateStockGame (D12, D19)", () => {
  const withMenu = (menu: GameManifest["menu"]): GameManifest => ({ ...PROBE_MANIFEST, menu });
  const play = PROBE_MANIFEST.menu[0]!;

  it("accepts the fixtures", () => {
    expect(validateStockGame(PROBE_MANIFEST)).toEqual([]);
    expect(validateStockGame(PLAIN_MANIFEST)).toEqual([]);
    expect(stockGameProblems([PROBE_MANIFEST, PLAIN_MANIFEST])).toEqual([]);
  });

  it("names a glyph the small face lacks in the game's name", () => {
    expect(validateStockGame({ ...PROBE_MANIFEST, name: "Pr☃be" })).toEqual([
      'Game "probe": name "Pr☃be" has characters the stock small font lacks: "☃".',
    ]);
  });

  it("refuses a name wider than a list row, and one with a line break", () => {
    const [wide] = validateStockGame({ ...PROBE_MANIFEST, name: "A very long game name" });
    expect(wide).toMatch(
      /^Game "probe": name "A very long game name" is \d+ columns wide; a list row holds 76\.$/,
    );
    expect(validateStockGame({ ...PROBE_MANIFEST, name: "Two\nlines" })).toEqual([
      'Game "probe": name "Two\nlines" has a line break; a list row is one line.',
    ]);
  });

  it("checks play and choice labels and every option as list rows", () => {
    const problems = validateStockGame(
      withMenu([
        { kind: "play", slug: "new-game", label: "New ☃" },
        { kind: "choice", slug: "pace", label: "Pace ☃", options: ["Slow ☃", "Fast"], initial: 0 },
      ]),
    );
    expect(problems).toEqual([
      'Game "probe": menu[0].label "New ☃" has characters the stock small font lacks: "☃".',
      'Game "probe": menu[1].label "Pace ☃" has characters the stock small font lacks: "☃".',
      'Game "probe": menu[1].options[0] "Slow ☃" has characters the stock small font lacks: "☃".',
      'Game "probe": menu[1].options[0] (its "selected" note) "Slow ☃" has characters the stock large font lacks: "☃".',
    ]);
  });

  it("refuses an option whose `selected` note needs more than the note's three lines", () => {
    const fits = withMenu([
      play,
      { kind: "choice", slug: "pace", label: "Pace", options: ["Very very slow"], initial: 0 },
    ]);
    expect(validateStockGame(fits)).toEqual([]);
    // One word wider than a note line in the large face, still a fit for a small-face row.
    const [problem, ...rest] = validateStockGame(
      withMenu([
        play,
        { kind: "choice", slug: "pace", label: "Pace", options: ["Wwwwwwwww"], initial: 0 },
      ]),
    );
    expect(rest).toEqual([]);
    expect(problem).toBe(
      'Game "probe": menu[1].options[0] "Wwwwwwwww" does not fit its "selected" note: 2 large-face lines of 84 columns.',
    );
  });

  it("checks instruction text for thin glyphs only: any length passes", () => {
    const long = "A long page of text. ".repeat(200);
    expect(validateStockGame(withMenu([play, { kind: "instructions", pages: [long] }]))).toEqual(
      [],
    );
    expect(
      validateStockGame(withMenu([play, { kind: "instructions", pages: ["Fine.", "Snow ☃"] }])),
    ).toEqual([
      'Game "probe": menu[1].pages[1] "Snow ☃" has characters the stock thin font lacks: "☃".',
    ]);
  });

  it("refuses the id of a stock Games entry, read from the tree", () => {
    const stock = STOCK_TREE.find((node) => node.slug === "games")!.children!.map((c) => c.slug);
    expect(stock).toEqual(["snake", "space-impact", "bantumi", "pairs-ii", "settings"]);
    for (const id of stock) {
      expect(validateStockGame({ ...PROBE_MANIFEST, id }), id).toEqual([
        `Game "${id}": id is a stock Games entry's (snake, space-impact, bantumi, pairs-ii, settings).`,
      ]);
    }
  });

  it("reports an id given twice, and a manifest that is not well-formed", () => {
    expect(stockGameProblems([PROBE_MANIFEST, PLAIN_MANIFEST, PROBE_MANIFEST])).toEqual([
      'Game "probe": its id is given twice.',
    ]);
    expect(validateStockGame({ ...PROBE_MANIFEST, menu: [] })).toEqual([
      'Game "probe": Invalid game manifest: menu: expected a list of at least one.',
    ]);
  });
});

describe("the sdk-games record (D9)", () => {
  const stored = (storage: StockStorage): unknown => JSON.parse(storage.getItem(KEY) ?? "null");
  const storeOver = (value: unknown) => {
    const storage = createMemoryStorage();
    storage.setItem(KEY, JSON.stringify(value));
    return { storage, store: new SdkGameStore(new StockEeprom(storage)) };
  };

  it("is one of the stock records, virgin `{ games: {} }`, kept by Restore factory settings", () => {
    expect(STOCK_RECORDS).toContain(SDK_GAMES_RECORD);
    expect(SDK_GAMES_RECORD.name).toBe("sdk-games");
    expect(SDK_GAMES_RECORD.version).toBe(1);
    expect(SDK_GAMES_RECORD.initial()).toEqual({ games: {} });
    expect("factory" in SDK_GAMES_RECORD).toBe(false);

    const storage = createMemoryStorage();
    const eeprom = new StockEeprom(storage);
    const store = new SdkGameStore(eeprom);
    store.setTopScore(PROBE_MANIFEST, 120);
    eeprom.restoreFactory();
    expect(store.topScore(PROBE_MANIFEST)).toBe(120);
    expect(new SdkGameStore(new StockEeprom(storage)).topScore(PROBE_MANIFEST)).toBe(120);
  });

  it("reads the manifest's defaults from a virgin EEPROM", () => {
    const store = new SdkGameStore(new StockEeprom(createMemoryStorage()));
    expect(store.topScore(PROBE_MANIFEST)).toBe(0);
    expect(store.level(PROBE_MANIFEST)).toBe(3);
    expect(store.choices(PROBE_MANIFEST)).toEqual({ mazes: 0 });
    expect(store.data(PROBE_MANIFEST)).toEqual(new Uint8Array(0));
    // A game without levels starts at level 1 and has no choices.
    expect(store.level(PLAIN_MANIFEST)).toBe(1);
    expect(store.choices(PLAIN_MANIFEST)).toEqual({});
  });

  it("writes each value at once, an entry per game id", () => {
    const storage = createMemoryStorage();
    const store = new SdkGameStore(new StockEeprom(storage));
    store.setTopScore(PROBE_MANIFEST, 45);
    store.setLevel(PROBE_MANIFEST, 20);
    store.setChoice(PROBE_MANIFEST, "mazes", 1);
    store.setData(PROBE_MANIFEST, new Uint8Array([1, 2, 3]));
    store.setTopScore(PLAIN_MANIFEST, 7);
    expect(stored(storage)).toEqual({
      version: 1,
      games: {
        probe: { topScore: 45, level: 20, choices: { mazes: 1 }, data: "AQID" },
        plain: { topScore: 7 },
      },
    });
    const again = new SdkGameStore(new StockEeprom(storage));
    expect(again.topScore(PROBE_MANIFEST)).toBe(45);
    expect(again.level(PROBE_MANIFEST)).toBe(20);
    expect(again.choices(PROBE_MANIFEST)).toEqual({ mazes: 1 });
    expect(again.data(PROBE_MANIFEST)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("drops what no longer fits an installed game's manifest", () => {
    const { store } = storeOver({
      version: 1,
      games: {
        probe: {
          topScore: 45,
          level: 21,
          choices: { mazes: 2, gone: 1 },
          data: encodeBase64(new Uint8Array(9)),
        },
      },
    });
    expect(store.topScore(PROBE_MANIFEST)).toBe(45);
    expect(store.level(PROBE_MANIFEST)).toBe(3);
    expect(store.choices(PROBE_MANIFEST)).toEqual({ mazes: 0 });
    expect(store.data(PROBE_MANIFEST)).toEqual(new Uint8Array(0));
  });

  it("drops values no game could have written, and data over the host's quota", () => {
    const { store } = storeOver({
      version: 1,
      games: {
        probe: {
          topScore: -1,
          level: 0,
          choices: { mazes: 1.5 },
          data: encodeBase64(new Uint8Array(1025)),
        },
      },
    });
    expect(store.topScore(PROBE_MANIFEST)).toBe(0);
    expect(store.level(PROBE_MANIFEST)).toBe(3);
    expect(store.choices(PROBE_MANIFEST)).toEqual({ mazes: 0 });
    expect(
      new SdkGameStore(
        new StockEeprom(storeOver({ version: 1, games: { probe: { data: "!" } } }).storage),
      ).data(PROBE_MANIFEST),
    ).toEqual(new Uint8Array(0));
  });

  it("keeps the entries of games that are not installed", () => {
    const { storage, store } = storeOver({
      version: 1,
      games: { gone: { topScore: 900, level: 4, choices: { pace: 1 }, data: "AQID" } },
    });
    store.setTopScore(PROBE_MANIFEST, 1);
    expect(stored(storage)).toEqual({
      version: 1,
      games: {
        gone: { topScore: 900, level: 4, choices: { pace: 1 }, data: "AQID" },
        probe: { topScore: 1 },
      },
    });
  });

  it("throws on a bad shape, which the EEPROM reports with its key", () => {
    for (const value of [
      { version: 1 },
      { version: 1, games: [] },
      { version: 1, games: { probe: 3 } },
      { version: 1, games: { probe: { topScore: "45" } } },
      { version: 1, games: { probe: { level: "2" } } },
      { version: 1, games: { probe: { choices: [1] } } },
      { version: 1, games: { probe: { choices: { mazes: "1" } } } },
      { version: 1, games: { probe: { data: 7 } } },
    ]) {
      expect(() => storeOver(value), JSON.stringify(value)).toThrow(
        /^EEPROM record nokia-os\/sdk-games: /,
      );
    }
  });
});

describe("the Games level (D3)", () => {
  /** Every node of a menu: slug, order, label, kind and, for a level, its options. */
  function graph(entries: readonly MenuEntry[]): unknown[] {
    return entries.map((entry) => ({
      slug: entry.slug.value,
      order: entry.order.value,
      label: entry.label,
      ...(entry instanceof SubmenuEntry
        ? {
            presentation: entry.presentation,
            softkey: entry.softkey,
            intro: entry.intro?.id,
            entryIndicatorMs: entry.entryIndicatorMs,
            children: graph(entry.children.entries),
          }
        : { application: entry instanceof ApplicationEntry ? entry.application.id : undefined }),
    }));
  }
  const top = (menu: PhoneMenu) => menu.entries.map((slot) => slot.entry);

  it("is the stock level without extra games: every node of the menu graph is unchanged", () => {
    const stock = graph(top(stockMenu));
    expect(graph(top(createStockMenu()))).toEqual(stock);
    expect(graph(top(menuRig([]).menu))).toEqual(stock);
    expect(numbered(gamesLevel(stockMenu))).toEqual([
      "1 snake",
      "2 space-impact",
      "3 bantumi",
      "4 pairs-ii",
      "6 settings",
    ]);
  });

  it("puts one game at 8-5, with Settings still at 8-6", () => {
    const rig = menuRig([fixtureGame().module]);
    expect(numbered(gamesLevel(rig.menu))).toEqual([
      "1 snake",
      "2 space-impact",
      "3 bantumi",
      "4 pairs-ii",
      "5 probe",
      "6 settings",
    ]);
    // Everything outside the new level is as the stock menu has it.
    const stock = graph(top(stockMenu)) as { slug: string; children: { slug: string }[] }[];
    const extra = graph(top(rig.menu)) as typeof stock;
    const games = extra.find((node) => node.slug === "games")!;
    games.children = games.children.filter((child) => child.slug !== "probe");
    expect(extra).toEqual(stock);
  });

  it("puts two games at 8-5 and 8-6, and Settings at 8-7 under the same slug", () => {
    const rig = menuRig([fixtureGame().module, fixtureGame(PLAIN_MANIFEST).module]);
    const level = gamesLevel(rig.menu);
    expect(numbered(level)).toEqual([
      "1 snake",
      "2 space-impact",
      "3 bantumi",
      "4 pairs-ii",
      "5 probe",
      "6 plain",
      "7 settings",
    ]);
    // Settings' own entries keep their numbers and applications.
    const settingsOf = (menu: PhoneMenu) =>
      graph(submenu(gamesLevel(menu).children.bySlug("settings")).children.entries);
    expect(settingsOf(rig.menu)).toEqual(settingsOf(stockMenu));
    const { phone } = phoneOf(rig.menu);
    phone.navigate("menu/games/settings");
    expect(phone.path).toBe("menu/games/settings");
    expect(list(phone).menuIndicator?.segments).toEqual([8, 7]);
  });

  it("refuses an extra game whose id is the slug of an entry the Games level already has", () => {
    for (const id of ["snake", "settings"]) {
      expect(() => menuRig([fixtureGame({ ...PLAIN_MANIFEST, id }).module]), id).toThrow(
        `Game "${id}": its id is the slug of an entry Games already has.`,
      );
    }
  });

  it("refuses extra games on a firmware without a Games menu", () => {
    const eeprom = new StockEeprom(createMemoryStorage());
    const services = stockServices({}, undefined, createStockGames(), undefined, undefined, eeprom);
    const firmware = { ...services.firmware, tree: services.firmware.tree.slice(0, 2) };
    const rig = menuRig([]);
    expect(() =>
      firmwareMenu({ ...services, firmware }, undefined, {
        modules: [fixtureGame().module],
        shell: {
          store: rig.store,
          suspended: () => false,
          play: () => stub(""),
          resume: () => stub(""),
        },
      }),
    ).toThrow("This firmware has no Games menu for extra games.");
  });

  it("lists a game's menu items in order, numbered from 1, under the game's name", () => {
    const rig = menuRig([fixtureGame().module, fixtureGame(PLAIN_MANIFEST).module]);
    const probe = submenu(gamesLevel(rig.menu).children.bySlug("probe"));
    expect(probe.label).toBe("Probe");
    expect(probe.presentation).toBe("rows");
    expect(probe.softkey).toBe("Select");
    const { phone } = phoneOf(rig.menu);
    phone.navigate("menu/games/probe");
    expect(phone.path).toBe("menu/games/probe");
    expect(list(phone).items).toEqual([
      "New game",
      "Sleepy game",
      "Level",
      "Mazes",
      "Top score",
      "Instructions",
    ]);
    expect(list(phone).softkey).toBe("Select");
    expect(list(phone).menuIndicator?.segments).toEqual([8, 5]);
    expect(list(phone).itemOrders).toBeUndefined();
    phone.navigate("menu/games/plain");
    expect(list(phone).items).toEqual(["Play"]);
    expect(list(phone).menuIndicator?.segments).toEqual([8, 6]);
  });

  it("resolves the paths of a game's items", () => {
    const rig = menuRig([fixtureGame().module]);
    const { phone } = phoneOf(rig.menu);
    for (const slug of ["new-game", "sleepy", "level", "mazes", "top-score", "instructions"]) {
      phone.navigate(`menu/games/probe/${slug}`);
      expect(phone.path, slug).toBe(`menu/games/probe/${slug}`);
      const screen = phone.screen;
      expect(screen.kind === "custom" && screen.appId, slug).toBe(`stock:games/probe/${slug}`);
    }
    expect(rig.opened).toEqual(['play probe ""', 'play probe "sleep"']);
  });

  it("plays the splash on Select, then opens the game menu", () => {
    const rig = menuRig([fixtureGame().module]);
    const { phone, advance } = phoneOf(rig.menu);
    phone.navigate("menu/games");
    for (let i = 0; i < 4; i++) phone.pressKey("down");
    expect(list(phone).items[list(phone).selected]).toBe("Probe");
    // One game fills the hidden 8-5: the level's numbers run 1..6, as its positions do.
    expect(list(phone).itemOrders).toBeUndefined();
    expect(list(phone).selected).toBe(4);
    phone.pressKey("navi");
    const frames = PROBE_MANIFEST.splash.frames.map((frame) =>
      Array.from(unpackFrame(Uint8Array.from(atob(frame), (ch) => ch.charCodeAt(0)))),
    );
    const shown = () => {
      const screen = phone.screen;
      if (screen.kind !== "custom") throw new Error(`Expected the splash, got ${screen.kind}.`);
      expect(screen.appId).toBe("stock:intro:games/probe");
      return Array.from(screen.frame.pixels);
    };
    expect(shown()).toEqual(frames[0]);
    advance(299);
    expect(shown()).toEqual(frames[0]);
    advance(1);
    expect(shown()).toEqual(frames[1]);
    advance(199);
    expect(shown()).toEqual(frames[1]);
    advance(1);
    expect(list(phone).items[0]).toBe("New game");
    expect(list(phone).selected).toBe(0);
    expect(phone.path).toBe("menu/games/probe");
  });

  it("skips the splash on any key", () => {
    const rig = menuRig([fixtureGame().module]);
    const { phone, advance } = phoneOf(rig.menu);
    phone.navigate("menu/games");
    for (let i = 0; i < 4; i++) phone.pressKey("down");
    phone.pressKey("navi");
    advance(50);
    expect(phone.screen.kind).toBe("custom");
    phone.pressKey("5");
    expect(list(phone).items[0]).toBe("New game");
  });

  it("heads the game menu with Continue only while the game is suspended", () => {
    const rig = menuRig([fixtureGame().module, fixtureGame(PLAIN_MANIFEST).module]);
    const { phone, advance } = phoneOf(rig.menu);
    phone.navigate("menu/games/probe");
    expect(list(phone).items).not.toContain("Continue");
    expect(list(phone).selected).toBe(0);
    expect(list(phone).itemOrders).toBeUndefined();

    rig.suspended.add("probe");
    advance(1);
    phone.navigate("menu/games");
    phone.navigate("menu/games/probe");
    expect(list(phone).items).toEqual([
      "Continue",
      "New game",
      "Sleepy game",
      "Level",
      "Mazes",
      "Top score",
      "Instructions",
    ]);
    // The level opens on Continue, and the entries are numbered by position (1..7).
    expect(list(phone).selected).toBe(0);
    expect(list(phone).itemOrders).toBeUndefined();
    phone.pressKey("down");
    expect(list(phone).items[list(phone).selected]).toBe("New game");
    phone.pressKey("up");
    phone.pressKey("navi");
    expect(rig.opened).toEqual(["resume probe"]);
    expect(phone.path).toBe("menu/games/probe/continue");

    // A game that does not suspend has no Continue.
    expect(numbered(submenu(gamesLevel(rig.menu).children.bySlug("plain")))).toEqual(["1 play"]);
  });
});

describe("a game's menu items open the stock screens (D5)", () => {
  const rigOf = () => menuRig([fixtureGame().module]);

  describe("Level", () => {
    const page = (level: number) => {
      const rig = rigOf();
      rig.store.setLevel(PROBE_MANIFEST, level);
      return { rig, flow: itemRig(rig, "probe", "level") };
    };

    for (const level of [1, 3, 9]) {
      it(`game/snake/level-${level}: level ${level} draws ${level} bars`, () => {
        const id = `game/snake/level-${level}`;
        expectLcd({ pixels: page(level).flow.frame() }, goldenImage(id, String(level)), id);
      });
    }

    it("opens on the manifest's initial level", () => {
      const flow = itemRig(rigOf(), "probe", "level");
      expectLcd({ pixels: flow.frame() }, goldenImage("game/snake/level-3", "3"), "initial");
    });

    it("climbs past nine to the game's highest level while the page draws nine bars", () => {
      const { rig, flow } = page(8);
      const nine = goldenImage("game/snake/level-9", "9");
      flow.press("up");
      expectLcd({ pixels: flow.frame() }, nine, "level 9");
      for (let i = 0; i < 30; i++) flow.press("up");
      expectLcd({ pixels: flow.frame() }, nine, "level 20");
      flow.press("navi");
      expect(rig.store.level(PROBE_MANIFEST)).toBe(20);
      expect(flow.exits.map((exit) => exit.options)).toEqual([undefined]);
    });

    it("comes down from 20 one level a press: nine bars until 9, then eight", () => {
      const { rig, flow } = page(20);
      for (let i = 0; i < 11; i++) flow.press("down");
      expectLcd({ pixels: flow.frame() }, goldenImage("game/snake/level-9", "9"), "level 9");
      flow.press("down");
      expectLcd({ pixels: flow.frame() }, goldenImage("game/snake/level-8", "8"), "level 8");
      for (let i = 0; i < 30; i++) flow.press("down");
      expectLcd({ pixels: flow.frame() }, goldenImage("game/snake/level-1", "1"), "level 1");
      // C leaves without storing.
      flow.press("c");
      expect(rig.store.level(PROBE_MANIFEST)).toBe(20);
    });
  });

  describe("a choice", () => {
    /** Where the game's list is in the menu: the indicator the list continues. */
    const AT_MAZES: MenuIndicator = { segments: [8, 5, 4], awaitingNext: false };

    it("opens on the stored option and stores the one chosen", () => {
      const rig = rigOf();
      const flow = itemRig(rig, "probe", "mazes", AT_MAZES);
      flow.press("down");
      flow.press("navi");
      expect(rig.store.choices(PROBE_MANIFEST)).toEqual({ mazes: 1 });
      // Opened again, the list highlights the stored option: OK stores the same one.
      const again = itemRig(rig, "probe", "mazes", AT_MAZES);
      again.press("navi");
      expect(rig.store.choices(PROBE_MANIFEST)).toEqual({ mazes: 1 });
    });

    it("tree/08-games/8-1-3-2.choose: OK shows `Maze 1` / `selected` in the Mazes note's timeline", () => {
      const rig = rigOf();
      const flow = itemRig(rig, "probe", "mazes", AT_MAZES);
      flow.press("down");
      flow.press("navi");
      const golden = loadGolden("tree/08-games/8-1-3-2.choose");
      expectFlowTimeline(recordFlow(flow, 5000), golden, { returns: true });
      expect(flow.exits.map((exit) => exit.options)).toEqual([undefined]);
    });

    it("C leaves the list without a choice", () => {
      const rig = rigOf();
      const flow = itemRig(rig, "probe", "mazes", AT_MAZES);
      flow.press("down");
      flow.press("c");
      expect(rig.store.choices(PROBE_MANIFEST)).toEqual({ mazes: 0 });
      expect(flow.exits).toHaveLength(1);
    });
  });

  describe("Top score", () => {
    it("tree/08-games/8-1-4.leaf: reads the record and plays Snake II's Top score note", () => {
      const rig = rigOf();
      rig.store.setTopScore(PROBE_MANIFEST, 45);
      const flow = itemRig(rig, "probe", "top-score");
      expectFlowTimeline(recordFlow(flow, 10_000), loadGolden("tree/08-games/8-1-4.leaf"), {
        returns: true,
      });
      expect(flow.exits.map((exit) => exit.options)).toEqual([{ select: "new-game" }]);
    });

    it("returns at once on a key, to Continue while the game is suspended", () => {
      const rig = rigOf();
      rig.suspended.add("probe");
      const flow = itemRig(rig, "probe", "top-score");
      flow.advance(500);
      flow.press("navi");
      expect(flow.exits).toEqual([{ atMs: 500, options: { select: "continue" } }]);
    });
  });

  describe("Instructions", () => {
    const SNAKE = "tree/08-games/8-1-6.leaf";
    const pagesOf = (flow: FlowRig, count: number): number[][] => {
      const pages: number[][] = [];
      for (let i = 0; i < count; i++) {
        pages.push(Array.from(flow.frame()));
        flow.press("navi");
      }
      return pages;
    };

    it(`${SNAKE}: a long page wraps into the stock three-line screens`, () => {
      const flow = itemRig(rigOf(), "probe", "instructions");
      const golden = loadGolden(SNAKE);
      const first = golden.timeline![golden.triggerFrame as number]!.image;
      expectLcd({ pixels: flow.frame() }, goldenImage(SNAKE, first), "the first screen");
    });

    it("More steps through every screen of every page and cycles; C leaves", () => {
      const flow = itemRig(rigOf(), "probe", "instructions");
      // Four screens of the long page, then the second page's one.
      const round = pagesOf(flow, 5);
      expect(new Set(round.map((page) => page.join(""))).size).toBe(5);
      expect(pagesOf(flow, 5)).toEqual(round);
      expect(flow.exits).toEqual([]);
      flow.press("c");
      expect(flow.exits).toHaveLength(1);
    });
  });
});
