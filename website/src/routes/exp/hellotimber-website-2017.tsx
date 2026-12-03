import { createFileRoute } from "@tanstack/react-router";
import { ExpFrame } from "../../exp/ExpFrame";
import { Website2017 } from "../../exp/website-2017/Website2017";
import { pageHead } from "../../seo";

const DESCRIPTION =
  "hellotimber.com as it was in July 2017: a canvas of circles that swell towards your pointer, rebuilt from its original source with live controls.";

export const Route = createFileRoute("/exp/hellotimber-website-2017")({
  head: () => ({
    ...pageHead({ section: "hellotimber, 2017", description: DESCRIPTION }),
    links: [
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" as const },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap",
      },
    ],
  }),
  component: Website2017Route,
});

function Website2017Route() {
  return (
    <ExpFrame
      title="hellotimber.com"
      subtitle="9 July 2017"
      writeUp={{ href: "/writing/how-i-built-a-nokia-3310", label: "See the related blog post" }}
    >
      <Website2017 />
    </ExpFrame>
  );
}
