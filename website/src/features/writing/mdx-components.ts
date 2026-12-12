import { createElement, type ComponentProps } from "react";
import { TextLink } from "../../components/Link";
// What every post's MDX can use without importing it: the prose elements and the figures any post
// might want. A figure only one post uses is imported by that post, from its own folder.
import type { MDXComponents } from "mdx/types";
import { Callout, Tldr } from "@hellotimber/ui/figures/Callout";
import { Gallery, GalleryCaption, GalleryItem } from "@hellotimber/ui/figures/Gallery";
import { Screenshot as SharedScreenshot } from "@hellotimber/ui/figures/Screenshot";
import {
  ProseParagraph,
  ProseUl,
  ProseOl,
  ProseLi,
  ProseStrong,
  ProseBlockquote,
  ProseCode,
  ProsePre,
  ProseTable,
  ProseThead,
  ProseTh,
  ProseTd,
  ProseSup,
  ProseSection,
} from "@hellotimber/ui/layout/Prose";
import { PostH2, PostH3 } from "./PostHeading";
import { PostLink } from "./PostLink";

function Screenshot(props: ComponentProps<typeof SharedScreenshot>) {
  return createElement(SharedScreenshot, { ...props, Link: TextLink });
}

export const POST_COMPONENTS: MDXComponents = {
  p: ProseParagraph,
  ul: ProseUl,
  ol: ProseOl,
  li: ProseLi,
  strong: ProseStrong,
  blockquote: ProseBlockquote,
  code: ProseCode,
  pre: ProsePre,
  table: ProseTable,
  thead: ProseThead,
  th: ProseTh,
  td: ProseTd,
  section: ProseSection,
  sup: ProseSup,
  Callout,
  a: PostLink,
  h2: PostH2,
  h3: PostH3,
  GalleryCaption,
  GalleryItem,
  Gallery,
  Screenshot,
  TLDR: Tldr,
};
