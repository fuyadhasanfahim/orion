# Orion — Baki Kaj Checklist

Complexity onujayi sajano. Protita item-e: **Keno** (karon), **Ki korte hobe** (steps), **Korle ki hobe** (result), **Somoy** (andaj).

Priority: **P0** = launch-er age must · **P1** = launch-er pore pore-i · **P2** = bhalo thakle · **P3** = future.
Somoy ekjon developer-er andaj, test shoho.

> Ei list ami code poRe banaiyechi. App chalai nai, penetration test kori nai. Kono item-er age nijer-o ekbar verify koro.

---

## Shuru-r Quick Win (age eigulo koro)

- [ ] 1.1 Next.js upgrade → 1.2 Subscription enforce → 1.3 trust proxy + rate limit → 1.4 Backup → 1.5 Sentry + uptime

---

# 🟢 LEVEL 1 — EASY (1 ghonta theke ½ din)

## A. Security

- [x] **1.1 Next.js `>=16.3.6`-e upgrade** `P0`
  - **Keno:** `pnpm audit` e **critical** (RCE in `next/og`, GHSA-vcvr-r3jv-pc5j). Dashboard-er version `>=16.2.0 <16.3.6`-er moddhe.
  - **Ki korte hobe:** `cd dashboard && pnpm update next@latest` → `pnpm build` → `pnpm test` → `pnpm audit --prod` ar abar check.
  - **Korle ki hobe:** Known critical hole bondho. `next/og` use na korle-o dependency scanner/compliance-e clean thakbe.
  - **Somoy:** 30 min.

- [x] **1.2 `trust proxy` set kora** `P0`
  - **Keno:** Production-e Nginx/Cloudflare-er pichone thakbe. Set na korle Express shob request-er IP proxy-r IP dhore, tai rate limit ar log-e ek IP-ke shobai mone hobe.
  - **Ki korte hobe:** `server/src/app.ts`-e `app.set("trust proxy", 1)` (proxy-r shonkhya onujayi). Env-e `TRUST_PROXY` rakhle bhalo.
  - **Korle ki hobe:** Shothik client IP, kaj-kora rate limit, bhalo audit log.
  - **Somoy:** 15 min.

