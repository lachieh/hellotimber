// What the homepage shows around the phone (plan 32 D8, D9, D11), derived from the route and the
// phone: there's no state of its own to drift from either.
//
//   route `/`         → spread: the highlighted carousel item's section (none at standby: intro)
//   a section route  → docked: the section's page beside the phone
//   any other route   → none (the phone isn't on it)
import type { Section, SectionId } from "../content/section";
import { sectionById } from "../content/sections";
import { sectionOfRoute } from "../features/phone/routes";

export type HomeView =
  | { readonly kind: "spread"; readonly section: Section | undefined }
  | { readonly kind: "docked"; readonly section: Section };

/** The view for route `pathname` with `highlighted` on the phone; undefined off the phone's routes. */
export function homeView(
  pathname: string,
  highlighted: SectionId | undefined,
): HomeView | undefined {
  const route = sectionOfRoute(pathname);
  if (route === undefined) return undefined;
  if (route === "home") {
    return {
      kind: "spread",
      section: highlighted === undefined ? undefined : sectionById(highlighted),
    };
  }
  return { kind: "docked", section: sectionById(route) };
}
