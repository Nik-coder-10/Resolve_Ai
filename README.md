# Shopverse — Open-Source E-Commerce Platform

Shopverse is a complete, lightweight e-commerce application inspired by Amazon/Flipkart-style stores, with a **real backend and PostgreSQL database** — no hardcoded product arrays, no placeholder buttons. Every major feature works end-to-end through validated REST APIs.

> **Demo honesty:** payments are *mock* (Cash on Delivery + a labelled simulated online payment) and shipment tracking is *simulated*. No real money moves and no courier API is integrated. This is stated in the UI wherever relevant.

## Features

**Storefront**
- 60 seeded products across 8 categories (Electronics, Home & Kitchen, Clothing, Grocery, Personal Care, Stationery, Sports, Accessories), stored in PostgreSQL
- Search with live suggestions, category/brand/price/rating filters, sorting, pagination
- Product detail pages with gallery, stock state, delivery info, specifications and moderated reviews

**Accounts & cart**
- Register / login / logout, bcrypt password hashing, JWT sessions (httpOnly cookie + Bearer), password-reset flow
- Roles: `CUSTOMER`, `ADMIN`, `SUPPORT_AGENT` with ownership checks on every resource
- Persistent per-user cart (survives logout/login), server-recalculated totals, stock validation

**Checkout & orders**
- Address selection/book, COD or mock online payment, transactional stock deduction (safe under concurrency), unique order numbers
- Full order lifecycle (`PENDING → CONFIRMED → PROCESSING → PACKED → SHIPPED → OUT_FOR_DELIVERY → DELIVERED`, plus `CANCELLED`, returns/refund states) with status history and actor tracking
- Order tracking page with simulated shipment + estimated delivery

**Customer support (separate APIs per module)**
- Order cancellation (eligibility-checked, stock restored, reason recorded)
- Refunds: request (duplicate-proof), review workflow `REQUESTED → UNDER_REVIEW → APPROVED/REJECTED → PROCESSING → COMPLETED`
- Service complaints with categories, assignment and history
- Support tickets with two-way customer↔agent messaging (polling refresh), assignment and resolution
- Guest chatbot backed by a 121-topic / 755-phrasing support catalogue with typo tolerance, and a fallback that offers a complaint or a human instead of guessing

**ResolveAI agentic support**
- One deterministic orchestrator plus six specialist agents: Customer Understanding, Product Intelligence, Purchase Assistance, Order Intelligence, Post-Purchase & Resolution, Communication
- Multi-conversation workspace at `/assistant` (private threads, message history, agent trace, product cards, quick replies) plus an upgraded storefront widget
- Action-capable support through named, schema-validated tools: order lookup, cancellation, refund request, complaint filing and support-ticket creation
- Sensitive actions are drafted as `PENDING_CONFIRMATION` for 15 minutes, re-checked against store policy at execution, then read back from PostgreSQL and marked verified
- Prompt-injection guard, ownership-scoped tools (no cross-customer reads), confirmation checkpoints, human escalation and staff observability at `/admin/assistant`
- Customer resolution rating (CSAT) on every thread, with resolved counts and average rating on the staff dashboard
- No external LLM or API key is required; responses are deterministic and every claimed outcome is verified against the database

**Live demo:** https://shoppverse.vercel.app · staff portal: https://shoppverse.vercel.app/admin/login

**Admin / internal**
- Dashboard stats, product CRUD (soft-deactivate), order management + status updates, refund/complaint/ticket management, review moderation
- Internal team communication: message board, announcements, read markers, and **internal order notes that customers can never see**

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · Lucide icons · Node API routes · Zod validation · PostgreSQL 16 · Prisma ORM · bcryptjs · jose JWT · Vitest · Docker Compose

## Quick start

Prerequisites: Node ≥ 20, Docker (for PostgreSQL).

```bash
cp .env.example .env        # fill DATABASE_URL + JWT_SECRET
docker compose up -d db     # PostgreSQL on :5432
npm install
npx prisma migrate deploy   # or: npm run db:push
npm run db:seed             # 60 products, categories, demo users
npm run dev                 # http://localhost:3000
```

Demo logins (local dev only — change outside your machine):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@shopverse.local` | `Admin@123` |
| Support agent | `support@shopverse.local` | `Support@123` |
| Customer | `customer@shopverse.local` | `Customer@123` |

Full instructions: [docs/SETUP.md](docs/SETUP.md) · API reference: [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) · Schema: [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) · Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Project structure

```
src/app            Pages (storefront, account, admin) + api/ route modules
src/components     providers, layout (header/footer/search), product cards, chatbot, ui primitives
src/lib            db, auth (jwt/password/session), api helpers, validations, pricing, chatbot intents, ResolveAI agents
src/services       cart / order / refund / complaint / support / team / audit business logic (transactions)
prisma             schema.prisma, migrations/, seed.ts (60 products)
tests              unit (pricing, chatbot) + integration (real-DB workflows)
docs               API, schema, architecture, setup guides
```

## Testing

```bash
npm run test:unit          # pricing + chatbot intents (no DB needed)
docker compose up -d test-db
# point DATABASE_URL + TEST_DATABASE_URL at shopverse_test, push schema, then:
npm run test:integration
npm run typecheck && npm run build
```

## Deployment

Use any Node host (Vercel, Railway, a VPS…) with a managed PostgreSQL (Supabase/Neon/RDS). Set `DATABASE_URL` + `JWT_SECRET`, run `npx prisma migrate deploy && npm run build`, and start the app. A `Dockerfile` and `GET /api/health` are included. See [docs/SETUP.md](docs/SETUP.md#production).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). MIT licensed — see [LICENSE](LICENSE).
