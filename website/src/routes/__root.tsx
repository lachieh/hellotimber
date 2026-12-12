import { rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import { ClientOnly, HeadContent, Scripts, createRootRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { RouteNotFound } from "../components/RouteError";
import { site } from "../content/site";
import { RETURN_VISIT_SCRIPT } from "../features/phone/return-visit";
import { personJsonLd } from "../features/seo/site";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { font } from "@hellotimber/ui/tokens/font.stylex";

import globalCss from "../global.css?url";

const PERSON_JSON_LD = personJsonLd().children;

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
  notFoundComponent: RouteNotFound,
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
    fontSize: typography.body,
    lineHeight: rhythm.four,
    fontKerning: "normal",
    WebkitFontSmoothing: "antialiased",
    MozOsxFontSmoothing: "grayscale",
    overflowX: "hidden",
    overflowWrap: "break-word",
    caretColor: color.signal,
    scrollbarColor: `${color.hairline} ${color.paper}`,
  },
});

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
