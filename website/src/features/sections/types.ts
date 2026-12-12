/** Site-wide metadata for SEO/JSON-LD. */
export interface SiteMeta {
  /** The canonical origin of the site, without a trailing slash */
  url: string;
  /** The name of the site */
  name: string;
  /** The person the site represents */
  authorName: string;
  /** The job title of the person */
  jobTitle: string;
  /** The default meta description for the site */
  description: string;
  /** A short one-liner for the home head + JSON-LD */
  tagline: string;
  /** Social profile URLs for JSON-LD */
  sameAs: string[];
}
