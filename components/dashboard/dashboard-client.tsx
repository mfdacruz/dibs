"use client";

import { useEffect, useState } from "react";
import { CreateDropForm } from "./create-drop-form";
import { LiveMonitor } from "./live-monitor";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { getDrop, type DropStatus } from "@/lib/client/api";
import { cn } from "@/lib/client/cn";
import { shortId } from "@/lib/client/format";

interface DropRef {
  id: string;
  name: string;
  slug: string;
}

const STORE_KEY = "dibs.drops";

export function DashboardClient() {
  const [drops, setDrops] = useState<DropRef[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Re-hydrate the list of drops the merchant has created in this browser.
  // (The API has no "list drops" endpoint; this is just a pointer list of IDs,
  //  not an application data layer — all live data is fetched from the API.)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed: DropRef[] = JSON.parse(raw);
        setDrops(parsed);
        if (parsed[0]) setSelected(parsed[0].id);
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORE_KEY, JSON.stringify(drops));
  }, [drops, hydrated]);

  function handleCreated(id: string, name: string, slug: string) {
    setDrops((prev) => [{ id, name, slug }, ...prev.filter((d) => d.id !== id)]);
    setSelected(id);
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
      <div className="flex flex-col gap-4">
        <CreateDropForm onCreated={handleCreated} />
        <DropList drops={drops} selected={selected} onSelect={setSelected} />
      </div>

      <div className="flex flex-col gap-4">
        {selected ? (
          <LiveMonitor
            key={selected}
            dropId={selected}
            fallbackName={drops.find((d) => d.id === selected)?.name ?? "Drop"}
            fallbackSlug={drops.find((d) => d.id === selected)?.slug ?? ""}
          />
        ) : (
          <EmptyMonitor />
        )}
      </div>
    </div>
  );
}

function DropList({
  drops,
  selected,
  onSelect,
}: {
  drops: DropRef[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <Panel>
      <PanelHeader label="Drops" right={<span className="font-mono text-[10px] text-muted-2">{drops.length}</span>} />
      {drops.length === 0 ? (
        <p className="px-4 py-6 font-mono text-[11px] leading-relaxed text-muted">
          No drops yet. Provision one above to start monitoring allocation in real time.
        </p>
      ) : (
        <ul className="divide-y divide-hairline">
          {drops.map((d) => (
            <li key={d.id}>
              <button
                onClick={() => onSelect(d.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors",
                  selected === d.id ? "bg-graphite" : "hover:bg-graphite/40",
                )}
              >
                <div className="min-w-0">
                  <div className="truncate font-sans text-sm font-semibold text-foreground">
                    {d.name}
                  </div>
                  <div className="truncate font-mono text-[10px] text-muted">/drop/{d.slug}</div>
                </div>
                <DropPulse id={d.id} active={selected === d.id} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// Tiny independent status reader so the list reflects live/closed without selecting.
function DropPulse({ id, active }: { id: string; active: boolean }) {
  const [status, setStatus] = useState<DropStatus["status"] | null>(null);
  useEffect(() => {
    let on = true;
    const run = async () => {
      const d = await getDrop(id);
      if (on && d) setStatus(d.status);
    };
    run();
    const t = setInterval(run, active ? 2000 : 5000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [id, active]);

  const tone =
    status === "live"
      ? "text-volt"
      : status === "closed"
        ? "text-danger"
        : "text-muted";
  return (
    <span className={cn("shrink-0 font-mono text-[9px] uppercase tracking-[0.14em]", tone)}>
      {status ?? shortId(id, 4, 3)}
    </span>
  );
}

function EmptyMonitor() {
  return (
    <Panel className="flex min-h-[420px] items-center justify-center">
      <div className="max-w-sm px-6 text-center">
        <div className="mx-auto mb-4 flex size-10 items-center justify-center rounded-[var(--radius)] border border-hairline bg-inset">
          <span className="size-2 rounded-full bg-muted" aria-hidden />
        </div>
        <h3 className="font-sans text-lg font-bold text-foreground">No drop selected</h3>
        <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-muted">
          Provision a drop or select one from the list to open its live monitor — Available, Held
          and Claimed counters poll every second, strongly consistent from any region.
        </p>
      </div>
    </Panel>
  );
}