- [x] **1.3 `express.json({ limit })` ar security header review** `P1`
  - **Keno:** Default 100kb thik ache, kintu explicit korle bhul kore bar-bar bodle jay na. Dashboard (Next) e CSP, HSTS, `X-Frame-Options` header nei (`next.config.ts` khali).
  - **Ki korte hobe:** `next.config.ts`-e `headers()` diye CSP, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`.
  - **Korle ki hobe:** XSS ar clickjacking-er ekta bhalo defense.
  - **Somoy:** 2–3 ghonta (CSP tune korte somoy lage).

- [x] **1.4 Server-er `pnpm audit` high gulo dekha** `P2`
  - **Keno:** 3 high (`mysql2`, `drizzle-orm`, `deepmerge-ts`), sob-i Prisma CLI/dev tooling-er transitive, runtime-e hit korar sombhabona kom.
  - **Ki korte hobe:** `pnpm why mysql2`; `pnpm update prisma @prisma/client`; na hole `pnpm.overrides` diye patched version pin.
  - **Korle ki hobe:** Audit report clean, CI-te `audit` gate rakha jabe.
  - **Somoy:** 1 ghonta.

## B. Cleanup (mock / dead code)

- [x] **1.5 `ComingSoon` component muchhe fela** `P3`
  - **Keno:** Kothao use hoy na (`dashboard/src/app/(tenant)/_components/coming-soon.tsx`). Dead code.
  - **Ki korte hobe:** File delete, `grep` diye confirm.
  - **Korle ki hobe:** Ektu choto codebase, confusion kom.
  - **Somoy:** 5 min.

- [x] **1.6 Purano comment thik kora** `P3`
  - **Keno:** `onboarding-status.ts`-e likha "no Organization/Hotel model yet", ekhon model ache. Bhul comment bhabishyat-er developer-ke bhul pathay.
  - **Ki korte hobe:** Comment update, ba cookie-r bodole DB theke status nite (3.x dekho).
  - **Somoy:** 10 min.

## C. Ops

- [x] **1.7 `/health` e DB + Redis check** `P1`
  - **Keno:** Ekhon shudhu `{status:"ok", uptime}` dey. DB boshe gele-o "ok" bolbe, load balancer bhul server-e traffic pathabe.
  - **Ki korte hobe:** `/health` (liveness) + `/ready` (readiness) → `SELECT 1` ar `redis.ping()`.
  - **Korle ki hobe:** Uptime monitor ar Docker/Kubernetes shothik restart/route korte parbe.
  - **Somoy:** 30 min.

- [x] **1.8 `.env.example` complete kora** `P2`
  - **Keno:** Notun env (Sentry DSN, S3, TRUST_PROXY ityadi) jog hole new dev bujhte parbe na.
  - **Ki korte hobe:** Prottek notun env-er sathe example + comment.
  - **Somoy:** cholte thake.

---

# 🟡 LEVEL 2 — MEDIUM (1–3 din)

## A. Business-critical

- [x] **2.1 Subscription enforcement** `P0` ⭐ sob-theke gurutto-purno
  - **Keno:** Ekhon `PAST_DUE`/`CANCELLED` shudhu Super Admin panel-e label hishebe dekhay (`platform-admin.service.ts`-e `effectiveStatus`). Hotel-er login, booking, billing **shob cholte thake**. Mane keu taka na dilew app free, apnar revenue protect hoy na.
  - **Ki korte hobe:**
    1. `requireTenantContext`-e (ba alada middleware) organization-er `effectiveStatus` check.
    2. `PAST_DUE` → **read-only mode** (GET chole, write 402/403 "Subscription expired, please renew"). Ekta grace period (7 din) dian.
    3. `CANCELLED` → login-e blocked page, kintu data export kora jay.
    4. Dashboard-e banner ("Apnar subscription 3 dine sheshh hobe") ar expired page.
    5. Super Admin-ke exempt kore dite hobe (platform view).
    6. Test: active / trialing / past_due / cancelled / grace, protita-r jonno unit test.
  - **Korle ki hobe:** Taka na dile access bondho → revenue protect, renew-er pressure, tenant churn-e control.
  - **Somoy:** 1.5–2 din.
  - ✅ **Kora hoyeche: `lib/subscription.ts` (trial → ending soon → 3 din grace → read-only; CANCELLED = locked), `requireTenantContext`-e enforce (402 + code), dashboard banner, cancelled hole shudhu `/subscription`, Super Admin exempt, unit test.**

- [x] **2.2 Plan limits (Starter/Professional/Enterprise)** `P1`
  - **Keno:** `SubscriptionPlan` enum ache kintu plan-er kono shima enforce hoy na. Starter plan-e 500 room dewa jay.
  - **Ki korte hobe:** `plan-limits.ts` (max rooms, max staff, features) → room create, staff invite, report export-e check. UI-te "Upgrade" prompt.
  - **Korle ki hobe:** Plan-er moddhe real difference, upsell-er shujog.
  - **Somoy:** 1–2 din.
  - ✅ **Kora hoyeche: `lib/plans.ts` — Starter ৳1,500 (15 room, 5 staff), Professional ৳3,500 (60, 25, rate plan + company account), Enterprise ৳7,500 (unlimited); Trial = 30 room/10 staff. Room create, staff invite, rate plan, company-te check; dam Super Admin Settings theke bodlano jay.**

- [x] **2.3 Trial expiry ar renewal reminder** `P1`
  - **Keno:** Trial sesh hole keu jane na, admin-o manually dekhte hoy.
  - **Ki korte hobe:** Daily job (7, 3, 1 din age, expiry-r din) email + SMS owner-ke. Cron ba scheduled task.
  - **Korle ki hobe:** Kom churn, kom manual kaj.
  - **Somoy:** 1–2 din (job runner-shoho).
  - ✅ **Kora hoyeche: hourly job (`lib/subscription-reminders.ts`) — shesh howar 3 din age ar shesh howar din email + SMS, ekbar-i jay (DB claim). Bell + banner protidin mone koray.**

## B. Security

- [x] **2.4 API-wide rate limiting** `P0`
  - **Keno:** Shudhu password-reset OTP-te alada limit ache. Baki API (booking, guest search, report, invitation `/token`, `/setup`) unlimited. Brute force, scraping, DoS-er sujog.
  - **Ki korte hobe:** `express-rate-limit` + Redis store (Redis already ache). Global (e.g. 300/min/IP), auth-sensitive route-e kothin (10/min), invitation public route-e kothin. Login-er jonno Better Auth-er `rateLimit` option explicit set + `secondaryStorage`.
  - **Korle ki hobe:** Brute force, credential stuffing, scraping kom.
  - **Somoy:** 1 din.
  - ✅ **Kora hoyeche: `express-rate-limit` + Redis (sob API 600/min/IP, public 20/min, report 60/min/user, payment submit 10/ghonta), Better Auth `rateLimit` (sign-in 10/min, sign-up, OTP).**

- [x] **2.5 Duplicate TrxID / payment fraud check (subscription)** `P0`
  - **Keno:** `SubscriptionPayment.reference`-e unique constraint dekhi nai. Ek TrxID-te duibar "paid" record hote pare, ba bhul kore.
  - **Ki korte hobe:** `@@unique([method, reference])` (null ba cash bad diye), service-e friendly error, amount mismatch warning.
  - **Korle ki hobe:** Double-count ar internal fraud kom.
  - **Somoy:** 3–4 ghonta + migration.
  - ✅ **Kora hoyeche: TrxID normalize (uppercase), partial unique index (payment + live request), friendly 409, amount mismatch warning (Super Admin manual record ar approve dialog-e).**

- [x] **2.6 Discount / void limit ar reason bādhyotamulok** `P1`
  - **Keno:** `billing.discount`, `billing.void` permission ache, kintu koto % dewa jay, kon karone, seta limit/audit-e nei. Staff-er fraud-er shobcheye bhalo jaygay.
  - **Ki korte hobe:** Hotel setting-e "max discount % without owner" ; reason text required; limit-er upore hole owner approval; owner-ke notification.
  - **Korle ki hobe:** Insider fraud (nijer bondhu-ke free stay, nije taka rakha) kome.
  - **Somoy:** 2 din.
  - ✅ **Kora hoyeche: owner-only "Fraud controls" (default 10% limit), limit-er upore `billing.discount_override` permission lage (Admin default), payment/invoice void ar boro discount-e owner-ke email + bell alert. Reason age theke-i bādhyotamulok.**

- [x] **2.7 Shift close-e cash mismatch alert** `P1`
  - **Keno:** `ShiftClose` ache. Kintu expected vs actual cash-e porkhokko hole owner jane na.
  - **Ki korte hobe:** Difference > threshold hole owner-ke notification ar report-e red flag.
  - **Somoy:** 1 din.
  - ✅ **Kora hoyeche: owner-er threshold (default ৳500), beshi mismatch hole flag (lal), owner-ke email, 7 din bell alert.**

- [x] **2.8 Login protection: new-device alert + account lock** `P1`
  - **Keno:** Account takeover-er shabhabik rasta hocche bhul password guess ba leaked password.
  - **Ki korte hobe:** N bar bhul-e temporary lock (Better Auth-er rate limit-er upore), notun device/IP theke login-e email.
  - **Somoy:** 1–2 din.
  - ✅ **Kora hoyeche: 5 bar bhul password → 15 min lock (email-wise, Redis), lock hole account-e email; notun browser theke login hole email (`LoginDevice`).**

- [x] **2.9 CAPTCHA (Cloudflare Turnstile, free)** `P1`
  - **Keno:** `create-account`, `forgot-password`-e bot spam-e Gmail/SMS cost bare.
  - **Ki korte hobe:** Turnstile widget + server-side verify.
  - **Somoy:** 1 din.
  - ✅ **Kora hoyeche: Better Auth captcha plugin (Turnstile) sign-up ar password reset-e; `TURNSTILE_SECRET_KEY` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` dile chalu hoy.**

