# Experiment contract

1. Create a package in `experiments/<slug>` named `@hellotimber/experiment-<slug>`. Add
   `"hellotimber": { "experiment": true }` to its manifest. Export its entry and `./package.json`.
2. Depend on `@hellotimber/experiments` and default-export a definition. Load browser code from
   `render` and return a cleanup function for any resources you start.

   ```ts
   import { createExperimentRoute } from "@hellotimber/experiments";

   export default createExperimentRoute({
     title: "Gallery",
     row: "Gallery",
     datetime: "2026-12-01",
     summary: "An interactive gallery.",
     description: "Explore individual panels in the gallery.",
     routes: ["/", "/wall/$panel"],
     async render({ element, signal, router }) {
       const { mount } = await import("./app");
       if (!signal.aborted) return mount(element, router);
     },
   });
   ```

3. Add the package to the website's dependencies and run `mise exec -- vp install`. The gallery
   opens at `/experiments/gallery` and appears in the website and handset lists. To use another
   slug, set `slug` in the definition.

Set `datetime` to the experiment’s publication date in ISO format (`YYYY-MM-DD`). The website formats it for display.

The host calls `render` on the client. It aborts the signal and calls the cleanup when you leave
the experiment. `router.match` and `router.subscribe` expose a union of the declared route patterns
and their decoded parameters. Pass a pattern and its required params to
`router.href({ to: "/wall/$panel", params: { panel: "3" } })` or `router.navigate`. The default
routes contain only `/`. TanStack Router Core handles the path syntax and URL encoding.
