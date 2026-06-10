"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  confirmReservation,
  getDrop,
  newBuyerId,
  newIdempotencyKey,
  releaseReservation,
  reserve,
  type DropStatus,
} from "@/lib/client/api";
import { TickingNumber } from "@/components/ui/ticking-number";
import { RegionBadge } from "@/components/ui/region-badge";
import { clockMs, shortId } from "@/lib/client/format";
import { cn } from "@/lib/client/cn";

type Phase =
  | { kind: "available" }
  | {
      kind: "held";
      reservationId: string;
      region: string;
      idempotencyKey: string;
      expiresAt: number;
    }
  | { kind: "confirmed"; orderId: string; region: string }
  | { kind: "sold_out" }
  | { kind: "not_live" };

const POLL_MS = 1000;

export function BuyerFlow({ slug, dropId }: { slug: string; dropId: string | null }) {
  const [drop, setDrop] = useState<DropStatus | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "available" });
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(Date.now());
  const buyerId = useRef<string>(newBuyerId());

  // poll live status (pause once we hold/confirm so our local phase stays authoritative)
  useEffect(() => {
    if (!dropId) {
      setNotFound(true);
      return;
    }
    let active = true;
    const poll = async () => {
      const d = await getDrop(dropId);
      if (!active) return;
      if (!d) {
        setNotFound(true);
        return;
      }
      setDrop(d);
      setPhase((p) => {
        if (p.kind !== "available") return p;
        if (d.status !== "live") return { kind: "not_live" };
        if (d.available <= 0) return { kind: "sold_out" };
        return p;
      });
    };
    poll();
    const t = setInterval(poll, POLL_MS);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [dropId]);

  // countdown ticker
  useEffect(() => {
    if (phase.kind !== "held") return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [phase.kind]);

  // auto-release locally when the hold expires
  useEffect(() => {
    if (phase.kind === "held" && now >= phase.expiresAt) {
      setPhase({ kind: "available" });
    }
  }, [now, phase]);

  const handleClaim = useCallback(async () => {
    if (!dropId || pending) return;
    setPending(true);
    const idempotencyKey = newIdempotencyKey();
    try {
      const r = await reserve({ dropId, buyerId: buyerId.current, idempotencyKey });
      if (r.ok) {
        setPhase({
          kind: "held",
          reservationId: r.reservationId,
          region: r.region,
          idempotencyKey,
          expiresAt: new Date(r.expiresAt).getTime(),
        });
      } else if (r.reason === "sold_out") {
        setPhase({ kind: "sold_out" });
      } else {
        setPhase({ kind: "not_live" });
      }
    } finally {
      setPending(false);
    }
  }, [dropId, pending]);

  const handleConfirm = useCallback(async () => {
    if (phase.kind !== "held" || pending) return;
    setPending(true);
    try {
      const res = await confirmReservation(phase.reservationId, phase.idempotencyKey);
      if (res.ok && res.orderId) {
        setPhase({ kind: "confirmed", orderId: res.orderId, region: phase.region });
      } else {
        setPhase({ kind: "sold_out" });
      }
    } finally {
      setPending(false);
    }
  }, [phase, pending]);

  const handleRelease = useCallback(async () => {
    if (phase.kind !== "held" || pending) return;
    setPending(true);
    try {
      await releaseReservation(phase.reservationId);
      setPhase({ kind: "available" });
    } finally {
      setPending(false);
    }
  }, [phase, pending]);

  if (notFound) {
    return <NotFound slug={slug} />;
  }

  const available = drop?.available ?? 0;
  const total = drop?.total ?? 0;
  const remainingMs = phase.kind === "held" ? phase.expiresAt - now : 0;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <Hero drop={drop} slug={slug} />

      {/* Big live counter */}
      <div className="relative overflow-hidden rounded-[var(--radius)] border border-hairline bg-panel p-6 text-center inset-panel">
        <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-muted">
          {phase.kind === "confirmed" ? "Secured" : "Remaining"}
        </div>
        <div
          className={cn(
            "mt-2 font-mono text-7xl font-bold leading-none tabular-nums sm:text-8xl",
            available > 0 && phase.kind !== "sold_out" ? "text-volt" : "text-danger",
          )}
        >
          {phase.kind === "confirmed" ? (
            <span className="text-volt">✓</span>
          ) : (
            <TickingNumber value={available} />
          )}
        </div>
        <div className="mt-2 font-mono text-[11px] text-muted">
          {phase.kind === "confirmed"
            ? "your unit is confirmed"
            : `left of ${total.toLocaleString()}`}
        </div>
      </div>

      <ActionArea
        phase={phase}
        pending={pending}
        remainingMs={remainingMs}
        onClaim={handleClaim}
        onConfirm={handleConfirm}
        onRelease={handleRelease}
        live={drop?.status === "live"}
      />

      <Guarantee />
    </div>
  );
}

function Hero({ drop, slug }: { drop: DropStatus | null; slug: string }) {
  const live = drop?.status === "live";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-[var(--radius)] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]",
            live
              ? "border-volt/40 bg-volt/10 text-volt"
              : "border-hairline bg-inset text-muted",
          )}
        >
          <span className={cn("size-1.5 rounded-full bg-current", live && "animate-live")} aria-hidden />
          {drop?.status ?? "loading"}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          {drop?.model ?? "unit"} drop
        </span>
      </div>
      <h1 className="text-balance font-sans text-4xl font-extrabold leading-[0.95] tracking-tight text-foreground sm:text-5xl">
        {drop?.name ?? slug}
      </h1>
      <p className="font-mono text-[12px] text-muted">/drop/{slug}</p>
    </div>
  );
}

