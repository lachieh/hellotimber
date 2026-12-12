import { PROFILES, type ExternalLink } from "../shell/links";
import { CHAT } from "./chat/content";
import type { PageSection } from "../sections/section";

const LINKS = [
  PROFILES.github,
  PROFILES.linkedin,
  PROFILES.bluesky,
  PROFILES.x,
  PROFILES.threads,
  PROFILES.instagram,
];
/** A profile as a spec row: its short name, linking to the profile. */
const profile = (link: ExternalLink) => ({
  label: link.name,
  value: link.label,
  link: { href: link.href, rel: link.rel },
});
const TXT = { label: "Txt", value: "Nokia 3310", link: { to: CHAT.route } } as const;
const HOURS = "Generally reachable 9-5 ET; LinkedIn lands anytime.";

export const CONTACT = {
  kind: "page",
  id: "contact",
  label: "Contact",
  route: "/contact",
  summary: "GitHub, LinkedIn, Bluesky, X, Threads and Instagram, or a text from the phone.",
  description: "Reach Lachlan Heywood on GitHub, LinkedIn, Bluesky, X, Threads or Instagram.",
  specs: [...[PROFILES.github, PROFILES.linkedin, PROFILES.bluesky].map(profile), TXT],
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
  page: [{ kind: "specs", specs: [...LINKS.map(profile), TXT] }],
} as const satisfies PageSection;
