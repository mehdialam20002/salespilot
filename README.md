# SalesPilot

Production-quality full-stack sales analytics app built for a developer screening assignment:
Next.js (App Router, TypeScript strict) + GraphQL Yoga + PostgreSQL + Prisma, with
session-cookie authentication, server-side RBAC, streaming 50,000-row CSV import with real
progress, a server-paginated orders explorer, database-side analytics, and Gemini-powered
"AI Sales Intelligence".

## Demo accounts (seeded, development only)

| Role   | Email                    | Password       |
|--------|--------------------------|----------------|
| Admin  | admin@salespilot.dev     | SalesPilot@123 |
| Member | member@salespilot.dev    | SalesPilot@123 |
| Viewer | viewer@salespilot.dev    | SalesPilot@123 |

Never use these credentials in production.

## Quick start

```bash
docker compose up -d          # PostgreSQL 16 on :5432 (or use Neon/Supabase)
cp .env.example .env          # set DATABASE_URL, SESSION_SECRET, GEMINI_API_KEY
npm install
npm run db:migrate            # create tables
npm run db:seed               # demo users + 2,000 sample orders
npm run dev                   # http://localhost:3000
```

Generate a realistic 50,000-row test file (about 1% rows intentionally invalid):

```bash
npm run generate:csv -- 50000 sales_orders_50k.csv
```

## Tests, typecheck, lint, build

```bash
# tests need an isolated database, e.g.:
createdb salespilot_test   # or: psql -c 'CREATE DATABASE salespilot_test'
TEST_DATABASE_URL="postgresql://salespilot:salespilot@localhost:5432/salespilot_test" \
  DATABASE_URL="postgresql://salespilot:salespilot@localhost:5432/salespilot_test" npx prisma migrate deploy
npm test
npm run typecheck && npm run lint && npm run build
```

Tests cover auth, duplicate email, logout, deactivated accounts, RBAC through direct
GraphQL calls, CSV validation/duplicates/headers/large files, pagination/filter/search,
analytics math, and AI success/failure with mocked Gemini responses.

## Architecture

- `src/lib/graphql.ts` - GraphQL schema + resolvers. Every resolver calls
  `requireUser`/`requireRole` server-side; frontend hiding is never the security boundary.
- `src/lib/auth.ts` - bcrypt password hashing, opaque session tokens (only the SHA-256
  hash is stored), HTTP-only SameSite=Lax cookies, 7-day expiry, auth rate limiting.
- `src/app/api/imports/route.ts` - secure upload endpoint (Admin/Member only, origin
  check, `.csv` + size limits). The raw file body is streamed to a temp file and hashed;
  an identical file hash is rejected as a duplicate import. Processing then runs in the
  background and the UI polls GraphQL for real progress.
- `src/lib/csv-import.ts` - streaming parser (`csv-parse`), header validation, Zod
  validation of every row, batches of 1,000 with one transaction per batch (never one
  giant transaction), duplicate detection (in-file, in-DB, concurrent), rejected rows
  stored with row number + reason, cancellation checked between batches.
- `src/lib/orders.ts` / `src/lib/analytics.ts` - database-level pagination, filtering,
  stable sorting (secondary `id` key), and aggregation (`groupBy`/`aggregate`/SQL
  `date_trunc`). The browser never receives all 50,000 orders.
- `src/lib/ai.ts` - sends only aggregated metrics to Gemini (never raw rows), keeps the
  API key server-side, validates the JSON reply with Zod, and surfaces clear errors for
  missing key, rate limits and service failures.

### Duplicate policy
First occurrence of an Order ID wins. Later duplicates - in the same file, already in the
database, or inserted by a concurrent import - are recorded as rejected rows with the
reason, never silently merged or double-counted. Re-uploading the exact same file is
blocked by content hash.

### Database schema
`User`, `Session`, `Import`, `Order` (unique `orderId`, `Decimal(14,2)` money - never
floats), `ImportError`. Indexes support date/category/status/amount pagination and search.

## Environment variables

See `.env.example`: `DATABASE_URL`, `SESSION_SECRET` (32+ chars), `GEMINI_API_KEY`
(required only for AI insights; without it the AI page shows a clear configuration
error), `GEMINI_MODEL`, `MAX_UPLOAD_MB`.

## Deployment

Recommended: Vercel (Next.js) + Neon/Supabase PostgreSQL, `npm run db:deploy` for
migrations, then seed once. **Important limitation:** background CSV processing assumes a
long-running Node server. On pure serverless, a 50,000-row import may hit execution time
limits; move `processImportFile` behind a queue/worker (e.g. BullMQ + Redis, or a small
always-on service) and keep the same Import-row progress contract. The in-memory auth rate
limiter is likewise per-instance; use Redis in multi-instance production.

## Trade-offs / what I would improve next
- Queue-backed imports with resumable chunks and object storage for uploaded files.
- Redis rate limiting + email verification / password reset.
- Cursor pagination option for very deep pages; trigram index for customer search.
- Playwright end-to-end tests for the three roles in a real browser.
