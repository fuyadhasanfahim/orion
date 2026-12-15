# Orion

Orion is a multi-tenant Hotel Management SaaS for the Bangladesh market.

## Workspace

```text
apps/
  merchant/    Next.js app for hotel owners and staff
  admin/       Next.js app for Orion administrators
  api/         Express API, Prisma schema and migrations
packages/
  ui/          Shared UI, theme, app providers and account components
  shared/      API client, auth helpers, types and utilities
```

The workspace uses Node.js 24 and pnpm. The Merchant app owns hotel operations,
onboarding and invitations. The Admin app owns the platform console. Both use
the same API and authorization rules.

## Local development

```bash
pnpm install --frozen-lockfile
cp apps/api/.env.example apps/api/.env
cp apps/merchant/.env.example apps/merchant/.env.local
cp apps/admin/.env.example apps/admin/.env.local
```

After filling in the local environment files, run these commands from the
workspace root.

```bash
pnpm --filter @orion/api docker:up
pnpm --filter @orion/api prisma:migrate
pnpm --filter @orion/api prisma:generate
pnpm dev
```

```bash
pnpm --filter @orion/api db:seed-admin
pnpm --filter @orion/api db:seed-demo
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @orion/api test:e2e
```

## Running with Docker

The root Compose file starts PostgreSQL, Redis, migrations, the API, Merchant
and Admin. Copy `.env.example` to `.env` and fill in the settings first.

```bash
docker compose up -d --build --wait
docker compose ps --all
docker compose logs -f server
```

- Merchant sign-in at [localhost:3000/sign-in](http://localhost:3000/sign-in)
- Admin sign-in at [localhost:3001/sign-in](http://localhost:3001/sign-in)
- API readiness at [localhost:5050/ready](http://localhost:5050/ready)

For an existing stack, stop the old `orion-app-dashboard-1` container before
starting Merchant so it can bind port 3000. Compose keeps the existing Postgres
and Redis volumes under the same project name.

Set `FRONTEND_URL`, `ADMIN_FRONTEND_URL` and `NEXT_PUBLIC_API_URL` to their
public URLs for deployment. `CORS_ORIGIN` can override the Merchant origin.
With separate subdomains under a shared parent, set `AUTH_COOKIE_DOMAIN` to
that parent so both apps receive the session and the Admin hotel-view cookie.
Terminate HTTPS at a reverse proxy and set `TRUST_PROXY` accordingly.
Rebuild `merchant` and `admin` after changing browser-facing settings.

### Bootstrap the first Admin

Set `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` in the root `.env` for Docker
or in `apps/api/.env` for local development. Use a dedicated email and a
temporary password of at least 16 characters. With Docker, apply the
environment and migrations by starting the stack, then run:

```bash
docker compose up -d --build --wait
docker compose exec server node dist/scripts/seed-admin.js
```

For local development, run `pnpm --filter @orion/api db:seed-admin` after
applying the migrations. The command creates the account only when there
are zero Admins and the email is unused. Sign in to the Admin app, change the
temporary password, then sign in again with the new password. Remove the seed
credentials from the API environment after the initial setup.

### Health checks and uptime monitoring

- `GET /health` — liveness: the API process is up.
- `GET /ready` — readiness: Postgres and Redis answer (503 otherwise).

Point a free uptime monitor (UptimeRobot, Better Stack) at
`https://<api-domain>/ready` every minute, alerting by email/Telegram.
Errors go to Sentry when `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` are set.

## Subscriptions (manual bKash for now)

1. Admin → **Settings**: set the bKash number, account type, plan
   prices, trial and grace lengths.
2. A hotel owner opens **Hotel → Subscription**, picks a plan, sends the
   amount by bKash and submits the TrxID.
3. Every Admin gets an email (and a bell alert); **Subscriptions →
   Payments to verify** shows the TrxID, sender and expected amount. Approve
   to extend the subscription (the owner is emailed), or reject with a reason.

A TrxID can only be used once. Hotels get reminders 3 days before the period
ends (bell, banner, email, SMS), keep full access for the grace period, then
become read-only until they renew. When a bKash merchant account is ready,
the Tokenized Checkout callback can call `applySubscriptionPayment` the same
way approval does.
