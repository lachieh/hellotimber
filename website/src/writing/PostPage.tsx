// A post's reading layout (plan 32 D10, D16; website/DESIGN.md "Reading layout"): the catalogue's
// running head, the post's details in the index column with the way back to the phone, and the
// post in a 68ch column. No phone docks here.
import { Link } from "@tanstack/react-router";
import type { MDXComponents } from "mdx/types";
import { useRef, type ComponentProps } from "react";
import { Masthead } from "../components/Catalogue";
import { ContentsMenu } from "../home/Contents";
import { POST_BODIES } from "./bodies";
import { PostContents } from "./PostContents";
import { POST_COMPONENTS } from "./mdx-components";
import { formatDate, type Post } from "./posts";
import { usePostFootnotes } from "./use-post-footnotes";
import { usePostSideOverlap } from "./use-post-side-overlap";
import "../components/catalogue.css";
import "./writing.css";

function PostSection({
  "data-footnotes": footnotes,
  ...props
}: ComponentProps<"section"> & { "data-footnotes"?: boolean | "" }) {
  if (footnotes === undefined) return <section {...props} />;
  return (
    <section {...props} data-footnotes="" role="doc-endnotes" aria-labelledby="footnote-label" />
  );
}

const postComponents = { ...POST_COMPONENTS, section: PostSection } satisfies MDXComponents;

function PostDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatDate(date)}</time>;
}

export function PostPage({ post }: { post: Post }) {
  const Body = POST_BODIES[post.slug]!;
  const sideRef = useRef<HTMLElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  usePostFootnotes(bodyRef, post.slug);
  usePostSideOverlap(sideRef, articleRef, post.slug);
  return (
    <div className="cat post" data-view="post">
      <Masthead>
        <ContentsMenu />
      </Masthead>
      <aside className="post-side" ref={sideRef} aria-label="About this post">
        <div className="post-side__content">
          <p className="post-back">
            <Link to="/writing">Writing</Link>
          </p>
          <dl className="cat-specs post-details">
            <div>
              <dt>Published</dt>
              <dd>
                <PostDate date={post.date} />
              </dd>
            </div>
            {post.updated !== undefined && (
              <div>
                <dt>Updated</dt>
                <dd>
                  <PostDate date={post.updated} />
                </dd>
              </div>
            )}
            <div>
              <dt>Reading</dt>
              <dd>{post.minutes} min</dd>
            </div>
          </dl>
          <PostContents headings={post.headings} />
        </div>
      </aside>
      <main className="cat-main post-main">
        <article className="post-article" data-post-article="" ref={articleRef}>
          <header className="post-header">
            <h1 className="cat-display">{post.title}</h1>
            <p className="cat-standfirst">{post.summary}</p>
          </header>
          <div className="post-body" ref={bodyRef}>
            <Body components={postComponents} />
          </div>
          <footer className="post-foot">
            <p>
              <Link to="/">Hellotimber</Link> · <Link to="/writing">More writing</Link> ·{" "}
              <a href="/rss.xml">RSS</a>
            </p>
          </footer>
        </article>
      </main>
    </div>
  );
}
