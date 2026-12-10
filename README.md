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

### First accounts and demo data

```bash
cd server
pnpm db:seed you@example.com 'a-strong-password'   # create (or promote) a Super Admin
pnpm db:seed-demo                                   # small demo hotel
pnpm db:seed-bulk owner@example.com 'password'      # a hotel with ~100 of everything
```

### Checks

```bash
cd server && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e
cd dashboard && pnpm lint && pnpm test && pnpm build
```

## Environment Configuration

For development each application has its own environment file:

```
server/.env            # local secrets, not committed
server/.env.example     # tracked reference

dashboard/.env.local    # local config, not committed
dashboard/.env.example  # tracked reference
```

Copy each `.env.example` to its real counterpart (`.env` / `.env.local`) and
fill in values for your machine before running either application.

## Running with Docker

The root `docker-compose.yml` runs the whole stack — Postgres, Redis, a
one-shot migration job, the API and the dashboard. Every setting comes from
the root `.env`; nothing is hard-coded in the images.

```bash
cp .env.example .env              # fill in URLs, secrets, SMTP…
docker compose up -d --build --wait  # build and start the stack
docker compose ps --all             # check services and the migration exit status
docker compose logs -f server     # follow the API
docker compose down               # stop (data stays in the volumes)
```

With the example URLs, open the dashboard at `http://localhost:3000` and
check API readiness at `http://localhost:5050/ready`.

`NEXT_PUBLIC_*` values are compiled into the dashboard, so change them in
`.env` and rebuild (`docker compose up -d --build dashboard`). Put a reverse
proxy with HTTPS (Caddy, Nginx or a Cloudflare Tunnel) in front of the two
published ports and set `TRUST_PROXY` to match it.

### Health checks and uptime monitoring

- `GET /health` — liveness: the API process is up.
- `GET /ready` — readiness: Postgres and Redis answer (503 otherwise).

Point a free uptime monitor (UptimeRobot, Better Stack) at
`https://<api-domain>/ready` every minute, alerting by email/Telegram.
Errors go to Sentry when `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` are set.

## Subscriptions (manual bKash for now)

1. Super Admin → **Settings**: set the bKash number, account type, plan
   prices, trial and grace lengths.
2. A hotel owner opens **Hotel → Subscription**, picks a plan, sends the
   amount by bKash and submits the TrxID.
3. Every Super Admin gets an email (and a bell alert); **Subscriptions →
   Payments to verify** shows the TrxID, sender and expected amount. Approve
   to extend the subscription (the owner is emailed), or reject with a reason.

A TrxID can only be used once. Hotels get reminders 3 days before the period
ends (bell, banner, email, SMS), keep full access for the grace period, then
become read-only until they renew. When a bKash merchant account is ready,
the Tokenized Checkout callback can call `applySubscriptionPayment` the same
way approval does.
