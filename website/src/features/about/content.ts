import { REPOSITORIES } from "../shell/links";
import type { PageSection } from "../sections/section";

/** A job or project: its row on the page, and its row and reader text on the LCD. */
interface AboutEntry {
  readonly slug: string;
  readonly title: string;
  /** The LCD row, where the title doesn't fit one. */
  readonly row?: string;
  /** The row's value: when, or for Open Source, where. */
  readonly when: string;
  /** Where the title links on the page. */
  readonly href?: string;
  readonly lcd: string;
}

const WORK: readonly AboutEntry[] = [
  {
    slug: "tambo",
    title: "Tambo",
    when: "2025–now",
    href: "https://tambo.co",
    lcd: "Tambo, 2025-now. Staff founding engineer on Charming and the Tambo generative UI toolkit.",
  },
  {
    slug: "cosmonic",
    title: "Cosmonic",
    when: "2022–2025",
    href: "https://cosmonic.com",
    lcd: "Cosmonic, 2022-2025. Lead UI engineer for wasmCloud and Cosmonic's platform.",
  },
  {
    slug: "real-theory",
    title: "RealTheory",
    when: "2019–2025",
    href: "https://realtheory.io",
    lcd: "RealTheory, 2019-2025. Part-time frontend lead on a Kubernetes intelligence platform.",
  },
  {
    slug: "digitalcrafts",
    title: "DigitalCrafts",
    when: "2018–2022",
    href: "https://digitalcrafts.com",
    lcd: "DigitalCrafts, 2018-2022. Lead instructor at a coding bootcamp in Atlanta.",
  },
  {
    slug: "morrison",
    title: "Morrison",
    when: "2016–2020",
    href: "https://morrison.agency",
    lcd: "Morrison, 2016-2020. Web developer to director of development at an Atlanta agency.",
  },
  {
    slug: "freelance",
    title: "Freelance",
    when: "2011–2016",
    lcd: "Freelance, 2011-2016. Agencies in Australia, the UK and the US.",
  },
];

/** Projects outside work with Lachlan's merged pull requests, in alphabetical order so none leads. */
const UPSTREAM = [
  "Algolia",
  "Meta",
  "Microsoft",
  "Nitro",
  "Perses",
  "Raycast",
  "shadcn/ui",
  "Storybook",
  "TanStack",
  "Vercel",
  "Vimeo",
  "wasmCloud",
] as const;

const PROJECTS: readonly AboutEntry[] = [
  {
    slug: "herdr-cmux",
    title: "herdr-plugin-cmux",
    row: "herdr cmux",
    when: "2026",
    href: REPOSITORIES.herdrCmux.href,
    lcd: "herdr-plugin-cmux, 2026. A cmux plugin for herdr.",
  },
  {
    slug: "hellotimber",
    title: "hellotimber",
    when: "2026",
    href: REPOSITORIES.source.href,
    lcd: "hellotimber, 2026. This site: a Nokia 3310 that is also a website.",
  },
  {
    slug: "open-source",
    title: "Open Source",
    when: UPSTREAM.join(", "),
    lcd: `Merged PRs at ${UPSTREAM.join(", ")}.`,
  },
];

/** An entry as a stat row: its name, linked where it lives, and when. */
const row = ({ title, when, href }: AboutEntry) => ({
  label: title,
  value: when,
  ...(href === undefined ? {} : { labelLink: { href } }),
});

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
    { label: "Now", value: "Tambo" },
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
      ...[...WORK, ...PROJECTS].map(({ slug, title, row, lcd }) => ({
        slug,
        label: row ?? title,
        opens: { kind: "reader" as const, text: lcd },
      })),
    ],
  },
  page: [
    {
      kind: "text",
      text: "Hi, I'm Lachlan. I build software for the web and, apparently, phones.",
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
    { kind: "specs", title: "Work", specs: WORK.map(row) },
    { kind: "specs", title: "Projects", specs: PROJECTS.map(row) },
  ],
} as const satisfies PageSection;
