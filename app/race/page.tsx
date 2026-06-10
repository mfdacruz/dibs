import { SiteNav } from "@/components/site-nav";
import { RaceClient } from "@/components/race/race-client";

export const metadata = {
  title: "Two-Region Race — Dibs",
  description: "1 unit. 2 live endpoints. 1 winner. 0 oversold.",
};

export default function RacePage() {
  return (
    <div className="min-h-dvh">
      <SiteNav />
      <main className="mx-auto max-w-[1100px] px-4 py-8 md:px-6 md:py-12">
        <header className="mb-8 text-center">
          <h1 className="text-balance font-sans text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Two-Region Race
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-pretty font-mono text-[12px] leading-relaxed text-muted">
            1 unit. 2 live endpoints. 1 winner. 0 oversold — guaranteed by Aurora DSQL strong
            consistency.
          </p>
        </header>

        <RaceClient />

        <p className="mx-auto mt-10 max-w-2xl text-pretty text-center font-mono text-[10px] leading-relaxed text-muted">
          Worldwide buyers hit the nearest endpoint; planet-scale drops geo-partition inventory
          across per-continent clusters.
        </p>
      </main>
    </div>
  );
}
