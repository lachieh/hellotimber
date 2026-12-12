import { TextLink as StyledTextLink, type TextLinkProps } from "@hellotimber/ui/text-link";
import { createLink } from "@tanstack/react-router";
import type { SiteLink } from "./links";
import type { Spec } from "../sections/section";
import { site } from "../../app/site";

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

/** A spec sheet row's value: a link to the page it names, or its text. */
export function SpecValue({ spec }: { spec: Spec }) {
  const { link } = spec;
  if (link === undefined) return spec.value;
  if ("href" in link)
    return (
      <TextLink href={link.href} rel={link.rel}>
        {spec.value}
      </TextLink>
    );
  return <PageLink page={link}>{spec.value}</PageLink>;
}
