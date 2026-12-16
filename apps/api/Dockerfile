# syntax=docker/dockerfile:1
# Build the Orion API from the workspace root.
FROM node:24-slim AS api-base
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        openssl ca-certificates python3-venv libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 fonts-noto-core \
    && python3 -m venv /opt/weasyprint \
    && /opt/weasyprint/bin/pip install --no-cache-dir --only-binary=:all: weasyprint==70.0 \
    && rm -rf /var/lib/apt/lists/*
ENV PATH=/opt/weasyprint/bin:$PATH

FROM api-base AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/merchant/package.json apps/merchant/
COPY apps/admin/package.json apps/admin/
COPY apps/api/package.json apps/api/
COPY packages/ui/package.json packages/ui/
COPY packages/shared/package.json packages/shared/

FROM base AS deps
RUN pnpm --filter @orion/api install --frozen-lockfile

FROM deps AS dev
COPY apps/api apps/api
WORKDIR /repo/apps/api
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm exec prisma generate
CMD ["pnpm", "exec", "tsx", "watch", "src/server.ts"]

FROM dev AS build
RUN pnpm run build

FROM build AS migrate
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM base AS prod-deps
RUN pnpm --filter @orion/api install --frozen-lockfile --prod

FROM api-base AS runtime
ENV NODE_ENV=production PORT=5050
WORKDIR /app/apps/api
COPY --from=prod-deps --chown=node:node /repo/node_modules /app/node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/api/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
COPY --from=build --chown=node:node /repo/apps/api/prisma ./prisma
COPY --from=build --chown=node:node /repo/apps/api/prisma.config.ts ./prisma.config.ts
COPY --chown=node:node apps/api/package.json ./
USER node
EXPOSE 5050
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5050)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
