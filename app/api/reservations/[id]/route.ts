import { NextResponse } from "next/server";
import { release } from "@/lib/engine/confirm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: reservationId } = await params;
  const result = await release(reservationId);
  return NextResponse.json(result);
}
