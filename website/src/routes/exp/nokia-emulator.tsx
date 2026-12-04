import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ExpFrame, ExperimentLoading } from "../../components/ExperimentFrame";
import { experimentFontLinks } from "../../experiments/font-links";
import { phoneAssetLinks } from "../../features/phone/asset-links";
import { pageHead } from "../../seo";

const NokiaEmulator = lazy(() => import("../../experiments/nokia-emulator/NokiaEmulator"));
const description =
  "The Nokia 3310's v6.39 firmware, reproduced pixel for pixel and running in your browser, with an inspector, world controls and a studio stage.";

export const Route = createFileRoute("/exp/nokia-emulator")({
  head: () => ({
    ...pageHead({ section: "Nokia 3310 emulator", description }),
    links: [...phoneAssetLinks, ...experimentFontLinks],
  }),
  component: NokiaEmulatorRoute,
});

function NokiaEmulatorRoute() {
  const loading = <ExperimentLoading>Loading the emulator…</ExperimentLoading>;
  return (
    <ExpFrame
      title="Nokia 3310 emulator"
      subtitle="stock firmware v6.39"
      writeUp={{ href: "/writing/how-i-built-a-nokia-3310", label: "How I built it" }}
    >
      <ClientOnly fallback={loading}>
        <Suspense fallback={loading}>
          <NokiaEmulator />
        </Suspense>
      </ClientOnly>
    </ExpFrame>
  );
}
