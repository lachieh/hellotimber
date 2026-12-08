import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ExpFrame, ExperimentLoading } from "../../components/ExperimentFrame";
import { pageHead } from "../../seo";

/** The display and its data load after the frame, in their own chunk. */
const ScatmanChimera = lazy(
  () => import("../../features/experiments/scatman-chimera/ScatmanChimera"),
);

const description =
  "A music video sung entirely by a physical model of the voice: eight simulated singers, each on the 3D head that moved to make its sound.";

const experiment = { title: "Scatman", subtitle: "for eight simulated voices" };

const loading = <ExperimentLoading>Loading the band…</ExperimentLoading>;

export const Route = createFileRoute("/exp/scatman-chimera")({
  head: () => pageHead({ section: "Scatman, for eight voices", description }),
  component: () => (
    <ExpFrame {...experiment}>
      <ClientOnly fallback={loading}>
        <Suspense fallback={loading}>
          <ScatmanChimera />
        </Suspense>
      </ClientOnly>
    </ExpFrame>
  ),
});
