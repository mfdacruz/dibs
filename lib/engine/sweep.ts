/**
 * Sweeper: returns expired holds to the pool so abandoned carts don't strand stock.
 * Run on a 1-minute Vercel Cron. Batched (LIMIT) to stay under DSQL's per-transaction
 * row limit even if a huge spike expires at once.
 */
import { tx } from "../db/retry";

const SWEEP_BATCH = 500;

export async function sweepExpiredHolds(): Promise<{ released: number }> {
  let released = 0;

  // Unit-model: flip expired held units back to available and expire their reservations.
  for (;;) {
    const n = await tx(async (db) => {
      const expired = await db.query(
        `SELECT id, reservation_id FROM units
          WHERE state = 'held' AND hold_expires_at < now()
          ORDER BY id
          LIMIT $1`,
        [SWEEP_BATCH],
      );
      if (!expired.rowCount) return 0;
      for (const row of expired.rows) {
        await db.query(
          `UPDATE units SET state = 'available', reservation_id = NULL, hold_expires_at = NULL
            WHERE id = $1 AND state = 'held'`,
          [row.id],
        );
        if (row.reservation_id) {
          await db.query(
            `UPDATE reservations SET state = 'expired' WHERE id = $1 AND state = 'active'`,
            [row.reservation_id],
          );
        }
      }
      return expired.rowCount;
    });
    released += n;
    if (n < SWEEP_BATCH) break;
  }

  // Counter-model: expire stale reservations and hand stock back.
  for (;;) {
    const n = await tx(async (db) => {
      const expired = await db.query(
        `SELECT id, drop_id FROM reservations
          WHERE state = 'active' AND unit_id IS NULL AND expires_at < now()
          ORDER BY id
          LIMIT $1`,
        [SWEEP_BATCH],
      );
      if (!expired.rowCount) return 0;
      for (const row of expired.rows) {
        const upd = await db.query(
          `UPDATE reservations SET state = 'expired' WHERE id = $1 AND state = 'active'`,
          [row.id],
        );
        if (upd.rowCount) {
          await db.query(`UPDATE counters SET remaining = remaining + 1 WHERE drop_id = $1`, [
            row.drop_id,
          ]);
        }
      }
      return expired.rowCount;
    });
    released += n;
    if (n < SWEEP_BATCH) break;
  }

  return { released };
}