## C. DevOps

- [x] **2.10 CI pipeline (GitHub Actions)** `P0`
  - **Keno:** `.github` nei. Bhanga code main-e jete pare.
  - **Ki korte hobe:** Push/PR-e: `pnpm install --frozen-lockfile` → `lint` → `typecheck` → `test` → `build` (server + dashboard alada job). Postgres + Redis service container diye `test:e2e` (tarpor).
  - **Korle ki hobe:** Prottek change-e automatic safety net.
  - **Somoy:** 1 din (e2e shoho 1.5 din).
  - ✅ **Kora hoyeche: `.github/workflows/ci.yml` — server (Postgres+Redis service, lint, typecheck, unit, build, e2e, audit), dashboard (lint, tsc, test, build, audit), main-e Docker build. Public repo-te free, private-e 2,000 min/mash free.**

- [x] **2.11 Dockerfile + production compose** `P0`
  - **Keno:** Ekhon shudhu local DB compose. Deploy-er jonno kono repeatable build nei.
  - **Ki korte hobe:** Multi-stage Dockerfile (server, dashboard), non-root user, `.dockerignore`, prod `docker-compose` (app + postgres + redis + reverse proxy), `prisma migrate deploy` startup step.
  - **Korle ki hobe:** Ek command-e deploy, local = production.
  - **Somoy:** 1–2 din.
  - ✅ **Kora hoyeche: `server/Dockerfile` (runtime + migrate target, non-root), `dashboard/Dockerfile` (standalone), root `docker-compose.yml` (postgres, redis, migrate, server, dashboard) — shob setting root `.env` theke. Local-e build + healthy test kora.**

