import { NextRequest, NextResponse } from "next/server";
import { getDropStatus, setStatus } from "@/lib/engine/drops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const status = await getDropStatus(id);
  if (!status) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(status);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { status } = await req.json().catch(() => ({}));
  if (!["draft", "live", "closed"].includes(status)) {
    return NextResponse.json({ error: "status must be draft|live|closed" }, { status: 400 });
  }
  await setStatus(id, status);
  return NextResponse.json({ ok: true, status });
}
