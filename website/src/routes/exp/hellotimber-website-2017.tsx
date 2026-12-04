import { createFileRoute } from "@tanstack/react-router";
import { Website2017 } from "../../features/experiments/website-2017/Website2017";
import { pageHead } from "../../seo";

const description =
  "hellotimber.com as it was in July 2017: a canvas of circles that swell towards your pointer, rebuilt from its original source with live controls.";

export const Route = createFileRoute("/exp/hellotimber-website-2017")({
  staticData: {
    experiment: {
      title: "hellotimber.com",
      subtitle: "9 July 2017",
      writeUp: { href: "/writing/how-i-built-a-nokia-3310", label: "See the related blog post" },
    },
  },
  head: () => pageHead({ section: "hellotimber, 2017", description }),
  component: Website2017,
});