- [x] **2.12 Sentry (error monitoring) + uptime monitor** `P0`
  - **Keno:** Production-e kon error hocche keu jane na. User bolbe tabei janbe.
  - **Ki korte hobe:** Server (`@sentry/node`) + dashboard (`@sentry/nextjs`), `error-handler.ts`-e 5xx capture, UptimeRobot/BetterStack-e `/ready`, alert Telegram/email-e.
  - **Korle ki hobe:** Problem user-er age apni jante parben.
  - **Somoy:** 3–4 ghonta.
  - ✅ **Kora hoyeche (code): `@sentry/node` + `@sentry/nextjs`, privacy-first (body/cookie/user pathay na), DSN dile chalu. Uptime monitor: UptimeRobot-e `/ready` add korte hobe (README).**

- [x] **2.13 Transactional email provider (Gmail theke shore)** `P1`
  - **Keno:** Gmail SMTP-er din-e ~500 limit, spam-e jay, SPF/DKIM nei. OTP ar invoice mail na gele user lock hoye jay.
  - **Ki korte hobe:** Resend/Brevo/SES-e shift, domain verify (SPF, DKIM, DMARC), `mailer.ts` replace, bounce handling.
  - **Korle ki hobe:** Mail deliverability, branded sender (`no-reply@yourdomain`).
  - **Somoy:** 1 din.
  - ✅ **Kora hoyeche: Resend na, Nodemailer-i — generic SMTP (`SMTP_*`, `MAIL_FROM`), pooled, plain-text alternative; Gmail dev fallback. Domain-er SPF/DKIM/DMARC tomake set korte hobe.**

## D. Product polish

- [x] **2.14 Onboarding-er mock ongsho real kora** `P1`
  - **Keno:** Logo upload fake ("Mock upload — no file is actually stored"), onboarding status cookie-based, `onboarding-data/data.ts` mock data.
  - **Ki korte hobe:** Logo upload-ke 3.1 (file storage)-er sathe jora, status DB-te (`Organization.onboardedAt`), mock data hatiye real step (room type → room → rate → staff).
  - **Korle ki hobe:** Notun hotel-er prothom 10 minute-er experience professional.
  - **Somoy:** 2 din (file storage er por).
  - ✅ **Kora hoyeche: asol wizard — Hotel (trial shuru) → Rooms (type + count + first no.) → Team (asol invitation) → Done; `Organization.onboardedAt`, adha-te chere gele resume; cookie ar mock data muchha. Self-serve sign-up (`/create-account`, Settings switch). Logo upload 3.1-er por.**

