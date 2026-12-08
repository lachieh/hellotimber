import { createFileRoute } from "@tanstack/react-router";
import { ExpFrame } from "../../components/ExperimentFrame";
import { Website2017 } from "../../features/experiments/website-2017/Website2017";
import { pageHead } from "../../seo";

const description =
  "hellotimber.com as it was in July 2017: a canvas of circles that swell towards your pointer, rebuilt from its original source with live controls.";

const experiment = {
  title: "hellotimber.com",
  subtitle: "9 July 2017",
  writeUp: { slug: "how-i-built-a-nokia-3310", label: "See the related blog post" },
};

export const Route = createFileRoute("/exp/hellotimber-website-2017")({
  head: () => pageHead({ section: "hellotimber, 2017", description }),
  component: () => (
    <ExpFrame {...experiment}>
      <Website2017 />
    </ExpFrame>
  ),
});
