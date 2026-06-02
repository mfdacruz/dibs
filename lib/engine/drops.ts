/**
 * Drop lifecycle + read models for the dashboard.
 *
 * Note the DSQL-aware batching in seedUnits(): a single transaction must stay within
 * DSQL's per-transaction limits (3,000 rows modified / 10 MiB), so we insert units in
 * chunks of 1,000. Same discipline everywhere we touch many rows — no unbounded bulk writes.
 */
import { tx } from "../db/retry";
import { id } from "../ids";

const SEED_BATCH = 1_000; // well under DSQL's per-transaction row limit

export interface CreateDropInput {
  merchantId: string;
  name: string;
  slug: string;
  model: "unit" | "counter";
  totalUnits: number;
  holdTtlSeconds?: number;
}

export async function createDrop(input: CreateDropInput): Promise<{ dropId: string }> {
  const dropId = id();
  const ttl = input.holdTtlSeconds ?? 120;

  await tx(async (db) => {
    await db.query(
      `INSERT INTO drops
         (id, merchant_id, slug, name, model, total_units, status, hold_ttl_seconds)
       VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7)`,
      [dropId, input.merchantId, input.slug, input.name, input.model, input.totalUnits, ttl],
    );
    if (input.model === "counter") {
      await db.query(`INSERT INTO counters (drop_id, remaining) VALUES ($1, $2)`, [
        dropId,
        input.totalUnits,
      ]);
    }
  });

  if (input.model === "unit") {
    await seedUnits(dropId, input.totalUnits);
  }
  return { dropId };
}

async function seedUnits(dropId: string, count: number) {
  for (let offset = 0; offset < count; offset += SEED_BATCH) {
    const n = Math.min(SEED_BATCH, count - offset);
    await tx(async (db) => {
      const values: string[] = [];
      const params: unknown[] = [];
      for (let i = 0; i < n; i++) {
        const base = i * 3;
        values.push(`($${base + 1}, $${base + 2}, $${base + 3}, 'available')`);
        params.push(id(), dropId, `#${offset + i + 1}`);
      }
      await db.query(
        `INSERT INTO units (id, drop_id, label, state) VALUES ${values.join(", ")}`,
        params,
      );
    });
  }
}

export async function setStatus(dropId: string, status: "draft" | "live" | "closed") {
  await tx((db) => db.query(`UPDATE drops SET status = $2 WHERE id = $1`, [dropId, status]));
}

export interface DropStatus {
  id: string;
  name: string;
  slug: string;
  model: string;
  status: string;
  total: number;
  available: number;
  held: number;
  claimed: number;
  recentOrders: { id: string; buyerId: string; region: string | null; at: string }[];
}

/** Live read model the dashboard polls. Strongly consistent from any region. */
export async function getDropStatus(dropId: string): Promise<DropStatus | null> {
  return tx(async (db) => {
    const drop = await db.query(
      `SELECT id, name, slug, model, status, total_units FROM drops WHERE id = $1`,
      [dropId],
    );
    if (!drop.rowCount) return null;
    const d = drop.rows[0];

    let available = 0;
    let held = 0;
    let claimed = 0;

    if (d.model === "unit") {
      const counts = await db.query(
        `SELECT state, COUNT(*)::int AS n FROM units WHERE drop_id = $1 GROUP BY state`,
        [dropId],
      );
      for (const row of counts.rows) {
        if (row.state === "available") available = row.n;
        else if (row.state === "held") held = row.n;
        else if (row.state === "claimed") claimed = row.n;
      }
    } else {
      const c = await db.query(`SELECT remaining FROM counters WHERE drop_id = $1`, [dropId]);
      available = c.rows[0]?.remaining ?? 0;
      const active = await db.query(
        `SELECT COUNT(*)::int AS n FROM reservations WHERE drop_id = $1 AND state = 'active'`,
        [dropId],
      );
      const done = await db.query(`SELECT COUNT(*)::int AS n FROM orders WHERE drop_id = $1`, [
        dropId,
      ]);
      held = active.rows[0]?.n ?? 0;
      claimed = done.rows[0]?.n ?? 0;
    }

    const recent = await db.query(
      `SELECT id, buyer_id, region, created_at
         FROM orders
        WHERE drop_id = $1
        ORDER BY id DESC
        LIMIT 10`,
      [dropId],
    );

    return {
      id: d.id,
      name: d.name,
      slug: d.slug,
      model: d.model,
      status: d.status,
      total: d.total_units,
      available,
      held,
      claimed,
      recentOrders: recent.rows.map((o) => ({
        id: o.id,
        buyerId: o.buyer_id,
        region: o.region,
        at: new Date(o.created_at).toISOString(),
      })),
    };
  });
}