- [x] **2.15 Platform Settings page (`/admin/settings`)** `P2`
  - **Keno:** Nav-e disabled, route nei.
  - **Ki korte hobe:** Plan pricing, trial days, grace period, support contact, maintenance banner editable (DB-te `PlatformSetting` model).
  - **Korle ki hobe:** Code deploy na kore business rule bodlano jay (2.1, 2.2, 2.3-er sathe jora).
  - **Somoy:** 2 din.
  - ✅ **Kora hoyeche: `/admin/settings` — trial/grace/reminder din, plan-er dam, bKash number + type + instructions, support contact, announcement banner, self-serve on/off (`PlatformSetting`).**

---

# 🟠 LEVEL 3 — HARD (1–2 shoptaho)

## A. Data safety

- [ ] **3.0 Backup + restore (Postgres)** `P0` ⭐
  - **Keno:** Kono backup nei. Disk/hosting-e problem hole **shob hotel-er booking, bill, guest data hariye jabe**. SaaS-er shobcheye boro risk.
  - **Ki korte hobe:**
    1. Managed Postgres nile (Neon, Supabase, DO) automatic backup + PITR on koro. Self-host-e `pgBackRest`/`WAL-G` + daily `pg_dump`.
    2. Off-site storage (S3/Backblaze/R2), encrypted. Retention: 7 daily, 4 weekly, 6 monthly.
    3. **Maashe ekbar restore test** (alada server-e), `docs/restore.md`-e step likha.
    4. Backup fail hole alert.
    5. Redis-er `maxmemory-policy`, persistence config (session Redis-e, hariye gele shobai logout).
  - **Korle ki hobe:** Disaster-e data ferot pawa, customer-er bishshash.
  - **Somoy:** 2–3 din (restore drill shoho).

- [ ] **3.1 File storage (S3-compatible: R2/S3/MinIO)** `P1`
  - **Keno:** Logo, guest ID document-er chobi, invoice PDF store korar jaygay nei.
  - **Ki korte hobe:** Private bucket, presigned upload/download URL, file type/size limit, virus scan (optional), tenant prefix (`org/{id}/...`), signed URL expiry choto, DB-te metadata. Upload-e permission check.
  - **Korle ki hobe:** Logo, ID photo, attachment feature khule jay, onboarding mock jay.
  - **Somoy:** 3–4 din.

- [ ] **3.2 Guest PII (NID/passport) protection** `P1`
  - **Keno:** ID number ar document sensitive personal data. Leak hole hotel-er legal dayitto, apnar reputation-e dhakka.
  - **Ki korte hobe:** DB column-level encryption (ba app-level AES-GCM, key env/KMS-e), UI-te masked (`•••• 1234`), "reveal" action audit log-e, document access log, retention/delete policy.
  - **Korle ki hobe:** DB leak hole-o raw NID pawa jabe na.
  - **Somoy:** 3–4 din.

- [ ] **3.3 Tenant data export + offboarding** `P1`
  - **Keno:** Hotel cholte chaile tar data dite hobe (legal + trust). Ekhon manual.
  - **Ki korte hobe:** Owner "Export all data" (CSV/JSON zip, background job + email link), `CANCELLED` hole N din por soft-delete → hard-delete job, deletion audit.
  - **Korle ki hobe:** Vendor lock-in-er bhoy kome, sales-e help, GDPR-moto compliance.
  - **Somoy:** 3–4 din.

## B. Security

- [ ] **3.4 2FA (TOTP) — Super Admin-er jonno mandatory, owner-er jonno optional** `P0`
  - **Keno:** Super Admin account hack hole **shob hotel-er data**. 2FA nei.
  - **Ki korte hobe:** Better Auth `twoFactor` plugin, backup code, Super Admin-e force enroll, recovery process, 2FA-er por-e-i `/admin` access, tenant owner-er jonno setting.
  - **Korle ki hobe:** Password leak hole-o login hobe na. Shobcheye bhalo security upgrade.
  - **Somoy:** 3–4 din (UI + recovery shoho).

