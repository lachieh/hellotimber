// Loads the @tanstack/start server-route type augmentation (`server.handlers`)
// onto createFileRoute's options — it isn't otherwise in the TS program.
import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";
import { renderSiteSitemap } from "../features/seo/sitemap-paths";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: () =>
        new Response(renderSiteSitemap(), {
          headers: { "content-type": "application/xml; charset=utf-8" },
        }),
    },
  },
});
