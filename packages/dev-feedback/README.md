# @heywood.dev/dev-feedback

Dev-server tools for leaving notes on a running site. A dock in the corner of the page lets you
pick an element and write a note about it; the dev server appends each note to a JSONL file for
whoever (or whatever agent) is working on the site. On a page you nominate, the dock also opens an
editorial review: suggested edits to one MDX file, previewed in place, that you approve, edit or
reject.

Nothing here knows about a router or about the site it runs in. It needs React 19 and StyleX, and
it exists only while a Vite dev server is running.

## Usage

The dev server's side is a Vite plugin:

```ts
// vite.config.ts
import { feedbackInbox, mdxInspector } from "@heywood.dev/dev-feedback/vite";

export default defineConfig({
  plugins: [
    feedbackInbox({
      inbox: "/abs/path/.feedback/inbox.jsonl",
      source: "/abs/path/content/post.mdx",
      inspect: mdxInspector({
        // Return the frontmatter block, and throw if your site wouldn't accept it.
        frontmatter: (source) => /^---\n([\s\S]*?)\n---\n/.exec(source)?.[1] ?? "",
        remarkPlugins: [],
      }),
    }),
  ],
});
```

The browser's side is one component. Render it in dev only:

```tsx
import { FeedbackPicker } from "@heywood.dev/dev-feedback";

// `review` is a selector for the element whose paragraphs and headings the suggestions are
// about. Pass it only on the page that renders `source`; leave it out everywhere else.
<FeedbackPicker review={onThePost ? "article" : undefined} />;
```

The consuming build must compile StyleX in this package's source (`@stylexjs/unplugin` does when
the package is linked into a workspace).

## What it writes

- `POST /__feedback` appends one line per note to `inbox`: the comment, the URL, the viewport and
  the picked element (selector, text, HTML, where in it the click landed). An element's `source`
  is its `data-tsd-source` attribute, which `@tanstack/devtools-vite` adds; without it the note
  still records the selector.
- `onFeedback(line)`, if given, is called with each line once it is written, so the dev server can
  tell whoever acts on the inbox without them watching the file.
- The review reads suggestions from `editorial-suggestions.json` beside the inbox and keeps
  decisions in `editorial-decisions.json`. Approving one rewrites `source`.

## What the review refuses

An edit made in the browser can change prose. It cannot add or change JSX, HTML, imports, exports,
expressions or links to unsafe destinations, and it cannot change frontmatter other than the line
a suggestion is about. Every edit is checked against the whole file with `inspect` before it is
written, and an edit that lost a race with another write to the file is rejected.

## Tests

```sh
vp run @heywood.dev/dev-feedback#test
```
