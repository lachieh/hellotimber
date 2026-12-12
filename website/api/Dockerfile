FROM node:22-bookworm AS certs
FROM debian:bookworm-slim
COPY --from=certs /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
WORKDIR /app
COPY --chmod=755 dist/workerd /usr/local/bin/workerd
COPY dist/worker.mjs wrangler.json ./
COPY --chmod=755 serve.sh ./
RUN mkdir /data && chown 1000:1000 /data
USER 1000:1000
ARG POSTHOG_KEY
ENV POSTHOG_KEY=$POSTHOG_KEY
EXPOSE 8787
ENTRYPOINT ["/app/serve.sh"]
