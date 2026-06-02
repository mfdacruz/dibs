# v0 Prompt — Dibs UI

Paste this into v0 (v0.app). It builds the **frontend only**, wired to the API routes
that already exist in this repo. **Do not let v0 invent a database or schema** — the
data layer is hand-authored and is the part the judges score. If v0 offers to provision
a database, decline; we provision Aurora DSQL from the Vercel dashboard separately.

---

**Prompt:**

Build the frontend for "Dibs" — a globally-consistent inventory engine whose tagline
is "exactly-once allocation, globally." It prevents overselling and double-booking during
high-demand drops (concert on-sales, limited releases, reservations) even when buyers are
spread across the world. Do NOT create a database, schema, or mock data layer — call the
existing API routes listed at the end. Keep all data in React state from those endpoints.

Aesthetic direction — commit to it fully, this is an infrastructure product, not a generic
SaaS dashboard:
- **Industrial control-room / signal-booth.** Near-black background (#0B0B0C) with a single
  high-voltage accent — electric lime (#C6F432) — used sparingly for live/active states and
  the primary action. A secondary signal amber (#FFB020) for "held", and a muted red (#FF5A5A)
  for "sold out". Everything else is graphite and off-white.
- **Typography:** a characterful condensed display face for headings (e.g. "Archivo" or
  "Anton"); a clean monospace for all numbers, IDs, and data (e.g. "JetBrains Mono"). Numbers
  are first-class citizens — large, tabular, alive.
- **Texture & depth:** a faint dotted grid over the background, thin hairline borders, no soft
  drop-shadows — use crisp 1px strokes and inset panels like a hardware console.
- **Motion:** one signature moment — when a unit is claimed, the counter snaps down with a
  short mechanical tick and the order row flicks in from the top with its region badge. Keep
  motion purposeful, not decorative.

Three surfaces:

1. **Merchant dashboard** (`/dashboard`)
   - A form to create a drop: name, slug, inventory model ("named units" = seats/codes vs
     "fungible stock"), total units, hold TTL seconds. POST `/api/drops`, then PATCH it to
     `live`.
   - A list of drops with their live status.
   - A **live drop monitor**: big tabular counters for Available / Held / Claimed that poll
     `GET /api/drops/:id` every ~1s, a thin capacity bar, and a live feed of recent orders —
     each row showing buyer, time, and a **region badge** (e.g. "FRA" Frankfurt, "IAD" Virginia)
     so you can see which region served each write. A "Go live" / "Close" toggle.

2. **Buyer page** (`/drop/[slug]`)
   - A bold drop hero with a large live "X left" counter (poll `GET /api/drops/:id`), a single
     primary "Claim" button, and the three clear states: available → claimed (shows the
     reservation + a 2-minute countdown to confirm) → sold out. Claim calls
     `POST /api/reservations` with an `Idempotency-Key` header (generate a UUID per attempt).
     Confirm calls `POST /api/reservations/:id/confirm`. Releasing the countdown calls
     `DELETE /api/reservations/:id`.

3. **The signature demo: "Two-Region Race"** (`/race`)
   - Two side-by-side buyer panels, one labelled **us-east-1 · N. Virginia**, the other
     **us-east-2 · Ohio** (peered DSQL cluster, witness in us-west-2), both pointed at the same
     drop with **1 unit left**.
   - A single big **"FIRE BOTH"** button that sends both `POST /api/reservations` calls at the
     same instant. Show the outcome dramatically: one panel locks to **WON** (lime), the other
     to **SOLD OUT** (red), and a center readout shows the single resulting order ID and the
     region that served it. A small caption: "1 unit. 2 live endpoints. 1 winner. 0 oversold —
     guaranteed by Aurora DSQL strong consistency." Add a "reset" that re-arms the drop.
   - Add a short architecture note panel: "Worldwide buyers hit the nearest endpoint; planet-scale
     drops geo-partition inventory across per-continent clusters." (Static text — no extra calls.)

Make it feel like a precision instrument. Responsive, accessible, dark-only. No purple
gradients, no Inter, no stock-dashboard look.

**API contract (already implemented — call these):**
```
POST   /api/drops                      body: { name, slug, model: 'unit'|'counter', totalUnits, holdTtlSeconds? } -> { dropId }
PATCH  /api/drops/:id                  body: { status: 'live'|'closed' }
GET    /api/drops/:id                  -> { id, name, slug, model, status, total, available, held, claimed, recentOrders: [{ id, buyerId, region, at }] }
POST   /api/reservations               header: Idempotency-Key; body: { dropId, buyerId } -> { ok, reservationId, unitId, expiresAt, region } | { ok:false, reason:'sold_out'|'not_live' }
POST   /api/reservations/:id/confirm   header: Idempotency-Key -> { ok, orderId }
DELETE /api/reservations/:id           -> { ok }
```
