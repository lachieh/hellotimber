import { createFileRoute } from "@tanstack/react-router";
import { ExperimentLoading } from "../../components/ExperimentFrame";
import NokiaEmulator from "../../features/experiments/nokia-emulator/NokiaEmulator";
import { phoneAssetLinks } from "../../features/phone/asset-links";
import { pageHead } from "../../seo";

const description =
  "The Nokia 3310's v6.39 firmware, reproduced pixel for pixel and running in your browser, with an inspector, world controls and a studio stage.";

export const Route = createFileRoute("/exp/nokia-emulator")({
  staticData: {
    experiment: {
      title: "Nokia 3310 emulator",
      subtitle: "stock firmware v6.39",
      writeUp: { slug: "how-i-built-a-nokia-3310", label: "How I built it" },
    },
  },
  head: () => ({
    ...pageHead({ section: "Nokia 3310 emulator", description }),
    links: phoneAssetLinks,
  }),
  // The emulator is WebGL and browser storage: the server sends the frame and this line, the
  // browser loads the rest. `head()` above still renders on the server.
  ssr: false,
  pendingComponent: () => <ExperimentLoading>Loading the emulator…</ExperimentLoading>,
  component: NokiaEmulator,
});
