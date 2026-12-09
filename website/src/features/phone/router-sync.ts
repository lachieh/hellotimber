import type { StockPhone } from "@hellotimber/nokia-os";
import type { SectionId, SectionRoute } from "../../content/section";
import { onRoute, phonePathOfSection, routeOfPhonePath, sectionOfRoute } from "./routes";

/**
 * What the bridge needs of the site's router. The registered router has to fit it where the bridge
 * is connected (`use-phone.ts`), so a section route that no longer exists fails the typecheck there.
 */
export interface RouterPort {
  readonly state: { readonly location: { readonly pathname: string } };
  subscribe(
    event: "onResolved",
    listener: (event: {
      readonly toLocation: { readonly pathname: string };
      readonly pathChanged: boolean;
    }) => void,
  ): () => void;
  navigate(options: { to: "/" | SectionRoute; replace?: boolean }): unknown;
}

/**
 * Two-way URL ⇄ phone sync for the homepage (plan 32 D9): entering a section on the phone goes to
 * its route. A web navigation home returns the phone to standby. Short C takes the phone
 * to the carousel, which also lives at `/`. The echo flag swallows URL-driven path changes.
 */
export function connectPhoneToRouter(
  router: RouterPort,
  phone: Pick<StockPhone, "path" | "navigate" | "on" | "wakeLights">,
  waitForGame?: (id: SectionId) => Promise<boolean> | undefined,
): () => void {
  let echo = false;
  let alignment = 0;

  const align = async (pathname: string) => {
    const request = ++alignment;
    const route = sectionOfRoute(pathname);
    if (route === undefined) return;
    // Short C has already opened the carousel by the time its navigation to / resolves.
    if (route === "home" ? phone.path === "menu" : onRoute(pathname, phone.path)) return;
    // Packaged games join the running phone asynchronously. Only the current URL may open one.
    const installed = route === "home" ? undefined : waitForGame?.(route);
    if (installed && (!(await installed) || request !== alignment)) return;
    echo = true;
    try {
      phone.navigate(route === "home" ? "standby" : phonePathOfSection(route));
      phone.wakeLights();
    } finally {
      echo = false;
    }
  };

  const unsubRouter = router.subscribe("onResolved", ({ toLocation, pathChanged }) => {
    if (pathChanged) void align(toLocation.pathname);
  });

  const unsubPhone = phone.on("pathchange", (path) => {
    if (echo || onRoute(router.state.location.pathname, path)) return;
    // Standby is a soft state (C held, power off): it doesn't add a history entry.
    void router.navigate({ to: routeOfPhonePath(path), replace: path === "standby" });
  });

  // The URL wins on load: a deep link opens the phone there (booting it first).
  void align(router.state.location.pathname);

  return () => {
    alignment++;
    unsubRouter();
    unsubPhone();
  };
}
