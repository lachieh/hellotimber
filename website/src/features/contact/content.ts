import { PROFILES } from "../shell/links";
import { CHAT, LACHLAN_NUMBER } from "./chat/content";
import type { PageSection } from "../sections/section";

const LINKS = [PROFILES.github, PROFILES.linkedin, PROFILES.bluesky, PROFILES.x];
const HOURS = "Generally reachable 9-5 ET; LinkedIn lands anytime.";

export const CONTACT = {
  kind: "page",
  id: "contact",
  label: "Contact",
  route: "/contact",
  summary: "GitHub, LinkedIn, Bluesky and X, or a text from the phone.",
  description: "Reach Lachlan Heywood on GitHub, LinkedIn, Bluesky or X.",
  specs: [
    { label: "GitHub", value: "lachieh" },
    { label: "LinkedIn", value: "lachlanh" },
    { label: "Bluesky", value: "heywood.dev" },
    { label: "Hours", value: "9-5 ET" },
  ],
  lcd: {
    kind: "list",
    items: [
      ...LINKS.map((link) => ({
        slug: link.name.toLowerCase(),
        label: link.name,
        opens: { kind: "link", href: link.href } as const,
      })),
      { slug: "hours", label: "Hours", opens: { kind: "reader", text: HOURS } },
    ],
  },
  page: [
    { kind: "links", links: LINKS },
    {
      kind: "entries",
      entries: [
        {
          title: CHAT.label,
          body: `Text Lachlan from the phone at ${LACHLAN_NUMBER}.`,
          link: { page: { to: CHAT.route } },
        },
      ],
    },
    { kind: "text", text: `${HOURS} He's in Atlanta, on US Eastern time.` },
  ],
} as const satisfies PageSection;
