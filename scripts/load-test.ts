/**
 * Thundering-herd proof.
 *
 * Creates a drop with N units, goes live, then fires CONCURRENCY simultaneous
 * reservation attempts (CONCURRENCY > N). Asserts that exactly N succeed and the
 * rest get a clean "sold out" — i.e. zero oversell — and reports how many OCC
 * retries it took to get there. This is the empirical evidence for the demo video
 * and the write-up.
 *
 *   pnpm load-test                  # defaults: 50 units, 500 concurrent, unit model
 *   pnpm load-test 100 2000 counter # 100 units, 2000 concurrent, counter model
 */
import { createDrop, setStatus, getDropStatus } from "../lib/engine/drops";
import { reserve } from "../lib/engine/reserve";
import { metrics } from "../lib/db/retry";
import { pool } from "../lib/db/client";
import { id } from "../lib/ids";

async function main() {
  const units = Number(process.argv[2] ?? 50);
  const concurrency = Number(process.argv[3] ?? 500);
  const model = (process.argv[4] as "unit" | "counter") ?? "unit";

  const slug = `loadtest-${id().slice(-8).toLowerCase()}`;
  console.log(`Creating drop: ${units} units, model=${model}, slug=${slug}`);
  const { dropId } = await createDrop({
    merchantId: "loadtest",
    name: "Load Test Drop",
    slug,
    model,
    totalUnits: units,
  });
  await setStatus(dropId, "live");

  const retriesBefore = metrics.retries;
  console.log(`Firing ${concurrency} concurrent reservations...`);
  const started = Date.now();

  const results = await Promise.all(
    Array.from({ length: concurrency }, (_, i) =>
      reserve({
        dropId,
        buyerId: `buyer-${i}`,
        idempotencyKey: id(),
        region: i % 2 === 0 ? "Frankfurt" : "N. Virginia", // simulate two regions
      }),
    ),
  );

  const elapsed = Date.now() - started;
  const ok = results.filter((r) => r.ok).length;
  const soldOut = results.filter((r) => !r.ok && r.reason === "sold_out").length;
  const occRetries = metrics.retries - retriesBefore;

  const status = await getDropStatus(dropId);

  console.log("\n================ RESULT ================");
  console.log(`inventory (N)........ ${units}`);
  console.log(`concurrent attempts.. ${concurrency}`);
  console.log(`succeeded............ ${ok}`);
  console.log(`sold out (clean)..... ${soldOut}`);
  console.log(`OCC retries.......... ${occRetries}`);
  console.log(`elapsed.............. ${elapsed} ms`);
  console.log(`held in DB........... ${status?.held}`);
  console.log("----------------------------------------");
  if (ok === units && ok + soldOut === concurrency) {
    console.log(`PASS: exactly ${units} reserved, 0 oversold. ${occRetries} conflicts replayed.`);
  } else {
    console.log(`FAIL: expected ${units} successes, got ${ok}. OVERSOLD or lost writes.`);
    process.exitCode = 1;
  }
  console.log("========================================\n");

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
