import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ExpFrame, ExperimentLoading } from "../../components/ExperimentFrame";
import { pageHead } from "../../seo";

/** The stage and its twelve phones load after the frame, in their own chunk. */
const Scatman = lazy(() => import("../../features/experiments/scatman/Scatman"));

const description =
  "A music video for twelve Nokia 3310s: one plays the riff on its buzzer, and every other part is sung, beatboxed or trumpeted by a physical model of a voice.";

const experiment = {
  title: "Scatman",
  subtitle: "for twelve 3310s and a simulated airway",
  writeUp: { slug: "scatman-for-twelve-nokia-3310s", label: "How it works" },
};

/** What the stage fetches once its code runs: the phone's model and its decoder. */
const PRELOADS = [
  "/models/nokia3310-v3.glb",
  "/draco/draco_wasm_wrapper.js",
  "/draco/draco_decoder.wasm",
];

const loading = <ExperimentLoading>Loading the band…</ExperimentLoading>;

export const Route = createFileRoute("/exp/scatman")({
  head: () => ({
    ...pageHead({ section: "Scatman, for 3310s and airways", description }),
    links: PRELOADS.map((href) => ({
      rel: "preload",
      href,
      as: "fetch",
      crossOrigin: "anonymous" as const,
    })),
  }),
  component: () => (
    <ExpFrame {...experiment}>
      <ClientOnly fallback={loading}>
        <Suspense fallback={loading}>
          <Scatman />
        </Suspense>
      </ClientOnly>
    </ExpFrame>
  ),
});
