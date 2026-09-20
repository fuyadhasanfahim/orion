# Orion

Orion is a multi-tenant Hotel Management SaaS for the Bangladesh market.

## Repository Structure

```
orion/
├── .git/
├── dashboard/    # Next.js frontend
└── server/       # Express backend
```

This is a single Git repository containing two independent applications. The
frontend and backend each have their own `package.json`, dependencies, and
scripts, and can be run separately. **This is not a monorepo/workspace
architecture** — there is no shared root `package.json`, no workspace
configuration, and no shared build tooling between `dashboard/` and `server/`.

## Frontend Stack (`dashboard/`)

- Next.js (App Router)
- React
- TypeScript
- Tailwind CSS
- TanStack Query
- TanStack Table
- Radix UI primitives
- Framer Motion

## Backend Stack (`server/`)

- Node.js
- Express
- TypeScript
- PostgreSQL
- Prisma 7
- Better Auth
- Redis
- Zod
- Pino

## Local Development

### Backend

```bash
cd server
pnpm docker:up   # starts local PostgreSQL + Redis
pnpm dev
```

### Frontend

```bash
cd dashboard
pnpm dev
```

## Environment Configuration

Each application manages its own environment variables — there is no root
`.env` file.

```
server/.env            # local secrets, not committed
server/.env.example     # tracked reference

dashboard/.env.local    # local config, not committed
dashboard/.env.example  # tracked reference
```

Copy each `.env.example` to its real counterpart (`.env` / `.env.local`) and
fill in values for your machine before running either application.
