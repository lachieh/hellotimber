# 38. Personal inbox

Visitors text Lachlan from the portfolio Nokia, leave the site and read his reply on their
next visit in the same browser. Lachlan replies from an installed web app. The portfolio
runs at `heywood.dev`. The homelab runs `inbox.heywood.dev` independently.

## 1. Store and deliver messages

- [x] Add the `inbox` workspace. Run a single SQLite-backed Durable Object in standalone
      workerd. Keep its data directory on a persistent volume. Bundle the Worker with esbuild.
- [x] Restrict visitor requests to the portfolio origin and one random HttpOnly session.
      Authenticate owner operations with Cloudflare Access and verify the signed identity with jose.
      Rate limit sends and deduplicate retries by conversation, sender and client message ID.
- [x] Save messages and pending notifications together. Notify connected clients with
      WebSockets and deliver encrypted Web Push with `@block65/webcrypto-web-push`.
      Exercise persistence, isolation, retry and WebSocket behaviour with workerd and ws.

## 2. Read and reply from a phone

- [x] Build the React inbox with unread counts, thread history, replies, archive and block.
      Add a manifest, icons, service worker and opt-in notifications. Open the right conversation
      from a notification and keep message text off the lock screen.
- [x] Verify at desktop and mobile widths against a local Worker. Check a lost acknowledgement
      and a notification click.

## 3. Connect the portfolio

- [x] Keep Lachlan's number in the phone book and route it to the inbox. Restrict the
      persona service to Recruiter Rachel and Y2K Support. Only acknowledge a saved message.
- [x] Deliver fresh replies through the network port. Show the server transcript beside the
      Nokia and link unread replies from the rest of the site. Keep stock firmware behaviour.
- [x] Exercise the phone keys, live reply, closed-tab reply and return visit. Set canonical
      URLs, RSS and the sitemap to `heywood.dev`.

## 4. Release

- [x] Run `vp check --fix`, `vp run -r test` and the website and inbox builds.
- [ ] Verify the homelab deployment, Access protection, visitor delivery, public portfolio
      and TLS.
- [ ] Test a locked phone after installation and notification permission.
