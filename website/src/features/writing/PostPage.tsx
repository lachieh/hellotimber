import { fields, rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
// A post's reading layout (plan 32 D10, D16; website/DESIGN.md "Reading layout"): the catalogue's
// running head, the post's details in the index column with the way back to the phone, and the
// post in a 68ch column. No phone docks here.
import * as stylex from "@stylexjs/stylex";
import { useRef } from "react";
import { Catalogue, CatalogueMain, Masthead } from "../../components/Catalogue";
import { ContentsMenu } from "../../components/Contents";
import { Display, Standfirst } from "@hellotimber/ui/layout/Display";
import { RouteLink, TextLink } from "../../components/Link";
import { SpecSheet, Spec } from "@hellotimber/ui/layout/SpecSheet";
import { ProseBody } from "@hellotimber/ui/layout/Prose";
import { sideMarker } from "@hellotimber/ui/layout/Reading.stylex";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { ease, media, page } from "@hellotimber/ui/tokens/rhythm.stylex";
import { POST_BODIES } from "./bodies";
import { PostContents } from "./PostContents";
import { POST_COMPONENTS } from "./mdx-components";
import { formatDate } from "../../content/date";
import type { Post } from "./posts";
import { usePostFootnotes } from "./use-post-footnotes";
import { usePostSideOverlap } from "./use-post-side-overlap";

const styles = stylex.create({
  page: {
    gridTemplateColumns: {
      default: `${fields.index} minmax(0, 1fr)`,
      [media.narrow]: "minmax(0, 1fr)",
    },
    gridTemplateRows: "auto 1fr",
    gridTemplateAreas: {
      default: '"head head" "side main"',
      [media.narrow]: '"head" "side" "main"',
    },
    counterReset: "figure",
    "::before": {
      content: { default: null, [media.wide]: '""' },
      gridArea: { default: null, [media.wide]: "side" },
      position: { default: null, [media.wide]: "sticky" },
      top: { default: null, [media.wide]: 0 },
      zIndex: { default: null, [media.wide]: 3 },
      height: { default: null, [media.wide]: "calc(100svh - 0.5rem)" },
      marginTop: { default: null, [media.wide]: "-1.5rem" },
      marginRight: { default: null, [media.wide]: `calc(-1 * ${page.gutter})` },
      marginLeft: { default: null, [media.wide]: `calc(-1 * ${page.margin})` },
      pointerEvents: { default: null, [media.wide]: "none" },
      backgroundColor: { default: null, [media.wide]: color.paper },
      opacity: {
        default: null,
        [media.wide]: {
          default: null,
          ":has(> aside[data-content-overlap]):not(:has(> aside :focus-visible))": 0,
        },
      },
      transitionProperty: {
        default: null,
        [media.wide]: { default: "opacity", ":has(> aside :focus-visible)": "none" },
        [media.reducedMotion]: "none",
      },
      transitionDuration: {
        default: null,
        [media.wide]: { default: "300ms", ":has(> aside :focus-visible)": "0s" },
        [media.reducedMotion]: "0s",
      },
      transitionTimingFunction: {
        default: null,
        [media.wide]: { default: ease.out, ":has(> aside :focus-visible)": "ease" },
        [media.reducedMotion]: "ease",
      },
    },
  },
  side: {
    gridArea: "side",
    position: { default: "sticky", [media.narrow]: "static" },
    top: "1.5rem",
    height: { default: "calc(100svh - 3rem)", [media.narrow]: "auto" },
    marginBottom: { default: null, [media.narrow]: rhythm.four },
    fontSize: typography.label,
    zIndex: { default: null, [media.wide]: 5 },
    pointerEvents: { default: null, [media.wide]: "none" },
    opacity: {
      default: null,
      [media.wide]: { default: null, "[data-content-overlap]:not(:has(:focus-visible))": 0 },
    },
    transitionProperty: {
      default: null,
      [media.wide]: { default: "opacity", ":has(:focus-visible)": "none" },
      [media.reducedMotion]: "none",
    },
    transitionDuration: {
      default: null,
      [media.wide]: { default: "300ms", ":has(:focus-visible)": "0s" },
      [media.reducedMotion]: "0s",
    },
    transitionTimingFunction: {
      default: null,
      [media.wide]: { default: ease.out, ":has(:focus-visible)": "ease" },
      [media.reducedMotion]: "ease",
    },
  },
  sideContent: {
    display: "grid",
    gridTemplateRows: { default: "auto auto minmax(0, 1fr)", [media.narrow]: "none" },
    gap: { default: rhythm.three, [media.narrow]: rhythm.two },
    maxHeight: "100%",
  },
  back: {
    display: "block",
    lineHeight: rhythm.three,
    minBlockSize: rhythm.three,
    textBoxTrim: { default: "trim-start", [media.narrow]: "none" },
    textBoxEdge: "cap alphabetic",
    fontWeight: 600,
    pointerEvents: {
      default: null,
      [media.wide]: {
        default: "auto",
        [stylex.when.ancestor(":is([data-content-overlap]):not(:has(:focus-visible))", sideMarker)]:
          "none",
      },
    },
    "::before": { content: '"← "' },
  },
  details: {
    display: { default: null, [media.narrow]: "flex" },
    flexWrap: { default: null, [media.narrow]: "wrap" },
    rowGap: { default: null, [media.narrow]: 0 },
    columnGap: { default: null, [media.narrow]: "1.25rem" },
    boxShadow: {
      default: null,
      [media.narrow]: `inset 0 1px ${color.ink}, inset 0 -1px ${color.hairline}`,
    },
    fontSize: typography.label,
  },
  detail: {
    display: { default: "grid", [media.narrow]: "flex" },
    gridTemplateColumns: "4.75rem minmax(0, 1fr)",
    gap: rhythm.step,
    paddingBlock: rhythm.step,
    boxShadow: { default: `inset 0 -1px ${color.hairline}`, [media.narrow]: "none" },
  },
  detailValue: { fontSize: typography.label, lineHeight: rhythm.three },
  main: { zIndex: { default: 2, [media.wide]: 4 } },
  article: { display: "grid", gap: rhythm.three, paddingBottom: rhythm.ten },
  header: {
    display: "grid",
    gap: rhythm.three,
    maxWidth: fields.bodyMeasure,
    fontSize: typography.reading,
  },
  standfirst: { maxWidth: "34em" },
  body: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    maxWidth: fields.bodyMeasure,
    fontSize: typography.reading,
    gap: rhythm.three,
    marginTop: { default: rhythm.six, [media.narrow]: rhythm.three },
    lineHeight: rhythm.five,
  },
  foot: {
    maxWidth: fields.bodyMeasure,
    marginTop: rhythm.eight,
    paddingTop: rhythm.two,
    boxShadow: `inset 0 1px ${color.hairline}`,
    fontSize: typography.reading,
  },
  footText: { color: color.ink2, fontSize: typography.label, lineHeight: rhythm.three },
});

function PostDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatDate(date)}</time>;
}

export function PostPage({ post }: { post: Post }) {
  const Body = POST_BODIES[post.slug]!;
  const sideRef = useRef<HTMLElement>(null);
  const sideContentRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  usePostFootnotes(bodyRef, post.slug);
  usePostSideOverlap(sideRef, sideContentRef, articleRef, post.slug);
  return (
    <Catalogue style={styles.page}>
      <Masthead>
        <ContentsMenu />
      </Masthead>
      <aside {...stylex.props(sideMarker, styles.side)} ref={sideRef} aria-label="About this post">
        <div ref={sideContentRef} {...stylex.props(styles.sideContent)}>
          <p>
            <RouteLink to="/writing" style={styles.back} data-post-side-item="">
              Writing
            </RouteLink>
          </p>
          <SpecSheet style={styles.details}>
            <Spec term="Published" style={styles.detail} valueStyle={styles.detailValue}>
              <PostDate date={post.date} />
            </Spec>
            {post.updated !== undefined && (
              <Spec term="Updated" style={styles.detail} valueStyle={styles.detailValue}>
                <PostDate date={post.updated} />
              </Spec>
            )}
            <Spec term="Reading" style={styles.detail} valueStyle={styles.detailValue}>
              {post.minutes} min
            </Spec>
          </SpecSheet>
          <PostContents headings={post.headings} />
        </div>
      </aside>
      <CatalogueMain style={styles.main}>
        <article {...stylex.props(styles.article)} data-post-article="" ref={articleRef}>
          <header {...stylex.props(styles.header)}>
            <Display>{post.title}</Display>
            <Standfirst style={styles.standfirst}>{post.summary}</Standfirst>
          </header>
          <div data-post-body="" {...stylex.props(styles.body)} ref={bodyRef}>
            <ProseBody>
              <Body components={POST_COMPONENTS} />
            </ProseBody>
          </div>
          <footer {...stylex.props(styles.foot)}>
            <p {...stylex.props(styles.footText)}>
              <RouteLink to="/">Hellotimber</RouteLink> ·{" "}
              <RouteLink to="/writing">More writing</RouteLink> ·{" "}
              <TextLink href="/rss.xml">RSS</TextLink>
            </p>
          </footer>
        </article>
      </CatalogueMain>
    </Catalogue>
  );
}
