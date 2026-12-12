# heywood.dev Inbox

Open [Inbox](https://inbox.heywood.dev) and sign in through Cloudflare Access. On iPhone,
use Safari's Share menu to add Inbox to the Home Screen. Launch the installed app and
choose **Notifications** then **Turn on**. **Test alert** checks local permission and display.
To check delivery, close the app and send a message to Lachlan from the
[portfolio Nokia](https://heywood.dev/contact/chat). Tap the alert to reply.

## Hosting

Build from the repository root with `docker build -f inbox/Dockerfile -t heywood-inbox .`.
The Inbox image workflow smoke-tests the container and publishes
`ghcr.io/lachieh/heywood.dev-inbox:<commit>`. Pin the verified image digest in the homelab.
Run one container on port 8787. Mount persistent storage writable by UID 1000 at
`/data`. Stop the old instance before starting a replacement. Back up the entire volume
with a consistent snapshot, including the SQLite write-ahead logs. Keep the Worker name,
class and object name stable across releases. Changing them selects a new database.

The image uses standalone workerd with SQLite Durable Objects. Its experimental static
asset handler serves the Vite build. `GET /healthz` checks the database. Route traffic
through Cloudflare Tunnel and restrict access to the origin. The send limit uses
`CF-Connecting-IP` from Cloudflare.

| Environment                             | Value                                                        |
| --------------------------------------- | ------------------------------------------------------------ |
| `SITE_ORIGIN`                           | `https://heywood.dev`                                        |
| `INBOX_ORIGIN`                          | `https://inbox.heywood.dev`                                  |
| `ACCESS_TEAM`                           | Access team hostname, including `.cloudflareaccess.com`      |
| `ACCESS_AUD`                            | Audience of the Access application covering the owner API    |
| `OWNER_EMAIL`                           | Allowed identity in the signed Access token                  |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Base64url P-256 uncompressed public point and private scalar |
| `VAPID_SUBJECT`                         | Contact URI for push services                                |

Protect the app and `/api/admin/*` with Access. Allow the portfolio to reach
`/api/visitor/*`, including OPTIONS and WebSocket upgrades. The visitor cookie provides
access to that browser's conversation. Clearing inbox cookies loses access. The owner
API verifies the Access signature, issuer, expiry, audience and email on each request.

## Verification

Run `vp run inbox#test` from the repository root. Tests use temporary databases, loopback
sessions and generated signing keys. The provider test intercepts outbound requests.
Run `vp run inbox#build` to build both the owner app and the Worker. The website's
development server accepts `VITE_INBOX_ORIGIN` for a local visitor API.

## Telemetry

The [PostHog setup](../website/README.md#posthog) covers the owner app, the
notification service worker and the visitor and owner APIs. CI passes
`--build-arg POSTHOG_KEY` to the image build. A local image built without it
has telemetry disabled. A runtime override affects only the workerd service.

The browser reports thread opens, replies, archive and block changes, and
notification settings. The service worker reports notification display and
open attempts. The server records requests, push alarms and delivery attempts.
Keep names, transcripts, previews and drafts in `data-private` containers.
