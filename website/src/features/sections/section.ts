// A section of the homepage (plan 32 D14): one typed record that both the phone's LCD and the
// section's HTML page read, so the two can't drift apart.
import type { SiteLink } from "../shell/links";

export type TopLevelSectionId = "about" | "writing" | "experiments" | "contact" | "games";
export type GameId = "snake" | "2048" | "doom";
export type SectionId = TopLevelSectionId | "chat" | GameId;
export type SectionRoute = `/${TopLevelSectionId}` | "/contact/chat" | `/games/${GameId}`;

/** A row of a spread's spec sheet. */
export interface Spec {
  readonly label: string;
  readonly value: string;
  /** Where the value links: a page of the site, or a URL off it. */
  readonly link?: SiteLink | { readonly href: string; readonly rel?: string };
  /** A URL off the site the label links to, where the row names a thing that lives there. */
  readonly labelLink?: { readonly href: string; readonly rel?: string };
}

/** What a section shows on the LCD: reader pages of short text, or a list of items. */
export type Lcd =
  | { readonly kind: "reader"; readonly text: string }
  | { readonly kind: "list"; readonly items: readonly LcdItem[] };

/** A list row on the LCD: Select reads its text, or opens its link. */
export interface LcdItem {
  readonly slug: string;
  /** One row of the stock small font. */
  readonly label: string;
  readonly opens: { readonly kind: "reader"; readonly text: string } | LinkTarget;
}

/** What Select on a row opens: a URL off the site, in a new tab, or a page of the site. */
export type LinkTarget =
  | { readonly kind: "link"; readonly href: string }
  | { readonly kind: "page"; readonly page: SiteLink };

/** An entry's link: off the site, or to one of its pages. */
export type EntryLink =
  | { readonly href: string; readonly rel?: string }
  | { readonly page: SiteLink };

/** An entry on a section's page: a job, a project, a post. */
export interface PageEntry {
  readonly title: string;
  readonly when?: string;
  /** Publication date (`YYYY-MM-DD`), set as `<time>`. */
  readonly datetime?: string;
  readonly body: string;
  readonly link?: EntryLink;
}

/** The long form: paragraphs, entries and link lists, in order. */
export type PageBlock =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "entries"; readonly entries: readonly PageEntry[] }
  | { readonly kind: "list"; readonly items: readonly string[] }
  | { readonly kind: "specs"; readonly title?: string; readonly specs: readonly Spec[] };

interface SectionBase {
  readonly id: SectionId;
  /** The section's name: the carousel label, the contents link and the page heading. */
  readonly label: string;
  readonly route: SectionRoute;
  /** One line under the name on the spread. */
  readonly summary: string;
  /** The page's meta description. */
  readonly description: string;
  readonly specs: readonly Spec[];
}

/** A section with portfolio content and a short form for the LCD. */
export interface PageSection extends SectionBase {
  readonly kind: "page";
  readonly lcd: Lcd;
  readonly page: readonly PageBlock[];
}

/** A section with a built-in phone app and a key guide on its page. */
export interface PhoneSection extends SectionBase {
  readonly kind: "phone";
  readonly guide: readonly Spec[];
  /** The page's own blocks, shown instead of the key guide and the specs. */
  readonly page?: readonly PageBlock[];
}

export interface GameSection extends PhoneSection {
  readonly id: GameId;
  readonly route: `/games/${GameId}`;
}

export interface PackagedGameSection extends GameSection {
  readonly packageUrl: string;
}

export interface GamesSection extends SectionBase {
  readonly kind: "games";
  readonly id: "games";
  readonly route: "/games";
  readonly entries: readonly GameSection[];
}

export type Section = PageSection | PhoneSection | GamesSection;
