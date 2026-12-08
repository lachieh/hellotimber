import * as stylex from "@stylexjs/stylex";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { use, type ReactNode } from "react";
import { media, page } from "../tokens.stylex";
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
  detail: {
    maxWidth: "100%",
    paddingTop: "0.75rem",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "currentColor",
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
  return (
    <ErrorPage>
      <div role="alert" {...stylex.props(styles.error)}>
        <Display>Something broke</Display>
        <Standfirst>This page hit an error and couldn't finish.</Standfirst>
        <div {...stylex.props(styles.actions)}>
          <button
            type="button"
            onClick={() => void router.invalidate()}
            {...stylex.props(focus.ring, styles.retry)}
          >
            Try again
          </button>
          <RouteLink to="/">Back to the phone</RouteLink>
        </div>
        {import.meta.env.DEV && (
          <pre {...stylex.props(styles.detail)}>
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
