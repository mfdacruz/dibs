import { NextRequest, NextResponse } from "next/server";
import { createDrop } from "@/lib/engine/drops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { merchantId, name, slug, model, totalUnits, holdTtlSeconds } = body;

  if (!name || !slug || !model || !totalUnits) {
    return NextResponse.json(
      { error: "name, slug, model, totalUnits are required" },
      { status: 400 },
    );
  }
  if (model !== "unit" && model !== "counter") {
    return NextResponse.json({ error: "model must be 'unit' or 'counter'" }, { status: 400 });
  }

  const { dropId } = await createDrop({
    merchantId: merchantId ?? "demo-merchant",
    name,
    slug,
    model,
    totalUnits: Number(totalUnits),
    holdTtlSeconds: holdTtlSeconds ? Number(holdTtlSeconds) : undefined,
  });

  return NextResponse.json({ dropId }, { status: 201 });
}
