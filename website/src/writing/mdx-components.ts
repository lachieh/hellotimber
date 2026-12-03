// What every post's MDX can use without importing it: the prose elements and the figures any post
// might want. A figure only one post uses is imported by that post, from its own folder.
import type { MDXComponents } from "mdx/types";
import { Tldr } from "../components/Callout";
import { Gallery, GalleryCaption, GalleryItem } from "../components/Gallery";
import { Screenshot } from "../components/Screenshot";
import { PostH2, PostH3 } from "./PostHeading";
import { PostLink } from "./PostLink";

export const POST_COMPONENTS: MDXComponents = {
  a: PostLink,
  h2: PostH2,
  h3: PostH3,
  GalleryCaption,
  GalleryItem,
  Gallery,
  Screenshot,
  TLDR: Tldr,
};
