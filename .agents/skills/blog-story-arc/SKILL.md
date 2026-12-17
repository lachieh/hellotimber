---
name: blog-story-arc
description: Help Lachie plan or restructure a heywood.dev blog post. Turn spoken notes, threads and evidence into a five-line story and a bullet outline before drafting prose.
---

# Blog story arc

Let Lachie talk through the experience in any order. Start with what he's already
given you. As he adds material, revise the same outline and keep his corrections.
Leave the prose to him unless he asks for a draft or an edit. Use
`lachie-skills:write-good` when available.

## Find the story

Follow the sources he names. For earlier work, search `atuin threads` and read
the relevant exchanges. If using Hindsight, check which repo's memory you're
searching. Use the original conversation for his reasons and reactions, and
check what actually shipped against the code or artifact. Keep private research
links in working notes.

Write one sentence per line using Lachie's **Five Lines Story Telling** method.

1. **Situation.** What was happening at the start? Pick a specific moment.
2. **Desire.** What did he want to be able to do, and why?
3. **Conflict.** What got in the way? Find the attempt that exposed it.
4. **Change.** What did he notice or do differently because of that attempt?
5. **Result.** What happened when he tried again? How far did that get him
   toward the original desire?

Keep his words where they carry the point. If a motive, experience or outcome
is missing, leave a `> TODO:` question he can answer aloud. A working tool
alone doesn't establish what using it changed for him.

## Choose what the reader encounters first

The five lines describe what happened. Use **hook, body, subversion, payoff**
to order the telling when the material gives the reader a plausible expectation
and a specific reason to reconsider it.

- **Hook.** Open on the concrete fact or scene that raises the question the
  post will answer. Give the reader the premise up front.
- **Body.** Follow the attempt far enough for the reader to see why the
  approach made sense. Keep the details they'll need to understand the turn.
- **Subversion.** Identify what the reader might expect by now. Show the
  observation that changes that expectation and what Lachie did about it.
- **Payoff.** Return to the opening question. Let a result, exchange or
  demonstration show what changed and where the evidence ends.

If the turn needs an invented belief or a deliberately withheld answer, skip
it. A straightforward explanation can lead with the answer and show how it
works. Let the material determine the section lengths and headings.

## Give every post a TL;DR

Plan a one-paragraph TL;DR for the top of every post. Follow the example in
`website/src/posts/how-i-built-a-nokia-3310/post.mdx`. In Lachie's words, say
what he wanted, what he built or found, and why it mattered to him. Give
the result away. Leave the reader a reason to try the example.

When drafting, make `<TLDR>` the first visible block after the frontmatter
and imports. Leave a blank line on each side of the paragraph inside the
tags. The site supplies the label. The frontmatter summary appears
under the title as well as in the index and feed. Read it, the TL;DR and the
opening together. Give each a different job.

## Plan the figures

When a reader could hear a difference, compare versions or discover a pattern,
read [Interactive elements in a post](references/interactive-elements.md).
Use it to decide whether a still, a few slides or a working example would help
and where to place it in the story.

## Hand back an outline

Give the five lines, then a bullet outline in reading order. Use the beats as
planning labels when helpful. Under each proposed heading, place the specific
quote, example, clip or figure where it earns its place. Say what it shows.
Keep build history only where it explains a decision or consequence.

End with the open questions that would change the arc, starting with the most
consequential one. Let Lachie answer in his own order.
