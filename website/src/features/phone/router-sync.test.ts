import { createFirmwarePhone, createMemoryStorage } from "@hellotimber/nokia-os";
import type { Phone, PhoneKey } from "@hellotimber/phone-core";
import { homeFirmware } from "./firmware";
import { describe, expect, it } from "vite-plus/test";
import { connectPhoneToRouter, type RouterPort } from "./router-sync";
import { highlightedSection } from "./routes";

// ── minimal fake router: subscribe/navigate/state, navigations recorded ──
interface ResolvedEvent {
  toLocation: { pathname: string };
  pathChanged: boolean;
}

function fakeRouter(initialPathname: string) {
  const listeners = new Set<(e: ResolvedEvent) => void>();
  const fake = {
    state: { location: { pathname: initialPathname } },
    navigations: [] as Parameters<RouterPort["navigate"]>[0][],
    subscribe(_ev: "onResolved", cb: (e: ResolvedEvent) => void): () => void {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    navigate(opts: Parameters<RouterPort["navigate"]>[0]): Promise<void> {
      fake.navigations.push(opts);
      fake.settle(opts.to); // a real router resolves then fires onResolved
      return Promise.resolve();
    },
    /** Simulate a settled navigation (also used for back/forward). */
    settle(pathname: string): void {
      const changed = fake.state.location.pathname !== pathname;
      fake.state.location = { pathname };
      // Snapshot so a listener disconnecting during dispatch cannot skip siblings.
      // oxlint-disable-next-line no-useless-spread
      for (const cb of [...listeners]) cb({ toLocation: { pathname }, pathChanged: changed });
    },
  };
  return fake;
}

/** A homepage phone at standby; `press` sends a key and lets it settle. */
function homePhone(on = true) {
  const lights = { display: false, keypad: false };
  const phone = createFirmwarePhone(
    homeFirmware(() => {}),
    {
      carrier: "LACHLAN",
      boot: "skip",
      storage: createMemoryStorage(),
      t9: {},
      lights: {
        change: ({ light, on }) => {
          lights[light] = on;
        },
      },
    },
  );
  let now = 0;
  const wait = (ms: number) => {
    const end = now + ms;
    while (now < end) phone.tick(++now);
  };
  const press = (key: PhoneKey) => {
    phone.send({ type: "down", key });
    wait(50);
    phone.send({ type: "up", key });
    wait(1000);
  };
  phone.tick(0);
  if (on) {
    phone.send({ type: "down", key: "power" });
    wait(1000);
    phone.send({ type: "up", key: "power" });
    wait(1000);
  }
  return { phone, press, wait, lights };
}

function connect(
  router: ReturnType<typeof fakeRouter>,
  phone: ReturnType<typeof homePhone>["phone"],
): () => void {
  return connectPhoneToRouter(router, phone);
}

const carouselItem = (phone: Phone) =>
  phone.screen.kind === "menu-carousel" ? phone.screen.label : phone.screen.kind;

describe("connectPhoneToRouter", () => {
  it("opens the phone at a deep link's section, even from off", () => {
    const router = fakeRouter("/experiments");
    const { phone, wait } = homePhone(false);
    connect(router, phone);
    wait(3000);
    expect(phone.path).toBe("menu/experiments");
    expect(router.navigations).toEqual([]);
  });

  it("wakes both lights on external navigation and restarts the keypress timeout", () => {
    const router = fakeRouter("/");
    const { phone, press, wait, lights } = homePhone();
    connect(router, phone);
    wait(20_000);
    expect(lights).toEqual({ display: false, keypad: false });

    router.settle("/contact");
    expect(phone.path).toBe("menu/contact");
    expect(lights).toEqual({ display: true, keypad: true });
    wait(12_000);
    expect(lights).toEqual({ display: true, keypad: true });

    router.settle("/about");
    wait(12_000);
    expect(lights).toEqual({ display: true, keypad: true });
    wait(4_000);
    expect(lights).toEqual({ display: false, keypad: false });

    press("down");
    expect(lights).toEqual({ display: true, keypad: true });
    wait(15_000);
    expect(lights).toEqual({ display: false, keypad: false });
  });

  it("syncs Games and Snake both ways", () => {
    const router = fakeRouter("/games/snake");
    const { phone, press, wait } = homePhone();
    connect(router, phone);
    wait(3000);
    expect(phone.path).toBe("menu/games/snake");
    expect(router.navigations).toEqual([]);
    press("c");
    expect(phone.path).toBe("menu/games");
    expect(router.state.location.pathname).toBe("/games");
    press("navi");
    expect(phone.path).toBe("menu/games/snake");
    expect(router.state.location.pathname).toBe("/games/snake");
    router.settle("/games");
    expect(phone.path).toBe("menu/games");
    router.settle("/games/snake");
    expect(phone.path).toBe("menu/games/snake");
  });

  it("syncs Contact and Chat both ways", () => {
    const router = fakeRouter("/contact/chat");
    const { phone, press } = homePhone();
    connect(router, phone);
    expect(phone.path).toBe("menu/contact/chat");
    press("c");
    expect(phone.path).toBe("menu/contact");
    expect(router.state.location.pathname).toBe("/contact");
    press("navi");
    expect(phone.path).toBe("menu/contact/chat");
    expect(router.state.location.pathname).toBe("/contact/chat");
    router.settle("/contact");
    expect(phone.path).toBe("menu/contact");
    router.settle("/contact/chat");
    expect(phone.path).toBe("menu/contact/chat");
  });

  it("goes to a section's route when the phone enters it, and stays there inside it", () => {
    const router = fakeRouter("/");
    const { phone, press } = homePhone();
    connect(router, phone);
    press("navi");
    expect(router.navigations).toEqual([]);
    press("navi");
    expect(router.navigations).toEqual([{ to: "/about", replace: false }]);
    press("down");
    press("navi");
    expect(phone.path).toBe("menu/about/tambo");
    expect(router.navigations).toHaveLength(1);
  });

  it("returns to / when C leaves a section, the carousel on its item", () => {
    const router = fakeRouter("/about");
    const { phone, press } = homePhone();
    connect(router, phone);
    press("c");
    expect(router.navigations).toEqual([{ to: "/", replace: false }]);
    expect(carouselItem(phone)).toBe("About");
  });

  it.each(["/writing", "/contact/chat", "/games/snake"])(
    "returns the phone to standby when the URL goes from %s to /",
    (section) => {
      const router = fakeRouter(section);
      const { phone, press } = homePhone();
      connect(router, phone);
      expect(phone.path).toBe(`menu${section}`);
      router.settle("/");
      expect(highlightedSection(phone)).toBeUndefined();
      expect(phone.screen.kind).toBe("standby");
      press("navi");
      expect(carouselItem(phone)).toBe("About");
      expect(router.navigations).toEqual([]);
    },
  );

  it("replaces the entry when the phone drops to standby", () => {
    const router = fakeRouter("/writing");
    const { phone, press, wait } = homePhone();
    connect(router, phone);
    phone.send({ type: "down", key: "c" });
    wait(2000);
    phone.send({ type: "up", key: "c" });
    wait(100);
    expect(phone.path).toBe("standby");
    expect(highlightedSection(phone)).toBeUndefined();
    press("navi");
    expect(carouselItem(phone)).toBe("About");
    expect(router.navigations).toEqual([{ to: "/", replace: true }]);
  });

  it("leaves the phone alone on a route it isn't on", () => {
    const router = fakeRouter("/");
    const { phone } = homePhone();
    connect(router, phone);
    router.settle("/writing/how-i-built-a-nokia-3310");
    expect(phone.path).toBe("standby");
  });

  it("stops syncing once disconnected", () => {
    const router = fakeRouter("/");
    const { phone, press } = homePhone();
    const disconnect = connect(router, phone);
    disconnect();
    router.settle("/about");
    expect(phone.path).toBe("standby");
    press("navi");
    press("navi");
    expect(router.navigations).toEqual([]);
  });
});
