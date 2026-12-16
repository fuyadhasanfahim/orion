# Orion

Orion is a hotel management SaaS for Bangladesh. Merchant handles hotel operations. Admin handles platform management. Both use the same NestJS API, PostgreSQL database and Redis cache.

| Path | App |
| --- | --- |
| `apps/api` | NestJS API and Prisma migrations |
| `apps/merchant` | Merchant dashboard |
| `apps/admin` | Admin dashboard |
| `packages` | Shared UI and API code |

## Run locally

Install Docker with Compose Watch support and Make. Run these commands from the repository root.

```sh
make init
make dev
```

`make init` creates missing env files from the examples. Dev starts the three apps, PostgreSQL and Redis in Docker, applies migrations, and watches source files. Dev emails are printed in the API log when email delivery is unconfigured.

| Command | Action |
| --- | --- |
| `make dev` | Start dev with hot reload in the foreground |
| `make dev-down` or `make dev down` | Stop dev |
| `make prod` | Build and start the production stack on your machine |
| `make prod-down` or `make prod down` | Stop prod |
| `make down` | Stop both stacks and keep their data |

Open [Merchant](http://localhost:3000/sign-in), [Admin](http://localhost:3001/sign-in) or [API readiness](http://localhost:5050/ready). Both stacks use the same ports by default, so stop one before starting the other. They use separate database and Redis volumes. The prod stack retains the `orion-app` Compose project name and its existing volumes.

## Environment files

| File | Used by |
| --- | --- |
| `apps/api/.env.local` | Dev API, dev database settings, and SMTP for both stacks |
| `apps/admin/.env.local` | Dev Admin |
| `apps/merchant/.env.local` | Dev Merchant |
| Root `.env` | Production Compose settings and document branding for both Compose stacks |

Each app has a matching `.env.example`. The root example configures the whole production stack. Keep real secrets in the local env files or the deployment platform's Variables panel.

Set `ORION_COMPANY_NAME` to the English software company name and `ORION_COMPANY_WEBSITE` to its public HTTP(S) website. Merchant uses them in the footer on receipts, invoices, and report exports. Recreate the Merchant container after editing these runtime variables.

### Required per app

| App | Values |
| --- | --- |
| API | `DATABASE_URL`, `REDIS_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `FRONTEND_URL`, `CORS_ORIGIN` |
| Admin | `NEXT_PUBLIC_API_URL` |
| Merchant | `NEXT_PUBLIC_API_URL` |

Compose supplies **the container URLs** for PostgreSQL and Redis. The URLs in the API's `.env.local` are for running the API directly on the host. Set `ADMIN_FRONTEND_URL` for a deployed Admin app. The default points to `http://localhost:3001`. Set the web apps' `NEXT_PUBLIC_MERCHANT_URL` and `NEXT_PUBLIC_ADMIN_URL` when using public domains, so links between the apps point to the deployed sites. Put the Merchant and Admin origins in the comma-separated `CORS_ORIGIN` list.

### Production email

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER` and `SMTP_PASSWORD` from your SMTP provider in `apps/api/.env.local`. Both `make dev` and `make prod` use those settings. Set `MAIL_FROM` for a display name or a custom sender. It defaults to `SMTP_USER` when configured. Orion renders templates with React Email and sends through [Nodemailer SMTP](https://nodemailer.com/smtp).

Use `SMTP_SECURE=true` for implicit TLS on port 465 or `SMTP_SECURE=false` for STARTTLS on port 587. Tests skip sending.

For production credentials, generate the auth secret with `openssl rand -hex 32`. Use a strong URL-safe PostgreSQL password for a new database. Existing volumes continue to use the credentials they were initialized with.

## Database and checks

Both stacks apply committed Prisma migrations before starting the API. For a new dev migration, edit `apps/api/prisma/schema.prisma`, start the dev database containers, and run the Prisma command on the host with Node.js 24 and pnpm.

```sh
docker compose --env-file apps/api/.env.local -f docker-compose.dev.yml up -d --wait postgres redis
pnpm install --frozen-lockfile
pnpm --filter @orion/api prisma:migrate
pnpm --filter @orion/api prisma:generate
```

You can also use `pnpm dev` with just those two database containers running. Stop the dev app containers first if they are using ports 3000, 3001 or 5050.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @orion/api test:e2e
```

The integration suite needs a migrated PostgreSQL database and Redis. Use dev or dedicated test data.

### First Admin

Set `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` before starting the stack. Use a temporary password of at least 16 characters. Then run the command for the active stack.

```sh
# Dev
docker compose --env-file apps/api/.env.local -f docker-compose.dev.yml exec server pnpm exec tsx src/scripts/seed-admin.ts

# Prod
docker compose --env-file apps/api/.env.local --env-file .env -f docker-compose.prod.yml exec server node dist/scripts/seed-admin.js
```

Sign in, change the temporary password, then remove the seed credentials from the env file.

## Railway env reference

The Makefile runs local Docker. On Railway, create a PostgreSQL and a Redis service in the Orion project, then set the following values in each service's [Variables panel](https://docs.railway.com/variables). The local Compose database URLs are only reachable locally.

| Service | Variable | Value or source |
| --- | --- | --- |
| API | `NODE_ENV` | `production` |
| API | `DATABASE_URL` | PostgreSQL service reference, e.g. `${{Postgres.DATABASE_URL}}` |
| API | `REDIS_URL` | Redis service reference, e.g. `${{Redis.REDIS_URL}}` |
| API | `BETTER_AUTH_URL` | Public HTTPS URL of the API |
| API | `BETTER_AUTH_SECRET` | `openssl rand -hex 32` for a fresh install, or the existing auth secret |
| API | `FRONTEND_URL` | Public HTTPS URL of Merchant |
| API | `ADMIN_FRONTEND_URL` | Public HTTPS URL of Admin |
| API | `CORS_ORIGIN` | Comma-separated Merchant and Admin origins |
| API | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | SMTP hostname, port and TLS mode from your mail provider |
| API | `SMTP_USER`, `SMTP_PASSWORD` | SMTP credentials from your mail provider when it requires authentication |
| API | `MAIL_FROM` | Optional display name and sender, such as `Orion <no-reply@example.com>` |
| Merchant and Admin | `NEXT_PUBLIC_API_URL` | Public API URL, available when building both web apps |
| Merchant and Admin | `NEXT_PUBLIC_MERCHANT_URL`, `NEXT_PUBLIC_ADMIN_URL` | Public Merchant and Admin URLs for cross-app links |
| Merchant | `ORION_COMPANY_NAME`, `ORION_COMPANY_WEBSITE` | English company name and website for exported documents |

Outbound SMTP requires [Railway Pro or above](https://docs.railway.com/networking/outbound-networking#email-delivery).

For an API-only deployment without email, set `EMAIL_DELIVERY_ENABLED=false`. Email-dependent actions cannot send OTPs, invitations, or password resets in this mode. Enable delivery once SMTP is configured.

Build the API from the repository root with `apps/api/Dockerfile`. Set the Railway pre-deploy command to `node node_modules/prisma/build/index.js migrate deploy` and the healthcheck path to `/ready`. The production image includes the Prisma CLI and migrations.

Use the Railway-assigned `PORT`, or set the service and domain to the same port. For a shared custom domain such as `example.com`, set `AUTH_COOKIE_DOMAIN=example.com` on the API. Rebuild the web apps when their `NEXT_PUBLIC_*` values change.

For separate Railway domains, build each dashboard from `apps/Dockerfile.web`. Set `WEB_APP` to `admin` or `merchant`, `NEXT_PUBLIC_API_URL` to that dashboard's origin, and `API_PROXY_URL` to the API origin. The dashboard forwards `/api` requests to the API. Set `INTERNAL_API_URL` to the API URL for server-side calls. Add both dashboard origins to the API's `CORS_ORIGIN`. Each dashboard has its own sign-in session with this setup.

The API exposes `/health` for process liveness and `/ready` for PostgreSQL and Redis readiness.
Use `/ready` for uptime monitoring. Set `SENTRY_DSN` on the API and `NEXT_PUBLIC_SENTRY_DSN` on either web app to enable error reporting.

## Manual bKash subscriptions

1. In **Admin → Settings**, configure the bKash number, account type, prices, trial and grace periods.
2. In **Merchant → Hotel → Subscription**, the hotel owner selects a plan, pays via bKash and submits the TrxID.
3. In **Admin → Subscriptions → Payments to verify**, review the payment and approve it or reject it with a reason.

Each TrxID can be used once. Hotels receive renewal reminders three days before expiry and keep full access during the grace period. Access becomes read-only after the grace period until the hotel renews.
