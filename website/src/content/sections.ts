import { ABOUT } from "./about";
import { CHAT } from "./chat";
import { CONTACT } from "./contact";
import { EXPERIMENTS } from "./experiments";
import type { Section, SectionId, TopLevelSectionId } from "./section";
import { SNAKE } from "./snake";
import { WRITING } from "./writing";

/** Every section page in menu order, including pages reached from within a section. */
export const ROUTED_SECTIONS = [
  ABOUT,
  WRITING,
  EXPERIMENTS,
  CONTACT,
  CHAT,
  SNAKE,
] as const satisfies readonly Section[];

/** The top-level sections, in the phone's carousel order. */
export const SECTIONS: readonly (Section & { readonly id: TopLevelSectionId })[] =
  ROUTED_SECTIONS.filter((section) => section.id !== "chat");

export function sectionById(id: SectionId): Section {
  return ROUTED_SECTIONS.find((section) => section.id === id)!;
}
