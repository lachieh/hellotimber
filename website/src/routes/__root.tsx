import { ClientOnly, HeadContent, Link, Scripts, createRootRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { site } from "../content/site";
import { RETURN_VISIT_SCRIPT } from "../phone/return-visit";
import { personJsonLd } from "../seo";

import appCss from "../styles.css?url";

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
        href: appCss,
      },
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

/** Any URL that isn't a page (plan 32 D15: the old `/menu/...` ones too, with no redirects). */
function NotFound() {
  return (
    <main className="not-found">
      <h1>Not found</h1>
      <p>There's no page here.</p>
      <p>
        <Link to="/">Back to the phone</Link>
      </p>
    </main>
  );
}

const SiteDevtools = __SITE_DEVTOOLS__ ? lazy(() => import("../dev/SiteDevtools")) : null;

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    // The return-visit script marks <html> before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: RETURN_VISIT_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: PERSON_JSON_LD }} />
        <HeadContent />
      </head>
      <body>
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
