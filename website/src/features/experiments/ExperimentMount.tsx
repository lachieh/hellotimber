import { reportError } from "../shell/analytics";
import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useRouter } from "@tanstack/react-router";
import {
  createExperimentPaths,
  rootRoutes,
  type ExperimentDefinition,
  type ExperimentMatch,
  type ExperimentRouter,
} from "@heywood.dev/experiments";
import { ExpFrame, ExperimentLoading } from "./ExperimentFrame";
import { CatalogueMain } from "../shell/Catalogue";
import { Display } from "@heywood.dev/ui/layout/Display";
import { SiteCatalogue } from "../shell/SiteCatalogue";

const styles = stylex.create({
  mount: { position: "relative", width: "100%", height: "100%" },
});

export function ExperimentMount({
  definition,
  basePath,
}: {
  definition: ExperimentDefinition<readonly string[]>;
  basePath: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const { history } = useRouter();
  useEffect(() => {
    const container = element.current;
    if (!container) return;
    const paths = createExperimentPaths(basePath, definition.routes ?? rootRoutes);
    let matchedPath = history.location.pathname;
    const initialMatch = paths.match(matchedPath);
    if (!initialMatch) return;

    let match = initialMatch;
    const listeners = new Set<(match: ExperimentMatch<string>) => void>();
    const unsubscribe = history.subscribe(({ location }) => {
      if (matchedPath === location.pathname) return;
      const next = paths.match(location.pathname);
      if (!next) return;
      matchedPath = location.pathname;
      match = next;
      for (const listener of listeners) listener(next);
    });
    const router: ExperimentRouter<string> = {
      basePath,
      get match() {
        return match;
      },
      href: ({ to, params }) => paths.href(to, params),
      navigate: ({ to, params, replace }) => {
        const href = paths.href(to, params);
        if (replace) history.replace(href);
        else history.push(href);
      },
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };

    const controller = new AbortController();
    let cleanup: (() => void) | void;
    void (async () => {
      try {
        cleanup = await definition.render({
          element: container,
          signal: controller.signal,
          router,
        });
        if (controller.signal.aborted) cleanup?.();
        else setStatus("ready");
      } catch (error) {
        if (controller.signal.aborted) return;
        reportError(error);
        console.error(`Failed to mount experiment at ${basePath}`, error);
        setStatus("failed");
      }
    })();

    return () => {
      controller.abort();
      unsubscribe();
      listeners.clear();
      cleanup?.();
    };
  }, [basePath, definition, history]);

  const content = (
    <>
      <div ref={element} data-experiment-mount="" {...stylex.props(styles.mount)} />
      {status === "loading" && <ExperimentLoading>Loading the experiment…</ExperimentLoading>}
      {status === "failed" && <p role="alert">The experiment failed to load.</p>}
    </>
  );
  if (definition.layout === "full-bleed") return <ExpFrame {...definition}>{content}</ExpFrame>;
  return (
    <SiteCatalogue>
      <CatalogueMain>
        <Display>{definition.title}</Display>
        {content}
      </CatalogueMain>
    </SiteCatalogue>
  );
}
