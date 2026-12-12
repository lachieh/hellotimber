import { CatalogueMainContext } from "@heywood.dev/ui/layout/Display";
import { fields, rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { type as typography } from "@heywood.dev/ui/tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { use, useEffect, useId, useState, type ReactNode } from "react";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { ease, media } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { reportError } from "./analytics";
import { CatalogueMain } from "./Catalogue";
import { Display, Standfirst } from "@heywood.dev/ui/layout/Display";
import { focus } from "@heywood.dev/ui/tokens/focus";
import { RouteLink } from "./Link";
import { SiteCatalogue } from "./SiteCatalogue";

const styles = stylex.create({
  error: {
    display: "grid",
    gap: rhythm.three,
    justifyItems: "start",
    maxWidth: { default: fields.sectionMeasure, [media.narrow]: "none" },
    paddingBottom: rhythm.ten,
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: rhythm.three,
    marginTop: rhythm.step,
  },
  retry: {
    minHeight: rhythm.seven,
    paddingBlock: 0,
    paddingInline: rhythm.two,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "currentColor",
    borderRadius: 2,
    backgroundColor: "transparent",
    color: "inherit",
    fontFamily: "inherit",
    fontSize: typography.label,
    fontWeight: 600,
    lineHeight: rhythm.three,
    cursor: "pointer",
    touchAction: "manipulation",
    opacity: { default: 1, ":active": 0.6 },
  },
  detailToggle: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "inherit",
    font: "inherit",
    cursor: "pointer",
    textDecorationLine: "underline",
    textDecorationThickness: "1px",
    textDecorationColor: {
      default: `color-mix(in oklch, ${color.ink} 35%, transparent)`,
      ":hover": color.ink,
    },
    textUnderlineOffset: "0.22em",
    transitionProperty: "text-decoration-color",
    transitionDuration: "150ms",
    transitionTimingFunction: ease.out,
  },
  detail: {
    maxWidth: "100%",
    paddingTop: rhythm.two,
    fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
    fontSize: typography.label,
    lineHeight: rhythm.four,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
});

/**
 * What a route shows when its loader or its component throws (the router's default error
 * component). "Try again" runs the route's loaders again, which also clears the error.
 */
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const detailId = useId();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => reportError(error), [error]);
  return (
    <ErrorPage>
      <div role="alert" {...stylex.props(styles.error)}>
        <Display>Something broke</Display>
        <Standfirst>
          This page hit an error
          {import.meta.env.DEV && (
            <>
              {" ("}
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={detailId}
                onClick={() => setExpanded((open) => !open)}
                {...stylex.props(focus.ring, styles.detailToggle)}
              >
                see the error
              </button>
              {")"}
            </>
          )}{" "}
          and couldn't finish.
        </Standfirst>
        <div {...stylex.props(styles.actions)}>
          <button
            type="button"
            onClick={() => void router.invalidate()}
            {...stylex.props(focus.ring, styles.retry)}
          >
            Try again
          </button>
          <RouteLink to="/">Back</RouteLink>
        </div>
        {import.meta.env.DEV && (
          <pre id={detailId} hidden={!expanded} {...stylex.props(styles.detail)}>
            {error instanceof Error ? error.message : String(error)}
          </pre>
        )}
      </div>
    </ErrorPage>
  );
}

export function RouteNotFound() {
  return (
    <ErrorPage>
      <div {...stylex.props(styles.error)}>
        <Display>Not found</Display>
        <Standfirst>There's no page here.</Standfirst>
        <RouteLink to="/">Back to the phone</RouteLink>
      </div>
    </ErrorPage>
  );
}

function ErrorPage({ children }: { children: ReactNode }) {
  const inMain = use(CatalogueMainContext);
  if (inMain) return children;

  return (
    <SiteCatalogue>
      <CatalogueMain>{children}</CatalogueMain>
    </SiteCatalogue>
  );
}
