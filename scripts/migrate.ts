/**
 * Applies drizzle/0000_init.sql to your DSQL cluster.
 * DSQL doesn't allow DDL + DML in one transaction, so we run each statement on its
 * own (autocommit). Run with:  pnpm migrate
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pool } from "../lib/db/client";

async function main() {
  const sql = readFileSync(join(process.cwd(), "drizzle", "0000_init.sql"), "utf8");
  const statements = sql
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter((s) => s.replace(/--[^\n]*/g, "").trim().length > 0);

  const client = await pool.connect();
  try {
    for (const stmt of statements) {
      const preview = stmt.replace(/\s+/g, " ").slice(0, 70);
      process.stdout.write(`-> ${preview}...\n`);
      await client.query(stmt);
    }
    console.log(`\nApplied ${statements.length} statements.`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
