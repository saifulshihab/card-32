# Game server image. Build from the repository root:
#   docker build -f apps/server/Dockerfile -t card-32-server .
# Run with at least ALLOWED_ORIGINS set to the web app's origin:
#   docker run -p 5000:5000 -e ALLOWED_ORIGINS=https://your-web-app.example card-32-server

FROM node:24-alpine AS build
WORKDIR /repo
COPY . .
# Install the pnpm version pinned in package.json's "packageManager" field (e.g. pnpm@12.26.0).
RUN npm install -g "$(node -p "require('./package.json').packageManager")"
RUN pnpm install --frozen-lockfile
RUN pnpm exec turbo run build --filter=@card-32/server
# The bundle already contains the workspace packages; this keeps only dist/ and npm runtime deps.
RUN pnpm --filter @card-32/server deploy --prod /out

FROM node:24-alpine
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=5000
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" || exit 1
# Fastify handles SIGTERM via main.ts: clients are told, sockets close, then the process exits.
CMD ["node", "dist/main.mjs"]
