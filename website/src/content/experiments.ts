import experiments from "virtual:experiments";
import type { PageSection } from "./section";

const entries = Array.from(experiments, ([slug, definition]) => ({
  slug,
  title: definition.title,
  row: definition.row,
  when: definition.when,
  datetime: definition.datetime,
  body: definition.description,
  link: {
    page: { to: "/experiments/$experimentSlug/$", params: { experimentSlug: slug } } as const,
    label: `Open ${definition.title}`,
  },
}));

export const EXPERIMENTS = {
  kind: "page",
  id: "experiments",
  label: "Experiments",
  route: "/experiments",
  summary: "Interactive experiments you can try in your browser.",
  description:
    "Play Lachlan Heywood's interactive experiments, from a Nokia 3310 emulator to simulated singers.",
  specs: entries.map(({ title }, index) => ({ label: String(index + 1), value: title })),
  lcd: {
    kind: "list",
    items: entries.map(({ slug, row, link }) => ({
      slug,
      label: row,
      opens: { kind: "page", page: link.page } as const,
    })),
  },
  page: [{ kind: "entries", entries: entries }],
} as const satisfies PageSection;
