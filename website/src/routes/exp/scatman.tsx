import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ExpFrame } from "../../exp/ExpFrame";
import { pageHead } from "../../seo";

/** The stage and its twelve phones load after the frame, in their own chunk. */
const Scatman = lazy(() => import("../../exp/scatman/Scatman"));

const DESCRIPTION =
  "A music video for twelve Nokia 3310s: one plays the riff on its buzzer, and every other part is sung, beatboxed or trumpeted by a physical model of a voice.";

/** What the stage fetches once its code runs: the phone's model and its decoder. */
const PRELOADS = [
  "/models/nokia3310-v3.glb",
  "/draco/draco_wasm_wrapper.js",
  "/draco/draco_decoder.wasm",
];

export const Route = createFileRoute("/exp/scatman")({
  head: () => ({
    ...pageHead({ section: "Scatman, for 3310s and airways", description: DESCRIPTION }),
    links: [
      ...PRELOADS.map((href) => ({
        rel: "preload",
        href,
        as: "fetch",
        crossOrigin: "anonymous" as const,
      })),
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" as const },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap",
      },
    ],
  }),
  component: ScatmanRoute,
});

function ScatmanRoute() {
  return (
    <ExpFrame
      title="Scatman"
      subtitle="for twelve 3310s and a simulated airway"
      writeUp={{ href: "/writing/scatman-for-twelve-nokia-3310s", label: "How it works" }}
    >
      <ClientOnly fallback={<p className="exp-loading">Loading the band…</p>}>
        <Suspense fallback={<p className="exp-loading">Loading the band…</p>}>
          <Scatman />
        </Suspense>
      </ClientOnly>
    </ExpFrame>
  );
}
