import { NextRequest, NextResponse } from "next/server";
import { confirm } from "@/lib/engine/confirm";
import { currentRegion } from "@/lib/region";
import { id } from "@/lib/ids";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: reservationId } = await params;
  const body = await req.json().catch(() => ({}));
  const idempotencyKey = req.headers.get("idempotency-key") ?? body.idempotencyKey ?? id();

  const result = await confirm({ reservationId, idempotencyKey, region: currentRegion().label });
  return NextResponse.json(result, { status: result.ok ? 200 : 409 });
}
