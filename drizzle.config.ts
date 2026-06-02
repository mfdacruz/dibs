import type { Config } from "drizzle-kit";

export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // We apply migrations with scripts/migrate.ts (DSQL needs per-statement DDL),
  // so drizzle-kit is used only to *generate* SQL from the schema if you change it.
} satisfies Config;
