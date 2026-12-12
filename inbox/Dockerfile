FROM node:22-bookworm AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches/ patches/
COPY inbox/package.json inbox/
RUN pnpm --filter inbox install --frozen-lockfile --ignore-scripts
WORKDIR /app/inbox
COPY inbox/ ./
RUN pnpm run build && node -e "require('node:fs').copyFileSync(require('workerd').default, '/workerd')"

FROM node:22-bookworm-slim
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
WORKDIR /app
COPY --from=build --chmod=755 /workerd /usr/local/bin/workerd
COPY --from=build /app/inbox/dist/ dist/
COPY inbox/wrangler.json ./
COPY inbox/scripts/serve.mjs scripts/
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 8787
CMD ["node", "scripts/serve.mjs"]
