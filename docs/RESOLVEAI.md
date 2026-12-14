# ResolveAI — agentic customer assistance

ResolveAI is Shopverse's support layer: one deterministic orchestrator coordinates six specialist agents and can act on a customer's behalf only through named, schema-validated tools. It requires a signed-in customer; guests keep the legacy rule-based chatbot.

Live: https://shoppverse.vercel.app/assistant · staff logs: https://shoppverse.vercel.app/admin/assistant

## Agents

| Agent | Responsibility |
|---|---|
| Customer Understanding | Intent, budget, category, order reference, complaint category, confirm/deny and thread context |
| Product Intelligence | Catalogue search, product cards, price/rating/stock comparison |
| Purchase Assistance | Cart review, live stock/price checks, checkout guidance |
| Order Intelligence | Owner-scoped order lookup, payment/shipment/history summary, tracking |
| Post-Purchase & Resolution | Cancellation/refund/return policy checks, complaints, approval drafts |
| Communication | Reply composition, confirmation wording, escalation to human staff |

## Action lifecycle

1. The orchestrator routes a turn and a resolution agent calls read-only tools only.
2. A sensitive request is drafted as `AssistantAction` with status `PENDING_CONFIRMATION` and a 15-minute expiry. **No mutation happens at draft time.**
3. The customer confirms in the UI or replies "yes"; a denial marks the draft `REJECTED`.
4. Confirmation re-checks ownership and store policy (order still cancellable, refund still inside the 7-day window, no duplicate refund).
5. Execution calls the existing Shopverse service (`cancelOrder`, `createRefund`, `createComplaint`, `createTicket`) through the mutating-tool path.
6. The orchestrator reads the record back from PostgreSQL, marks the action `VERIFIED` only when the database confirms it, and surfaces the reference (for example `SV-CMP-…`, `SV-REF-…`).
7. Refund approval stays with staff. Verification confirms the request was created, not approved.

A pending draft is retired when the customer moves to an unrelated message, so a later "yes" cannot execute an old request.

## General questions

Guests and signed-in customers both get the same curated knowledge catalogue (`src/lib/chatbot/knowledge.ts`): **121 topics covering 755 phrasings** across orders, cancellations, refunds, returns, delivery, payments, products, accounts, support, policies and the store itself. Matching is deterministic — normalised phrase matching, token overlap and bounded Levenshtein distance for typos — so it needs no external model or API key.

When no topic clears the confidence threshold, the assistant does not invent an answer. It says it cannot help with that one and offers **File a complaint** or **Talk to a human**, both of which route to the real complaint/ticket flows. Signed-in customers get the same catalogue through ResolveAI's general-question path, with links to the relevant page.

## Resolution feedback

Each conversation can be rated once from `/assistant` ("Did this resolve your issue?"). A rating of 4–5 marks the thread resolved, stores `csatScore`/`resolvedAt` and writes a `CSAT_RECORDED` event plus an audit entry. The staff overview shows resolved conversations, rated volume and average rating. The rating is a quality signal only — it never changes an order, refund or complaint.

## Security controls

- **Authentication/RBAC**: `/assistant` pages and `/api/assistant/*` require a valid Shopverse JWT; staff logs require `ADMIN` or `SUPPORT_AGENT`.
- **Ownership**: every read tool filters by `userId`; mutation tools re-check ownership inside the existing services.
- **Prompt-injection guard**: runs before any agent/tool work and blocks instruction override, prompt/secret extraction, role hijack, jailbreak, security bypass, cross-user access, SQL manipulation, forged system tags, script injection and encoded instructions. Blocks are logged as `GUARD_BLOCKED`.
- **Tool sandbox**: agents can only call the registry's named tools. Mutating tools are rejected on the read path and read tools are rejected on the action path. No arbitrary SQL.
- **Confirmation checkpoint**: mutation payloads come from a persisted draft, are re-validated by Zod at execution, and are only claimed once (`PENDING_CONFIRMATION → EXECUTING`).
- **Audit/telemetry**: `audit_logs` records prepare/verify/reject/fail/guard events; `assistant_events` records agent turns and guard blocks for the staff overview. Conversation text is not shown in the admin log.

## API

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/assistant/threads` | List/create the signed-in customer's threads |
| GET/DELETE | `/api/assistant/threads/[id]` | Load/delete one thread with ownership enforcement |
| POST | `/api/assistant/threads/[id]/messages` | Run one orchestrated turn |
| POST | `/api/assistant/actions/[id]/confirm` | Confirm or reject a pending action |
| GET | `/api/admin/assistant` | Staff observability summary |

## Data model

Additive migration `prisma/migrations/20261214120000_resolveai_assistant` creates `assistant_threads`, `assistant_messages`, `assistant_actions`, `assistant_events` and the `AssistantActionStatus` enum. Existing tables are unchanged.

## Testing

- Unit: guard rules, intent/entity extraction, policy windows (`tests/unit/assistant-*.test.ts`).
- Integration (real PostgreSQL): thread creation, discovery, tracking, complaint confirm/verify, cancellation, refund policy, injection block, cross-user ownership, expiry, tool-sandbox separation (`tests/integration/assistant.test.ts`).
- CI runs migrate deploy, typecheck, lint, unit and integration tests, then a production build.

## Honest limitations

- No external LLM is used; replies are deterministic and template-based. This is intentional for a reproducible hackathon demo.
- Payments and courier tracking remain simulated and are labelled as such. Refunds still need staff approval.
- The assistant can only see the signed-in customer's own records and escalates complex cases to human support.
- Demo customer/support accounts migrated from local development must be rotated or removed before public sharing; the production database password should also be rotated if it has ever been shared.
