// The figures a post's MDX can use without importing them (`<LiveLcd />` …), and its links and
// headings.
import type { MDXComponents } from "mdx/types";
import type { ComponentType } from "react";
import { PostH2, PostH3 } from "../PostHeading";
import { PostLink } from "../PostLink";
import { CommitHistory } from "./CommitHistory";
import { guarded } from "./FigureBoundary";
import { Gallery, GalleryCaption, GalleryItem } from "./Gallery";
import { GoldenViewer } from "./GoldenViewer";
import { KeyReplay } from "./KeyReplay";
import { LiveLcd } from "./LiveLcd";
import { ManualVsGolden } from "./ManualVsGolden";
import { ModelHistory } from "./ModelHistory";
import { ReferenceGrid } from "./ReferenceGrid";
import { RevealScrubber } from "./RevealScrubber";
import { Screenshot } from "./Screenshot";
import { StateMachine } from "./StateMachine";
import { Tldr } from "./Tldr";

// Each component sits in its own error boundary (FigureBoundary): one that fails shows a note in
// its place and the rest of the post still renders. The prose elements (links, headings) don't.
const FIGURE_COMPONENTS = {
  CommitHistory,
  Gallery,
  GalleryItem,
  GoldenViewer,
  KeyReplay,
  LiveLcd,
  ManualVsGolden,
  ModelHistory,
  ReferenceGrid,
  RevealScrubber,
  Screenshot,
  StateMachine,
  TLDR: Tldr,
};

export const FIGURES: MDXComponents = {
  a: PostLink,
  GalleryCaption,
  h2: PostH2,
  h3: PostH3,
  ...Object.fromEntries(
    Object.entries(FIGURE_COMPONENTS).map(([name, component]) => [
      name,
      guarded(name, component as ComponentType<object>),
    ]),
  ),
};
