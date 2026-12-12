#!/bin/sh
set -eu
: "${STATUS_INGEST_KEY:?Missing STATUS_INGEST_KEY}"
umask 077
bindings=$(mktemp)
printf 'STATUS_INGEST_KEY=%s\n' "$STATUS_INGEST_KEY" > "$bindings"
if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  printf 'ANTHROPIC_API_KEY=%s\n' "$ANTHROPIC_API_KEY" >> "$bindings"
fi
if [ -n "${POSTHOG_KEY:-}" ]; then
  printf 'POSTHOG_KEY=%s\n' "$POSTHOG_KEY" >> "$bindings"
fi
unset STATUS_INGEST_KEY ANTHROPIC_API_KEY POSTHOG_KEY
exec workerd serve wrangler.json --env-file "$bindings" --data-dir /data -s 'http=*:8787'
