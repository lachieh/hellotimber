import { describe, expect, it } from "vite-plus/test";
import {
  ApplicationEntry,
  createPhone,
  MenuGraphic,
  MenuLevel,
  MenuOrder,
  MenuSlug,
  PhoneMenu,
  ReaderEntry,
  SubmenuEntry,
  TopLevelEntry,
  type MenuEntry,
  type PhoneApplication,
  type ScreenModel,
} from "../src/index";
import { makeFakeApp } from "./fixtures";

const slug = (value: string): MenuSlug => new MenuSlug(value);
const order = (value: number): MenuOrder => new MenuOrder(value);

/**
 * A fresh menu each call, as a host rebuilds one: Games (Snake, then `games`, then Settings at
 * order 9), and Chat and Notes at the top level, with `top` added among them.
 */
function menu(
  snake: PhoneApplication,
  games: readonly [string, number][] = [],
  top: readonly [string, number][] = [],
): PhoneMenu {
  const reader = (name: string, at: number): MenuEntry =>
    new ReaderEntry(slug(name), order(at), name, `${name}'s page`);
  const slots = [
    new TopLevelEntry(
      new SubmenuEntry(
        slug("games"),
        order(1),
        "Games",
        new MenuLevel([
          new ApplicationEntry(slug("snake"), order(1), "Snake", snake),
          ...games.map(([name, at]) => reader(name, at)),
          reader("settings", 9),
        ]),
      ),
      new MenuGraphic("games"),
    ),
    new TopLevelEntry(reader("chat", 3), new MenuGraphic("chat")),
    new TopLevelEntry(reader("notes", 5), new MenuGraphic("notes")),
    ...top.map(([name, at]) => new TopLevelEntry(reader(name, at), new MenuGraphic(name))),
  ];
  return new PhoneMenu(slots);
}

function rig(games: readonly [string, number][] = []) {
  const snake = makeFakeApp("snake");
  const phone = createPhone({ menu: menu(snake.application, games), bootMs: 0 });
  let now = 0;
  phone.tick(now);
  phone.pressKey("power", 1000);
  now = 1000;
  const press = (key: Parameters<typeof phone.pressKey>[0]) => {
    now += 100;
    phone.tick(now);
    phone.pressKey(key);
  };
  const rebuild = (
    games: readonly [string, number][] = [],
    top: readonly [string, number][] = [],
  ) => menu(snake.application, games, top);
  return { phone, snake, press, menu: rebuild };
}

function list(screen: ScreenModel) {
  if (screen.kind !== "list") throw new Error(`Expected a list, got ${screen.kind}.`);
  return { items: screen.items, selected: screen.items[screen.selected] };
}

describe("Phone.replaceMenu", () => {
  it("shows an entry added to the level on screen, keeping the selection", () => {
    const { phone, press, menu } = rig([["2048", 2]]);
    phone.navigate("menu/games");
    press("up");
    const shown: ScreenModel[] = [];
    phone.subscribe((snapshot) => shown.push(snapshot.screen));

    phone.replaceMenu(
      menu([
        ["2048", 2],
        ["doom", 3],
      ]),
    );

    expect(phone.path).toBe("menu/games");
    expect(list(phone.screen)).toEqual({
      items: ["Snake", "2048", "doom", "settings"],
      selected: "settings",
    });
    expect(shown.map((screen) => list(screen).items)).toEqual([
      ["Snake", "2048", "doom", "settings"],
    ]);
  });

  it("keeps the selection on its entry when one is added before it", () => {
    const { phone, press, menu } = rig([["doom", 3]]);
    phone.navigate("menu/games");
    press("down");
    expect(list(phone.screen).selected).toBe("doom");

    phone.replaceMenu(
      menu([
        ["2048", 2],
        ["doom", 3],
      ]),
    );

    expect(list(phone.screen).selected).toBe("doom");
    press("up");
    expect(list(phone.screen).selected).toBe("2048");
  });

  it("keeps a running application's session, and its exit returns to the new level", () => {
    const { phone, snake, press, menu } = rig();
    phone.navigate("menu/games/snake");
    press("5");

    phone.replaceMenu(menu([["doom", 3]]));

    expect(phone.path).toBe("menu/games/snake");
    press("6");
    expect(snake.keys.map((event) => `${event.type}:${event.key}`)).toEqual([
      "down:5",
      "up:5",
      "down:6",
      "up:6",
    ]);
    expect(snake.deactivations).toEqual([]);
    press("c");
    expect(phone.path).toBe("menu/games");
    expect(list(phone.screen).items).toEqual(["Snake", "doom", "settings"]);
  });

  it("opens the added entries by path and by keys", () => {
    const { phone, press, menu } = rig();
    phone.replaceMenu(menu([["doom", 3]]));
    phone.navigate("menu/games/doom");
    expect(phone.path).toBe("menu/games/doom");
    phone.navigate("menu/games");
    press("down");
    expect(list(phone.screen).selected).toBe("doom");
  });

  it("keeps the carousel on its entry when a top-level entry is added before it", () => {
    const { phone, press, menu } = rig();
    phone.navigate("menu");
    press("down");
    press("down");
    const carousel = () => {
      const screen = phone.screen;
      if (screen.kind !== "menu-carousel")
        throw new Error(`Expected the carousel, got ${screen.kind}.`);
      return screen.label;
    };
    expect(carousel()).toBe("notes");

    phone.replaceMenu(menu([], [["mail", 4]]));

    expect(carousel()).toBe("notes");
    press("up");
    expect(carousel()).toBe("mail");
  });

  it("refuses a menu without a path of the current one, and changes nothing", () => {
    const { phone, menu } = rig([["doom", 3]]);
    phone.navigate("menu/games");
    const before = phone.screen;

    expect(() => phone.replaceMenu(menu())).toThrow(
      'The new menu has no "menu/games/doom": a menu may only gain entries.',
    );
    expect(phone.screen).toEqual(before);
    phone.navigate("menu/games/doom");
    expect(phone.path).toBe("menu/games/doom");
  });
});
