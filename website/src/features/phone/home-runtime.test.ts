// @vitest-environment jsdom
import * as nokia from "@hellotimber/nokia-os";
import { afterEach, expect, it, vi } from "vite-plus/test";
import {
  getHomeRuntime,
  HOME_SIM,
  HOME_STORAGE_PREFIX,
  loadHomeRuntime,
  onSiteLink,
  openLink,
  waitForHomeGame,
} from "./home-runtime";
const { audioStart } = vi.hoisted(() => ({ audioStart: vi.fn() }));
vi.mock("@hellotimber/nokia-kit/t9-english", async () => {
  const { createT9Dictionary } = await import("@hellotimber/nokia-os");
  return { englishT9: createT9Dictionary("english", "#0\nhello\nworld") };
});
vi.mock("@hellotimber/phone-screen", async (original) => ({
  ...(await original<typeof import("@hellotimber/phone-screen")>()),
  createScreenRenderer: () => ({
    canvas: document.createElement("canvas"),
    version: 0,
    render() {},
  }),
}));
const { loadSiteGames } = vi.hoisted(() => ({
  loadSiteGames: vi.fn(async (_add: (game: unknown) => void) => {}),
}));
vi.mock("./games", () => ({ loadSiteGames, SITE_PACKAGES: [{ id: "2048" }] }));
vi.mock("@hellotimber/browser-phone/stock-sound", () => ({
  WebAudioSound: class {
    muted = false;
    phoneNow = 0;
    start = audioStart;
    change() {}
  },
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("creates one homepage runtime on its own EEPROM, with the personas' SIM and reduced-motion boot, then adds the site's games to it when idle", async () => {
  vi.stubGlobal("__BUILD_HASH__", "test");
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  vi.stubGlobal("fetch", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const idle: (() => void)[] = [];
  vi.stubGlobal("requestIdleCallback", (task: () => void) => idle.push(task));
  localStorage.setItem("nokia-os/settings", "an older visit's stock EEPROM");
  const createPhone = vi.spyOn(nokia, "createFirmwarePhone");
  const runtime = await loadHomeRuntime();
  expect(await loadHomeRuntime()).toBe(runtime);
  expect(getHomeRuntime()).toBe(runtime);
  expect(createPhone).toHaveBeenCalledOnce();
  const [firmware, config] = createPhone.mock.calls[0]!;
  expect(firmware).toMatchObject({ tree: expect.any(Array) });
  expect(config).toMatchObject({
    sim: HOME_SIM,
    boot: "skip",
    imei: expect.stringMatching(/^35\d{13}$/),
    t9: { english: expect.anything() },
  });
  expect(config).not.toHaveProperty("games");
  // The phone runs before any game loads; then they load once, each added to the running phone.
  expect(loadSiteGames).not.toHaveBeenCalled();
  idle.forEach((task) => task());
  expect(loadSiteGames).toHaveBeenCalledOnce();
  const addGames = vi.spyOn(runtime.phone, "addGames").mockImplementation(() => {});
  const game = { manifest: { id: "2048" } };
  loadSiteGames.mock.calls[0]![0](game);
  expect(addGames).toHaveBeenCalledWith([game]);
  await expect(waitForHomeGame("2048")).resolves.toBe(true);
  // The site's own mute setting and the older visit's key aside, everything is the phone's.
  const keys = Object.keys(localStorage).filter(
    (key) => key !== "nokia-os/settings" && key !== "hellotimber.settings",
  );
  expect(keys.length).toBeGreaterThan(0);
  expect(keys.filter((key) => !key.startsWith(HOME_STORAGE_PREFIX))).toEqual([]);
  expect(runtime.describe(runtime.phone.screen)).not.toBe("");
  expect(audioStart).not.toHaveBeenCalled();
  runtime.input("navi", "down");
  expect(audioStart).toHaveBeenCalledOnce();
});

it("boots the first time in a tab and starts on standby after a reload", async () => {
  vi.stubGlobal("__BUILD_HASH__", "test");
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  vi.stubGlobal("requestIdleCallback", vi.fn());
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  sessionStorage.clear();

  const startInNewDocument = async () => {
    vi.resetModules();
    const { loadHomeRuntime } = await import("./home-runtime");
    const runtime = await loadHomeRuntime();
    const screen = runtime.describe(runtime.phone.screen);
    runtime.stop();
    return screen;
  };

  expect(await startInNewDocument()).toBe("Switching on");
  expect(await startInNewDocument()).toMatch(/^Standby: LACHLAN/);

  sessionStorage.clear();
  expect(await startInNewDocument()).toBe("Switching on");
});

it("opens links off the site in a new tab and hands its own pages to the router", () => {
  const open = vi.fn();
  vi.stubGlobal("open", open);
  const follow = vi.fn();
  const stop = onSiteLink(follow);
  openLink({ kind: "link", href: "https://github.com/lachieh" });
  expect(open).toHaveBeenCalledWith("https://github.com/lachieh", "_blank", "noopener,noreferrer");
  const post = { to: "/writing/$slug", params: { slug: "how-i-built-a-nokia-3310" } } as const;
  openLink({ kind: "page", page: post });
  expect(follow).toHaveBeenCalledWith(post);
  expect(open).toHaveBeenCalledOnce();
  stop();
});