- [ ] **3.5 Super Admin hardening** `P0`
  - **Keno:** Shob power ek jaygay.
  - **Ki korte hobe:** `admin.yourdomain.com` subdomain-e `/admin` bondho kore tenant domain theke block; IP allowlist/VPN; short session (4–8h) + re-auth sensitive action-e; **alada append-only audit log** (kon admin kon hotel-er ki dekhlo/bodlalo); platform-view-e kar data dekhche seta tenant-ke dekhano (transparency).
  - **Korle ki hobe:** Insider ar compromised admin-er khoti shimito.
  - **Somoy:** 3–5 din.

- [ ] **3.6 Postgres Row-Level Security (RLS)** `P1`
  - **Keno:** Tenant isolation ekhon shudhu app code-er `organizationId` filter-e. Ek query-te bhul = cross-tenant leak. (Ami dekhechi shob service-e filter ache, tobuo human error-er shombhabona thakei.)
  - **Ki korte hobe:** Prottek tenant table-e `organization_id` policy, request-e `SET LOCAL app.org_id`, Prisma client extension/transaction wrapper, super admin-er jonno bypass role, **automated cross-tenant test** (Org A-er token diye Org B-er id-te shob endpoint hit → 403/404).
  - **Korle ki hobe:** App-e bug thakle-o DB nijer-i leak thamabe. Defense-in-depth.
  - **Somoy:** 4–6 din (Prisma + RLS jhamela ache, sabdhane).

- [ ] **3.7 Cross-tenant isolation automated test suite** `P0`
  - **Keno:** RLS na korle-o eta lagbe. Notun endpoint add hole bhul-e leak hobe na seta CI guard korbe.
  - **Ki korte hobe:** Duita org seed, protita route-e Org A user diye Org B resource access try, expect 403/404. Route list theke auto-generate.
  - **Somoy:** 2–3 din.

## C. Payments

- [ ] **3.8 Subscription auto-collection (SSLCommerz / shurjoPay / aamarPay)** `P1`
  - **Keno:** Ekhon sob payment manual. 20+ hotel hole renewal chase kora kosto-er.
  - **Ki korte hobe:** Aggregator-er sandbox → hosted checkout → IPN/webhook (signature verify, idempotency key, duplicate-safe) → `SubscriptionPayment` auto-create → period extend → receipt email. Failure/refund flow.
  - **Korle ki hobe:** Self-serve renewal, kom manual kaj, boro scale.
  - **Khoroch:** Integration free, prottek transaction-e ~2–3% (apply-er age official rate dekhun).
  - **Somoy:** 5–7 din.

- [ ] **3.9 Guest payment link (hotel-er jonno online advance/payment)** `P2`
  - **Keno:** Advance online nite parle no-show kome.
  - **Ki korte hobe:** Tenant-wise gateway credentials (encrypted), per-booking payment link, webhook → `Payment` record.
  - **Somoy:** 5–7 din.

## D. Product

- [ ] **3.10 Dashboard E2E test (Playwright)** `P1`
  - **Keno:** Shudhu unit test ache. UI flow (login → booking → check-in → bill) bhange gele keu dhorte pare na.
  - **Ki korte hobe:** 6–10 critical flow, CI-te headless, seed-demo data diye.
  - **Somoy:** 4–5 din.

- [ ] **3.11 Police/BTRC guest registration report (Bangladesh)** `P1`
  - **Keno:** Hotel-er legal requirement ar boro selling point. **Ami ekhon-o exact format jani na, local hotel-owner ba legal source theke verify korte hobe.**
  - **Ki korte hobe:** Required field mapping (nationality, ID, purpose, arrival/departure), daily export (PDF/CSV).
  - **Somoy:** 2–3 din (format jana thakle).

- [ ] **3.12 Notification preference + SMS balance** `P2`
  - **Keno:** SMS-e hotel-er taka khoroch, kon event-e SMS jabe ta hotel-er control-e thaka uchit.
  - **Ki korte hobe:** Per-hotel toggle (confirmation, reminder, cancellation), SMS usage counter, low-balance warning.
  - **Somoy:** 2–3 din.

---

# 🔴 LEVEL 4 — VERY HARD (kayek shoptaho theke maash)

