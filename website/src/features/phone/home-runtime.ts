// The homepage's phone: one runtime per document running the homepage firmware, on its own
// EEPROM (so stock-firmware state an older visit left in localStorage can't reach it).
import { sitePath, type SiteLink } from "../shell/links";
import { PEOPLE } from "../about/people";
import type { LinkTarget, SectionId } from "../sections/section";
import { hostClock, hostDate } from "@hellotimber/browser-phone/host-clock";
import type { StatusLevel } from "@hellotimber/phone-core";
import { imeiForHash } from "@hellotimber/browser-phone/imei";
import { createPortfolioNetwork } from "./network";
import {
  loadEnglishT9,
  startPhoneRuntime,
  type PhoneRuntime,
} from "@hellotimber/browser-phone/runtime";
import { hasStartedThisSession, markStarted } from "./return-visit";
import { hostStorage, scopedStorage } from "@hellotimber/browser-phone/storage";
import { homeFirmware } from "./firmware";
import { loadSiteGames, SITE_PACKAGES } from "./games";

export const HOME_STORAGE_PREFIX = "hellotimber.home/";

/** The SIM: the contacts in the phone book, so Chat's Search finds them. */
export const HOME_SIM = {
  id: "hellotimber-home",
  phoneBook: { entries: PEOPLE.map(({ name, number }) => ({ name, number })) },
};

/** Who follows the phone's links to pages of the site (the router bridge); none: a full page load. */
const siteLinkListeners = new Set<(page: SiteLink) => void>();

/** Calls `listener` for each page of the site the phone opens until the returned function is called. */
export function onSiteLink(listener: (page: SiteLink) => void): () => void {
  siteLinkListeners.add(listener);
  return () => siteLinkListeners.delete(listener);
}

/** A URL off the site opens in a new tab (a key press is the user gesture); a page navigates. */
export function openLink(target: LinkTarget): void {
  if (target.kind === "link") {
    window.open(target.href, "_blank", "noopener,noreferrer");
    return;
  }
  if (siteLinkListeners.size === 0) window.location.assign(sitePath(target.page));
  for (const listener of Array.from(siteLinkListeners)) listener(target.page);
}

/** The standby battery ladder's bars, read by the phone on every tick. Full until the site knows. */
let batteryLevel: StatusLevel = 4;

/** Sets the homepage phone's battery bars; its standby shows them on its next tick. */
export function setHomeBattery(bars: StatusLevel): void {
  batteryLevel = bars;
}

type RuntimeConfig = Parameters<typeof startPhoneRuntime>[0];

function createRuntime(english: RuntimeConfig["english"]) {
  const storage = scopedStorage(hostStorage(), HOME_STORAGE_PREFIX);
  return startPhoneRuntime({
    english,
    boot: hasStartedThisSession() ? "skip" : "animated",
    firmware: homeFirmware(openLink),
    carrier: "LACHLAN",
    storage,
    sim: HOME_SIM,
    imei: imeiForHash(__BUILD_HASH__),
    clock: hostClock,
    date: hostDate,
    network: createPortfolioNetwork({ storage, simId: HOME_SIM.id }),
    battery: () => batteryLevel,
  });
}

const gameInstalls = new Map<
  string,
  { promise: Promise<boolean>; resolve(installed: boolean): void }
>(
  SITE_PACKAGES.map(({ id }) => {
    let resolve!: (installed: boolean) => void;
    const promise = new Promise<boolean>((done) => {
      resolve = done;
    });
    return [id, { promise, resolve }] as const;
  }),
);

export function waitForHomeGame(id: SectionId): Promise<boolean> | undefined {
  return gameInstalls.get(id)?.promise;
}

let runtime: PhoneRuntime | undefined;
let loading: Promise<PhoneRuntime> | undefined;
export function loadHomeRuntime(): Promise<PhoneRuntime> {
  if (typeof window === "undefined") throw new Error("Phone runtime is client-only");
  // The games load once the phone runs, when the page is idle, and join its Games menu as each
  // arrives (Doom's package is megabytes; plan 34 Task 7).
  return (loading ??= loadEnglishT9()
    .then(createRuntime)
    .then((ready) => {
      runtime = ready;
      markStarted();
      whenIdle(() => {
        void loadSiteGames((game) => {
          ready.phone.addGames([game]);
          ready.phone.wakeLights();
          gameInstalls.get(game.manifest.id)?.resolve(true);
        }).then(() => {
          for (const install of gameInstalls.values()) install.resolve(false);
        });
      });
      return ready;
    }));
}
/** Runs `task` when the page is idle (within 2 s), or soon where the browser cannot say. */
function whenIdle(task: () => void): void {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(task, { timeout: 2000 });
  } else window.setTimeout(task, 200);
}
/** The loaded runtime; suspends (throws its loading promise) until it has loaded. */
export function getHomeRuntime(): PhoneRuntime {
  if (runtime) return runtime;
  throw loadHomeRuntime();
}
