# Plan 33 · Dev editorial review

Extend the website’s dev feedback picker with editorial review for `/writing/how-i-built-a-nokia-3310`.

1. Verify the workflow with temporary source and feedback files. Exercise overlapping suggestions, saved replacements, source drift, and unsafe Markdown.
2. Add review actions to the feedback middleware. Read proposals from `.feedback/editorial-suggestions.json` and keep decisions in `.feedback/editorial-decisions.json`. Approval requires exactly one match for the original snippet in the current MDX and validates the next post before writing.
3. Add Review beside Note when the post has pending suggestions. Show the original and replacement as a deletion and insertion, the rationale, and a jump to the article passage when its visible text is supplied.
4. Run the website tests, `mise exec -- vp check --fix`, and `mise exec -- vp run website#build`. Verify review in an isolated fixture and check the production output for review code.

5. While Review is open, preview anchored proposals beside their passages. Reflect edits and rejections in the article without writing to the draft until approval.
6. Load TanStack DevTools, Feedback and Review only on the development server. Check the production bundle and confirm the feedback and review endpoints return 404.
