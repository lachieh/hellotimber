// A post's reading layout (plan 32 D10, D16; website/DESIGN.md "Reading layout"): the catalogue's
// running head, the post's details in the index column with the way back to the phone, and the
// post in a 68ch column. No phone docks here.
import * as stylex from "@stylexjs/stylex";
import { useRef } from "react";
import { Catalogue, CatalogueMain, Masthead } from "../components/Catalogue";
import { Display, Standfirst } from "../components/Display";
import { ContentsMenu } from "../home/Contents";
import { RouteLink, TextLink } from "../components/Link";
import { SpecSheet, Spec } from "../components/SpecSheet";
import { ProseBody } from "../components/Prose";
import { sideMarker } from "../components/Reading.stylex";
import { withLegacyClass } from "../legacy-class";
import { color, ease, media, page } from "../tokens.stylex";
import { POST_BODIES } from "./bodies";
import { PostContents } from "./PostContents";
import { POST_COMPONENTS } from "./mdx-components";
import { formatDate, type Post } from "./posts";
import { usePostFootnotes } from "./use-post-footnotes";
import { usePostSideOverlap } from "./use-post-side-overlap";
import "./writing.css";

const styles = stylex.create({
  page: {
    // The figure styles still read the catalogue's old variables until their conversion lands.
    "--label": page.label,
    "--margin": page.margin,
    "--gutter": page.gutter,
    gridTemplateColumns: { default: "11rem minmax(0, 1fr)", [media.narrow]: "minmax(0, 1fr)" },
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
    marginBottom: { default: null, [media.narrow]: "1.5rem" },
    fontSize: page.label,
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
    gap: { default: "1.25rem", [media.narrow]: "0.75rem" },
    maxHeight: "100%",
  },
  back: {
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
    borderBottomWidth: { default: null, [media.narrow]: 1 },
    borderBottomStyle: { default: null, [media.narrow]: "solid" },
    borderBottomColor: { default: null, [media.narrow]: color.hairline },
    fontSize: page.label,
  },
  detail: {
    display: { default: "grid", [media.narrow]: "flex" },
    gridTemplateColumns: "4.75rem minmax(0, 1fr)",
    gap: { default: "0.5rem", [media.narrow]: "0.375rem" },
    paddingTop: "0.375rem",
    paddingBottom: "0.4375rem",
    borderBottomWidth: { default: 1, [media.narrow]: 0 },
    borderStyle: { default: null, [media.narrow]: "none" },
    borderBottomStyle: { default: "solid", [media.narrow]: "none" },
    borderBottomColor: { default: color.hairline, [media.narrow]: "currentColor" },
  },
  detailValue: { fontSize: page.label, lineHeight: "1.5rem" },
  main: { zIndex: { default: 2, [media.wide]: 4 } },
  article: { display: "grid", gap: "1rem", paddingBottom: "4rem" },
  header: { display: "grid", gap: "1rem", maxWidth: "68ch", fontSize: "1.0625rem" },
  standfirst: { maxWidth: "34em" },
  body: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    maxWidth: "68ch",
    fontSize: "1.0625rem",
    gap: "1.125rem",
    marginTop: { default: "2rem", [media.narrow]: "1.25rem" },
    lineHeight: 1.6,
    textWrap: "pretty",
  },
  foot: {
    maxWidth: "68ch",
    marginTop: "3rem",
    paddingTop: "0.75rem",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.hairline,
    fontSize: "1.0625rem",
  },
  footText: { color: color.ink2, fontSize: page.label },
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
    <Catalogue style={styles.page} data-view="post">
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
          <div
            data-post-body=""
            {...withLegacyClass(stylex.props(styles.body), "post-body")}
            ref={bodyRef}
          >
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
