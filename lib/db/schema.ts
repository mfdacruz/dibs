/**
 * Schema (Drizzle, PostgreSQL dialect — DSQL is wire-compatible with PG 16 subset).
 *
 * Deliberate choices for DSQL:
 *  - NO foreign keys. DSQL doesn't support them, and at scale FKs create
 *    cascade-driven implicit transactions that blow past row limits and widen
 *    OCC conflict windows. We model relationships as plain columns and enforce
 *    integrity inside small, explicit transactions instead.
 *  - NO triggers / stored procedures / JSON blobs. Business logic lives in app
 *    code (versioned, testable). The schema stays narrow and relational.
 *  - ULID primary keys, not sequences. ULIDs are lexicographically sortable and
 *    need zero coordination, so two regions never contend on an ID generator.
 *    (DSQL added identity columns in Feb 2026, but ULIDs are the better fit for a
 *    multi-region active-active write path.)
 *  - UNIQUE(idempotency_key) on reservations and orders is the exactly-once
 *    backstop: if an OCC retry ever races past the app-level idempotency check,
 *    the duplicate insert conflicts and the transaction replays cleanly.
 */
import { pgTable, text, integer, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";

export const drops = pgTable(
  "drops",
  {
    id: text("id").primaryKey(), // ULID
    merchantId: text("merchant_id").notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    model: text("model").notNull(), // 'unit' (named seats/codes) | 'counter' (fungible)
    totalUnits: integer("total_units").notNull(),
    status: text("status").notNull().default("draft"), // draft | live | closed
    holdTtlSeconds: integer("hold_ttl_seconds").notNull().default(120),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    slugIdx: uniqueIndex("drops_slug_idx").on(t.slug),
    merchantIdx: index("drops_merchant_idx").on(t.merchantId),
  }),
);

export const units = pgTable(
  "units",
  {
    id: text("id").primaryKey(), // ULID
    dropId: text("drop_id").notNull(), // logical ref, NOT an FK
    label: text("label").notNull(),
    state: text("state").notNull().default("available"), // available | held | claimed
    reservationId: text("reservation_id"),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
  },
  (t) => ({
    // Hot-path index: "find one available unit in this drop" must be a fast seek.
    availIdx: index("units_avail_idx").on(t.dropId, t.state),
    expiryIdx: index("units_expiry_idx").on(t.state, t.holdExpiresAt),
  }),
);

// Fungible inventory: a single counter row per drop, guarded by a conditional UPDATE.
export const counters = pgTable("counters", {
  dropId: text("drop_id").primaryKey(),
  remaining: integer("remaining").notNull(),
});

export const reservations = pgTable(
  "reservations",
  {
    id: text("id").primaryKey(), // ULID
    dropId: text("drop_id").notNull(),
    unitId: text("unit_id"), // null for counter-model drops
    buyerId: text("buyer_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    state: text("state").notNull().default("active"), // active | confirmed | released | expired
    region: text("region"), // which region served this write (powers the demo view)
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    idemIdx: uniqueIndex("reservations_idem_idx").on(t.idempotencyKey), // exactly-once
    dropIdx: index("reservations_drop_idx").on(t.dropId),
  }),
);

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(), // ULID
    dropId: text("drop_id").notNull(),
    unitId: text("unit_id"),
    buyerId: text("buyer_id").notNull(),
    reservationId: text("reservation_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    region: text("region"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    idemIdx: uniqueIndex("orders_idem_idx").on(t.idempotencyKey),
    dropIdx: index("orders_drop_idx").on(t.dropId),
  }),
);
