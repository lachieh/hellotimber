import * as stylex from "@stylexjs/stylex";
import { ClientOnly, HeadContent, Scripts, createRootRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { RouteLink } from "../components/Link";
import { site } from "../content/site";
import { RETURN_VISIT_SCRIPT } from "../features/phone/return-visit";
import { personJsonLd } from "../seo";
import { color, font } from "../tokens.stylex";

import globalCss from "../global.css?url";

const PERSON_JSON_LD = JSON.stringify(personJsonLd());

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: site.name,
      },
      {
        name: "description",
        content: site.tagline,
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: globalCss,
      },
      // A build appends the components' StyleX CSS to global.css; the dev server serves it here.
      ...(import.meta.env.DEV ? [{ rel: "stylesheet", href: "/virtual:stylex.css" }] : []),
      {
        rel: "preload",
        href: "/fonts/archivo-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "icon",
        href: "/favicon.svg",
        type: "image/svg+xml",
      },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
});

const styles = stylex.create({
  html: {
    minHeight: "100%",
    colorScheme: "light",
    accentColor: color.signal,
  },
  body: {
    minHeight: "100%",
    margin: 0,
    backgroundColor: color.paper,
    color: color.ink,
    fontFamily: font.sans,
    fontSize: "1rem",
    lineHeight: 1.5,
    fontKerning: "normal",
    WebkitFontSmoothing: "antialiased",
    MozOsxFontSmoothing: "grayscale",
    overflowX: "hidden",
    overflowWrap: "break-word",
    caretColor: color.signal,
    scrollbarColor: `${color.hairline} ${color.paper}`,
  },
  notFound: {
    maxWidth: "40rem",
    marginBlock: "4rem",
    marginInline: "auto",
    paddingInline: "1.5rem",
  },
  notFoundTitle: {
    marginBottom: "1rem",
    fontSize: "2rem",
    fontWeight: 600,
    letterSpacing: "-0.015em",
  },
});

/** Any URL that isn't a page (plan 32 D15: the old `/menu/...` ones too, with no redirects). */
function NotFound() {
  return (
    <main {...stylex.props(styles.notFound)}>
      <h1 {...stylex.props(styles.notFoundTitle)}>Not found</h1>
      <p>There's no page here.</p>
      <p>
        <RouteLink to="/">Back to the phone</RouteLink>
      </p>
    </main>
  );
}

/** In dev, StyleX's CSS is refetched as components change (a build has it in global.css). */
function useStyleXHotReload() {
  useEffect(() => {
    if (import.meta.env.DEV) void import("virtual:stylex:runtime");
  }, []);
}

const SiteDevtools = __SITE_DEVTOOLS__ ? lazy(() => import("../dev/SiteDevtools")) : null;

function RootDocument({ children }: { children: React.ReactNode }) {
  useStyleXHotReload();
  return (
    // The return-visit script marks <html> before hydration.
    <html lang="en" suppressHydrationWarning {...stylex.props(styles.html)}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: RETURN_VISIT_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: PERSON_JSON_LD }} />
        <HeadContent />
      </head>
      <body {...stylex.props(styles.body)}>
        {children}
        {SiteDevtools !== null && (
          <ClientOnly>
            <Suspense fallback={null}>
              <SiteDevtools />
            </Suspense>
          </ClientOnly>
        )}
        <Scripts />
      </body>
    </html>
  );
}
