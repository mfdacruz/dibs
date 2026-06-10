"use client";

import { useEffect, useRef, useState } from "react";
import {
  getDrop,
  setDropStatus,
  type DropStatus,
  type RecentOrder,
} from "@/lib/client/api";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { TickingNumber } from "@/components/ui/ticking-number";
import { RegionBadge } from "@/components/ui/region-badge";
import { shortId, timeAgo } from "@/lib/client/format";
import { cn } from "@/lib/client/cn";

const POLL_MS = 1000;

export function LiveMonitor({
  dropId,
  fallbackName,
  fallbackSlug,
}: {
  dropId: string;
  fallbackName: string;
  fallbackSlug: string;
}) {
  const [drop, setDrop] = useState<DropStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const seenOrders = useRef<Set<string>>(new Set());
  const [flickIds, setFlickIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    seenOrders.current = new Set();
    async function poll() {
      const d = await getDrop(dropId);
      if (!active || !d) return;
      // detect newly arrived orders for the flick-in animation
      const fresh = new Set<string>();
      for (const o of d.recentOrders) {
        if (!seenOrders.current.has(o.id)) fresh.add(o.id);
      }
      if (seenOrders.current.size > 0 && fresh.size > 0) {
        setFlickIds(fresh);
        setTimeout(() => active && setFlickIds(new Set()), 600);
      }
      for (const o of d.recentOrders) seenOrders.current.add(o.id);
      setDrop(d);
    }
    poll();
    const t = setInterval(poll, POLL_MS);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [dropId]);

  const name = drop?.name ?? fallbackName;
  const slug = drop?.slug ?? fallbackSlug;
  const status = drop?.status ?? "draft";
  const total = drop?.total ?? 0;
  const available = drop?.available ?? 0;
  const held = drop?.held ?? 0;
  const claimed = drop?.claimed ?? 0;
  const soldPct = total ? Math.round((claimed / total) * 100) : 0;

  async function toggle(next: "live" | "closed") {
    setBusy(true);
    try {
      await setDropStatus(dropId, next);
      const d = await getDrop(dropId);
      if (d) setDrop(d);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel scan={status === "live"}>
      <PanelHeader
        label="Live monitor"
        right={<StatusPill status={status} />}
      />

      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-sans text-xl font-bold tracking-tight text-foreground">
              {name}
            </h3>
            <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-muted">
              <a
                href={`/drop/${slug}?id=${dropId}`}
                target="_blank"
                rel="noreferrer"
                className="text-muted-2 underline-offset-2 hover:text-volt hover:underline"
              >
                /drop/{slug}
              </a>
              <span aria-hidden>·</span>
              <span>{drop?.model ?? "unit"}</span>
              <span aria-hidden>·</span>
              <span>id {shortId(dropId)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {status !== "live" ? (
              <button
                onClick={() => toggle("live")}
                disabled={busy || status === "closed"}
                className="rounded-[var(--radius)] bg-volt px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-background transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                Go live
              </button>
            ) : (
              <button
                onClick={() => toggle("closed")}
                disabled={busy}
                className="rounded-[var(--radius)] border border-danger/50 bg-danger/10 px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-danger transition-colors hover:bg-danger/20 disabled:opacity-40"
              >
                Close
              </button>
            )}
          </div>
        </div>

        {/* Counters */}
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius)] border border-hairline bg-hairline">
          <Counter label="Available" value={available} tone="volt" />
          <Counter label="Held" value={held} tone="amber" />
          <Counter label="Claimed" value={claimed} tone="default" />
        </div>

        {/* allocation bar */}
        <div>
          <div className="flex h-2 w-full overflow-hidden rounded-full border border-hairline bg-inset">
            <Bar value={claimed} total={total} className="bg-volt" />
            <Bar value={held} total={total} className="bg-amber" />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted">
            <span>
              {claimed.toLocaleString()} / {total.toLocaleString()} claimed
            </span>
            <span className="text-muted-2">{soldPct}% allocated</span>
          </div>
        </div>

        <OrdersFeed orders={drop?.recentOrders ?? []} flickIds={flickIds} />
      </div>
    </Panel>
  );
}

function Counter({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "volt" | "amber" | "default";
}) {
  const color =
    tone === "volt" ? "text-volt" : tone === "amber" ? "text-amber" : "text-foreground";
  return (
    <div className="bg-inset px-3 py-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">{label}</div>
      <div className={cn("mt-1.5 font-mono text-3xl font-bold tabular-nums sm:text-4xl", color)}>
        <TickingNumber value={value} />
      </div>
    </div>
  );
}

function Bar({ value, total, className }: { value: number; total: number; className: string }) {
  const pct = total ? (value / total) * 100 : 0;
  return (
    <div
      className={cn("h-full transition-all duration-300", className)}
      style={{ width: `${pct}%` }}
    />
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { cls: string; live?: boolean }> = {
    live: { cls: "text-volt border-volt/40 bg-volt/10", live: true },
    closed: { cls: "text-danger border-danger/40 bg-danger/10" },
    draft: { cls: "text-muted border-hairline bg-inset" },
  };
  const s = map[status] ?? map.draft;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius)] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]",
        s.cls,
      )}
    >
      <span className={cn("size-1.5 rounded-full bg-current", s.live && "animate-live")} aria-hidden />
      {status}
    </span>
  );
}

function OrdersFeed({
  orders,
  flickIds,
}: {
  orders: RecentOrder[];
  flickIds: Set<string>;
}) {
  return (
    <div className="rounded-[var(--radius)] border border-hairline bg-inset">
      <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          Recent orders
        </span>
        <span className="font-mono text-[10px] text-muted-2">{orders.length} shown</span>
      </div>
      {orders.length === 0 ? (
        <p className="px-3 py-6 text-center font-mono text-[11px] text-muted">
          No orders yet. Waiting for claims…
        </p>
      ) : (
        <ul className="divide-y divide-hairline">
          {orders.map((o) => (
            <li
              key={o.id}
              className={cn(
                "flex items-center justify-between gap-3 px-3 py-2",
                flickIds.has(o.id) && "animate-flick",
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="font-mono text-[11px] text-foreground">{shortId(o.id, 8, 4)}</span>
                <span className="truncate font-mono text-[10px] text-muted">{o.buyerId}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <RegionBadge region={o.region} />
                <span className="w-7 text-right font-mono text-[10px] text-muted-2">
                  {timeAgo(o.at)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