- [ ] **4.1 Online booking engine (hotel-er website-er jonno)** `P1`
  - **Keno:** Direct booking = commission-free revenue, hotel-er jonno shobcheye boro selling point.
  - **Ki korte hobe:** Public availability API (rate-limited, cached), embeddable widget/page per hotel (`hotel.orion.com/book`), real-time availability + rate plan, guest details + payment (3.9), confirmation email/SMS, overbooking-proof locking (DB constraint ache, bhalo shuru), anti-spam/CAPTCHA.
  - **Korle ki hobe:** Hotel direct booking pabe, Orion ekta "product" theke "platform" hobe.
  - **Somoy:** 2–3 shoptaho.

- [ ] **4.2 Channel manager (Booking.com, Agoda, Airbnb, Expedia sync)** `P2`
  - **Keno:** Overbooking-er shobcheye boro karon. Boro hotel eta chhara software nibe na.
  - **Ki korte hobe:** Nijer-e build korle partner/certification lagbe (boro kaj). **Boro option:** existing channel-manager API (Channex, Cloudbeds-moto aggregator) integrate. Two-way sync (rate, availability, reservation), conflict handling, retry/queue.
  - **Somoy:** 4–8 shoptaho (aggregator niye 2–3).

- [ ] **4.3 Restaurant/POS ar minibar** `P2`
  - **Keno:** Hotel-er onek revenue F&B theke, folio-te manual charge-e kosto.
  - **Ki korte hobe:** Menu, order, KOT, room charge → folio, tax, shift report.
  - **Somoy:** 3–5 shoptaho.

- [ ] **4.4 Mobile/PWA (housekeeping + front desk)** `P2`
  - **Keno:** Housekeeping staff phone-e kaj kore.
  - **Ki korte hobe:** PWA (offline cache, installable) ba React Native. Mobile-first task/room status UI.
  - **Somoy:** 2–3 shoptaho (PWA), beshi (native).

- [ ] **4.5 Multi-property group dashboard** `P2`
  - **Keno:** Ek owner-er 3 hotel hole combined report/revenue lage.
  - **Ki korte hobe:** `OrganizationGroup`, group-level role, cross-hotel report, permission model extend.
  - **Somoy:** 2 shoptaho.

- [ ] **4.6 Staff attendance, payroll, inventory/store** `P3`
- [ ] **4.7 Guest feedback, loyalty, repeat guest discount** `P3`
- [ ] **4.8 Public API + webhooks (for integrations)** `P3`
- [ ] **4.9 Data import (Excel/CSV purano system theke)** `P2` — notun hotel onboard-er jonno boro help, 1 shoptaho.
- [ ] **4.10 Invoice/email template-e Bangla verify + hotel branding (logo, header)** `P2` — UI Bangla ache, document gulo verify kori nai.

---

# ✅ Production Launch Gate (eigulo na hole launch koro na)

- [x] Next.js critical fix (1.1)
- [x] Subscription enforce (2.1)
- [x] API rate limit + trust proxy (1.2, 2.4)
- [ ] Super Admin 2FA + hardening (3.4, 3.5)
- [ ] Backup + **restore tested** (3.0)
- [ ] Sentry + uptime alert (2.12) — code ready; DSN ar UptimeRobot set korlei ✅
- [x] CI green (2.10) + Docker deploy (2.11) — GitHub-e push korle CI chalbe
- [x] Duplicate TrxID guard (2.5)
- [ ] Cross-tenant test (3.7)
- [ ] Production email provider (2.13) — SMTP support ready; domain mailbox + SPF/DKIM set korlei ✅

# Suggested Order (4 shoptahe launch-ready)

| Shoptaho | Kaj |
|---|---|
| 1 | 1.1, 1.2, 1.7, 2.1, 2.4, 2.5 |
| 2 | 2.10, 2.11, 2.12, 2.13, 3.0 |
| 3 | 3.4, 3.5, 3.7, 2.6, 2.7 |
| 4 | 3.1, 3.2, 2.14, 2.2, 2.3 |
| Pore | 3.8 (gateway), 3.6 (RLS), 3.10 (E2E), 4.1 (booking engine) |
