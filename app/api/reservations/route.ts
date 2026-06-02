import { NextRequest, NextResponse } from "next/server";
import { reserve } from "@/lib/engine/reserve";
import { currentRegion } from "@/lib/region";
import { id } from "@/lib/ids";

export const runtime = "nodejs"; // pg + @aws-sdk need Node, not the Edge runtime
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const dropId: string | undefined = body.dropId;
  const buyerId: string | undefined = body.buyerId;
  // Idempotency-Key header is the canonical source; fall back to body, else generate.
  const idempotencyKey = req.headers.get("idempotency-key") ?? body.idempotencyKey ?? id();

  if (!dropId || !buyerId) {
    return NextResponse.json({ error: "dropId and buyerId are required" }, { status: 400 });
  }

  const region = currentRegion().label;
  const result = await reserve({ dropId, buyerId, idempotencyKey, region });

  return NextResponse.json(
    { ...result, region, idempotencyKey },
    { status: result.ok ? 200 : result.reason === "sold_out" ? 409 : 422 },
  );
}
