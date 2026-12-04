import type { PageEntry, PageSection } from "./section";

const ENTRIES = [
  {
    slug: "nokia-emulator",
    title: "Nokia 3310 emulator",
    row: "Nokia 3310",
    when: "Firmware v6.39",
    body: "Explore the original phone menus and games in a working browser emulator.",
    link: { page: { to: "/exp/nokia-emulator" }, label: "Open the emulator" },
  },
  {
    slug: "hellotimber-website-2017",
    title: "Hellotimber website, 2017",
    row: "Website 2017",
    when: "9 July 2017",
    datetime: "2017-07-09",
    body: "An earlier version of this site, rebuilt from the original source. Move the pointer to make the circles grow.",
    link: { page: { to: "/exp/hellotimber-website-2017" }, label: "Open the 2017 website" },
  },
] as const satisfies readonly (PageEntry & { readonly slug: string; readonly row: string })[];

export const EXPERIMENTS = {
  kind: "page",
  id: "experiments",
  label: "Experiments",
  route: "/experiments",
  summary: "Interactive recreations you can try in your browser.",
  description:
    "Try Lachlan Heywood's Nokia 3310 emulator and the interactive Hellotimber website from July 2017.",
  specs: ENTRIES.map(({ title }, index) => ({ label: String(index + 1), value: title })),
  lcd: {
    kind: "list",
    items: ENTRIES.map(({ slug, row, link }) => ({
      slug,
      label: row,
      opens: { kind: "page", page: link.page } as const,
    })),
  },
  page: [{ kind: "entries", entries: ENTRIES }],
} as const satisfies PageSection;
