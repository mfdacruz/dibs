// Shared client types + tiny fetch helpers for the Dibs frontend.
// All data lives in React state, hydrated from the existing API routes.

export type DropModel = "unit" | "counter";
export type DropStatusValue = "draft" | "live" | "closed";

export interface RecentOrder {
  id: string;
  buyerId: string;
  region: string | null;
  at: string;
}

export interface DropStatus {
  id: string;
  name: string;
  slug: string;
  model: DropModel;
  status: DropStatusValue;
  total: number;
  available: number;
  held: number;
  claimed: number;
  recentOrders: RecentOrder[];
}

export interface ReserveSuccess {
  ok: true;
  reservationId: string;
  unitId: string | null;
  expiresAt: string;
  replay: boolean;
  region: string;
  idempotencyKey: string;
}
export interface ReserveFailure {
  ok: false;
  reason: "sold_out" | "not_live";
  region?: string;
}
export type ReserveResult = ReserveSuccess | ReserveFailure;

export interface ConfirmResult {
  ok: boolean;
  orderId?: string;
  replay?: boolean;
  reason?: string;
}

const json = { "Content-Type": "application/json" };

// Tolerant JSON parse: API routes may return an HTML error page on a 500
// (e.g. before the database is provisioned). Never throw a parse error at the UI.
async function safeJson<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("application/json")) return null;
  return res.json().catch(() => null);
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `idk_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function newBuyerId(): string {
  return `buyer_${Math.random().toString(36).slice(2, 10)}`;
}

export async function createDrop(input: {
  name: string;
  slug: string;
  model: DropModel;
  totalUnits: number;
  holdTtlSeconds?: number;
}): Promise<{ dropId: string }> {
  const res = await fetch("/api/drops", {
    method: "POST",
    headers: json,
    body: JSON.stringify(input),
  });
  const data = await safeJson<{ dropId?: string; error?: string }>(res);
  if (!res.ok || !data?.dropId) {
    throw new Error(
      data?.error ?? "Couldn't create the drop. Provision the Aurora DSQL backend first (see SETUP.md).",
    );
  }
  return { dropId: data.dropId };
}

export async function setDropStatus(
  dropId: string,
  status: DropStatusValue,
): Promise<void> {
  await fetch(`/api/drops/${dropId}`, {
    method: "PATCH",
    headers: json,
    body: JSON.stringify({ status }),
  });
}

export async function getDrop(dropId: string): Promise<DropStatus | null> {
  const res = await fetch(`/api/drops/${dropId}`, { cache: "no-store" });
  if (!res.ok) return null;
  return safeJson<DropStatus>(res);
}

export async function reserve(input: {
  dropId: string;
  buyerId: string;
  idempotencyKey: string;
}): Promise<ReserveResult> {
  const res = await fetch("/api/reservations", {
    method: "POST",
    headers: { ...json, "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({ dropId: input.dropId, buyerId: input.buyerId }),
  });
  const data = await safeJson<ReserveResult>(res);
  return data ?? { ok: false, reason: "not_live" };
}

export async function confirmReservation(
  reservationId: string,
  idempotencyKey: string,
): Promise<ConfirmResult> {
  const res = await fetch(`/api/reservations/${reservationId}/confirm`, {
    method: "POST",
    headers: { ...json, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({}),
  });
  const data = await safeJson<ConfirmResult>(res);
  return data ?? { ok: false, reason: "error" };
}

export async function releaseReservation(reservationId: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/reservations/${reservationId}`, { method: "DELETE" });
  const data = await safeJson<{ ok: boolean }>(res);
  return data ?? { ok: false };
}
