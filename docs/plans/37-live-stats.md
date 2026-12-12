# 37 — Live stats on the homepage

The homepage spread's spec sheet (Model, Display) gains rows about Lachlan that update while the
page is open. The spread is `website/src/features/home/Spread.tsx` and shares the
`packages/ui/src/layout/SpecSheet.tsx` primitives with the section pages. The homepage loader is
`website/src/routes/_home/index.tsx`.

## Rows

| Row                  | Shows                                                                                                    | Source                                                                                                | Freshness                     |
| -------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------- |
| Location             | City, region (e.g. "Atlanta, GA") with a weather icon; a tooltip gives conditions, temperature, high/low | City pushed by Home Assistant; weather from Open-Meteo (no key) for that city                         | Pushed; weather cached 30 min |
| Local time           | The time where Lachlan is, ticking                                                                       | Time zone of the pushed city (Open-Meteo geocoding returns it); clock runs in the browser             | Live                          |
| Battery              | His phone's battery level and whether it's charging                                                      | Pushed by Home Assistant                                                                              | Pushed                        |
| Last song            | Now playing, else the last listen: track and artist                                                      | ListenBrainz public API, user `lachie_h` (`/1/user/lachie_h/playing-now`, `/listens?count=1`); no key | Cached 60 s                   |
| GitHub contributions | Lifetime total                                                                                           | The contributions server data the Nokia post's chart already uses (`getContributionHistory`, hourly)  | Cached 1 h                    |

A row whose source has never answered is hidden. A row whose source fails keeps its last value.
Labels and wording are decided when the rows are built; the phone-spec framing ("Signal", "Ringtone")
is not adopted unless Lachlan asks.

## Privacy

The page is public. The server accepts only a city-level place (city, region, country) and never
stores or serves coordinates; the Home Assistant side sends the city, not GPS. The battery level
and charging flag are the only device data.

## Push API (Home Assistant → site)

`POST /api/status`, `Authorization: Bearer <STATUS_INGEST_KEY>` (env var; constant-time compare;
401 otherwise, 503 when the variable is unset). JSON body, validated, unknown fields rejected:

```json
{
  "battery": { "level": 82, "charging": false },
  "place": { "city": "Atlanta", "region": "GA", "country": "US" },
  "sentAt": "2026-12-12T01:30:00Z"
}
```

Every field is optional, so a partial push updates only what it carries. The server stamps
`receivedAt` and keeps the latest value per field. Rate limit: 60 requests per hour per key.

## Status store

One interface, `StatusStore { read(): Promise<Status | null>; write(status: Status): Promise<void> }`,
with two adapters chosen by environment:

- **File:** a JSON file on disk (`STATUS_FILE`, default `.data/status.json`, gitignored), written
  atomically (temp file + rename). Used in dev and on any self-hosted server.
- **Vercel Blob:** used when `BLOB_READ_WRITE_TOKEN` is set (Vercel production), because Vercel's
  functions have no lasting disk. Needs the `@vercel/blob` dependency (flagged for approval).

## Reading on the page

One server function returns every row's current value with its own `updatedAt`. The page renders
the server's values first, then refreshes them every 60 s while the tab is visible (Page
Visibility API), and the local clock ticks every second. No polling while hidden. Reduced motion
changes nothing here: nothing animates.

## Home Assistant plugin (its own open-source repo)

A HACS-installable custom integration, in a separate public repo, not this monorepo: a scheduled
webhook request builder. Its config flow takes a URL, an auth header, an interval and a JSON body
template (Jinja, so entities like `sensor.<phone>_battery_level` and a city from the phone's
geocoded-location sensor fill it in). It sends on the interval and on demand (a service call), and
exposes the last response status as a sensor. This repo's docs give the payload above and an
example template; the plugin knows nothing about this site.

## Tasks

1. Status store interface, file adapter, Blob adapter, tests for both (Blob mocked) in
   `website/src/features/home/live-stats/`.
2. `website/src/routes/api/status.ts` wires `POST /api/status`: auth, validation, partial merge, rate limit; tests for each.
3. Sources: ListenBrainz client, Open-Meteo geocoding + weather client (with time zone),
   contributions reuse from `website/src/posts/how-i-built-a-nokia-3310/contributions/server.ts`;
   each cached, each tested against recorded responses.
4. The stats server function and the spread rows (weather icon + tooltip, ticking clock, battery,
   song, contributions); component tests by role/label/text.
5. Docs: env vars (`STATUS_INGEST_KEY`, `STATUS_FILE`, `BLOB_READ_WRITE_TOKEN`) in `website/README.md`
   "Deployment readiness"; the payload and an example Home Assistant template.
6. The Home Assistant plugin repo (separate task, separate repo).

Verification: `vp check --fix`, `vp run website#test`, `vp run website#build`; in the browser, push a
sample status with curl to the dev server and see the rows update without a reload.
