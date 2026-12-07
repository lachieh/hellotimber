// The homepage's URL ⇄ phone map (plan 32 D9, D11). Nested pages match their own menu paths.
// Standby and the carousel use `/`. The router bridge (`router-sync.ts`) uses this map.
import type { ScreenModel } from "@hellotimber/phone-core";
import type { SectionId, SectionRoute, TopLevelSectionId } from "../../content/section";
import { ROUTED_SECTIONS, SECTIONS, sectionById } from "../../content/sections";

/** Where landing on a section's route opens the phone. */
export function phonePathOfSection(id: SectionId): string {
  return `menu${sectionById(id).route}`;
}

/** `/about/` → `/about`; `/` stays. */
function canonical(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** The section a route shows, `home` for `/`; undefined for a route the phone isn't on. */
export function sectionOfRoute(pathname: string): SectionId | "home" | undefined {
  const path = canonical(pathname);
  if (path === "/") return "home";
  return ROUTED_SECTIONS.find((section) => section.route === path)?.id;
}

/** The section whose top-level item has `slug`. */
function sectionOfSlug(slug: string): TopLevelSectionId | undefined {
  return SECTIONS.find((section) => section.id === slug)?.id;
}

/** The section at carousel position `menuNumber` (1-based). */
function sectionOfMenuNumber(menuNumber: number): TopLevelSectionId | undefined {
  return SECTIONS[menuNumber - 1]?.id;
}

/** The section the phone path `path` is inside (`menu/about/tambo` → about). */
export function topLevelSectionOfPhonePath(path: string): TopLevelSectionId | undefined {
  const [root, slug] = path.split("/");
  return root === "menu" && slug !== undefined ? sectionOfSlug(slug) : undefined;
}

/** What the phone is showing, as far as the page around it cares. */
export interface PhoneState {
  readonly path: string;
  readonly screen: ScreenModel;
}

/**
 * The section the phone has highlighted: the carousel's item, or the section it's inside;
 * undefined at standby, off or booting.
 */
export function highlightedSection(phone: PhoneState | undefined): SectionId | undefined {
  if (phone === undefined) return undefined;
  if (phone.screen.kind === "menu-carousel") return sectionOfMenuNumber(phone.screen.menuNumber);
  return topLevelSectionOfPhonePath(phone.path);
}

// Children follow their parent in menu order. Match them first.
const deepestSectionsFirst = [...ROUTED_SECTIONS].reverse();

/** The route of phone path `path`: its section's, else `/` (standby, the carousel). */
export function routeOfPhonePath(path: string): "/" | SectionRoute {
  return (
    deepestSectionsFirst.find(({ route }) => {
      const menuPath = `menu${route}`;
      return path === menuPath || path.startsWith(`${menuPath}/`);
    })?.route ?? "/"
  );
}

/** Whether `pathname` is the route of phone path `path`. */
export function onRoute(pathname: string, path: string): boolean {
  return canonical(pathname) === routeOfPhonePath(path);
}
