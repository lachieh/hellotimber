import * as stylex from "@stylexjs/stylex";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { use, useId, useState, type ReactNode } from "react";
import { color, ease, media, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { CatalogueMain, CatalogueMainContext } from "./Catalogue";
import { Display, Standfirst } from "./Display";
import { focus } from "./focus";
import { RouteLink } from "./Link";
import { SiteCatalogue } from "./SiteCatalogue";

const styles = stylex.create({
  error: {
    display: "grid",
    gap: "1rem",
    justifyItems: "start",
    maxWidth: { default: "42rem", [media.narrow]: "none" },
    paddingBottom: "4rem",
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "1.25rem",
    marginTop: "0.5rem",
  },
  retry: {
    minHeight: "2.5rem",
    paddingBlock: 0,
    paddingInline: "0.75rem",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "currentColor",
    borderRadius: 2,
    backgroundColor: "transparent",
    color: "inherit",
    fontFamily: "inherit",
    fontSize: page.label,
    fontWeight: 600,
    lineHeight: 1,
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
    paddingTop: "0.75rem",
    fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
    fontSize: page.label,
    lineHeight: 1.5,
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
