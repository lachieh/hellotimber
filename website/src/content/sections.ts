import { ABOUT } from "./about";
import { CHAT } from "./chat";
import { CONTACT } from "./contact";
import { EXPERIMENTS } from "./experiments";
import { GAMES } from "./games";
import type { Section, SectionId } from "./section";
import { WRITING } from "./writing";

/** The top-level sections, in the phone's carousel order. */
export const SECTIONS = [ABOUT, WRITING, EXPERIMENTS, CONTACT, GAMES] as const;

/** Every section page in menu order, including pages reached from within a section. */
export const ROUTED_SECTIONS = SECTIONS.flatMap((section): readonly Section[] => {
  if (section.id === CONTACT.id) return [section, CHAT];
  if (section.kind === "games") return [section, ...section.entries];
  return [section];
});

export function sectionById(id: SectionId): Section {
  return ROUTED_SECTIONS.find((section) => section.id === id)!;
}
