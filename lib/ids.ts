import { ulid } from "ulid";

/** Sortable, coordination-free IDs. No cross-region sequence contention. */
export function id(): string {
  return ulid();
}
