# Dibs — Setup & Runbook

**Exactly-once allocation, globally.** An anti-oversell inventory engine on **Aurora DSQL**
+ **Vercel**, built for the H0 hackathon (Million-Scale Global track).

The frontend comes from v0 (`V0_PROMPT.md`). The data layer — the part the judges score — is
hand-authored in `lib/`. The one idea: a single conditional `UPDATE` plus DSQL's multi-region
strong consistency makes it **impossible to allocate the same unit twice, anywhere on earth**,
with no distributed locks of our own.

---

## What's in here

```
app/api/…            Route handlers (Node runtime): drops, reservations, confirm, release, cron
lib/db/client.ts     DSQL connection — IAM-token auth via Vercel OIDC, pool tuned for the 1h cap
lib/db/retry.ts      withRetry() + tx() — OCC conflict handling (the signature piece)
lib/db/schema.ts     Drizzle schema (no FKs, ULID keys, unique idempotency)
lib/engine/reserve.ts  The crown jewel: the transaction that can't double-allocate
lib/engine/confirm.ts  reserve -> order, and release
lib/engine/drops.ts    create/seed/status (batched writes, DSQL row-limit aware)
lib/engine/sweep.ts    return expired holds to the pool (cron)
drizzle/0000_init.sql  DSQL-compatible migration
scripts/migrate.ts     applies the migration
scripts/load-test.ts   thundering-herd proof: N units, C concurrent, asserts 0 oversold
```

---

## 0. Prerequisites
- Node 20+, `pnpm` (or npm).
- An AWS account and a Vercel account (the hackathon gives **$100 AWS + $30 v0 credits** — request
  via the Devpost form **before June 26, 12 pm PT**).

## 1. Run it locally
```bash
pnpm install
cp .env.example .env
```
For local dev, point the AWS SDK at a profile that can connect to DSQL (`aws configure` /
`AWS_PROFILE`). Leave `AWS_ROLE_ARN` blank locally. Fill `DSQL_ENDPOINT` + `AWS_REGION` after step 2.

## 2. Provision Aurora DSQL from Vercel (this screenshot is a submission requirement)
1. Vercel dashboard → your project → **Storage** → **Marketplace** → **AWS** → **Aurora DSQL**.
2. Create a database in **us-east-1 (N. Virginia)** on the free starter plan. Connect it to the project.
   (Dev single-region here so it's already inside the US region set you'll peer in step 6.)
3. Vercel injects credentials as env vars via OIDC. Open **Storage → your DSQL resource → connection
   details**, and map them to `DSQL_ENDPOINT` and `AWS_REGION` in your `.env` (and in Vercel project env).
4. **Screenshot the Storage tab showing the DSQL resource** — that's the "Storage Configuration"
   proof the submission asks for.

## 3. Migrate + smoke test
```bash
pnpm migrate          # applies drizzle/0000_init.sql (per-statement DDL)
pnpm load-test        # 50 units, 500 concurrent -> expect "PASS: 50 reserved, 0 oversold"
```
If the load test prints OCC retries and still lands exactly N successes, the engine is correct.

