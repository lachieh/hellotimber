import * as stylex from "@stylexjs/stylex";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { use } from "react";
import { page } from "../tokens.stylex";
import { CatalogueMainContext } from "./Catalogue";
import { Display, Standfirst } from "./Display";
import { focus } from "./focus";
import { RouteLink } from "./Link";

const styles = stylex.create({
  // It renders wherever a route would have: in the homepage's column, in the instrument frame or
  // as the whole page. So it takes the colours and the type of where it lands.
  error: { display: "grid", gap: "1rem", justifyItems: "start", maxWidth: "40rem" },
  // Outside the catalogue's column nothing gives it a margin.
  alone: { marginBlock: "4rem", marginInline: "auto", paddingInline: "1.5rem" },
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
  // The catalogue's underline is ink; here it has to show on the instrument frame too.
  home: { textDecorationColor: "currentColor" },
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
  const inMain = use(CatalogueMainContext);
  return (
    <div role="alert" {...stylex.props(styles.error, !inMain && styles.alone)}>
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
        <RouteLink to="/" style={styles.home}>
          Back to the phone
        </RouteLink>
      </div>
      {import.meta.env.DEV && (
        <pre {...stylex.props(styles.detail)}>
          {error instanceof Error ? error.message : String(error)}
        </pre>
      )}
    </div>
  );
}
