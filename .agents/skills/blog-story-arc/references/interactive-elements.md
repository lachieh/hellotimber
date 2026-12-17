# Interactive elements in a post

## Pick the moment

Look for a sentence the reader could discover for themselves. Put the figure
where they'd first have enough context to make a guess, before the paragraph
that gives the answer. If the figure only makes sense after the explanation,
use it there as evidence instead.

Before building, finish this sentence in the outline. "The reader can **_
and notice _**." If the action adds nothing, use the sentence, quote or still
image. If Lachie only asked for an outline, leave the idea there.

## Choose the smallest interaction that works

- **A sequence.** Use slides when the order matters. Give each slide one
  change and keep the viewpoint, labels and scale fixed. Let the reader go
  back. Two annotated stills can explain a change better than an animation.
- **A comparison.** Put short examples side by side if they fit. Otherwise
  switch between them in place. Hold the input steady when comparing tools.
  If the script and voice both changed, say so.
- **A pattern.** Start with the information someone would actually see.
  Let the reader add observations. A week of free appointments looks ordinary.
  Compare four weeks on the same grid and one missing hour stands out.
  Explain what a visitor can infer and what remains a guess.
- **A sound.** Cut to the exchange that matters. Label the speakers and the
  version, wait for Play and provide a transcript. A later recording can't
  stand in for the original without disclosing the change.
- **A rule.** Let the reader vary one input and see the consequence. Prefer
  a worked example if the other settings would just be decoration.

Use evidence Lachie can share. Mark illustrative data as such. Keep private
messages, real calendars and unrelated recording material out of the post.

## Fit the reading experience

Use a short prompt that directs attention without giving away the discovery.
Give the caption the context the reader needs to interpret the evidence.
Follow the figure with the observation in prose so a reader can skip the
interaction, read without sound or continue if the figure fails.

On heywood.dev, use the MDX `Gallery`, `GalleryItem` and `GalleryCaption` for
slides. For a custom figure, put the component and its assets beside the
post and import it from `post.mdx`. Use `Figure` from
`@heywood.dev/ui/figures/Figure` for the numbered caption and error boundary.
Keep state in a child inside that boundary. Reuse the site's controls and
StyleX tokens. A captioned gallery already supplies its own frame.

Check the first view, the change and the way back with touch and keyboard.
Keep focus visible and describe the changed state in text. Check the narrow
layout and reduced motion. Avoid autoplay, scroll capture and forced reveals.
Test the observation a reader can make, including the limits of the example.
