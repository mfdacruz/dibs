import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

export default function Home() {
  return (
    <div className="min-h-dvh">
      <SiteNav />

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-hairline">
          <div className="mx-auto max-w-[1400px] px-4 py-20 md:px-6 md:py-28">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius)] border border-volt/40 bg-volt/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-volt">
                <span className="size-1.5 rounded-full bg-volt animate-live" aria-hidden />
                Aurora DSQL · strongly consistent
              </span>
            </div>

            <h1 className="mt-6 max-w-4xl text-balance font-sans text-5xl font-extrabold leading-[0.92] tracking-tight text-foreground sm:text-6xl md:text-7xl">
              Exactly-once allocation,{" "}
              <span className="text-volt">globally.</span>
            </h1>

            <p className="mt-6 max-w-2xl text-pretty font-mono text-sm leading-relaxed text-muted-2">
              Dibs is an inventory engine that prevents overselling and double-booking during
              high-demand drops — concert on-sales, limited releases, reservations — even when
              buyers are spread across the planet.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="rounded-[var(--radius)] bg-volt px-5 py-3 font-mono text-[12px] font-semibold uppercase tracking-[0.16em] text-background transition-opacity hover:opacity-90 glow-volt"
              >
                Open console
              </Link>
              <Link
                href="/race"
                className="rounded-[var(--radius)] border border-hairline bg-inset px-5 py-3 font-mono text-[12px] font-semibold uppercase tracking-[0.16em] text-foreground transition-colors hover:border-volt"
              >
                Run the race
              </Link>
            </div>
          </div>
        </section>

        {/* Stat strip */}
        <section className="border-b border-hairline">
          <div className="mx-auto grid max-w-[1400px] grid-cols-2 gap-px bg-hairline md:grid-cols-4">
            <Stat value="0" unit="oversold" desc="guaranteed, ever" tone="volt" />
            <Stat value="1" unit="winner" desc="per contended unit" tone="default" />
            <Stat value="40001" unit="OCC retry" desc="conflict, replayed clean" tone="amber" />
            <Stat value="∞" unit="regions" desc="one logical database" tone="default" />
          </div>
        </section>

        {/* Surfaces */}
        <section className="mx-auto max-w-[1400px] px-4 py-16 md:px-6 md:py-20">
          <h2 className="font-sans text-2xl font-bold tracking-tight text-foreground">
            Three surfaces
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            <SurfaceCard
              href="/dashboard"
              index="01"
              title="Merchant Console"
              desc="Provision a drop, set its model and hold TTL, take it live, and watch Available / Held / Claimed counters settle in real time with region-stamped orders."
            />
            <SurfaceCard
              href="/race"
              index="02"
              title="Two-Region Race"
              desc="One unit, two live endpoints, a single FIRE BOTH button. One panel wins, the other goes sold out — strong consistency made visible."
            />
            <SurfaceCard
              href="/dashboard"
              index="03"
              title="Buyer Page"
              desc="A bold drop hero, a large live counter, and a single claim button: available → held with a 2-minute confirm window → sold out. Launch one from the console."
            />
          </div>
        </section>

        <footer className="border-t border-hairline">
          <div className="mx-auto flex max-w-[1400px] flex-col items-start justify-between gap-2 px-4 py-8 font-mono text-[10px] uppercase tracking-[0.16em] text-muted md:flex-row md:items-center md:px-6">
            <span>Dibs — exactly-once allocation, globally</span>
            <span>Aurora DSQL · Vercel · no oversell</span>
          </div>
        </footer>
      </main>
    </div>
  );
}

function Stat({
  value,
  unit,
  desc,
  tone,
}: {
  value: string;
  unit: string;
  desc: string;
  tone: "volt" | "amber" | "default";
}) {
  const color = tone === "volt" ? "text-volt" : tone === "amber" ? "text-amber" : "text-foreground";
  return (
    <div className="bg-background px-5 py-7">
      <div className={`font-mono text-4xl font-bold tabular-nums ${color}`}>{value}</div>
      <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-foreground">
        {unit}
      </div>
      <div className="mt-0.5 font-mono text-[10px] text-muted">{desc}</div>
    </div>
  );
}

function SurfaceCard({
  href,
  index,
  title,
  desc,
}: {
  href: string;
  index: string;
  title: string;
  desc: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-[var(--radius)] border border-hairline bg-panel p-5 inset-panel transition-colors hover:border-volt/50"
    >
      <span className="font-mono text-[11px] text-muted group-hover:text-volt">{index}</span>
      <h3 className="mt-3 font-sans text-xl font-bold tracking-tight text-foreground">{title}</h3>
      <p className="mt-2 text-pretty font-mono text-[11px] leading-relaxed text-muted">{desc}</p>
      <span className="mt-4 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted group-hover:text-volt">
        Enter
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </span>
    </Link>
  );
}
