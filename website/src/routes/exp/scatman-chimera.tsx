import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ExpFrame } from "../../exp/ExpFrame";
import { pageHead } from "../../seo";

/** The display and its data load after the frame, in their own chunk. */
const ScatmanChimera = lazy(() => import("../../exp/scatman-chimera/ScatmanChimera"));

const DESCRIPTION =
  "A music video sung entirely by a physical model of the voice: eight simulated singers, each on the 3D head that moved to make its sound.";

export const Route = createFileRoute("/exp/scatman-chimera")({
  head: () => ({
    ...pageHead({ section: "Scatman, for eight voices", description: DESCRIPTION }),
    links: [
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" as const },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap",
      },
    ],
  }),
  component: ScatmanChimeraRoute,
});

function ScatmanChimeraRoute() {
  return (
    <ExpFrame title="Scatman" subtitle="for eight simulated voices">
      <ClientOnly fallback={<p className="exp-loading">Loading the band…</p>}>
        <Suspense fallback={<p className="exp-loading">Loading the band…</p>}>
          <ScatmanChimera />
        </Suspense>
      </ClientOnly>
    </ExpFrame>
  );
}
