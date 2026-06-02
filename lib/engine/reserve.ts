/**
 * Reservation engine — the core of Dibs.
 *
 * `reserve()` acquires exactly one unit of finite inventory. This is the contended
 * operation: under a drop, thousands of buyers across regions call it at once, and
 * the moment that matters is when only one unit is left. The correctness argument:
 *
 *   1. The conditional UPDATE *is* the lock. We never SELECT-then-UPDATE (that races).
 *      We issue a single `UPDATE ... WHERE state = 'available'` that flips the row,
 *      and trust DSQL's strong consistency to serialize it globally. If two regions
 *      target the same unit, one transaction's COMMIT wins; the other hits an OCC
 *      conflict (SQLSTATE 40001), is replayed by tx(), and on replay finds no
 *      available unit -> clean "sold out". No locks of our own. No oversell. Ever.
 *
 *   2. Idempotency. A retried HTTP request (or an OCC replay) must not reserve twice.
 *      We check the reservation idempotency key first; UNIQUE(idempotency_key) is the
 *      backstop if a replay slips past the check.
 *
 * Two inventory models share this contract:
 *   - 'unit'    : named units (seats, codes). We grab one available row.
 *   - 'counter' : fungible stock. We decrement a single counter row, guarded by
 *                 `WHERE remaining > 0`.
 */
import { tx } from "../db/retry";
import { id } from "../ids";

export type ReserveResult =
  | { ok: true; reservationId: string; unitId: string | null; expiresAt: string; replay: boolean }
  | { ok: false; reason: "sold_out" | "not_live" };

export interface ReserveInput {
  dropId: string;
  buyerId: string;
  idempotencyKey: string;
  region: string;
}

export async function reserve(input: ReserveInput): Promise<ReserveResult> {
  const { dropId, buyerId, idempotencyKey, region } = input;

  return tx(async (db) => {
    // (1) Idempotent replay: same key -> return the existing reservation.
    const prior = await db.query(
      `SELECT id, unit_id, expires_at, state
         FROM reservations
        WHERE idempotency_key = $1`,
      [idempotencyKey],
    );
    if (prior.rowCount && prior.rows[0]) {
      const r = prior.rows[0];
      return {
        ok: true,
        reservationId: r.id,
        unitId: r.unit_id,
        expiresAt: new Date(r.expires_at).toISOString(),
        replay: true,
      } as const;
    }

    // (2) Drop must be live; read its model + hold TTL.
    const dropRes = await db.query(
      `SELECT model, status, hold_ttl_seconds FROM drops WHERE id = $1`,
      [dropId],
    );
    if (!dropRes.rowCount || dropRes.rows[0].status !== "live") {
      return { ok: false, reason: "not_live" } as const;
    }
    const model: "unit" | "counter" = dropRes.rows[0].model;
    const ttl: number = dropRes.rows[0].hold_ttl_seconds;

    const reservationId = id();
    const expiresAt = new Date(Date.now() + ttl * 1000);
    let unitId: string | null = null;

    if (model === "unit") {
      // (3a) Atomically claim ONE available unit. The subquery picks a candidate;
      //      the UPDATE only succeeds if it is still 'available' at write time.
      const grab = await db.query(
        `UPDATE units
            SET state = 'held', reservation_id = $2, hold_expires_at = $3
          WHERE id = (
            SELECT id FROM units
             WHERE drop_id = $1 AND state = 'available'
             ORDER BY id
             LIMIT 1
          )
        RETURNING id`,
        [dropId, reservationId, expiresAt],
      );
      if (!grab.rowCount) return { ok: false, reason: "sold_out" } as const;
      unitId = grab.rows[0].id;
    } else {
      // (3b) Fungible stock: decrement only if any remains. The WHERE clause is the guard.
      const dec = await db.query(
        `UPDATE counters
            SET remaining = remaining - 1
          WHERE drop_id = $1 AND remaining > 0
        RETURNING remaining`,
        [dropId],
      );
      if (!dec.rowCount) return { ok: false, reason: "sold_out" } as const;
    }

    // (4) Record the reservation. UNIQUE(idempotency_key) = exactly-once backstop.
    await db.query(
      `INSERT INTO reservations
         (id, drop_id, unit_id, buyer_id, idempotency_key, state, region, expires_at)
       VALUES ($1, $2, $3, $4, $5, 'active', $6, $7)`,
      [reservationId, dropId, unitId, buyerId, idempotencyKey, region, expiresAt],
    );

    return {
      ok: true,
      reservationId,
      unitId,
      expiresAt: expiresAt.toISOString(),
      replay: false,
    } as const;
  });
}
