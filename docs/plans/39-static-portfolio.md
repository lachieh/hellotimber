# 39. Static portfolio

Serve public HTML and assets from Cloudflare Pages at `heywood.dev`. Keep the private
inbox on its own deployment. Run the other APIs on the homelab at `api.heywood.dev`.

- [x] Prerender section pages, games, registered experiments, posts, RSS and sitemap with
      TanStack Start. Check static files, deep links and missing routes.
- [x] Load live stats after hydration, keep the visible-page refresh, and use the separate
      API for GitHub history and fictional SMS. Preserve the local development server.
- [x] Reuse the inbox workspace's versions of workerd, Workers types and esbuild in the
      website. Store authenticated Home Assistant updates in a SQLite Durable Object.
      Test origin handling, personal number exclusion, persistence and isolation.
- [ ] Build an amd64 API image and publish the Pages artifact. Verify the Pages preview
      and homelab service before changing DNS.
- [x] Run `vp check --fix`, website tests, the normal website build and the Pages build.
- [ ] Verify public HTTPS, redirects and chat after cutover.
