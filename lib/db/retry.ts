/**
 * Optimistic Concurrency Control (OCC) handling for Aurora DSQL.
 *
 * DSQL does not take row locks. Concurrent transactions that touch the same data
 * proceed independently and conflicts are detected at COMMIT, surfacing as a
 * serialization failure (SQLSTATE 40001). This is NOT an error condition — under
 * contention it is the expected, healthy signal. The correct response is to retry
 * the entire transaction. Every write path in Dibs runs inside `tx()`, so the
 * "last unit" race resolves itself: the losing transaction simply replays and then
 * sees the unit is gone.
 *
 * This is the heart of why a single solo-built service can guarantee exactly-once
 * allocation across regions with no distributed locks of our own.
 */
import { pool, type PoolClient } from "./client";

/** Process-wide counters, handy for the load test and for emitting metrics. */
export const metrics = { retries: 0, conflicts: 0 };

// Retriable SQLSTATEs: serialization_failure + deadlock_detected.
const RETRIABLE_SQLSTATE = new Set(["40001", "40P01"]);

function isRetriable(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string }; message?: string };
  const code = e?.code ?? e?.cause?.code;
  if (code && RETRIABLE_SQLSTATE.has(code)) return true;
  // Belt-and-braces: DSQL OCC aborts also carry recognisable messages.
  return /serializ|concurren|conflict|OC0\d\d/i.test(e?.message ?? "");
}

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

/** Run `fn`, retrying on OCC conflicts with jittered exponential backoff. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  { retries = 8, baseDelayMs = 12, maxDelayMs = 400 }: RetryOptions = {},
): Promise<T> {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (!isRetriable(err) || attempt >= retries) throw err;
      metrics.retries++;
      metrics.conflicts++;
      const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const delay = exp / 2 + Math.random() * (exp / 2); // full jitter
      await sleep(delay);
      attempt++;
    }
  }
}

/**
 * Execute `fn` inside a single DSQL transaction, with automatic OCC retry.
 * The whole BEGIN..COMMIT is replayed on conflict, so `fn` MUST be idempotent
 * (ours are — every reservation/order carries a unique idempotency key).
 */
export async function tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  return withRetry(async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* connection may already be gone; ignore */
      }
      throw err;
    } finally {
      client.release();
    }
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
