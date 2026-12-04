import { createFileRoute, Outlet, useMatches } from "@tanstack/react-router";
import { ExpFrame } from "../../components/ExperimentFrame";
import { experimentFontLinks } from "../../features/experiments/font-links";

export const Route = createFileRoute("/exp")({
  head: () => ({ links: experimentFontLinks }),
  component: ExperimentLayout,
});

/** The instrument frame around every experiment; its bar reads the experiment's `staticData`. */
function ExperimentLayout() {
  const experiment = useMatches({ select: (matches) => matches.at(-1)?.staticData.experiment });
  if (experiment === undefined) return <Outlet />;
  return (
    <ExpFrame {...experiment}>
      <Outlet />
    </ExpFrame>
  );
}
