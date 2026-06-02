/**
 * Confirm / release — the back half of the reservation lifecycle.
 *
 * confirm(): turns an active reservation into a paid order (held unit -> claimed).
 *            Idempotent on the order key, so a double "pay" callback is a no-op.
 * release(): voluntary cancel (buyer abandons checkout) -> unit returns to the pool.
 */
import { tx } from "../db/retry";
import { id } from "../ids";

export type ConfirmResult =
  | { ok: true; orderId: string; replay: boolean }
  | { ok: false; reason: "expired" | "not_found" | "already_released" };

export async function confirm(input: {
  reservationId: string;
  idempotencyKey: string;
  region: string;
}): Promise<ConfirmResult> {
  const { reservationId, idempotencyKey, region } = input;

  return tx(async (db) => {
    // Idempotent replay on the order key.
    const priorOrder = await db.query(
      `SELECT id FROM orders WHERE idempotency_key = $1`,
      [idempotencyKey],
    );
    if (priorOrder.rowCount && priorOrder.rows[0]) {
      return { ok: true, orderId: priorOrder.rows[0].id, replay: true } as const;
    }

    const resv = await db.query(
      `SELECT id, drop_id, unit_id, buyer_id, state, expires_at
         FROM reservations
        WHERE id = $1`,
      [reservationId],
    );
    if (!resv.rowCount) return { ok: false, reason: "not_found" } as const;
    const r = resv.rows[0];

    if (r.state === "released" || r.state === "expired") {
      return { ok: false, reason: "already_released" } as const;
    }
    if (new Date(r.expires_at).getTime() < Date.now()) {
      return { ok: false, reason: "expired" } as const;
    }

    // Promote reservation -> confirmed, unit -> claimed.
    await db.query(`UPDATE reservations SET state = 'confirmed' WHERE id = $1`, [reservationId]);
    if (r.unit_id) {
      await db.query(`UPDATE units SET state = 'claimed' WHERE id = $1`, [r.unit_id]);
    }

    const orderId = id();
    await db.query(
      `INSERT INTO orders
         (id, drop_id, unit_id, buyer_id, reservation_id, idempotency_key, region)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [orderId, r.drop_id, r.unit_id, r.buyer_id, reservationId, idempotencyKey, region],
    );

    return { ok: true, orderId, replay: false } as const;
  });
}

export async function release(reservationId: string): Promise<{ ok: boolean }> {
  await tx(async (db) => {
    const resv = await db.query(
      `SELECT drop_id, unit_id, state FROM reservations WHERE id = $1`,
      [reservationId],
    );
    if (!resv.rowCount) return;
    const r = resv.rows[0];
    if (r.state !== "active") return; // only active reservations can be released

    await db.query(`UPDATE reservations SET state = 'released' WHERE id = $1`, [reservationId]);
    if (r.unit_id) {
      await db.query(
        `UPDATE units SET state = 'available', reservation_id = NULL, hold_expires_at = NULL
          WHERE id = $1`,
        [r.unit_id],
      );
    } else {
      await db.query(`UPDATE counters SET remaining = remaining + 1 WHERE drop_id = $1`, [r.drop_id]);
    }
  });
  return { ok: true };
}

export { id as _id };
