import { TextLink as StyledTextLink, type TextLinkProps } from "@hellotimber/ui/text-link";
import { createLink } from "@tanstack/react-router";
import type { SiteLink } from "../content/links";
import { site } from "../content/site";

/** Whether `href` leaves the site: an absolute web URL anywhere but the site itself. */
export function isExternal(href: string | undefined): boolean {
  return href !== undefined && /^https?:\/\//i.test(href) && !href.startsWith(site.url);
}

/** A link off the site, or to a file: the catalogue's hairline underline, inked on hover.
 * A link off the site opens in a new tab. */
export function TextLink(props: TextLinkProps) {
  const external = isExternal(props.href);
  return (
    <StyledTextLink
      {...(external && { target: "_blank" })}
      {...props}
      rel={external ? [props.rel, "noopener"].filter(Boolean).join(" ") : props.rel}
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
