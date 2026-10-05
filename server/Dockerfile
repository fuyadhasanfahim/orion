# syntax=docker/dockerfile:1
# Orion API. Built from ./server; run with the root docker-compose.yml.
# No configuration is baked in — every setting comes from the environment
# at run time (root .env via docker compose).

FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app

# Full install (with dev tools) for compiling and for running migrations.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-server,target=/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
# prisma generate reads prisma.config.ts, which wants a URL; it never connects.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm exec prisma generate \
    && pnpm run build

# One-shot job: apply pending migrations, then exit (compose runs it before the API).
FROM build AS migrate
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# Production dependencies only.
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-server,target=/pnpm/store pnpm install --frozen-lockfile --prod

FROM node:24-slim AS runtime
ENV NODE_ENV=production PORT=5050
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 5050
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5050)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