## 4. Generate the UI with v0
Paste `V0_PROMPT.md` into v0. It builds `/dashboard`, `/drop/[slug]`, and `/race` against the API
above — **decline any offer to create a database**. Pull the result into this repo (or develop in
v0 and connect this repo's API). `pnpm dev` to run.

## 5. Deploy to Vercel
- Push to GitHub, import into Vercel.
- Set project env: `DSQL_ENDPOINT`, `AWS_REGION`, `AWS_ROLE_ARN` (the IAM role Vercel assumes via
  OIDC — grant it `dsql:DbConnectAdmin` on your cluster), `CRON_SECRET`.
- The `vercel.json` cron runs the hold sweeper every minute.

## 6. Go multi-region (the headline demo)
The one-click Vercel provision is single-region. For true active-active, build a DSQL
**multi-Region cluster** — but note the hard constraint: **clusters must stay within one region
set; cross-continent is not supported, and witness Regions are US-only today.** Use the documented
US set:
1. In the **AWS console** (open from Vercel's "manage in AWS" button), create a cluster in
   **us-east-1 (N. Virginia)** with `multiRegionProperties.witnessRegion = us-west-2`, create a
   second cluster in **us-east-2 (Ohio)** with the same witness, then **peer** them. You now have
   two strongly-consistent endpoints presenting one logical database.
   (CLI: `aws dsql create-cluster --region us-east-2 --multi-region-properties '{"witnessRegion":"us-west-2"}'`, then peer.)
2. Deploy the app to both Vercel US regions (`iad1`, `cle1`). Give each deployment its regional
   `DSQL_ENDPOINT` + `AWS_REGION`. `lib/region.ts` stamps `VERCEL_REGION` onto each write so the UI
   shows which endpoint served it.
3. Now `/race` is real: Virginia and Ohio hit different endpoints, and strong consistency still
   serializes the last-unit claim across both.

### Going global (the architecture story for the write-up / diagram)
You cannot put one inventory pool in a cross-continent cluster, and DynamoDB Global Tables are
eventually consistent — so neither gives a cross-continent anti-oversell guarantee (that's a
CAP/latency limit, not a DSQL gap). The honest, scalable design:
- **One pool, worldwide buyers:** keep the pool in one US region set; far buyers eat ~100ms to the
  cluster. Strong consistency holds; multi-region buys in-continent HA + low latency.
- **Planet-scale: geo-partition.** Split a global drop into per-continent allocations (e.g. 400 NA /
  400 EU / 200 APAC), each pool in its own continental region set, each strongly consistent locally.
  No unit is shared across continents, so no cross-continent consistency is required. Route buyers to
  their continent's cluster. This is how regional storefront drops actually work — say it explicitly;
  it reads as senior judgment, not a workaround.

> **If multi-region setup runs tight before the deadline:** ship single-region and demo strong
> consistency *under contention* (the load test + `/race` against one endpoint already prove no
> oversell), and present the multi-region + geo-partition design as architected and diagrammed.

## 7. Install the DSQL AI steering skill (saves real time)
DSQL ships an **MCP server / IDE steering skill** (Feb 2026) that makes AI coding assistants generate
DSQL-correct code — OCC retries, DDL limits, IAM auth, async index creation. Install it in Antigravity
/ Claude / Cursor before you extend the engine; it prevents the classic DSQL footguns.

---

## Demo flow to record (keep the video under 3:00)
1. **Problem (15s):** drops oversell under load; worse across regions.
2. **Architecture (20s):** the diagram — v0/Vercel front end, Aurora DSQL multi-region active-active as
   the single source of truth.
3. **The race (60s):** `/race` with 1 unit, us-east-1 (Virginia) vs us-east-2 (Ohio), "FIRE BOTH" →
   one WON, one SOLD OUT, one order. Show `GET /api/drops/:id`: exactly one claimed. Add one line on
   the geo-partition design for planet-scale.
4. **Under the hood (40s):** `lib/engine/reserve.ts` — the conditional UPDATE, the OCC retry, the unique
   idempotency key. Then `pnpm load-test` output: "500 concurrent, 50 reserved, 0 oversold, N conflicts
   replayed." Name **Aurora DSQL** (required).
5. **Shippable + scale (25s):** zero ops, scales to millions, merchant onboarding in two clicks.

## Submission checklist (rules)
- Public Vercel deployment URL **+ Vercel Team ID**.
- Storage-tab screenshot (step 2.4).
- Architecture diagram.
- Text description naming Aurora DSQL.
- Demo video < 3:00, public on YouTube.
- Built in-window: keep clean GitHub commit history from late May on.
- Bonus +0.6: publish 3 write-ups (dev.to / Medium / builder.aws.com or YouTube), each public, each
  with the line *"I created this content for the purposes of entering the H0 hackathon"* and
  **#H0Hackathon**. (No LinkedIn required.)

## Troubleshooting
- **Auth/token errors:** confirm `AWS_ROLE_ARN` has `dsql:DbConnectAdmin`; locally confirm your AWS
  profile works. Tokens are short-lived by design — the pool re-mints per connection.
- **`CREATE INDEX` syntax error on migrate:** your DSQL build may want plain `CREATE INDEX` instead of
  `CREATE INDEX ASYNC` (or vice-versa). Edit `drizzle/0000_init.sql`; the app-level idempotency check
  keeps you correct either way.
- **Connection drops after a while:** expected if a connection nears the 1h cap; the pool's
  `maxLifetimeSeconds` recycles before that. Don't raise it past ~3000.
- **Edge runtime error:** every DB route sets `runtime = "nodejs"` — keep it; pg + aws-sdk can't run on Edge.
```