function ActionArea({
  phase,
  pending,
  remainingMs,
  onClaim,
  onConfirm,
  onRelease,
  live,
}: {
  phase: Phase;
  pending: boolean;
  remainingMs: number;
  onClaim: () => void;
  onConfirm: () => void;
  onRelease: () => void;
  live?: boolean;
}) {
  if (phase.kind === "confirmed") {
    return (
      <div className="rounded-[var(--radius)] border border-volt/40 bg-volt/10 p-5 text-center">
        <div className="font-sans text-xl font-bold text-volt">You got it.</div>
        <p className="mt-1 font-mono text-[11px] text-muted-2">
          Order {shortId(phase.orderId, 8, 6)}
        </p>
        <div className="mt-3 flex items-center justify-center gap-2">
          <span className="font-mono text-[10px] text-muted">allocated via</span>
          <RegionBadge region={phase.region} />
        </div>
      </div>
    );
  }

  if (phase.kind === "sold_out") {
    return (
      <div className="rounded-[var(--radius)] border border-danger/40 bg-danger/10 p-5 text-center">
        <div className="font-sans text-2xl font-extrabold uppercase tracking-tight text-danger">
          Sold out
        </div>
        <p className="mt-1 font-mono text-[11px] text-muted-2">
          Every unit is allocated. No oversell — guaranteed.
        </p>
      </div>
    );
  }

  if (phase.kind === "not_live") {
    return (
      <div className="rounded-[var(--radius)] border border-hairline bg-inset p-5 text-center">
        <div className="font-sans text-lg font-bold text-foreground">Not on sale yet</div>
        <p className="mt-1 font-mono text-[11px] text-muted">
          This drop isn&apos;t live. Hold tight — the counter goes hot the moment it opens.
        </p>
      </div>
    );
  }

  if (phase.kind === "held") {
    const pct = Math.max(0, Math.min(100, (remainingMs / (120 * 1000)) * 100));
    const urgent = remainingMs < 30_000;
    return (
      <div className="flex flex-col gap-4 rounded-[var(--radius)] border border-amber/40 bg-amber/[0.06] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-amber animate-live" aria-hidden />
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber">
              Held for you
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              confirm in
            </span>
            <span
              className={cn(
                "font-mono text-xl font-bold tabular-nums",
                urgent ? "text-danger" : "text-amber",
              )}
            >
              {clockMs(remainingMs)}
            </span>
          </div>
        </div>

        <div className="h-1 w-full overflow-hidden rounded-full bg-inset">
          <div
            className={cn("h-full transition-all duration-300", urgent ? "bg-danger" : "bg-amber")}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            onClick={onConfirm}
            disabled={pending}
            className="flex-1 rounded-[var(--radius)] bg-volt px-4 py-3 font-mono text-[13px] font-semibold uppercase tracking-[0.16em] text-background transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Confirming…" : "Confirm purchase"}
          </button>
          <button
            onClick={onRelease}
            disabled={pending}
            className="rounded-[var(--radius)] border border-hairline bg-inset px-4 py-3 font-mono text-[13px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-foreground disabled:opacity-50"
          >
            Release
          </button>
        </div>
        <p className="font-mono text-[10px] leading-relaxed text-muted">
          Your unit is reserved with an idempotency key. Confirm before the timer expires or it
          returns to the pool automatically.
        </p>
      </div>
    );
  }

  // available
  return (
    <button
      onClick={onClaim}
      disabled={pending || !live}
      className={cn(
        "group relative w-full overflow-hidden rounded-[var(--radius)] px-4 py-5 font-mono text-base font-bold uppercase tracking-[0.18em] transition-all",
        live
          ? "bg-volt text-background hover:opacity-90 glow-volt"
          : "cursor-not-allowed border border-hairline bg-inset text-muted",
      )}
    >
      {pending ? "Claiming…" : live ? "Claim 1 unit" : "Not on sale"}
    </button>
  );
}

function Guarantee() {
  return (
    <p className="text-pretty text-center font-mono text-[10px] leading-relaxed text-muted">
      Exactly-once allocation, globally. Backed by Aurora DSQL strong consistency — every claim is
      serialized across regions, so two buyers can never take the same unit.
    </p>
  );
}

function NotFound({ slug }: { slug: string }) {
  return (
    <div className="mx-auto max-w-md rounded-[var(--radius)] border border-hairline bg-panel p-8 text-center">
      <h1 className="font-sans text-2xl font-bold text-foreground">Drop unavailable</h1>
      <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
        We couldn&apos;t resolve <span className="text-foreground">/drop/{slug}</span>. Open this
        page from the merchant console so the drop id is attached, e.g.{" "}
        <span className="text-volt">/drop/{slug}?id=…</span>
      </p>
      <a
        href="/dashboard"
        className="mt-4 inline-block rounded-[var(--radius)] border border-hairline bg-inset px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-foreground hover:border-volt"
      >
        Go to console
      </a>
    </div>
  );
}
