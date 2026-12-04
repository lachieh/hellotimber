import { createFileRoute, Outlet, useMatches } from "@tanstack/react-router";
import { Home } from "../../features/home/Home";
import { useHighlightedSection, useRouterSync } from "../../features/phone/use-phone";
import { homeView } from "../../features/home/view";
import { phoneAssetLinks } from "../../features/phone/asset-links";

export const Route = createFileRoute("/_home")({
  head: () => ({ links: phoneAssetLinks }),
  component: HomeLayout,
});

// The handset mounts here, once, and must never remount: `<Home>` stays the same element across
// `/`, `/about` and every other child route, and only the `<Outlet />` inside it changes. Don't
// key this layout by the pathname or move the phone into a child route (integration-notes §3).
function HomeLayout() {
  // The page that is rendered, not the one a navigation is still loading.
  const pathname = useMatches({ select: (matches) => matches.at(-1)?.pathname ?? "/" });
  const highlighted = useHighlightedSection();
  useRouterSync();
  return (
    <Home view={homeView(pathname, highlighted)}>
      <Outlet />
    </Home>
  );
}
