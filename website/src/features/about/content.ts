import { REPOSITORIES } from "../shell/links";
import type { PageEntry, PageSection } from "../sections/section";

/** A job or project: its page entry, and its row and reader text on the LCD. */
interface AboutEntry extends PageEntry {
  readonly slug: string;
  /** The LCD row, where the title doesn't fit one. */
  readonly row?: string;
  readonly lcd: string;
}

const ENTRIES: readonly AboutEntry[] = [
  {
    slug: "tambo",
    title: "tambo",
    when: "2025–now",
    body: "A generative UI SDK for React. 100+ merged PRs across the SDK, the web app, monorepo builds and security upkeep.",
    link: { href: REPOSITORIES.tambo.href },
    lcd: "tambo, 2025-now. Generative UI SDK for React. 100+ merged PRs.",
  },
  {
    slug: "cosmonic",
    title: "Cosmonic",
    when: "2024",
    body: "wasmCloud (CNCF): TypeScript libraries and tooling, the washboard UI, CI and the wasmcloud.com docs site.",
    link: { href: REPOSITORIES.wasmcloudTs.href },
    lcd: "Cosmonic, 2024. wasmCloud: TS libraries, tooling, the washboard UI, CI and docs.",
  },
  {
    slug: "real-theory",
    title: "Real Theory",
    body: "Before Cosmonic.",
    lcd: "Real Theory. Before Cosmonic.",
  },
  {
    slug: "open-source",
    title: "Open source",
    body: "Fixes in Perses (CNCF), Turborepo, Nitro and Raycast extensions, and a mise plugin for Raycast.",
    lcd: "Fixes in Perses, Turborepo, Nitro and Raycast extensions.",
  },
  {
    slug: "herdr-cmux",
    title: "herdr-plugin-cmux",
    row: "herdr cmux",
    when: "2026",
    body: "A cmux plugin for herdr.",
    link: { href: REPOSITORIES.herdrCmux.href },
    lcd: "herdr-plugin-cmux, 2026. A cmux plugin for herdr.",
  },
  {
    slug: "hellotimber",
    title: "hellotimber",
    when: "2026",
    body: "This site: a Nokia 3310 that is also a website.",
    link: { href: REPOSITORIES.source.href },
    lcd: "hellotimber, 2026. This site: a Nokia 3310 that is also a website.",
  },
];

export const ABOUT = {
  kind: "page",
  id: "about",
  label: "About",
  route: "/about",
  summary: "Engineering solutions to business problems with all the tools available.",
  description:
    "Lachlan Heywood is an Aussie software engineer in Atlanta, GA, building web tooling, SDKs and developer experience.",
  specs: [
    { label: "Based", value: "Atlanta, GA" },
    { label: "From", value: "Australia" },
    { label: "Builds", value: "Web tooling, SDKs, DX" },
    { label: "Now", value: "tambo" },
  ],
  lcd: {
    kind: "list",
    items: [
      {
        slug: "bio",
        label: "Bio",
        opens: {
          kind: "reader",
          text: "Lachlan Heywood. Aussie software engineer in Atlanta, GA. Builds web tooling, SDKs and developer experience.",
        },
      },
      ...ENTRIES.map(({ slug, title, row, lcd }) => ({
        slug,
        label: row ?? title,
        opens: { kind: "reader" as const, text: lcd },
      })),
    ],
  },
  page: [
    {
      kind: "text",
      text: "Hi, I'm Lachlan. I build software for the web and, apparently, phones. The phone on this page is a working Nokia 3310.",
    },
    {
      kind: "text",
      text: "I've spent my whole career on customer-facing products and websites: marketing sites, sales tools, consumer software and developer tooling. Along the way I've learned what it takes to build something that works for the people making the product and the people using it.",
    },
    {
      kind: "text",
      text: "I've worked from go to whoa, from talking with customers and clients all the way back up the pipeline to developer tooling, and I've kept up with the tech the whole time. These days that means a lot of AI. My first run in with AI was in 2019, back when AI mostly meant machine learning instead of LLMs, decision models and image gen models. Since then I've built open-source UI and CLI tooling, enterprise software and AI agent factories, and tidied up a fair few processes along the way.",
    },
    {
      kind: "text",
      text: "My design background gave me a good eye for detail. I care heaps about quality design, and I'm always keen to suss out the right experience for whatever I'm working on.",
    },
    { kind: "entries", entries: ENTRIES },
  ],
} as const satisfies PageSection;
