import { SiteNav } from "@/components/site-nav";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata = {
  title: "Dashboard — Dibs",
  description: "Provision drops and monitor exactly-once allocation in real time.",
};

export default function DashboardPage() {
  return (
    <div className="min-h-dvh">
      <SiteNav />
      <main className="mx-auto max-w-[1400px] px-4 py-6 md:px-6 md:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-sans text-2xl font-extrabold tracking-tight text-foreground md:text-3xl">
              Merchant Console
            </h1>
            <p className="mt-1 font-mono text-[12px] text-muted">
              Provision a drop, take it live, watch allocation settle in real time.
            </p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
            poll · 1s · strongly consistent
          </span>
        </div>
        <DashboardClient />
      </main>
    </div>
  );
}
