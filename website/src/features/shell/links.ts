/** A link off the site: Lachlan's profiles and his projects' repositories. */
export interface ExternalLink {
  readonly name: string;
  /** What the link shows: a handle or a short name. */
  readonly label: string;
  readonly href: string;
  readonly rel?: string;
}

/**
 * A page linked from a content record, named as the router names
 * its route, so a link to it is checked against the routes wherever it is followed.
 */
export type SiteLink =
  | { readonly to: "/writing/$slug"; readonly params: { readonly slug: string } }
  | { readonly to: "/contact/chat" }
  | {
      readonly to: "/experiments/$experimentSlug/$";
      readonly params: { readonly experimentSlug: string; readonly _splat?: string };
    };

/** The page's path, for a full page load. */
export function sitePath(page: SiteLink): string {
  switch (page.to) {
    case "/writing/$slug":
      return `/writing/${page.params.slug}`;
    case "/experiments/$experimentSlug/$":
      return `/experiments/${page.params.experimentSlug}`;
    default:
      return page.to;
  }
}

export const PROFILES = {
  github: {
    name: "GitHub",
    label: "lachieh",
    href: "https://github.com/lachieh",
    rel: "me",
  },
  linkedin: {
    name: "LinkedIn",
    label: "/in/lachlanh",
    href: "https://www.linkedin.com/in/lachlanh/",
    rel: "me",
  },
  bluesky: {
    name: "Bluesky",
    label: "@heywood.dev",
    href: "https://bsky.app/profile/heywood.dev",
    rel: "me",
  },
  x: { name: "X", label: "@lachie_h", href: "https://x.com/lachie_h", rel: "me" },
  threads: {
    name: "Threads",
    label: "@lachie_h",
    href: "https://www.threads.com/@lachie_h",
    rel: "me",
  },
  instagram: {
    name: "Instagram",
    label: "@heywood.dev",
    href: "https://instagram.com/heywood.dev",
    rel: "me",
  },
} as const satisfies Record<string, ExternalLink>;

export const REPOSITORIES = {
  tambo: { name: "tambo", label: "tambo-ai/tambo", href: "https://github.com/tambo-ai/tambo" },
  wasmcloudTs: {
    name: "wasmCloud TS",
    label: "wasmCloud/typescript",
    href: "https://github.com/wasmCloud/typescript",
  },
  herdrCmux: {
    name: "herdr-plugin-cmux",
    label: "lachieh/herdr-plugin-cmux",
    href: "https://github.com/lachieh/herdr-plugin-cmux",
  },
  source: {
    name: "Source code",
    label: "lachieh/hellotimber",
    href: "https://github.com/lachieh/hellotimber",
  },
} as const satisfies Record<string, ExternalLink>;
