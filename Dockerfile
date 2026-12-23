FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS node
FROM node AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY svelte.config.js vite.config.ts tsconfig.json ./
COPY src src
COPY static static
COPY server.mjs ./
RUN npm run check && npm run build

FROM node AS browser
RUN apt-get update && apt-get install -y --no-install-recommends chromium-headless-shell ca-certificates libheif-examples && rm -rf /var/lib/apt/lists/*

FROM browser AS checks
WORKDIR /app
COPY --from=builder /app ./
COPY --chown=node:node tests tests
ENV CHROMIUM_PATH=/usr/bin/chromium-headless-shell
USER node
RUN --network=none npm test && node tests/links.mjs && touch /tmp/passed

FROM builder AS production
COPY --from=checks /tmp/passed /tmp/passed
RUN npm prune --omit=dev --no-audit --no-fund

FROM node
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libheif-examples && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=production /app/build ./build
COPY --from=production /app/node_modules ./node_modules
COPY src/lib/server/chat-auth.js src/lib/server/owner-login.js ./src/lib/server/
COPY package.json server.mjs ./
ARG REVISION
ENV NODE_ENV=production DATA_DIR=/data PORT=8080 JOBS_PORT=8081 REVISION=${REVISION}
LABEL org.opencontainers.image.revision=${REVISION}
USER node
CMD ["node","server.mjs"]
