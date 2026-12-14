# Shopverse Production Checklist

Status key: ✅ verified · ⏳ prepared/not yet executed · ⛔ blocked on credentials

## Environment variables (exact names used by the code)

| Variable | Scope | Required | Notes |
|---|---|---|---|
| `DATABASE_URL` | Production | ✔ | Supabase **transaction pooler** `:6543` with `?pgbouncer=true` (serverless runtime) |
| `DIRECT_URL` | Production | ✔ | Supabase direct/session `:5432` — used by `prisma migrate deploy` only |
| `JWT_SECRET` | Production | ✔ | ≥32 random chars, unique per deployment; auth fails closed without it. **Never** reuse the local dev secret |
| `JWT_EXPIRES_IN` | Production | optional | Defaults to `7d` |
| `NEXT_PUBLIC_SUPABASE_URL` | Prod + Preview | ✔* | *Supabase JS integration; app degrades gracefully if absent |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Prod + Preview | ✔* | Publishable (browser-safe) key only — never a secret/`service_role` key |
| `NEXT_PUBLIC_APP_URL` | Production | optional | Reserved for links/emails; not read by current code |
| `NODE_ENV` | — | auto | Vercel sets `production`; gates demo-token exposure + cookie `Secure` |
| `ALLOW_DEMO_USERS` | **must be unset/false in prod** | — | Seed creates known-password demo users only outside production unless this is explicitly `true` |
| `TEST_DATABASE_URL` | CI/tests only | — | Never set in production scopes |

## Pre-deploy ⏳

- [ ] Fresh source `pg_dump -Fc` backup outside the repo; restore-list verified
- [ ] Destination inspected (empty or app-schema only); conflicts resolved, nothing overwritten
- [ ] `npx prisma migrate deploy` against destination via `DIRECT_URL` — ⛔ blocked on DB password
- [ ] Row counts match `SUPABASE_MIGRATION.md` §2 exactly; `pg_constraint` unvalidated = 0
- [ ] `npm install && npx prisma validate && npx prisma generate && npx tsc --noEmit && npm run lint && npm run build` — ✅ verified locally (commit `bf0a6ce`)
- [ ] GitHub CI green (`.github/workflows/ci.yml`: unit + integration on Linux Postgres) — ⏳ see run on the repo Actions tab

## Security audit ✅ (verified on production build, local DB)

- Unauthenticated → protected APIs: **401** · Customer → admin/team/notes APIs: **403** ·
  Non-owner customer → order/tracking: **403** · Garbage token: **401**
- Password reset: production API returns **no token** (demo-token path is dev-only) ✅
- Demo users: not seeded in production ✅ · Mock payments + simulated tracking labelled in UI/API/schema ✅
- Cookies httpOnly + `Secure` in production + `SameSite=Lax`; bcrypt(12); Zod-validated inputs;
  Prisma-parameterized queries; security headers in `next.config.mjs`; audit logs on admin mutations ✅
- ⚠️ Remaining: in-memory rate limiter is per-instance on serverless (documented);
  reset emails not integrated; rotate any demo accounts that exist in a real database.

## Post-deploy verification (run against the real URL) ⏳

1. `GET /api/health` → 200 `{status:"ok", db:true}` (503 degraded if DB down)
2. Homepage: 60 products load, categories = 8, images render
3. Search / category filter / price sort / pagination / product detail
4. Register → login → logout; invalid login rejected; protected routes redirect
5. Cart add/update/remove + stock validation; COD and mock checkout create orders
6. Tracking + status history; cancel restores stock; refund (dup blocked, admin approve/reject);
   complaint create/assign/status; ticket create/message/resolve; team board (403 for customers);
   chatbot intents; admin dashboard stats + product/order management
7. Re-run the 401/403 probes above against the deployed URL

## Known limitations (unchanged by deployment)

Real payment gateway, real courier tracking, and email delivery are **not**
integrated — mock payments and simulated shipments are labelled as such in the
UI, API responses, and schema (`isMock`, `isSimulated`).

## ResolveAI milestone (2026-12-14)

- [x] Additive migration `20261214120000_resolveai_assistant` applied to Supabase via session pooler (`:5432`); no tables dropped or re-seeded.
- [x] `prisma validate`, `prisma generate`, `tsc --noEmit`, `lint` and production `build` pass locally.
- [x] GitHub Actions run `49223545999` on commit `e837634`: migrate deploy, typecheck, lint, unit tests, real-PostgreSQL integration tests and build all green.
- [x] Vercel production deployment ready; `/assistant` API returns 401 without a session and 200 with a customer session.
- [x] Live verification: product discovery, latest-order tracking, policy answer, prompt-injection block, complaint draft/decline, admin ResolveAI overview (200 for staff, 403 for customer).
- [x] Live checkout: COD order created, ResolveAI tracked it, cancellation drafted without mutation, denial left the order PENDING.
- [x] Live confirmed cancellation: order `SV-ORD-E04C506C91` moved to CANCELLED, read-back verified, stock restored to its pre-checkout level, history entry present.
- [ ] Supabase database password rotation is still pending: SQL `ALTER ROLE postgres` is blocked for non-superusers ("Only superusers can alter privileged roles"), so it must be done from the Supabase dashboard, followed by a Vercel `DATABASE_URL` update and redeploy.
- [ ] Demo accounts migrated from local development remain active for the demo. Rotate or remove them before sharing the project beyond the hackathon.

## Knowledge catalogue + CSAT milestone (2026-12-14)

- [x] Guest chatbot and ResolveAI share a code-versioned catalogue of 121 support topics and 755 phrasings (`src/lib/chatbot/knowledge.ts`) with typo tolerance; no database seeding involved.
- [x] Unknown questions fall back honestly and offer **File a complaint** or **Talk to a human** instead of inventing an answer.
- [x] Additive migrations `20261215090000_resolveai_knowledge_indexes` and `20261215110000_resolveai_csat` applied to Supabase via session pooler; migrations are status-clean and no data was reset.
- [x] Customer CSAT rating on every ResolveAI thread (4–5 marks it resolved), with resolved/rated counts and average rating on `/admin/assistant`.
- [x] `prisma validate`, `prisma generate`, `tsc --noEmit`, `lint` and production `build` pass locally; `vitest` remains CI-only on this Windows machine because Application Control blocks Rollup natives.
- [x] GitHub Actions run `49232801781` on commit `99ba07f` green: migrate deploy, typecheck, lint, unit tests, real-PostgreSQL integration tests and build.
- [x] Live verification: 8 catalogue topics plus a typo query, fallback quick replies, ResolveAI general answer, rating saved and read back (`resolved: true`, `csatScore: 5`), admin aggregate `averageCsat: 4` with `ratedThreads: 1`.
