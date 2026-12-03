import type { PageSection } from "./section";

const ENTRIES = [
  {
    slug: "nokia-emulator",
    title: "Nokia 3310 emulator",
    row: "Nokia 3310",
    when: "Firmware v6.39",
    body: "Explore the original phone menus and games in a working browser emulator.",
    link: { href: "/exp/nokia-emulator", label: "Open the emulator" },
  },
  {
    slug: "hellotimber-website-2017",
    title: "Hellotimber website, 2017",
    row: "Website 2017",
    when: "9 July 2017",
    datetime: "2017-07-09",
    body: "An earlier version of this site, rebuilt from the original source. Move the pointer to make the circles grow.",
    link: { href: "/exp/hellotimber-website-2017", label: "Open the 2017 website" },
  },
];

export const EXPERIMENTS = {
  kind: "page",
  id: "experiments",
  label: "Experiments",
  route: "/experiments",
  summary: "A Nokia 3310 emulator and a recreation of Hellotimber from 2017.",
  description:
    "Try Lachlan Heywood's Nokia 3310 emulator and the interactive Hellotimber website from July 2017.",
  specs: ENTRIES.map(({ title }, index) => ({ label: String(index + 1), value: title })),
  lcd: {
    kind: "list",
    items: ENTRIES.map(({ slug, row, link }) => ({
      slug,
      label: row,
      opens: { kind: "link", href: link.href } as const,
    })),
  },
  page: [{ kind: "entries", entries: ENTRIES }],
} as const satisfies PageSection;
