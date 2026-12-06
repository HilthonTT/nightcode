# The nightcode API server. Build from the repo root:
#   docker build -t nightcode-server .
# Run database migrations before starting a new version:
#   docker run --env-file .env nightcode-server bun run --cwd packages/database db:deploy
FROM oven/bun:1 AS base
WORKDIR /app

# Install dependencies first so code changes reuse this layer.
COPY package.json bun.lock tsconfig.base.json ./
COPY packages/cli/package.json packages/cli/
COPY packages/database/package.json packages/database/
COPY packages/server/package.json packages/server/
COPY packages/shared/package.json packages/shared/
RUN bun install --frozen-lockfile --ignore-scripts

COPY packages/database packages/database
COPY packages/shared packages/shared
COPY packages/server packages/server
# prisma generate only needs a well-formed URL, not a reachable database.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    bun run --cwd packages/database db:generate

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
USER bun

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD bun -e "fetch('http://localhost:' + (process.env.PORT ?? 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Bun receives SIGTERM directly and shuts down gracefully.
CMD ["bun", "run", "packages/server/src/main.ts"]
