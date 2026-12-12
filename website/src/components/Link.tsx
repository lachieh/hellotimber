import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { createLink } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import type { SiteLink } from "../content/links";
import { site } from "../content/site";
import { color, ease } from "@hellotimber/instrument-ui/tokens.stylex";
import { focus } from "./focus";

const styles = stylex.create({
  link: {
    color: "inherit",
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
  bare: {
    textDecorationLine: "none",
  },
});

interface TextLinkProps extends Omit<ComponentProps<"a">, "className" | "style"> {
  /** No underline: a name or a row that is plainly a link already. */
  bare?: boolean;
  style?: StyleXStyles;
}

/** Whether `href` leaves the site: an absolute web URL anywhere but the site itself. */
export function isExternal(href: string | undefined): boolean {
  return href !== undefined && /^https?:\/\//i.test(href) && !href.startsWith(site.url);
}

/** A link off the site, or to a file: the catalogue's hairline underline, inked on hover.
 * A link off the site opens in a new tab. */
export function TextLink({ bare = false, style, ...props }: TextLinkProps) {
  const external = isExternal(props.href);
  return (
    <a
      {...(external && { target: "_blank" })}
      {...props}
      rel={external ? [props.rel, "noopener"].filter(Boolean).join(" ") : props.rel}
      {...stylex.props(focus.ring, styles.link, bare && styles.bare, style)}
    />
  );
}

/** The same link to a route of the site, typed by the router. */
export const RouteLink = createLink(TextLink);

/** The same link to a post or an experiment that a content record names. */
export function PageLink({ page, ...props }: Omit<TextLinkProps, "href"> & { page: SiteLink }) {
  return "params" in page ? (
    <RouteLink to={page.to} params={page.params} {...props} />
  ) : (
    <RouteLink to={page.to} {...props} />
  );
}
