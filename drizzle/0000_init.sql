-- Dibs schema for Aurora DSQL (PostgreSQL 16 wire-compatible subset).
--
-- DSQL notes baked into this file:
--   * No FOREIGN KEY, no triggers, no JSON/JSONB. Relationships are plain columns;
--     integrity is enforced in application transactions.
--   * Secondary indexes are created with `CREATE INDEX ASYNC` — DSQL builds indexes
--     asynchronously. On empty tables (as here, at first migration) it completes
--     immediately. If your DSQL build accepts plain `CREATE INDEX`, drop the ASYNC
--     keyword. The app-level idempotency check is the primary guard; the UNIQUE
--     indexes below are the backstop, so a tweak here never costs correctness.
--   * The migrate script runs each statement on its own (DSQL forbids mixing DDL
--     and DML in a single transaction).

CREATE TABLE IF NOT EXISTS drops (
  id                TEXT PRIMARY KEY,
  merchant_id       TEXT NOT NULL,
  slug              TEXT NOT NULL,
  name              TEXT NOT NULL,
  model             TEXT NOT NULL,                 -- 'unit' | 'counter'
  total_units       INTEGER NOT NULL,
  status            TEXT NOT NULL DEFAULT 'draft', -- draft | live | closed
  hold_ttl_seconds  INTEGER NOT NULL DEFAULT 120,
  starts_at         TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS units (
  id               TEXT PRIMARY KEY,
  drop_id          TEXT NOT NULL,
  label            TEXT NOT NULL,
  state            TEXT NOT NULL DEFAULT 'available', -- available | held | claimed
  reservation_id   TEXT,
  hold_expires_at  TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS counters (
  drop_id    TEXT PRIMARY KEY,
  remaining  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
  id               TEXT PRIMARY KEY,
  drop_id          TEXT NOT NULL,
  unit_id          TEXT,
  buyer_id         TEXT NOT NULL,
  idempotency_key  TEXT NOT NULL,
  state            TEXT NOT NULL DEFAULT 'active',  -- active | confirmed | released | expired
  region           TEXT,
  expires_at       TIMESTAMPTZ NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id               TEXT PRIMARY KEY,
  drop_id          TEXT NOT NULL,
  unit_id          TEXT,
  buyer_id         TEXT NOT NULL,
  reservation_id   TEXT NOT NULL,
  idempotency_key  TEXT NOT NULL,
  region           TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX ASYNC drops_slug_idx ON drops (slug);
CREATE INDEX ASYNC drops_merchant_idx ON drops (merchant_id);

CREATE INDEX ASYNC units_avail_idx ON units (drop_id, state);
CREATE INDEX ASYNC units_expiry_idx ON units (state, hold_expires_at);

CREATE UNIQUE INDEX ASYNC reservations_idem_idx ON reservations (idempotency_key);
CREATE INDEX ASYNC reservations_drop_idx ON reservations (drop_id);

CREATE UNIQUE INDEX ASYNC orders_idem_idx ON orders (idempotency_key);
CREATE INDEX ASYNC orders_drop_idx ON orders (drop_id);
