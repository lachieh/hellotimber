import { FeedbackPicker } from "@heywood.dev/dev-feedback";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { useLocation } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";

/** The post whose file the dev server's editorial review edits (`vite.config.ts`). */
const EDITORIAL_POST = "/writing/how-i-built-a-nokia-3310";

export default function SiteDevtools() {
  const onReviewedPost = useLocation({
    select: ({ pathname }) => pathname.replace(/\/$/, "") === EDITORIAL_POST,
  });
  return (
    <>
      <TanStackDevtools
        config={{ position: "bottom-right" }}
        plugins={[
          {
            name: "TanStack Router",
            render: <TanStackRouterDevtoolsPanel />,
          },
        ]}
      />
      <FeedbackPicker review={onReviewedPost ? "[data-post-article]" : undefined} />
    </>
  );
}
