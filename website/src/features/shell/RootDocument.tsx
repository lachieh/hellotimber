import { rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { type as typography } from "@heywood.dev/ui/tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import { ClientOnly, HeadContent, Scripts } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { RETURN_VISIT_SCRIPT } from "../phone/return-visit";
import { UnreadReply } from "../contact/chat/ChatMessages";
import { personJsonLd } from "../seo/site";
import { start } from "./analytics";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { font } from "@heywood.dev/ui/tokens/font.stylex";

const PERSON_JSON_LD = personJsonLd().children;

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

export function RootDocument({ children }: { children: React.ReactNode }) {
  useStyleXHotReload();
  useEffect(() => {
    void start();
  }, []);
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
        <UnreadReply />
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
