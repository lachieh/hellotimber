FROM node:22-bookworm AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches/ patches/
COPY inbox/package.json inbox/
COPY packages/telemetry/package.json packages/telemetry/
RUN pnpm --filter inbox... install --frozen-lockfile --ignore-scripts
COPY packages/telemetry/src/ packages/telemetry/src/
WORKDIR /app/inbox
COPY inbox/ ./
ARG POSTHOG_KEY
RUN VITE_POSTHOG_KEY="$POSTHOG_KEY" pnpm run build && node -e "require('node:fs').copyFileSync(require('workerd').default, '/workerd')"

FROM node:22-bookworm-slim
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
WORKDIR /app
COPY --from=build --chmod=755 /workerd /usr/local/bin/workerd
COPY --from=build /app/inbox/dist/ dist/
COPY inbox/wrangler.json ./
COPY inbox/scripts/serve.mjs scripts/
RUN mkdir /data && chown node:node /data
USER node
ARG POSTHOG_KEY
ENV POSTHOG_KEY=$POSTHOG_KEY
EXPOSE 8787
CMD ["node", "scripts/serve.mjs"]
