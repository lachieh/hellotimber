import {
  createFirmwarePhone,
  createMemoryStorage,
  describeFirmwareScreen,
  firmwarePainter,
} from "@hellotimber/nokia-os";
import type { PhoneKey, ScreenModel } from "@hellotimber/phone-core";
import { Framebuffer } from "@hellotimber/phone-screen";
import { describe, expect, it, vi } from "vite-plus/test";
import { POSTS } from "../writing/posts";
import { homeFirmware } from "./firmware";
import { readerPages } from "./lcd";

function boot(open = vi.fn()) {
  const firmware = homeFirmware(open);
  const phone = createFirmwarePhone(firmware, {
    carrier: "LACHLAN",
    boot: "skip",
    t9: {},
    storage: createMemoryStorage(),
    sim: { id: "home-test", phoneBook: { entries: [{ name: "Lachlan", number: "0491570006" }] } },
  });
  let now = 0;
  const wait = (ms: number) => {
    const end = now + ms;
    while (now < end) phone.tick(++now);
  };
  const press = (key: PhoneKey, settle = 1000) => {
    phone.send({ type: "down", key });
    wait(50);
    phone.send({ type: "up", key });
    wait(settle);
  };
  phone.tick(0);
  phone.send({ type: "down", key: "power" });
  wait(1000);
  phone.send({ type: "up", key: "power" });
  wait(1000);
  const paint = firmwarePainter(firmware);
  const lcd = () => {
    const fb = new Framebuffer(84, 48);
    paint(fb, phone.screen);
    return fb;
  };
  const text = () => describeFirmwareScreen(firmware, phone.screen);
  return { phone, firmware, press, wait, lcd, text, open };
}

const carousel = (screen: ScreenModel) =>
  screen.kind === "menu-carousel" ? `${screen.menuNumber} ${screen.label}` : screen.kind;

describe("the homepage firmware", () => {
  it("boots to standby", () => {
    expect(boot().phone.screen.kind).toBe("standby");
  });

  it("carries its sections in order on the carousel, and wraps", () => {
    const { phone, press } = boot();
    press("navi");
    const seen = [carousel(phone.screen)];
    for (let i = 0; i < 5; i++) {
      press("down");
      seen.push(carousel(phone.screen));
    }
    expect(seen).toEqual([
      "1 About",
      "2 Writing",
      "3 Experiments",
      "4 Contact",
      "5 Games",
      "1 About",
    ]);
  });

  it("paints every carousel item with its graphic", () => {
    const { press, lcd } = boot();
    press("navi");
    for (let i = 0; i < 5; i++) {
      const fb = lcd();
      let lit = 0;
      for (let y = 23; y < 37; y++) for (let x = 0; x < 84; x++) lit += fb.getPixel(x, y) ? 1 : 0;
      expect(lit).toBeGreaterThan(40);
      press("down");
    }
  });

  it("opens the bio from About", () => {
    const { phone, press, text } = boot();
    press("navi");
    press("navi");
    expect(phone.path).toBe("menu/about");
    expect(text()).toContain("Bio");
    press("navi");
    expect(phone.path).toBe("menu/about/bio");
    expect(text()).toMatch(/^Lachlan Heywood\. Aussie software .*\[More\]$/);
  });

  it("reads a career entry from About", () => {
    const { phone, press, text } = boot();
    press("navi");
    press("navi");
    expect(phone.path).toBe("menu/about");
    press("down");
    expect(text()).toContain("Tambo");
    press("navi");
    expect(phone.path).toBe("menu/about/tambo");
    expect(text()).toContain("Tambo, 2025-now.");
    press("c");
    expect(phone.path).toBe("menu/about");
  });

  it("lists Writing's posts; Select opens the post's page and the list stays", () => {
    const { phone, press, text, open } = boot();
    press("navi");
    press("down");
    press("navi");
    expect(text()).toContain(POSTS[0]!.row);
    press("navi");
    expect(open).toHaveBeenCalledWith({
      kind: "page",
      page: { to: "/writing/$slug", params: { slug: POSTS[0]!.slug } },
    });
    expect(phone.path).toBe("menu/writing");
  });

  it("opens the discovered experiments from the phone's menu", () => {
    const { phone, press, text, open } = boot();
    press("navi");
    for (let i = 0; i < 2; i++) press("down");
    press("navi");
    expect(phone.path).toBe("menu/experiments");
    for (const [label, slug] of [
      ["Website 2017", "hellotimber-website-2017"],
      ["Nokia 3310", "nokia-emulator"],
      ["Scatman", "scatman"],
      ["Chimera", "scatman-chimera"],
    ]) {
      expect(text()).toContain(label);
      press("navi");
      expect(open).toHaveBeenLastCalledWith({
        kind: "page",
        page: { to: "/experiments/$experimentSlug/$", params: { experimentSlug: slug } },
      });
      press("down");
    }
    expect(open).toHaveBeenCalledTimes(4);
    expect(phone.path).toBe("menu/experiments");
  });

  it("opens Contact's links", () => {
    const { phone, press, open } = boot();
    phone.navigate("menu/contact");
    press("navi");
    expect(open).toHaveBeenCalledWith({ kind: "link", href: "https://github.com/lachieh" });
    press("down");
    press("navi");
    expect(open).toHaveBeenLastCalledWith({
      kind: "link",
      href: "https://www.linkedin.com/in/lachlanh/",
    });
    expect(phone.path).toBe("menu/contact");
  });

  it("opens Chat from Contact, finds Lachlan with Search, and backs out to Contact", () => {
    const { phone, press, text } = boot();
    press("navi");
    for (let i = 0; i < 3; i++) press("down");
    press("navi");
    expect(phone.path).toBe("menu/contact");
    press("up");
    expect(text()).toContain("Chat");
    press("navi");
    expect(phone.path).toBe("menu/contact/chat");
    expect(text()).toBe("Phone number: [Search]");
    press("navi");
    expect(text()).toContain("Lachlan");
    press("c");
    press("c");
    expect(phone.path).toBe("menu/contact");
    expect(text()).toContain("Chat");
  });

  it("plays Snake II from Games", () => {
    const { phone, press, text } = boot();
    press("navi");
    press("up");
    expect(carousel(phone.screen)).toBe("5 Games");
    press("navi");
    expect(phone.path).toBe("menu/games");
    expect(text()).toContain("Snake");
    press("navi", 3000);
    expect(phone.path).toBe("menu/games/snake");
    press("navi", 3000);
    expect(text()).toBe("Snake II, score 0");
    expect(phone.path).toBe("menu/games/snake/new-game");
    press("c");
    expect(phone.path).toBe("menu/games/snake");
    press("c");
    expect(phone.path).toBe("menu/games");
    expect(text()).toContain("Snake");
  });
});

describe("reader pages", () => {
  it("wrap to three lines of the thin font", () => {
    const pages = readerPages("one two three four five six seven eight nine ten eleven twelve");
    expect(pages.flat().join(" ")).toBe(
      "one two three four five six seven eight nine ten eleven twelve",
    );
    for (const page of pages) expect(page.length).toBeLessThanOrEqual(3);
  });
  it("throw on a character the LCD can't draw", () => {
    expect(() => readerPages("2025–now")).toThrow("thin font lacks");
  });
});
